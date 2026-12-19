/**
 * 平台原子能力桥（连接器「通用原子能力」ic_atomic_472）。
 *
 * APK WebView 内经壳提供的 `window.mcp.callTool` 调用设备侧原子能力——
 * 它与 `src/shared/bridge`（capsule.invoke）是**两条独立的桥**，接口索引不通用。
 * 浏览器预览没有壳、拿不到 `window.mcp`，这些函数会抛错，由调用方提示；
 * 真实能力一律在真机验证。
 */

/** 原子能力的统一返回形状（字段随能力而变，取值容错解析） */
export interface AtomicToolResult {
  isError?: boolean
  errorMsg?: string | null
  content?: unknown
  structuredContent?: Record<string, unknown> | null
}

interface McpBridge {
  connect?: () => Promise<unknown>
  callTool: (name: string, args: Record<string, unknown>) => Promise<AtomicToolResult>
}

declare global {
  interface Window {
    /** 壳在 App UI 注入的 MCP 原子能力桥；浏览器预览里没有它 */
    mcp?: McpBridge
  }
}

/** QQ 音乐在系统里的显示名与包名（按名打开优先，包名兜底） */
export const QQ_MUSIC_APP_NAME = 'QQ音乐'
export const QQ_MUSIC_PACKAGE = 'com.tencent.qqmusic'

/** 当前环境是否具备原子能力（真机 APK 内为 true） */
export function atomicAbilitiesAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.mcp?.callTool === 'function'
}

/**
 * 调一项原子能力：先连设备服务，再 callTool。
 * 失败统一折成用户可读的一句话——服务端 errorMsg / 异常原文不透传到界面（脱敏口径）。
 */
async function callAtomicAbility(
  name: string,
  args: Record<string, unknown> = {},
): Promise<AtomicToolResult> {
  if (!atomicAbilitiesAvailable()) {
    throw new Error('当前环境不支持该操作，请在 App 内使用')
  }
  try {
    await window.mcp!.connect?.()
    const result = await window.mcp!.callTool(name, args)
    if (result?.isError) throw new Error('操作未完成，请重试')
    return result
  } catch (error) {
    if (import.meta.env.DEV) console.warn(`[atomic] ${name} 调用失败`, error)
    throw error instanceof Error ? error : new Error('操作未完成，请重试')
  }
}

/** 深遍历返回，收集所有字符串值（判断安装状态的文本兜底用） */
function collectText(node: unknown, into: string[] = []): string[] {
  if (typeof node === 'string') {
    into.push(node)
  } else if (Array.isArray(node)) {
    for (const item of node) collectText(item, into)
  } else if (node && typeof node === 'object') {
    for (const value of Object.values(node as Record<string, unknown>)) collectText(value, into)
  }
  return into
}

/** 深遍历返回，找指定键的布尔值 */
function findBoolean(node: unknown, keys: string[]): boolean | undefined {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findBoolean(item, keys)
      if (found !== undefined) return found
    }
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (keys.includes(key) && typeof value === 'boolean') return value
      const found = findBoolean(value, keys)
      if (found !== undefined) return found
    }
  }
  return undefined
}

/**
 * 检测应用是否已安装。
 * 返回形状没有契约：优先找布尔字段（installed / isInstalled…），
 * 否则按 content 文本判断（「已安装」/「未安装」），都判不出时按未安装处理。
 */
export async function checkAppInstalled(appName: string): Promise<boolean> {
  const result = await callAtomicAbility('check_app_installed_by_name', { appName })
  const flag = findBoolean(result, ['installed', 'isInstalled', 'exist', 'isExist'])
  if (flag !== undefined) return flag
  const text = collectText(result).join(' ')
  if (/未安装|没有安装|未找到|不存在|not\s*installed/i.test(text)) return false
  return /已安装|安装/.test(text)
}

/** 按显示名打开应用（如「QQ音乐」） */
export async function openAppByName(appName: string): Promise<void> {
  await callAtomicAbility('open_app_by_name', { appName })
}

/** 按包名打开应用（如 com.tencent.qqmusic），可按名打开失败时兜底 */
export async function openAppByPackage(packageName: string): Promise<void> {
  await callAtomicAbility('open_app_by_package', { packageName })
}

/** 用浏览器打开网页（仅 http/https） */
export async function openUrlInBrowser(url: string): Promise<void> {
  await callAtomicAbility('open_url_with_browser', { url })
}

/** 打开 QQ 音乐的结果：opened = 已打开；not-installed = 未安装；unsupported = 当前环境无原子能力（预览） */
export type OpenQQMusicResult = 'opened' | 'not-installed' | 'unsupported'

/**
 * 打开 QQ 音乐：检测安装 → 按名打开（失败用包名兜底）。
 * **只能把用户带到 QQ 音乐里，不能指定播放某首歌**——那需要 URL Scheme 深链（壳不放行、无公开文档）
 * 或腾讯音乐开放平台合作（需企业资质）。
 */
export async function openQQMusic(): Promise<OpenQQMusicResult> {
  if (!atomicAbilitiesAvailable()) return 'unsupported'
  const installed = await checkAppInstalled(QQ_MUSIC_APP_NAME)
  if (!installed) return 'not-installed'
  try {
    await openAppByName(QQ_MUSIC_APP_NAME)
  } catch {
    await openAppByPackage(QQ_MUSIC_PACKAGE)
  }
  return 'opened'
}
