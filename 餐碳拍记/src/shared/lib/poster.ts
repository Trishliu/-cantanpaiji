/**
 * 分享海报生成：把一餐（照片 + 食材 + 碳排放数值）画成一张简洁可爱的竖版海报。
 *
 * 设计口径（与 App 一致的米黄 + 森林绿）：
 *  - 米白相纸底、圆角卡片、细描边，不用重阴影；
 *  - 餐食图做轻度美化（暖色提亮 + 相纸内边距），画布统一 750 宽；
 *  - 信息层级：品牌 → 美化大图 → 数值大字 → 食材明细 → slogan；
 *  - 颜色不走字面值：生成时从 tokens.css 的 --poster-* 变量读取（离屏画布拿不到 CSS 类），
 *    改配色仍然只改 tokens.css 一处。
 */

import { formatCo2, formatDayCN, formatGrams, itemCo2, mealCo2, weekdayCN } from './carbon'
import { mealTypeName, type Meal } from './meal-db'

const WIDTH = 750
const HEIGHT = 1180
const PADDING = 44
const RADIUS = 24
const FONT_STACK = '-apple-system, "PingFang SC", "Noto Sans CJK SC", "HarmonyOS Sans SC", sans-serif'

/** 海报色板：运行时从 tokens.css 的 --poster-* 读取（RGB 通道 → rgb() 字符串） */
interface PosterPalette {
  background: string
  paper: string
  paperEdge: string
  green: string
  greenSoft: string
  ink: string
  inkMuted: string
  line: string
}

function readPalette(): PosterPalette {
  const styles = getComputedStyle(document.documentElement)
  const read = (name: string): string => {
    const value = styles.getPropertyValue(name).trim()
    const channels = value.split(/\s+/).map(Number)
    if (channels.length < 3 || channels.some((channel) => !Number.isFinite(channel))) {
      throw new Error(`海报色板读取失败：${name}`)
    }
    return `rgb(${channels[0]}, ${channels[1]}, ${channels[2]})`
  }
  return {
    background: read('--poster-background'),
    paper: read('--poster-paper'),
    paperEdge: read('--poster-paper-edge'),
    green: read('--poster-green'),
    greenSoft: read('--poster-green-soft'),
    ink: read('--poster-ink'),
    inkMuted: read('--poster-ink-muted'),
    line: read('--poster-line'),
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片加载失败'))
    }
    image.src = url
  })
}

/** 小叶子装饰 */
function drawLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, -size)
  ctx.bezierCurveTo(size * 0.9, -size * 0.6, size * 0.9, size * 0.6, 0, size)
  ctx.bezierCurveTo(-size * 0.9, size * 0.6, -size * 0.9, -size * 0.6, 0, -size)
  ctx.fill()
  ctx.restore()
}

/** 品牌标：绿叶圆 + 应用名 */
function drawBrand(ctx: CanvasRenderingContext2D, x: number, y: number, palette: PosterPalette): void {
  ctx.fillStyle = palette.green
  ctx.beginPath()
  ctx.arc(x + 22, y + 22, 22, 0, Math.PI * 2)
  ctx.fill()
  drawLeaf(ctx, x + 22, y + 22, 12, palette.paper)
  ctx.fillStyle = palette.ink
  ctx.font = `600 32px ${FONT_STACK}`
  ctx.textBaseline = 'middle'
  ctx.fillText('餐碳拍记', x + 54, y + 23)
}

export interface PosterResult {
  dataUrl: string
  width: number
  height: number
}

/** 生成海报，返回 PNG dataURL */
export async function generateMealPoster(meal: Meal): Promise<PosterResult> {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('画布不可用')
  const palette = readPalette()

  ctx.fillStyle = palette.background
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  let y = PADDING

  /* 品牌区：左品牌标 + 右日期餐别 */
  drawBrand(ctx, PADDING, y, palette)
  ctx.fillStyle = palette.inkMuted
  ctx.font = `24px ${FONT_STACK}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'right'
  ctx.fillText(
    `${formatDayCN(meal.date)} ${weekdayCN(meal.date)} · ${mealTypeName(meal.mealType)}`,
    WIDTH - PADDING,
    y + 23,
  )
  ctx.textAlign = 'left'
  y += 76

  /* 餐食大图：相纸卡（白底 + 圆角 + 细描边 + 内边距），图轻度暖色美化 */
  const photoHeight = 560
  ctx.save()
  roundRect(ctx, PADDING, y, WIDTH - PADDING * 2, photoHeight, RADIUS)
  ctx.fillStyle = palette.paper
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = palette.paperEdge
  ctx.stroke()
  ctx.clip()

  const inner = 18
  const boxX = PADDING + inner
  const boxY = y + inner
  const boxW = WIDTH - PADDING * 2 - inner * 2
  const boxH = photoHeight - inner * 2
  try {
    const image = await loadImage(meal.photo)
    const scale = Math.max(boxW / image.width, boxH / image.height)
    const drawW = image.width * scale
    const drawH = image.height * scale
    ctx.save()
    roundRect(ctx, boxX, boxY, boxW, boxH, 16)
    ctx.clip()
    try {
      // 美化：暖色提亮 + 轻饱和；老内核不支持 filter 时静默跳过
      ctx.filter = 'brightness(1.06) saturate(1.12) contrast(1.02)'
    } catch {
      // 忽略：不影响出图
    }
    ctx.drawImage(image, boxX + (boxW - drawW) / 2, boxY + (boxH - drawH) / 2, drawW, drawH)
    ctx.filter = 'none'
    ctx.restore()
  } catch {
    // 照片缺失：淡绿占位 + 叶子，海报仍可生成
    ctx.fillStyle = palette.greenSoft
    ctx.fillRect(boxX, boxY, boxW, boxH)
    drawLeaf(ctx, boxX + boxW / 2, boxY + boxH / 2, 60, palette.green)
  }
  ctx.restore()
  y += photoHeight + 30

  /* 数值区：大数字 + 单位 + 口径说明 */
  const total = mealCo2(meal)
  ctx.fillStyle = palette.ink
  ctx.font = `600 26px ${FONT_STACK}`
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('这一餐的全生命周期碳排放', PADDING, y + 26)
  ctx.fillStyle = palette.green
  ctx.font = `700 84px ${FONT_STACK}`
  ctx.fillText(formatCo2(total), PADDING, y + 116)
  const numberWidth = ctx.measureText(formatCo2(total)).width
  ctx.fillStyle = palette.inkMuted
  ctx.font = `28px ${FONT_STACK}`
  ctx.fillText('kg CO₂e', PADDING + numberWidth + 12, y + 112)
  y += 156

  /* 食材明细：相纸卡 + 行分隔线 */
  const listTop = y
  const rowHeight = 52
  const shown = Math.min(meal.items.length, 8)
  const listHeight = 44 + shown * rowHeight + 16
  ctx.save()
  roundRect(ctx, PADDING, listTop, WIDTH - PADDING * 2, listHeight, RADIUS)
  ctx.fillStyle = palette.paper
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = palette.paperEdge
  ctx.stroke()
  ctx.clip()

  ctx.fillStyle = palette.inkMuted
  ctx.font = `22px ${FONT_STACK}`
  ctx.fillText('食材明细', PADDING + 24, listTop + 34)

  meal.items.slice(0, shown).forEach((item, index) => {
    const rowY = listTop + 62 + index * rowHeight
    ctx.fillStyle = palette.ink
    ctx.font = `24px ${FONT_STACK}`
    const name = item.name.length > 12 ? `${item.name.slice(0, 12)}…` : item.name
    ctx.fillText(name, PADDING + 24, rowY + 22)
    ctx.fillStyle = palette.inkMuted
    ctx.font = `22px ${FONT_STACK}`
    ctx.fillText(formatGrams(item.grams), PADDING + 336, rowY + 22)
    ctx.fillStyle = item.factor > 0 ? palette.green : palette.inkMuted
    ctx.font = `500 24px ${FONT_STACK}`
    ctx.textAlign = 'right'
    ctx.fillText(item.factor > 0 ? formatCo2(itemCo2(item)) : '未收录', WIDTH - PADDING - 24, rowY + 22)
    ctx.textAlign = 'left'
    if (index < shown - 1) {
      ctx.fillStyle = palette.line
      ctx.fillRect(PADDING + 24, rowY + rowHeight - 6, WIDTH - PADDING * 2 - 48, 1)
    }
  })
  ctx.restore()
  y = listTop + listHeight + 34

  /* 底部 slogan + 叶子装饰 */
  drawLeaf(ctx, WIDTH - PADDING - 12, y + 24, 16, palette.green)
  ctx.fillStyle = palette.inkMuted
  ctx.font = `22px ${FONT_STACK}`
  ctx.fillText('从每天的餐食记录中，实现自我关怀，走向可持续未来', PADDING, y + 30)

  return { dataUrl: canvas.toDataURL('image/png'), width: WIDTH, height: HEIGHT }
}
