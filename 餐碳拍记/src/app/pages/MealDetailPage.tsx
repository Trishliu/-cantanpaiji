import { Music, Share2, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { usePageTitle } from '../layout/PageTitle'
import { BridgeError, invokeNative } from '@/shared/bridge'
import { formatCo2, formatDayCN, formatGrams, itemCo2, mealCo2, weekdayCN } from '@/shared/lib/carbon'
import { formatDateTime } from '@/shared/lib/format'
import { deleteMeal, getMeal, mealTypeName, type Meal } from '@/shared/lib/meal-db'
import { generateMealPoster } from '@/shared/lib/poster'
import { openQQMusic as openQQMusicAbility } from '@/shared/lib/atomic-abilities'
import { Button } from '@/shared/ui/Button'
import { Card, CardBody } from '@/shared/ui/Card'
import { Dialog } from '@/shared/ui/Dialog'
import { EmptyState } from '@/shared/ui/Feedback'
import { MealThumb } from '@/shared/ui/MealThumb'
import { useToast } from '@/shared/ui/Toast'

/** 餐食详情：照片 + 食材明细 + 合计 + 分享海报 + 删除 */
export function MealDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [meal, setMeal] = useState<Meal>()
  const [loading, setLoading] = useState(true)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [posterUrl, setPosterUrl] = useState<string>()
  const [posterOpen, setPosterOpen] = useState(false)
  const [posterLoading, setPosterLoading] = useState(false)
  const [savingPoster, setSavingPoster] = useState(false)
  const [openingQQMusic, setOpeningQQMusic] = useState(false)

  usePageTitle(meal ? `${mealTypeName(meal.mealType)}详情` : '餐食详情')

  useEffect(() => {
    let active = true
    setLoading(true)
    getMeal(id)
      .then((result) => {
        if (!active) return
        setMeal(result)
        setLoading(false)
      })
      .catch(() => {
        if (!active) return
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  const remove = async () => {
    setConfirmOpen(false)
    try {
      await deleteMeal(id)
      toast({ title: '已删除这餐记录', tone: 'success' })
      navigate(-1)
    } catch {
      toast({ title: '删除失败，请重试', tone: 'danger' })
    }
  }

  /** 生成分享海报（图片 + 食材 + 数值），生成后先给用户预览 */
  const sharePoster = async () => {
    if (!meal || posterLoading) return
    setPosterLoading(true)
    try {
      const poster = await generateMealPoster(meal)
      setPosterUrl(poster.dataUrl)
      setPosterOpen(true)
    } catch {
      toast({ title: '海报生成失败，请重试', tone: 'danger' })
    } finally {
      setPosterLoading(false)
    }
  }

  /** 保存海报到相册，再去微信里选这张照片发送 */
  const savePoster = async () => {
    if (!posterUrl || savingPoster) return
    setSavingPoster(true)
    try {
      await invokeNative('saveImageToPhotosAlbum', { dataUrl: posterUrl })
      setPosterOpen(false)
      toast({ title: '海报已存到相册，去微信发给朋友吧', tone: 'success' })
    } catch (error) {
      const message =
        error instanceof BridgeError && error.code === 'denied'
          ? '相册权限被拒绝，请在系统设置里开启'
          : '保存到相册失败，请重试'
      toast({ title: message, tone: 'danger' })
    } finally {
      setSavingPoster(false)
    }
  }

  /**
   * 外接 QQ 音乐（走「通用原子能力」连接器的 window.mcp，仅真机 APK 内可用）：
   * 检测到已安装就打开 QQ 音乐；未安装则提示。
   * 注意：只能把用户带到 QQ 音乐里，不能指定播放某首歌（那需要 QQ 音乐侧的合作协议）。
   */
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

  if (loading) {
    return (
      <div className="page">
        <div className="aspect-[4/3] w-full animate-pulse rounded-md bg-muted" />
      </div>
    )
  }

  if (!meal) {
    return (
      <div className="page">
        <EmptyState
          title="记录不存在"
          description="它可能已被删除"
          action={<Button onClick={() => navigate('/calendar', { replace: true })}>去日历看看</Button>}
        />
      </div>
    )
  }

  const total = mealCo2(meal)

  return (
    <div className="page">
      <MealThumb blob={meal.photo} alt={`${mealTypeName(meal.mealType)}照片`} className="aspect-[4/3] w-full" />

      <Card className="mt-3">
        <CardBody className="flex items-center justify-between">
          <div>
            <p className="text-body font-medium">
              {formatDayCN(meal.date)} {weekdayCN(meal.date)} · {mealTypeName(meal.mealType)}
            </p>
            <p className="mt-0.5 text-caption text-muted-foreground">
              {formatDateTime(new Date(meal.createdAt).toISOString())} 记录 ·{' '}
              {meal.recognizedBy === 'ai' ? 'AI 识别后确认' : '食材库手动确认'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-title font-semibold tabular-nums text-primary">{formatCo2(total)}</p>
            <p className="text-caption text-muted-foreground">kg CO₂e</p>
          </div>
        </CardBody>
      </Card>

      <h3 className="mb-2 mt-4 text-caption font-medium text-muted-foreground">食材明细</h3>
      <Card>
        <ul>
          {meal.items.map((item, index) => (
            <li key={`${item.foodId}_${index}`} className="list-row py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-body">{item.name}</span>
                {item.factor === 0 && (
                  <span className="text-caption text-muted-foreground">未收录 · 暂不计碳排放</span>
                )}
              </span>
              <span className="text-caption text-muted-foreground">{formatGrams(item.grams)}</span>
              <span className="w-16 text-right text-body font-medium tabular-nums">
                {item.factor > 0 ? formatCo2(itemCo2(item)) : '—'}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <p className="mt-3 text-caption text-muted-foreground">
        排放为全生命周期口径（生产、加工、运输到餐桌），因子取自公开研究综合值，
        保存在本机因子库中，可按你的口径校准。
      </p>

      <Button
        className="mt-4"
        variant="outline"
        block
        loading={posterLoading}
        onClick={() => void sharePoster()}
      >
        {!posterLoading && <Share2 className="size-4" aria-hidden />}
        分享海报给朋友
      </Button>

      <Button
        className="mt-2"
        variant="outline"
        block
        loading={openingQQMusic}
        onClick={() => void openQQMusic()}
      >
        {!openingQQMusic && <Music className="size-4" aria-hidden />}
        去 QQ 音乐
      </Button>

      <Button
        className="mt-2"
        variant="danger-ghost"
        block
        onClick={() => setConfirmOpen(true)}
      >
        <Trash2 className="size-4" aria-hidden />
        删除这餐记录
      </Button>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="删除这餐记录？"
        description="照片与碳排放数据会一起删除，且无法恢复。"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              取消
            </Button>
            <Button variant="danger" onClick={remove}>
              确认删除
            </Button>
          </>
        }
      />

      {/* 分享海报预览：保存到相册后去微信发送 */}
      <Dialog
        open={posterOpen}
        onClose={() => setPosterOpen(false)}
        title="分享海报"
        description="保存到相册后，在微信里选这张照片发给朋友"
      >
        {posterUrl && (
          <img
            src={posterUrl}
            alt="餐食分享海报"
            className="mx-auto max-h-[52vh] w-auto rounded-md border border-border"
          />
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setPosterOpen(false)}>
            关闭
          </Button>
          <Button loading={savingPoster} onClick={() => void savePoster()}>
            保存到相册
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
