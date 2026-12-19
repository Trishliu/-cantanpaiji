/**
 * 碳排放计算与日期工具（纯函数，不依赖 React / IndexedDB）
 *
 * 计算口径：每种食材排放 = 克重(g) ÷ 1000 × 全生命周期因子(kg CO₂e/kg)；
 * 一餐合计 = 各食材之和；一日合计 = 各餐之和。因子见 src/shared/data/food-factors.ts。
 */

import type { Meal, MealItem } from './meal-db'

/* ------------------------------- 日期 ------------------------------- */

/** 本地时区的 YYYY-MM-DD（不能用 toISOString，它会按 UTC 漂移一天） */
export function toDateISO(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function todayISO(): string {
  return toDateISO(new Date())
}

export function parseDateISO(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, (month ?? 1) - 1, day ?? 1)
}

const WEEKDAY_CN = ['日', '一', '二', '三', '四', '五', '六'] as const

export function weekdayCN(iso: string): string {
  return `周${WEEKDAY_CN[parseDateISO(iso).getDay()]}`
}

/** "10月28日" */
export function formatDayCN(iso: string): string {
  const date = parseDateISO(iso)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

/** "2026年10月" */
export function formatMonthCN(year: number, month: number): string {
  return `${year}年${month + 1}月`
}

/** 月历矩阵（周日起始，前后月补位），返回 6×7 的日期串 */
export function monthMatrix(year: number, month: number): string[][] {
  const first = new Date(year, month, 1)
  const startOffset = first.getDay()
  const start = new Date(year, month, 1 - startOffset)
  const weeks: string[][] = []
  for (let week = 0; week < 6; week += 1) {
    const days: string[] = []
    for (let day = 0; day < 7; day += 1) {
      const current = new Date(start)
      current.setDate(start.getDate() + week * 7 + day)
      days.push(toDateISO(current))
    }
    weeks.push(days)
  }
  return weeks
}

/** 最近 n 天（含今天）的日期串，升序 */
export function recentDays(n: number, from: Date = new Date()): string[] {
  const days: string[] = []
  for (let i = n - 1; i >= 0; i -= 1) {
    const date = new Date(from)
    date.setDate(from.getDate() - i)
    days.push(toDateISO(date))
  }
  return days
}

/* ------------------------------- 排放计算 ------------------------------- */

/** 单种食材排放（kg CO₂e） */
export function itemCo2(item: MealItem): number {
  return (item.grams / 1000) * item.factor
}

/** 一餐合计（kg CO₂e） */
export function mealCo2(meal: Meal): number {
  return meal.items.reduce((sum, item) => sum + itemCo2(item), 0)
}

/** 克重显示：<1000g 用克，否则用千克 */
export function formatGrams(grams: number): string {
  if (grams >= 1000) return `${(grams / 1000).toFixed(1)} kg`
  return `${Math.round(grams)} g`
}

/** 排放显示：kg CO₂e，两位小数（0.00 也保留，让"零记录"可见） */
export function formatCo2(kg: number): string {
  return kg.toFixed(2)
}

/**
 * 等价换算参考：燃油乘用车约 220 g CO₂/km（含油井到车轮的常见口径），
 * 仅作直觉参照，展示时注明口径。
 */
export function carKmEquivalent(kg: number): number {
  return kg / 0.22
}

/* ------------------------------- 汇总统计 ------------------------------- */

export interface DaySummary {
  date: string
  total: number
  count: number
}

/** 按日期汇总（同一天多餐合并） */
export function summarizeByDate(meals: Meal[]): Map<string, DaySummary> {
  const map = new Map<string, DaySummary>()
  for (const meal of meals) {
    const entry = map.get(meal.date) ?? { date: meal.date, total: 0, count: 0 }
    entry.total += mealCo2(meal)
    entry.count += 1
    map.set(meal.date, entry)
  }
  return map
}

export interface FoodTotal {
  foodId: string
  name: string
  co2: number
  grams: number
}

/** Top 食材构成（按排放降序；未收录食材 factor 为 0，不进构成统计） */
export function topFoods(meals: Meal[], limit = 5): FoodTotal[] {
  const map = new Map<string, FoodTotal>()
  for (const meal of meals) {
    for (const item of meal.items) {
      if (item.factor <= 0) continue
      const entry = map.get(item.foodId) ?? { foodId: item.foodId, name: item.name, co2: 0, grams: 0 }
      entry.co2 += itemCo2(item)
      entry.grams += item.grams
      map.set(item.foodId, entry)
    }
  }
  return [...map.values()].sort((a, b) => b.co2 - a.co2).slice(0, limit)
}

export interface RangeStats {
  days: { date: string; total: number; hasMeal: boolean }[]
  total: number
  average: number
  mealCount: number
  recordedDays: number
}

/** 区间统计：days 覆盖连续 n 天（无记录日 total = 0，hasMeal = false） */
export function rangeStats(meals: Meal[], n: number): RangeStats {
  const byDate = summarizeByDate(meals)
  const days = recentDays(n).map((date) => {
    const entry = byDate.get(date)
    return { date, total: entry?.total ?? 0, hasMeal: Boolean(entry) }
  })
  const total = days.reduce((sum, day) => sum + day.total, 0)
  const recordedDays = days.filter((day) => day.hasMeal).length
  return {
    days,
    total,
    // 日均按"有记录的天数"算，没记录的天不摊薄（否则周末断更会显得排放骤降）
    average: recordedDays > 0 ? total / recordedDays : 0,
    mealCount: meals.length,
    recordedDays,
  }
}
