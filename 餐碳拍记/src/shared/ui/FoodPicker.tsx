import {
  Apple,
  Bean,
  Cookie,
  Droplets,
  Drumstick,
  Egg,
  Fish,
  Flag,
  Milk,
  Salad,
  Wheat,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import {
  FOOD_CATEGORIES,
  FOOD_ITEMS,
  searchFoodItems,
  type FoodCategoryId,
  type FoodItem,
} from '@/shared/data/food-factors'
import { saveFoodReport } from '@/shared/lib/meal-db'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Input } from './Input'
import { Switch } from './Input'
import { useToast } from './Toast'

const CATEGORY_ICONS: Record<FoodCategoryId, typeof Wheat> = {
  staple: Wheat,
  meat: Drumstick,
  seafood: Fish,
  egg: Egg,
  bean: Bean,
  dairy: Milk,
  vegetable: Salad,
  fruit: Apple,
  snack: Cookie,
  condiment: Droplets,
}

export function FoodIcon({ category, className }: { category: FoodCategoryId; className?: string }) {
  const Icon = CATEGORY_ICONS[category] ?? Wheat
  return <Icon className={className} aria-hidden />
}

/** 自定义（未收录）食材：factor 为 0，不计碳排放，仅记录克重 */
export interface CustomFood {
  foodId: string
  name: string
  grams: number
  factor: number
}

/**
 * 食材选择弹层：搜索 + 按分类分组；搜不到时支持「上报食材」——
 * 上报存入本机清单（App 无云端后台，由用户复制给开发者补进因子库），
 * 并可选择同时以自定义食材形式加入本餐（不计碳排放）。
 */
export function FoodPicker({
  open,
  onClose,
  onPick,
  onAddCustom,
}: {
  open: boolean
  onClose: () => void
  onPick: (food: FoodItem) => void
  onAddCustom?: (food: CustomFood) => void
}) {
  const [keyword, setKeyword] = useState('')
  const [reportOpen, setReportOpen] = useState(false)
  const [reportName, setReportName] = useState('')
  const [reportCategory, setReportCategory] = useState<string>('vegetable')
  const [reportNote, setReportNote] = useState('')
  const [addToMeal, setAddToMeal] = useState(true)
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()

  // 关掉弹层时重置上报表单
  useEffect(() => {
    if (!open) {
      setKeyword('')
      setReportOpen(false)
      setReportNote('')
      setAddToMeal(true)
    }
  }, [open])

  const trimmed = keyword.trim()
  const results = trimmed ? searchFoodItems(keyword) : FOOD_ITEMS
  const groups = FOOD_CATEGORIES.map((category) => ({
    ...category,
    items: results.filter((item) => item.category === category.id),
  })).filter((group) => group.items.length > 0)

  const openReport = () => {
    setReportName(trimmed)
    setReportOpen(true)
  }

  const submitReport = async () => {
    const name = reportName.trim()
    if (!name) {
      toast({ title: '先填写食材名称', tone: 'warning' })
      return
    }
    setSaving(true)
    try {
      const report = await saveFoodReport({
        name,
        category: FOOD_CATEGORIES.find((c) => c.id === reportCategory)?.name,
        note: reportNote.trim() || undefined,
      })
      if (addToMeal) {
        onAddCustom?.({ foodId: `custom_${report.id}`, name, grams: 50, factor: 0 })
      }
      setReportOpen(false)
      setKeyword('')
      onClose()
      toast({
        title: addToMeal ? `已上报「${name}」并加入本餐` : `已上报「${name}」，后续版本会收录`,
        tone: 'success',
      })
    } catch {
      toast({ title: '上报失败，请重试', tone: 'danger' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title="添加食材"
        description="因子为全生命周期口径，克重选后可再调整"
      >
        <Input
          placeholder="搜索食材，如「牛肉」「米饭」"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
        <div className="-mx-4 mt-2 max-h-[46vh] overflow-y-auto px-4">
          {groups.length === 0 && (
            <div className="py-6 text-center">
              <p className="text-body">没有找到「{trimmed}」</p>
              <p className="mt-1 text-caption text-muted-foreground">
                因子库暂时没有收录它，可以上报给我们补充
              </p>
              <Button className="mt-4" variant="outline" onClick={openReport}>
                <Flag className="size-4" aria-hidden />
                上报这个食材
              </Button>
            </div>
          )}
          {groups.map((group) => (
            <div key={group.id} className="mb-2">
              <p className="py-1.5 text-caption font-medium text-muted-foreground">{group.name}</p>
              <ul>
                {group.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onPick(item)
                        onClose()
                      }}
                      className="list-row w-full py-2.5 text-left active:bg-accent"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                        <FoodIcon category={item.category} className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1 text-body">{item.name}</span>
                      <span className="text-caption text-muted-foreground">常吃 {item.defaultGrams}g</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Dialog>

      {/* 上报食材 */}
      <Dialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="上报未收录食材"
        description="上报后存入本机清单，可在统计页查看并复制给我们"
        footer={
          <>
            <Button variant="outline" onClick={() => setReportOpen(false)}>
              取消
            </Button>
            <Button loading={saving} onClick={submitReport}>
              提交上报
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label="食材名称"
            placeholder="如：葱"
            value={reportName}
            onChange={(event) => setReportName(event.target.value)}
          />
          <div>
            <label
              htmlFor="report-category"
              className="mb-1.5 block text-caption font-medium text-muted-foreground"
            >
              归类
            </label>
            <select
              id="report-category"
              value={reportCategory}
              onChange={(event) => setReportCategory(event.target.value)}
              className="min-h-tap w-full rounded-md border border-input bg-surface px-3 text-body text-surface-foreground"
            >
              {FOOD_CATEGORIES.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="备注（可选）"
            placeholder="如：调味用，每餐约 5g"
            value={reportNote}
            onChange={(event) => setReportNote(event.target.value)}
          />
          <Switch
            checked={addToMeal}
            onChange={setAddToMeal}
            label="同时加入本餐（未收录，暂不计碳排放）"
          />
        </div>
      </Dialog>
    </>
  )
}
