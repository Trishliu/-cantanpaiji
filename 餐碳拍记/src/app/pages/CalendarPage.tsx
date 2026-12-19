import { Camera, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { usePageTitle } from '../layout/PageTitle'
import { useMeals } from '@/shared/hooks/useMeals'
import {
  formatCo2,
  formatMonthCN,
  mealCo2,
  monthMatrix,
  parseDateISO,
  summarizeByDate,
  todayISO,
  weekdayCN,
} from '@/shared/lib/carbon'
import { Button } from '@/shared/ui/Button'
import { MealThumb } from '@/shared/ui/MealThumb'
import { useToast } from '@/shared/ui/Toast'

const WEEK_HEADER = ['日', '一', '二', '三', '四', '五', '六'] as const

/** 按日期生成稳定的轻微倾斜（贴纸感，同一天每次渲染角度一致） */
function tiltFor(date: string): number {
  const hash = [...date].reduce((sum, char) => sum + char.charCodeAt(0), 0)
  return ((hash % 5) - 2) * 0.8
}

/**
 * 饮食日历：每月一格，有记录的日子贴上当天最新一张餐食照片与当日碳排放。
 */
export function CalendarPage() {
  usePageTitle('饮食日历')
  const navigate = useNavigate()
  const { toast } = useToast()
  const { meals, loading } = useMeals()

  const now = new Date()
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() })

  const { byDate, latestThumbs } = useMemo(() => {
    const thumbs = new Map<string, Blob>()
    // meals 按创建时间倒序，同一天先遇到的就是最新一张
    for (const meal of meals) {
      if (!thumbs.has(meal.date)) thumbs.set(meal.date, meal.thumb)
    }
    return { byDate: summarizeByDate(meals), latestThumbs: thumbs }
  }, [meals])

  const weeks = monthMatrix(cursor.year, cursor.month)
  const today = todayISO()
  const monthPrefix = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`
  const monthMeals = meals.filter((meal) => meal.date.startsWith(monthPrefix))
  const monthTotal = monthMeals.reduce((sum, meal) => sum + mealCo2(meal), 0)

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1)
      return { year: next.getFullYear(), month: next.getMonth() }
    })
  }

  return (
    <div className="page">
      {/* 月份切换 */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="上个月"
          onClick={() => shiftMonth(-1)}
          className="-ml-2 flex size-11 items-center justify-center rounded-md active:bg-accent"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <h2 className="text-title font-semibold">{formatMonthCN(cursor.year, cursor.month)}</h2>
        <div className="flex items-center">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const current = new Date()
              setCursor({ year: current.getFullYear(), month: current.getMonth() })
              if (cursor.year === current.getFullYear() && cursor.month === current.getMonth()) {
                toast({ title: '已经在本月啦' })
              }
            }}
          >
            今天
          </Button>
          <button
            type="button"
            aria-label="下个月"
            onClick={() => shiftMonth(1)}
            className="-mr-2 flex size-11 items-center justify-center rounded-md active:bg-accent"
          >
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>

      <p className="mt-1 text-caption text-muted-foreground">
        {monthMeals.length > 0
          ? `本月已记录 ${monthMeals.length} 餐 · 合计 ${formatCo2(monthTotal)} kg CO₂e`
          : '这个月还没有记录'}
      </p>

      {/* 周头 */}
      <div className="mt-3 grid grid-cols-7 gap-1">
        {WEEK_HEADER.map((day) => (
          <span key={day} className="text-center text-caption text-muted-foreground">
            {day}
          </span>
        ))}
      </div>

      {/* 日期格子 */}
      <div className="mt-1 grid grid-cols-7 gap-1">
        {weeks.flat().map((date) => {
          const inMonth = parseDateISO(date).getMonth() === cursor.month
          const summary = byDate.get(date)
          const isToday = date === today
          return (
            <button
              key={date}
              type="button"
              onClick={() => navigate(`/day/${date}`)}
              aria-label={`${date} ${weekdayCN(date)}${summary ? `，${formatCo2(summary.total)} 千克` : '，无记录'}`}
              className={`relative aspect-square overflow-hidden rounded-md transition-colors duration-fast active:bg-accent ${
                isToday ? 'ring-1 ring-primary' : ''
              } ${inMonth ? '' : 'opacity-40'}`}
            >
              {summary && latestThumbs.get(date) ? (
                <>
                  <MealThumb
                    blob={latestThumbs.get(date)}
                    alt=""
                    tilt={tiltFor(date)}
                    className="absolute inset-0"
                  />
                  <span className="absolute inset-x-0 bottom-0 bg-surface/85 py-0.5 text-center text-caption font-medium tabular-nums text-foreground">
                    {formatCo2(summary.total)}
                  </span>
                </>
              ) : (
                <span className="absolute inset-0 flex items-center justify-center bg-muted">
                  <span className="text-caption text-muted-foreground">{Number(date.slice(8))}</span>
                </span>
              )}
            </button>
          )
        })}
      </div>

      {!loading && meals.length === 0 && (
        <p className="mt-4 text-center text-caption text-muted-foreground">
          还没有任何记录，拍下第一餐就会出现在日历上
        </p>
      )}

      <Button className="mt-4" size="lg" block onClick={() => navigate('/capture')}>
        <Camera className="size-5" aria-hidden />
        拍一顿
      </Button>
    </div>
  )
}
