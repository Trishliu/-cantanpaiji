import { ChevronRight, Flag } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { usePageTitle } from '../layout/PageTitle'
import { useMeals } from '@/shared/hooks/useMeals'
import { cn } from '@/shared/lib/cn'
import { formatCo2, rangeStats, topFoods } from '@/shared/lib/carbon'
import { clearFoodReports, listFoodReports, type FoodReport } from '@/shared/lib/meal-db'
import { Button } from '@/shared/ui/Button'
import { Card, CardBody } from '@/shared/ui/Card'
import { DailyCarbonChart, TopFoodBars } from '@/shared/ui/CarbonChart'
import { Dialog } from '@/shared/ui/Dialog'
import { EmptyState } from '@/shared/ui/Feedback'
import { useToast } from '@/shared/ui/Toast'

const RANGES = [
  { days: 7, label: '近 7 天' },
  { days: 30, label: '近 30 天' },
] as const

/** 碳排统计：区间汇总 + 每日趋势 + Top 食材构成 */
export function StatsPage() {
  usePageTitle('碳排统计')
  const { toast } = useToast()
  const { meals, loading } = useMeals()
  const [rangeDays, setRangeDays] = useState<number>(7)
  const [reports, setReports] = useState<FoodReport[]>([])
  const [reportsOpen, setReportsOpen] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)

  /* 未收录食材上报清单（本机存储，供复制给开发者补因子库） */
  useEffect(() => {
    let active = true
    listFoodReports()
      .then((result) => {
        if (active) setReports(result)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const copyReports = async () => {
    const text = [
      `碳食记 · 未收录食材上报（${reports.length}）`,
      ...reports.map(
        (report, index) =>
          `${index + 1}. ${report.name}${report.category ? `（${report.category}）` : ''}${
            report.note ? ` — ${report.note}` : ''
          }`,
      ),
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      toast({ title: '清单已复制，发给开发者即可', tone: 'success' })
    } catch {
      toast({ title: '复制失败，请长按手动选择文本', tone: 'warning' })
    }
  }

  const clearReports = async () => {
    setConfirmClear(false)
    try {
      await clearFoodReports()
      setReports([])
      toast({ title: '已清空上报清单', tone: 'success' })
    } catch {
      toast({ title: '清空失败，请重试', tone: 'danger' })
    }
  }

  const { stats, foods } = useMemo(() => {
    const rangeResult = rangeStats(meals, rangeDays)
    // 窗口内记录与 stats.days 同源（rangeStats 覆盖"最近 n 天"），保证两处口径一致
    const window = new Set(rangeResult.days.map((day) => day.date))
    const rangeMealsIn = meals.filter((meal) => window.has(meal.date))
    return { stats: rangeResult, foods: topFoods(rangeMealsIn, 5) }
  }, [meals, rangeDays])

  return (
    <div className="page">
      {/* 区间切换 */}
      <div className="grid grid-cols-2 gap-2">
        {RANGES.map((range) => (
          <button
            key={range.days}
            type="button"
            onClick={() => setRangeDays(range.days)}
            className={cn(
              'min-h-tap rounded-md border text-body transition-colors duration-fast',
              rangeDays === range.days
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-surface text-surface-foreground active:bg-accent',
            )}
          >
            {range.label}
          </button>
        ))}
      </div>

      {/* 汇总卡 */}
      <Card className="mt-3">
        <CardBody>
          <p className="text-caption text-muted-foreground">总排放</p>
          <p className="mt-1 flex items-baseline gap-1.5">
            <span className="text-display font-semibold tabular-nums text-primary">
              {formatCo2(stats.total)}
            </span>
            <span className="text-body text-muted-foreground">kg CO₂e</span>
          </p>
          <div className="mt-3 flex gap-6">
            <div>
              <p className="text-caption text-muted-foreground">日均</p>
              <p className="mt-0.5 text-body font-medium tabular-nums">
                {formatCo2(stats.average)} kg
              </p>
            </div>
            <div>
              <p className="text-caption text-muted-foreground">记录餐数</p>
              <p className="mt-0.5 text-body font-medium tabular-nums">{stats.mealCount} 餐</p>
            </div>
            <div>
              <p className="text-caption text-muted-foreground">有记录天数</p>
              <p className="mt-0.5 text-body font-medium tabular-nums">{stats.recordedDays} 天</p>
            </div>
          </div>
          {stats.recordedDays === 0 && !loading && (
            <p className="mt-3 text-caption text-muted-foreground">
              这段时间还没有记录，拍几餐再来看看趋势
            </p>
          )}
        </CardBody>
      </Card>

      {/* 每日趋势 */}
      <Card className="mt-3">
        <CardBody className="pb-2">
          <DailyCarbonChart stats={stats} />
        </CardBody>
      </Card>

      {/* Top 食材构成 */}
      <Card className="mt-3">
        <CardBody className="pb-4">
          <h3 className="text-body font-medium">食材排放 Top 5</h3>
          <p className="mt-0.5 text-caption text-muted-foreground">
            按全生命周期排放排序，牛肉、羊肉等红肉通常遥遥领先
          </p>
          <div className="mt-3">
            <TopFoodBars foods={foods} total={stats.total} />
          </div>
        </CardBody>
      </Card>

      <p className="mt-3 text-caption text-muted-foreground">
        日均按有记录的天数计算；因子为公开研究综合值（Poore &amp; Nemecek 2018 等口径），
        全部数据仅保存在本机。
      </p>

      {/* 未收录食材上报入口 */}
      <Card className="mt-3">
        <button
          type="button"
          onClick={() => setReportsOpen(true)}
          className="list-row w-full py-3.5 text-left active:bg-accent"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
            <Flag className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-body font-medium">未收录食材上报</span>
            <span className="mt-0.5 block text-caption text-muted-foreground">
              {reports.length > 0 ? `已上报 ${reports.length} 种，点此查看并复制` : '没有待补充的食材'}
            </span>
          </span>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
        </button>
      </Card>

      {/* 上报清单 */}
      <Dialog
        open={reportsOpen}
        onClose={() => setReportsOpen(false)}
        title="未收录食材上报"
        description="复制清单发给开发者，下一个版本会补进因子库"
        footer={
          reports.length > 0 ? (
            <>
              <Button variant="outline" onClick={copyReports}>
                复制清单
              </Button>
              <Button variant="danger" onClick={() => setConfirmClear(true)}>
                清空
              </Button>
            </>
          ) : undefined
        }
      >
        {reports.length === 0 ? (
          <EmptyState
            icon={Flag}
            title="还没有上报记录"
            description="添加食材时搜不到它，就可以上报"
            className="py-6"
          />
        ) : (
          <ul className="max-h-[46vh] space-y-2 overflow-y-auto">
            {reports.map((report) => (
              <li key={report.id} className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 flex-1">
                  <span className="text-body">{report.name}</span>
                  {report.category && (
                    <span className="pl-1.5 text-caption text-muted-foreground">{report.category}</span>
                  )}
                  {report.note && (
                    <span className="mt-0.5 block text-caption text-muted-foreground">{report.note}</span>
                  )}
                </span>
                <span className="shrink-0 text-caption text-muted-foreground">
                  {new Date(report.createdAt).toLocaleDateString('zh-CN')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Dialog>

      {/* 清空二次确认 */}
      <Dialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="清空上报清单？"
        description={`将删除本机 ${reports.length} 条上报记录，且无法恢复。`}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmClear(false)}>
              取消
            </Button>
            <Button variant="danger" onClick={clearReports}>
              确认清空
            </Button>
          </>
        }
      />
    </div>
  )
}
