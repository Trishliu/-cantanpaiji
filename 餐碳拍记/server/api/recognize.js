/**
 * Vercel Serverless Function 入口（部署到 Vercel 时由平台调用）
 *
 * 部署时 Vercel 会把本文件暴露为 https://<项目域名>/api/recognize，
 * 因此 App 里填的地址是 https://<项目域名>/api/recognize。
 */

import { corsHeaders, HttpError, recognizeMeal } from '../core.mjs'

export default async function handler(request, response) {
  const headers = corsHeaders()

  if (request.method === 'OPTIONS') {
    response.writeHead(204, headers)
    response.end()
    return
  }

  if (request.method !== 'POST') {
    response.writeHead(405, headers)
    response.end(JSON.stringify({ error: '请使用 POST' }))
    return
  }

  try {
    // Vercel 已解析好 JSON body；自托管场景兜底再读一次
    const body = request.body ?? JSON.parse(request.rawBody ?? '{}')
    const result = await recognizeMeal(body)
    response.writeHead(200, { 'Content-Type': 'application/json', ...headers })
    response.end(JSON.stringify(result))
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500
    const message = error instanceof HttpError ? error.message : '代理内部错误'
    console.error(`[recognize] ${status} ${message}`)
    response.writeHead(status, { 'Content-Type': 'application/json', ...headers })
    response.end(JSON.stringify({ error: message }))
  }
}
