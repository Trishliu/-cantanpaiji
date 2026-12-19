/**
 * 独立服务器入口：node index.mjs（或 npm start，在 server/ 目录下）
 *
 * 路由：
 *   GET  /healthz    健康检查（不调 DeepSeek，用于确认服务活着）
 *   POST /recognize  识别入口，body: { "image": "<base64>", "mime": "image/jpeg" }
 *
 * 自带：CORS、JSON body 读取、每 IP 简单限流（每分钟 20 次）、统一错误返回。
 */

import { createServer } from 'node:http'

import { corsHeaders, HttpError, recognizeMeal } from './core.mjs'

const PORT = Number(process.env.PORT) || 8080
const RATE_LIMIT = Number(process.env.RATE_LIMIT) || 20
const RATE_WINDOW_MS = 60_000
const MAX_BODY_BYTES = 12 * 1024 * 1024 // 图片 base64 后约 1.33 倍，12MB 对应约 9MB 原图

/** 每 IP 一个滑动窗口计数桶 */
const buckets = new Map()

function rateLimited(ip) {
  const now = Date.now()
  let bucket = buckets.get(ip)
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + RATE_WINDOW_MS }
    buckets.set(ip, bucket)
  }
  bucket.count += 1
  return bucket.count > RATE_LIMIT
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, '请求体过大'))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => {
      if (chunks.length === 0) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new HttpError(400, '请求体不是合法 JSON'))
      }
    })
    request.on('error', () => reject(new HttpError(400, '请求读取失败')))
  })
}

function send(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders() })
  response.end(JSON.stringify(payload))
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`)

  if (request.method === 'OPTIONS') {
    response.writeHead(204, corsHeaders())
    response.end()
    return
  }

  if (request.method === 'GET' && url.pathname === '/healthz') {
    send(response, 200, { ok: true, key: Boolean(process.env.DEEPSEEK_API_KEY) })
    return
  }

  if (request.method === 'POST' && url.pathname === '/recognize') {
    const ip = request.socket.remoteAddress ?? 'unknown'
    if (rateLimited(ip)) {
      send(response, 429, { error: '请求太频繁，请稍后再试' })
      return
    }
    try {
      const body = await readJsonBody(request)
      const result = await recognizeMeal(body)
      send(response, 200, result)
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
      const message = error instanceof HttpError ? error.message : '代理内部错误'
      // 只打状态与信息，不打图片内容
      console.error(`[recognize] ${status} ${message}`)
      send(response, status, { error: message })
    }
    return
  }

  send(response, 404, { error: 'Not Found' })
})

server.listen(PORT, () => {
  console.log(`识别代理已启动: http://0.0.0.0:${PORT}`)
  console.log(`健康检查: GET  http://0.0.0.0:${PORT}/healthz`)
  console.log(`识别入口: POST http://0.0.0.0:${PORT}/recognize`)
  if (!process.env.DEEPSEEK_API_KEY) {
    console.warn('⚠ 未设置 DEEPSEEK_API_KEY，/recognize 会返回 500。请配置环境变量后重启。')
  }
})
