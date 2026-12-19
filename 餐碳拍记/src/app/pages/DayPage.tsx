import { Camera } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { usePageTitle } from '../layout/PageTitle'
import { formatCo2, formatDayCN, formatGrams, mealCo2, weekdayCN } from '@/shared/lib/carbon'
import { formatDateTime } from '@/shared/lib/format'
import { listMealsByDate, mealTypeName, type Meal } from '@/shared/lib/meal-db'
import { Button } from '@/shared/ui/Button'
import { Card, CardBody } from '@/shared/ui/Card'
import { EmptyState } from '@/shared/ui/Feedback'
import { MealThumb } from '@/shared/ui/MealThumb'
import illustrationEmpty from '@/assets/illustration-empty.svg'

/** 当日详情：日历点进来的某一天，全部餐食 + 当日合计 */
export function DayPage() {
  const { date = '' } = useParams()
  const navigate = useNavigate()
  const [meals, setMeals] = useState<Meal[]>()
  const [error, setError] = useState(false)

  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date)
  usePageTitle(valid ? `${formatDayCN(date)} ${weekdayCN(date)}` : '当日详情')

  useEffect(() => {
    if (!valid) return
    let active = true
    listMealsByDate(date)
      .then((result) => {
        if (active) setMeals(result)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [date, valid])

  const total = (meals ?? []).reduce((sum, meal) => sum + mealCo2(meal), 0)

  return (
    <div className="page">
      <Card>
        <CardBody>
          <p className="text-caption text-muted-foreground">
            {valid ? `${formatDayCN(date)} ${weekdayCN(date)}` : '日期无效'}
          </p>
          <p className="mt-1 flex items-baseline gap-1.5">
            <span className="text-display font-semibold tabular-nums text-primary">
              {formatCo2(total)}
            </span>
            <span className="text-body text-muted-foreground">kg CO₂e</span>
          </p>
          <p className="mt-1 text-caption text-muted-foreground">
            {meals && meals.length > 0 ? `共 ${meals.length} 餐` : '这天还没有记录'}
          </p>
        </CardBody>
      </Card>

      {error && (
        <p className="mt-4 text-center text-caption text-danger">读取失败，请返回重试</p>
      )}

      {meals && meals.length === 0 && !error && (
        <EmptyState
          illustration={<img src={illustrationEmpty} alt="" className="h-32" />}
          title="这天还没有记录"
          description="回到今天拍一顿，日历会记住每一天"
          action={<Button variant="outline" onClick={() => navigate('/capture')}>拍一顿</Button>}
        />
      )}

      {meals && meals.length > 0 && (
        <ul className="mt-3 space-y-2">
          {meals.map((meal) => (
            <li key={meal.id}>
              <button
                type="button"
                onClick={() => navigate(`/meal/${meal.id}`)}
                className="flex w-full items-center gap-3 rounded-md bg-surface p-3 text-left active:bg-accent"
              >
                <MealThumb blob={meal.thumb} alt="" className="size-16 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-medium">{mealTypeName(meal.mealType)}</span>
                  <span className="mt-0.5 block text-caption text-muted-foreground">
                    {formatDateTime(new Date(meal.createdAt).toISOString())} ·{' '}
                    {meal.items.map((item) => `${item.name} ${formatGrams(item.grams)}`).join('、')}
                  </span>
                  <span className="mt-0.5 block text-caption text-muted-foreground tabular-nums">
                    合计 {formatCo2(mealCo2(meal))} kg CO₂e
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Button className="mt-4" variant="outline" block onClick={() => navigate('/capture')}>
        <Camera className="size-5" aria-hidden />
        补记一顿
      </Button>
    </div>
  )
}
