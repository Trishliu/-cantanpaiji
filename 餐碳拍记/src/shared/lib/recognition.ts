/**
 * AI 识图接入点（可插拔）
 *
 * 设计：识别服务地址走**构建期配置** `VITE_FOOD_RECOGNITION_URL`（完整 https 端点，
 * 在工程 .env.local 里加一行即可，密钥由该服务端自己持有，不进 App）。
 *  - 未配置：`RECOGNITION_ENABLED = false`，分析页走「食材库手动确认」流程；
 *  - 已配置：分析页拍照后自动识别，返回候选食材（名称 + 预估克重），用户确认 / 修正后入库。
 *
 * 请求契约（由接入方按此实现服务端）：
 *   POST {VITE_FOOD_RECOGNITION_URL}
 *   header: Content-Type: application/json
 *   body:   { "image": "<base64，不含 data: 前缀>", "mime": "image/jpeg" }
 *   响应:   { "items": [ { "name": "米饭", "grams": 180, "confidence": 0.91 } ] }
 *
 * 请求经壳代发（capsule.invoke('request')，无 CORS、仅 https），App 不直连。
 *
 * 稳定性：上游视觉模型（实验版）会间歇性过载（502 "Service is too busy"）或挂起不响应。
 * 这里做**快速失败 + 有限重试**：单次 12s 超时（早于壳与代理的 25s），最多 3 次尝试、
 * 递增退避；4xx（图片本身的问题）不重试，直接抛错。
 */

import { invokeNative } from '@/shared/bridge'
import { matchFoodItem } from '@/shared/data/food-factors'

const ENDPOINT = import.meta.env.VITE_FOOD_RECOGNITION_URL

/** 是否已接入识别服务（未接入时产品走手动流程，这是正常状态、不是错误） */
export const RECOGNITION_ENABLED =
  typeof ENDPOINT === 'string' && /^https:\/\//.test(ENDPOINT)

/** 单次尝试的超时：早于壳的桥超时与代理自身上限，快速失败把预算留给重试 */
const PER_ATTEMPT_TIMEOUT_MS = 12_000
/** 总尝试次数（首次 + 重试） */
const ATTEMPTS = 3
/** 重试前的退避（ms），与尝试序号对应：第 2 次前等 1.2s，第 3 次前等 2.5s */
const RETRY_BACKOFF_MS = [0, 1_200, 2_500]

/** 给 Promise 加超时；被放弃的原请求的 rejection 由调用方 catch 兜住，避免 unhandled rejection */
async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: number | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('识别超时')), ms)
      }),
    ])
  } finally {
    if (timer !== undefined) window.clearTimeout(timer)
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

/** 4xx 是请求本身的问题（图片格式 / 大小），重试无意义，直接失败 */
class ClientError extends Error {}

export interface RecognizedCandidate {
  key: string
  /** 识别服务返回的原始名称 */
  rawName: string
  /** 匹配到本地因子库时才有值 */
  foodId?: string
  matchedName?: string
  /** 预估克重（g） */
  grams: number
  /** 匹配到因子时才有值（kg CO₂e/kg） */
  factor?: number
  confidence?: number
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const base64 = result.includes(',') ? result.slice(result.indexOf(',') + 1) : result
      resolve(base64)
    }
    reader.onerror = () => reject(reader.error ?? new Error('图片读取失败'))
    reader.readAsDataURL(blob)
  })
}

/**
 * 调用识别服务并匹配本地因子库。失败时抛错（调用方提示并回退手动流程）。
 * `onRetry` 在每次重试前回调（重试序号从 1 开始），页面据此提示「正在重试」。
 */
export async function recognizeMealPhoto(
  photo: Blob,
  onRetry?: (retryIndex: number) => void,
): Promise<RecognizedCandidate[]> {
  if (!RECOGNITION_ENABLED) return []

  const image = await blobToBase64(photo)
  let lastError: unknown

  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    if (attempt > 0) {
      onRetry?.(attempt)
      await sleep(RETRY_BACKOFF_MS[attempt] ?? 1_500)
    }
    try {
      return await attemptOnce(image, photo.type || 'image/jpeg')
    } catch (error) {
      if (error instanceof ClientError) throw error
      lastError = error
      // 超时 / 5xx / 网络错误都可能是上游过载：继续重试，把最后一次的错误带给调用方
    }
  }
  throw lastError instanceof Error ? lastError : new Error('识别失败，请重试')
}

/** 单次尝试：壳代发请求（race 超时先到时会放弃它——catch 兜住后续 rejection，避免 unhandled） */
async function attemptOnce(image: string, mime: string): Promise<RecognizedCandidate[]> {
  const request = invokeNative('request', {
    url: ENDPOINT as string,
    method: 'POST',
    header: { 'Content-Type': 'application/json' },
    data: JSON.stringify({ image, mime }),
    timeout: 25_000,
  })
  request.catch(() => undefined)
  const response = await withTimeout(request, PER_ATTEMPT_TIMEOUT_MS)

  if (response.statusCode >= 400 && response.statusCode < 500) {
    // 图片本身的问题（太大 / 格式不支持）：重试也没用
    throw new ClientError(`图片不符合识别要求（${response.statusCode}），请换一张`)
  }
  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw new Error(`识别服务返回 ${response.statusCode}`)
  }

  const payload = response.data as { items?: { name?: string; grams?: number; confidence?: number }[] }
  const items = Array.isArray(payload?.items) ? payload.items : []

  return items
    .filter((item) => typeof item?.name === 'string' && item.name.trim().length > 0)
    .map((item, index) => {
      const rawName = String(item.name).trim()
      const matched = matchFoodItem(rawName)
      const grams = typeof item.grams === 'number' && item.grams > 0 ? Math.round(item.grams) : matched?.defaultGrams ?? 100
      return {
        key: `ai_${index}_${rawName}`,
        rawName,
        foodId: matched?.id,
        matchedName: matched?.name,
        grams,
        factor: matched?.factor,
        confidence: typeof item.confidence === 'number' ? item.confidence : undefined,
      } satisfies RecognizedCandidate
    })
}
