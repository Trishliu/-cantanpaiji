/**
 * 图片压缩：拍照 / 选图后统一转成 JPEG Blob（全图 + 缩略图两张）
 *
 * 目的：原图动辄数 MB，直接存 IndexedDB 很快会撑爆本地配额；压到长边 1024 / 质量 0.72
 * 后单条约 100–200KB，缩略图（长边 256）用于日历贴图与列表，视觉无损。
 * 压缩失败（极端情况下内核不配合）时兜底返回原图，功能不阻断。
 */

const FULL_MAX_EDGE = 1024
const FULL_QUALITY = 0.72
const THUMB_MAX_EDGE = 256
const THUMB_QUALITY = 0.75

async function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    // 图片已解码进内存，object URL 可以立即释放
    URL.revokeObjectURL(url)
  }
}

async function drawToJpeg(blob: Blob, maxEdge: number, quality: number): Promise<Blob> {
  const image = await loadImage(blob)
  const width = image.naturalWidth || image.width
  const height = image.naturalHeight || image.height
  if (!width || !height) throw new Error('图片尺寸无效')

  const scale = Math.min(1, maxEdge / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('画布不可用')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)

  const compressed = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((result) => resolve(result), 'image/jpeg', quality),
  )
  if (!compressed) throw new Error('图片压缩失败')
  return compressed
}

async function compressSafe(blob: Blob, maxEdge: number, quality: number): Promise<Blob> {
  try {
    return await drawToJpeg(blob, maxEdge, quality)
  } catch {
    // 压缩失败不阻断流程：用原图继续（体积自负，保存时仍可成功）
    return blob
  }
}

/** 存档全图（长边 1024） */
export function compressPhoto(blob: Blob): Promise<Blob> {
  return compressSafe(blob, FULL_MAX_EDGE, FULL_QUALITY)
}

/** 列表 / 日历缩略图（长边 256） */
export function compressThumb(blob: Blob): Promise<Blob> {
  return compressSafe(blob, THUMB_MAX_EDGE, THUMB_QUALITY)
}

/**
 * Blob → 可预览的 object URL。页面组件用 useObjectUrl(blob) 管理生命周期，
 * 这里只做创建，避免每个页面各写一份 revoke 逻辑。
 */
export function createObjectUrl(blob: Blob | undefined): string | undefined {
  return blob ? URL.createObjectURL(blob) : undefined
}
