import { Camera, ChevronRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import illustrationEmpty from '@/assets/illustration-empty.svg'
import { usePageTitle } from '../layout/PageTitle'
import { useMeals } from '@/shared/hooks/useMeals'
import { ecoTipOfDay } from '@/shared/data/eco-tips'
import {
  carKmEquivalent,
  formatCo2,
  formatDayCN,
  mealCo2,
  todayISO,
  weekdayCN,
} from '@/shared/lib/carbon'
import { formatRelativeTime } from '@/shared/lib/format'
import { mealTypeName } from '@/shared/lib/meal-db'
import { Button } from '@/shared/ui/Button'
import { Card, CardBody } from '@/shared/ui/Card'
import { EmptyState } from '@/shared/ui/Feedback'
import { MealThumb } from '@/shared/ui/MealThumb'

/**
 * 今餐（首页 Tab）：今日碳排放总览 + 今日餐食时间线 + 拍一顿入口。
 * 数据全部来自本机记录（useMeals），无后端。
 */
export function TodayPage() {
  usePageTitle('今餐')
  const navigate = useNavigate()
  const { meals, loading } = useMeals()

  const today = todayISO()
  const todayMeals = meals.filter((meal) => meal.date === today)
  const total = todayMeals.reduce((sum, meal) => sum + mealCo2(meal), 0)
  const tip = ecoTipOfDay(today)
  const TipIcon = tip.icon

  const shoot = () => navigate('/capture')

  return (
    <div className="page">
      <header className="pt-1">
        <h2 className="text-title font-semibold">今天吃了啥？</h2>
        <p className="mt-1 text-caption text-muted-foreground">
          {formatDayCN(today)} {weekdayCN(today)} · 从每天的餐食记录中，实现自我关怀，走向可持续未来
        </p>
      </header>

      {/* 今日碳排放主卡 */}
      <Card className="mt-3">
        <CardBody>
          <p className="text-caption text-muted-foreground">今日碳排放</p>
          <p className="mt-1 flex items-baseline gap-1.5">
            <span className="text-display font-semibold tabular-nums text-primary">
              {formatCo2(total)}
            </span>
            <span className="text-body text-muted-foreground">kg CO₂e</span>
          </p>
          <p className="mt-1 text-caption text-muted-foreground">
            {todayMeals.length > 0
              ? `已记录 ${todayMeals.length} 餐 · 约等于开车 ${carKmEquivalent(total).toFixed(1)} 公里`
              : '今天还没有记录，拍下第一餐吧'}
          </p>
          {total > 0 && (
            <p className="mt-2 text-caption text-muted-foreground">
              全生命周期口径（生产到餐桌）；里程按燃油车约 220g CO₂/公里折算
            </p>
          )}
        </CardBody>
      </Card>

      {/* 可持续小贴士：数据之后给一条今天就能做的小行动 */}
      <Card className="mt-3 bg-primary-soft">
        <CardBody className="flex gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-primary">
            <TipIcon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-caption font-medium text-primary">可持续小贴士</p>
            <p className="mt-1 text-body leading-relaxed text-surface-foreground">{tip.text}</p>
          </div>
        </CardBody>
      </Card>

      <Button className="mt-3" size="lg" block onClick={shoot}>
        <Camera className="size-5" aria-hidden />
        拍一顿
      </Button>

      <h3 className="mb-2 mt-4 text-caption font-medium text-muted-foreground">今日餐食</h3>
      {todayMeals.length === 0 ? (
        <EmptyState
          illustration={<img src={illustrationEmpty} alt="" className="h-32" />}
          title={loading ? '加载中…' : '今天还没记录'}
          description="拍下餐食，App 会帮你估算每种食材的碳排放"
          action={
            <Button variant="outline" onClick={shoot}>
              拍第一餐
            </Button>
          }
        />
      ) : (
        <Card>
          <ul>
            {todayMeals.map((meal) => (
              <li key={meal.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/meal/${meal.id}`)}
                  className="list-row w-full py-3 text-left active:bg-accent"
                >
                  <MealThumb blob={meal.thumb} alt={`${mealTypeName(meal.mealType)}照片`} className="size-12 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-medium">{mealTypeName(meal.mealType)}</span>
                    <span className="block text-caption text-muted-foreground">
                      {formatRelativeTime(new Date(meal.createdAt).toISOString())} · {meal.items.length} 种食材
                    </span>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="text-body font-medium tabular-nums text-primary">
                      {formatCo2(mealCo2(meal))}
                    </span>
                    <span className="text-caption text-muted-foreground">kg</span>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
