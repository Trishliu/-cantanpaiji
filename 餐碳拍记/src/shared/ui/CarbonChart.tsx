/**
 * 统计图表（自绘，无图表库依赖）
 *
 * 口径（dataviz）：单系列不设图例（标题即系列名）；柱体 thin、端帽 4px 圆角、
 * 相邻柱之间留 2px 表面间隙；坐标轴与网格线 recessive（muted 色）；数值只做
 * **选择性直接标注**（选中柱 / 最高柱），其余靠点选 tooltip；颜色不编码排名，
 * 全部用主色绿；文字一律用语义文字色，不穿系列色。
 */

import { useState } from 'react'

import { cn } from '@/shared/lib/cn'
import { formatCo2, formatDayCN, weekdayCN, type RangeStats } from '@/shared/lib/carbon'

/** 数值轴上限：向上取到 0.5 的倍数，至少 0.5，让网格线刻度好看 */
function niceMax(max: number): number {
  if (max <= 0) return 0.5
  return Math.max(0.5, Math.ceil(max * 2) / 2)
}

/** 每日碳排放柱状图：点击柱子看当天数值（移动端无 hover） */
export function DailyCarbonChart({ stats }: { stats: RangeStats }) {
  const [selected, setSelected] = useState<string>()
  const max = niceMax(Math.max(...stats.days.map((day) => day.total), 0))
  const dense = stats.days.length > 10
  const topDate = stats.days.reduce(
    (best, day) => (day.total > (best?.total ?? -1) ? day : best),
    stats.days[0],
  )

  return (
    <div>
      {/* 图表标题 + 选择性直接标注（最高日） */}
      <div className="flex items-baseline justify-between px-4">
        <h3 className="text-body font-medium">每日碳排放</h3>
        {topDate && topDate.total > 0 && (
          <p className="text-caption text-muted-foreground">
            最高 {formatDayCN(topDate.date)} · {formatCo2(topDate.total)} kg
          </p>
        )}
      </div>

      <div className="relative mt-3 px-4">
        {/* 网格线（recessive）：100% 与 50% 两档 */}
        <div className="pointer-events-none absolute inset-x-4 top-0 bottom-5">
          <div className="relative h-full">
            <div className="absolute inset-x-0 top-0 border-t border-dashed border-border" />
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
          </div>
        </div>

        {/* 柱体：flex 等分，柱间 2px 表面间隙 */}
        <div className="relative flex h-36 items-end gap-0.5">
          {stats.days.map((day) => {
            const heightPercent = max > 0 ? (day.total / max) * 100 : 0
            const isSelected = selected === day.date
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelected(isSelected ? undefined : day.date)}
                aria-label={`${formatDayCN(day.date)} ${weekdayCN(day.date)}，${formatCo2(day.total)} 千克二氧化碳当量`}
                className="group relative flex h-full flex-1 items-end"
              >
                {/* 选中态 tooltip */}
                {isSelected && (
                  <div
                    className={cn(
                      'absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap',
                      'rounded-md bg-toast px-2 py-1 text-caption text-toast-foreground shadow-md',
                    )}
                  >
                    {formatDayCN(day.date)} · {formatCo2(day.total)} kg
                    {!day.hasMeal ? '（无记录）' : ''}
                  </div>
                )}
                {day.hasMeal ? (
                  <span
                    className={cn(
                      'w-full rounded-t-sm transition-[height] duration-base',
                      isSelected ? 'bg-primary' : 'bg-primary/70 group-active:bg-primary',
                    )}
                    style={{ height: `${Math.max(heightPercent, 2)}%` }}
                  />
                ) : (
                  <span className="w-full rounded-t-sm bg-muted" style={{ height: '2px' }} />
                )}
              </button>
            )
          })}
        </div>

        {/* 基线 */}
        <div className="h-5 border-t border-border">
          <div className="flex gap-0.5 pt-1">
            {stats.days.map((day, index) => {
              // 密集模式（30 天）每 5 天一个标签，稀疏模式全部标注
              const showLabel = !dense || index % 5 === 0 || index === stats.days.length - 1
              return (
                <span
                  key={day.date}
                  className="flex-1 text-center text-caption text-muted-foreground"
                  style={{ opacity: showLabel ? 1 : 0 }}
                >
                  {Number(day.date.slice(8))}
                </span>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export interface FoodBar {
  foodId: string
  name: string
  co2: number
  grams: number
}

/** Top 食材排放构成：横向条形，长度编码大小，名称与数值直接标注（自带"数据表"可读性） */
export function TopFoodBars({ foods, total }: { foods: FoodBar[]; total: number }) {
  if (foods.length === 0) {
    return <p className="px-4 py-3 text-caption text-muted-foreground">这段时间还没有食材记录</p>
  }
  const max = Math.max(...foods.map((food) => food.co2), 0.001)

  return (
    <ul className="space-y-3 px-4">
      {foods.map((food) => (
        <li key={food.foodId} className="grid grid-cols-[72px_1fr_64px] items-center gap-2">
          <span className="truncate text-body" title={food.name}>
            {food.name}
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-muted">
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${Math.max((food.co2 / max) * 100, 3)}%` }}
            />
          </span>
          <span className="text-right text-caption tabular-nums text-muted-foreground">
            {formatCo2(food.co2)}
            <span className="pl-0.5">kg</span>
          </span>
        </li>
      ))}
      <li className="text-caption text-muted-foreground">
        占这段时间总排放的 {total > 0 ? Math.round((foods.reduce((sum, f) => sum + f.co2, 0) / total) * 100) : 0}%
      </li>
    </ul>
  )
}
