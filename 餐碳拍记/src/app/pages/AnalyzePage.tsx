import { AudioLines, Info, Music, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { usePageTitle } from '../layout/PageTitle'
import { cn } from '@/shared/lib/cn'
import { formatCo2, itemCo2, todayISO } from '@/shared/lib/carbon'
import {
  getDraft,
  guessMealType,
  MEAL_TYPES,
  mealTypeName,
  saveMeal,
  deleteDraft,
  updateDraft,
  type MealDraft,
  type MealItem,
  type MealType,
} from '@/shared/lib/meal-db'
import {
  playMealMusic,
  stopMealMusic,
  subscribeMusic,
  unlockAudioForAutoplay,
  type MusicState,
} from '@/shared/lib/meal-music'
import { openQQMusic as openQQMusicAbility } from '@/shared/lib/atomic-abilities'
import { RECOGNITION_ENABLED, recognizeMealPhoto } from '@/shared/lib/recognition'
import { useAuth } from '@/shared/auth/AuthProvider'
import type { FoodItem } from '@/shared/data/food-factors'
import { Button } from '@/shared/ui/Button'
import { Card, CardBody } from '@/shared/ui/Card'
import { Dialog } from '@/shared/ui/Dialog'
import { EmptyState } from '@/shared/ui/Feedback'
import { FoodPicker, type CustomFood } from '@/shared/ui/FoodPicker'
import { MealThumb } from '@/shared/ui/MealThumb'
import { NumberStepper } from '@/shared/ui/NumberStepper'
import { useToast } from '@/shared/ui/Toast'

/** 登录提示只弹一次的本地标记 */
const LOGIN_PROMPT_KEY = 'carbon-meal:login-prompted'

/** 识别重试总次数（与 recognition.ts 的 ATTEMPTS 对应：首次 + 重试） */
const RETRY_TOTAL = 2

function loginPromptDone(): boolean {
  try {
    return localStorage.getItem(LOGIN_PROMPT_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * 分析页：照片确认 → 食材与克重 → 碳排放合计 → 保存到日历。
 * 识别接入点：RECOGNITION_ENABLED 时自动识别并给出候选（用户确认 / 修正）；
 * 未接入时走食材库手动确认（产品正常形态）。
 * 保存第一餐时提示登录（不强制）：登录后记录归属账号；不登录也能先记在本机。
 */
export function AnalyzePage() {
  usePageTitle('这餐吃了什么')
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const draftId = searchParams.get('draft') ?? ''

  const [draft, setDraft] = useState<MealDraft>()
  const [draftMissing, setDraftMissing] = useState(false)
  const [items, setItems] = useState<MealItem[]>([])
  const [mealType, setMealType] = useState<MealType>(guessMealType)
  const [recognizing, setRecognizing] = useState(false)
  const [aiNote, setAiNote] = useState<string>()
  const [recognizedBy, setRecognizedBy] = useState<'manual' | 'ai'>('manual')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [recognizedOnce, setRecognizedOnce] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [retryNote, setRetryNote] = useState<string>()
  const [loginPromptOpen, setLoginPromptOpen] = useState(false)
  const [music, setMusic] = useState<MusicState>({ playing: false, blocked: false })
  const [openingQQMusic, setOpeningQQMusic] = useState(false)
  const recognizeStarted = useRef(false)
  const draftHydrated = useRef(false)

  /* 奖励音乐状态：识别等待期间就开始播，被系统拦截时页面显示手动播放按钮兜底 */
  useEffect(() => subscribeMusic(setMusic), [])

  /* 离开分析页（保存成功 / 返回）必须停：不能把音乐留在后台响 */
  useEffect(() => () => stopMealMusic(), [])

  /* 外接 QQ 音乐：走通用原子能力（window.mcp），仅真机 APK 内可用；只能打开 App，不能点播指定歌曲 */
  const openQQMusic = async () => {
    if (openingQQMusic) return
    setOpeningQQMusic(true)
    try {
      const result = await openQQMusicAbility()
      if (result === 'unsupported') {
        toast({ title: '当前环境不支持该操作，请在 App 内使用', tone: 'danger' })
      } else if (result === 'not-installed') {
        toast({ title: '未检测到 QQ 音乐，可先安装后再来', tone: 'danger' })
      }
    } catch (error) {
      toast({ title: (error as Error).message || '打开 QQ 音乐失败，请重试', tone: 'danger' })
    } finally {
      setOpeningQQMusic(false)
    }
  }

  /* 识别等待计时：进度条旁显示"已等待几秒"，给用户确定感 */
  useEffect(() => {
    if (!recognizing) {
      setElapsed(0)
      return
    }
    const timer = window.setInterval(() => setElapsed((seconds) => seconds + 1), 1000)
    return () => window.clearInterval(timer)
  }, [recognizing])

  /* 草稿加载：拍完照图片已落库，这里按 id 取回；从登录页返回时连食材明细一起恢复 */
  useEffect(() => {
    let active = true
    draftHydrated.current = false
    getDraft(draftId)
      .then((result) => {
        if (!active) return
        if (result) {
          setDraft(result)
          setItems(result.items)
          setMealType(result.mealType)
        } else {
          setDraftMissing(true)
          setRecognizing(false)
        }
        draftHydrated.current = true
      })
      .catch(() => {
        if (!active) return
        setDraftMissing(true)
        setRecognizing(false)
        draftHydrated.current = true
      })
    return () => {
      active = false
    }
  }, [draftId])

  /**
   * 分析中状态写回草稿（防抖 300ms）：用户去登录再返回分析页时，
   * 食材明细与餐别按草稿恢复，不用重填重认。
   */
  useEffect(() => {
    if (!draft || !draftHydrated.current) return
    const timer = window.setTimeout(() => {
      void updateDraft(draft.id, { items, mealType })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [draft, items, mealType])

  /**
   * 跑一次识别。**手动按钮与自动识别共用**：进页面时自动跑一次（省一步），
   * 按钮用于重试 / 换角度重拍后再认（识别失败不阻塞，回落手动添加）。
   * 注意：不要在这里用 recognizing 做守卫——初始态不是识别中，否则自动识别会被自己挡死。
   */
  const runRecognize = useCallback(async () => {
    if (!draft) return
    // 手势解锁 + 立即播放：识别要等几秒到几十秒，等待期间先让音乐响起来（用户点识别的手势刚好够解锁自动播放）
    unlockAudioForAutoplay()
    playMealMusic()
    setRecognizing(true)
    setAiNote(undefined)
    setRetryNote(undefined)
    try {
      const candidates = await recognizeMealPhoto(draft.photo, (retryIndex) => {
        setRetryNote(`识别服务繁忙，正在重试（${retryIndex}/${RETRY_TOTAL}）`)
      })
      const matched = candidates.filter((candidate) => candidate.foodId && candidate.matchedName)
      const unmatchedCount = candidates.length - matched.length
      setItems(
        matched.map((candidate) => ({
          foodId: candidate.foodId as string,
          name: candidate.matchedName as string,
          grams: candidate.grams,
          factor: candidate.factor as number,
        })),
      )
      if (candidates.length === 0) {
        setAiNote('照片里没识别出食材，请从食材库手动添加')
      } else {
        setAiNote(
          `识别到 ${matched.length} 种食材${unmatchedCount > 0 ? `（${unmatchedCount} 种未收录已跳过）` : ''}，请确认克重`,
        )
        if (matched.length > 0) setRecognizedBy('ai')
      }
      setRecognizedOnce(true)
      // 识别成功：音乐继续播完（等待期间已开始，这里不重启）
    } catch {
      // 识别失败：没有可庆祝的结果，停掉音乐，安静地回落手动流程
      stopMealMusic()
      setRetryNote(undefined)
      setAiNote('识别服务暂时不可用，请从食材库手动添加')
    } finally {
      setRecognizing(false)
    }
    // recognizing 变化会重跑本回调，这里只依赖 draft（photo 不随识别变化）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft])

  /* 自动识别：有草稿且已接入识别服务时，进页面先自动跑一次 */
  useEffect(() => {
    if (!draft || !RECOGNITION_ENABLED || recognizeStarted.current) return
    recognizeStarted.current = true
    void runRecognize()
  }, [draft, runRecognize])

  const total = items.reduce((sum, item) => sum + itemCo2(item), 0)

  const updateGrams = (index: number, grams: number) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, grams } : item)))
  }

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index))
  }

  const addFood = (food: FoodItem) => {
    setItems((prev) => {
      const existing = prev.findIndex((item) => item.foodId === food.id)
      if (existing >= 0) {
        // 已添加过同名食材：累加克重，避免一行变两条
        return prev.map((item, i) =>
          i === existing ? { ...item, grams: item.grams + food.defaultGrams } : item,
        )
      }
      return [
        ...prev,
        { foodId: food.id, name: food.name, grams: food.defaultGrams, factor: food.factor },
      ]
    })
  }

  /** 未收录食材上报后加入本餐：factor 为 0，只记克重、不计碳排放 */
  const addCustomFood = (food: CustomFood) => {
    setItems((prev) => [
      ...prev,
      { foodId: food.foodId, name: food.name, grams: food.grams, factor: food.factor },
    ])
  }

  const save = async () => {
    if (!draft || items.length === 0) return
    // 第一餐保存时提示登录：账号只用于归属记录，餐食数据本身仍只存本机；可以不登录先记本机。
    // 只提示一次——关掉弹窗视为「先记在本机」，之后静默保存，不再反复打扰。
    if (!user && !loginPromptDone()) {
      setLoginPromptOpen(true)
      return
    }
    await persistMeal(user?.id)
  }

  /** 关掉登录提示弹窗：标记已提示过（不再打扰），并按本机保存 */
  const dismissLoginPrompt = async () => {
    setLoginPromptOpen(false)
    try {
      localStorage.setItem(LOGIN_PROMPT_KEY, '1')
    } catch {
      // 隐私模式下 localStorage 不可写：忽略，本次仍照常保存
    }
    await persistMeal(user?.id)
  }

  const persistMeal = async (userId?: string) => {
    if (!draft || items.length === 0) return
    setSaving(true)
    try {
      await saveMeal({
        date: todayISO(),
        mealType,
        items,
        photo: draft.photo,
        thumb: draft.thumb,
        recognizedBy,
        userId,
      })
      await deleteDraft(draft.id)
      toast({
        title: `已记录${mealTypeName(mealType)} · ${formatCo2(total)} kg CO₂e`,
        tone: 'success',
      })
      navigate('/calendar', { replace: true })
    } catch {
      toast({ title: '保存失败，请重试', tone: 'danger' })
    } finally {
      setSaving(false)
    }
  }

  /* 草稿丢了（极端情况：存储被清）→ 空态引导重拍 */
  if (draftMissing) {
    return (
      <div className="page">
        <EmptyState
          title="照片不在了"
          description="可能本机存储被清理过，重新拍一张吧"
          action={<Button onClick={() => navigate('/capture', { replace: true })}>重新拍</Button>}
        />
      </div>
    )
  }

  return (
    <div className="flex min-h-full flex-col">
      <div className="page flex-1">
        {/* 照片预览 */}
        <div className="relative">
          <MealThumb
            blob={draft?.photo}
            alt="待分析的餐食照片"
            className="aspect-[4/3] w-full"
          />
          <Button
            variant="outline"
            size="sm"
            className="absolute bottom-3 right-3 bg-surface"
            onClick={() => navigate('/capture')}
          >
            换一张
          </Button>
        </div>

        {/* 识别：自动跑一次 + 随时可手动重试 */}
        {RECOGNITION_ENABLED && (
          <Button
            className="mt-3"
            variant="outline"
            block
            loading={recognizing}
            disabled={!draft || recognizing}
            onClick={() => {
              if (!recognizing) void runRecognize()
            }}
          >
            {!recognizing && <Sparkles className="size-4 text-primary" aria-hidden />}
            {recognizedOnce ? '重新识别' : '识别餐食'}
          </Button>
        )}
        {recognizing && (
          <Card className="mt-3">
            <CardBody className="space-y-2.5">
              <div className="flex items-center gap-2 text-body">
                <Sparkles className="size-4 text-primary" aria-hidden />
                <span className="flex-1">{elapsed < 1 ? '正在上传照片…' : 'AI 正在分析食材…'}</span>
                <button
                  type="button"
                  onClick={() => {
                    setRecognizing(false)
                    setRetryNote(undefined)
                    // 用户主动取消：音乐也停，别让用户在安静的手动流程里被音乐吵着
                    stopMealMusic()
                    setAiNote('已取消识别，可从食材库手动添加')
                  }}
                  className="-mr-2 flex min-h-tap items-center px-2 text-caption font-medium text-primary"
                >
                  取消
                </button>
              </div>
              <div className="progress-track">
                <div className="progress-bar-indeterminate" />
              </div>
              {retryNote && (
                <p className="flex items-center gap-1.5 text-caption font-medium text-primary">
                  <RefreshCw className="size-3.5 shrink-0" aria-hidden />
                  {retryNote}
                </p>
              )}
              <p className="text-caption text-muted-foreground tabular-nums">
                已等待 {elapsed} 秒 · 通常 3–10 秒
              </p>
            </CardBody>
          </Card>
        )}
        {!recognizing && aiNote && (
          <p className="mt-3 flex items-start gap-1.5 text-caption text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {aiNote}
          </p>
        )}
        {!recognizing && !aiNote && !RECOGNITION_ENABLED && (
          <p className="mt-3 flex items-start gap-1.5 text-caption text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            从食材库添加这餐的食材，克重可以按需调整
          </p>
        )}

        {/* 音乐控制（识别等待即播放，可随时停止）+ 隔壁的 QQ 音乐入口 */}
        <div className="mt-2 flex items-center gap-2">
          {(music.playing || music.blocked) && (
            <button
              type="button"
              onClick={() => (music.playing ? stopMealMusic() : playMealMusic())}
              className="inline-flex min-h-tap items-center gap-1.5 rounded-full bg-primary-soft px-3 text-caption font-medium text-primary active:bg-primary active:text-primary-foreground"
            >
              <Music className="size-3.5" aria-hidden />
              {music.playing ? '停止音乐' : '播放音乐'}
            </button>
          )}
          <button
            type="button"
            disabled={openingQQMusic}
            onClick={() => void openQQMusic()}
            className="inline-flex min-h-tap items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-caption font-medium text-surface-foreground active:bg-accent disabled:opacity-60"
          >
            <AudioLines className="size-3.5" aria-hidden />
            去 QQ 音乐
          </button>
        </div>

        {/* 食材明细 */}
        <div className="mt-3 flex items-center justify-between">
          <h3 className="text-caption font-medium text-muted-foreground">
            食材明细（{items.length}）
          </h3>
          {items.length > 0 && (
            <span className="text-caption text-muted-foreground">
              合计 <span className="font-medium tabular-nums text-primary">{formatCo2(total)}</span> kg CO₂e
            </span>
          )}
        </div>

        {items.length > 0 && (
          <Card className="mt-2">
            <ul>
              {items.map((item, index) => (
                <li key={`${item.foodId}_${index}`} className="list-row items-start py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-body font-medium">{item.name}</p>
                      <p className="shrink-0 text-body font-medium tabular-nums text-primary">
                        {item.factor > 0 ? (
                          <>
                            {formatCo2(itemCo2(item))}
                            <span className="pl-0.5 text-caption font-normal text-muted-foreground">kg</span>
                          </>
                        ) : (
                          <span className="text-caption font-normal text-muted-foreground">未收录</span>
                        )}
                      </p>
                    </div>
                    <p className="mt-0.5 text-caption text-muted-foreground">
                      {item.factor > 0 ? `全生命周期 ${item.factor} kg CO₂e / kg` : '未收录食材 · 暂不计碳排放'}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between">
                      <NumberStepper
                        value={item.grams}
                        onChange={(grams) => updateGrams(index, grams)}
                      />
                      <button
                        type="button"
                        aria-label={`删除${item.name}`}
                        onClick={() => removeItem(index)}
                        className="-mr-2 flex size-11 items-center justify-center rounded-md text-muted-foreground active:bg-accent active:text-danger"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Button
          className="mt-2"
          variant="outline"
          block
          onClick={() => setPickerOpen(true)}
        >
          <Plus className="size-4" aria-hidden />
          添加食材
        </Button>

        {/* 餐别 */}
        <h3 className="mb-2 mt-4 text-caption font-medium text-muted-foreground">餐别</h3>
        <div className="grid grid-cols-4 gap-2">
          {MEAL_TYPES.map((type) => (
            <button
              key={type.id}
              type="button"
              onClick={() => setMealType(type.id)}
              className={cn(
                'min-h-tap rounded-md border text-body transition-colors duration-fast',
                mealType === type.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface text-surface-foreground active:bg-accent',
              )}
            >
              {type.name}
            </button>
          ))}
        </div>
      </div>

      {/* 吸底保存栏：底色通宽、内容与页面左对齐 */}
      <div className="sticky bottom-0 border-t border-border bg-surface/95 pb-safe-bottom backdrop-blur">
        <div className="mx-auto flex w-full max-w-[640px] items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-caption text-muted-foreground">{mealTypeName(mealType)}合计</p>
            <p className="text-title font-semibold tabular-nums text-primary">
              {formatCo2(total)}
              <span className="pl-1 text-caption font-normal text-muted-foreground">kg CO₂e</span>
            </p>
          </div>
          <Button size="lg" loading={saving} disabled={items.length === 0} onClick={save}>
            保存到日历
          </Button>
        </div>
      </div>

      <FoodPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={addFood}
        onAddCustom={addCustomFood}
      />

      {/* 第一餐保存时提示登录：说明账号与数据的边界，给「去登录 / 先记本机」两个选择 */}
      <Dialog
        open={loginPromptOpen}
        onClose={() => void dismissLoginPrompt()}
        title="登录后保存这餐"
        description="用手机号登录，这餐记录会归属你的账号。照片与碳排放数据仍只存在本机，不上传。"
        footer={
          <>
            <Button variant="ghost" onClick={() => void dismissLoginPrompt()}>
              先记在本机
            </Button>
            <Button
              onClick={() => {
                setLoginPromptOpen(false)
                navigate('/auth')
              }}
            >
              去登录
            </Button>
          </>
        }
      >
        <ul className="space-y-2 text-caption text-muted-foreground">
          <li className="flex gap-2">
            <span className="text-primary">·</span>
            登录后：记录归属你的账号，方便你在多台设备间区分自己的记录
          </li>
          <li className="flex gap-2">
            <span className="text-primary">·</span>
            暂不登录：直接保存在本机，所有功能都不受影响
          </li>
        </ul>
      </Dialog>
    </div>
  )
}
