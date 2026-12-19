/**
 * 识别代理核心逻辑（与部署形态无关，被 index.mjs / api/recognize.js 共用）
 *
 * 职责：把 App 发来的 { image, mime } 转成 DeepSeek 多模态请求，
 * 再把模型输出收敛成 App 的契约 { items: [{ name, grams, confidence? }] }。
 *
 * 为什么需要代理：DeepSeek 的 API Key 只能存在于服务端——App 打在用户手机里，
 * 包内任何字符串都能被反编译提取，Key 一旦随包出去就等于公开。
 */

const DEEPSEEK_BASE_URL = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1'
const DEEPSEEK_URL = `${DEEPSEEK_BASE_URL.replace(/\/$/, '')}/chat/completions`
const DEFAULT_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-v4-flash-vision-exp'
/** 单次上游超时 */
const UPSTREAM_TIMEOUT_MS = 25_000
/** 上游过载（502 / 超时 / 5xx）时的重试次数与退避：实验版视觉模型高峰期必挂，重试能救回大半 */
const UPSTREAM_ATTEMPTS = 3
const UPSTREAM_BACKOFF_MS = [0, 800, 1_600]
/** 入站图片上限（base64 长度粗略对应 6MB 原图）：超限直接拒，别浪费上游配额 */
const MAX_IMAGE_CHARS = 8_000_000

/** 系统提示词：让模型输出「食材 + 克重」的结构化 JSON（不是菜名） */
const SYSTEM_PROMPT = [
  '你是食物碳排放记录应用的识别助手。看用户发的餐食照片，列出图中所有食材。',
  '只输出 JSON，格式：{"items":[{"name":"米饭","grams":150}]}',
  '要求：',
  '1. 最多列 10 种，按出现量从大到小；name 用常见食材名（米饭、猪肉、鸡蛋、西兰花），不要用菜名；',
  '2. grams 是该食材的预估可食部克重，取 5 到 2000 之间的整数；',
  '3. 看不出来或不确定的食材不要列，不要凑数；',
  '4. 不要 confidence 字段，除 JSON 外不要输出任何文字、解释或 markdown 代码块。',
].join('\n')

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

/** 克重收敛到合理区间 */
function clampGrams(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return undefined
  return Math.min(2000, Math.max(5, Math.round(number)))
}

/**
 * 从模型输出里解析 items。模型偶尔会包 markdown 围栏或带前后缀，
 * 这里做容错：剥围栏 → 截取第一个 { 到最后一个 } → JSON.parse。
 */
export function parseItems(text) {
  let raw = String(text ?? '').trim()
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) raw = fenced[1].trim()

  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end <= start) return []

  let parsed
  try {
    parsed = JSON.parse(raw.slice(start, end + 1))
  } catch {
    return []
  }

  const items = Array.isArray(parsed?.items) ? parsed.items : []
  return items
    .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 0)
    .slice(0, 12)
    .map((item) => {
      const entry = {
        name: item.name.trim().slice(0, 20),
        grams: clampGrams(item.grams),
      }
      const confidence = Number(item.confidence)
      if (Number.isFinite(confidence)) entry.confidence = confidence
      return entry
    })
    .filter((item) => item.grams !== undefined)
}

/** 调 DeepSeek 多模态接口，返回 App 契约结构 */
export async function recognizeMeal(body) {
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) throw new HttpError(500, '代理未配置 DEEPSEEK_API_KEY（服务端环境变量）')

  const image = typeof body?.image === 'string' ? body.image : ''
  if (!image) throw new HttpError(400, '请求缺少 image 字段（base64 图片，不含 data: 前缀）')
  if (image.length > MAX_IMAGE_CHARS) {
    throw new HttpError(413, '图片过大，请压缩后重试')
  }
  const mime = typeof body?.mime === 'string' && body.mime.startsWith('image/') ? body.mime : 'image/jpeg'
  const model = process.env.DEEPSEEK_MODEL || DEFAULT_MODEL

  let lastError
  for (let attempt = 0; attempt < UPSTREAM_ATTEMPTS; attempt += 1) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, UPSTREAM_BACKOFF_MS[attempt] ?? 1_000))
    }
    try {
      return await callUpstream({ apiKey, model, image, mime })
    } catch (error) {
      // 4xx（图片 / 参数问题）重试无意义，直接抛给调用方
      if (error instanceof HttpError && error.status >= 400 && error.status < 500) throw error
      lastError = error
    }
  }
  throw lastError instanceof HttpError
    ? lastError
    : new HttpError(502, '识别服务暂时不可用，请稍后重试')
}

/** 单次上游调用 */
async function callUpstream({ apiKey, model, image, mime }) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)
  let response
  try {
    response = await fetch(DEEPSEEK_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [{ type: 'image_url', image_url: { url: `data:${mime};base64,${image}` } }],
          },
        ],
        temperature: 0.1,
        max_tokens: 512,
        response_format: { type: 'json_object' },
      }),
    })
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new HttpError(504, 'DeepSeek 响应超时，请重试')
    }
    throw new HttpError(502, `无法连接 DeepSeek：${error?.message ?? error}`)
  } finally {
    clearTimeout(timer)
  }

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const reason = payload?.error?.message ?? `HTTP ${response.status}`
    throw new HttpError(502, `DeepSeek 返回错误：${reason}`)
  }

  const content = payload?.choices?.[0]?.message?.content
  const items = parseItems(content)
  if (items.length === 0) {
    throw new HttpError(502, '识别结果为空或无法解析，请重试或换一张更清晰的照片')
  }
  return { items }
}

/** 给各入口共用的 CORS 头（浏览器直接测代理时用；App 走壳代发不经过 CORS） */
export function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  }
}
