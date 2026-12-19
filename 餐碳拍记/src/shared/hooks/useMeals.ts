import { useCallback, useEffect, useState } from 'react'

import { listMeals, type Meal } from '@/shared/lib/meal-db'

/** 全量餐食记录（升序加载一次，本地数据量小，无需分页） */
export function useMeals(): {
  meals: Meal[]
  loading: boolean
  error: boolean
  reload: () => void
} {
  const [meals, setMeals] = useState<Meal[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const reload = useCallback(() => {
    let active = true
    setLoading(true)
    listMeals()
      .then((result) => {
        if (active) {
          setMeals(result)
          setError(false)
        }
      })
      .catch(() => {
        if (active) setError(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => reload(), [reload])

  return { meals, loading, error, reload }
}
