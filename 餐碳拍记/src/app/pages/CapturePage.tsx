import { Camera, ImagePlus, Lightbulb, Lock, Sun } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import captureGuide from '@/assets/illustration-capture.svg'
import { usePageTitle } from '../layout/PageTitle'
import { BridgeError, invokeNative } from '@/shared/bridge'
import { compressPhoto, compressThumb } from '@/shared/lib/image'
import { createDraft } from '@/shared/lib/meal-db'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { useToast } from '@/shared/ui/Toast'

/** 拍照前指引：三条要点（俯拍整盘 / 光线 / 背景），配俯拍示意插画 */
const TIPS: { icon: typeof Camera; title: string; detail: string }[] = [
  { icon: Camera, title: '从斜上方俯拍', detail: '手机与桌面约 45°，把整盘食物拍进去，避免只拍到局部' },
  { icon: Sun, title: '光线充足再按快门', detail: '白天靠窗或开灯，避开食物上方的手影和餐具反光' },
  { icon: Lightbulb, title: '背景尽量简单', detail: '餐具摆整齐、桌面清一清，识别更准、回顾更好看' },
]

/**
 * 拍一顿：拍照 / 相册选图 → 压缩存草稿 → 进分析页。
 * 选图取消是用户主动行为，静默返回即可，不弹提示。
 */
export function CapturePage() {
  usePageTitle('拍一顿')
  const navigate = useNavigate()
  const { toast } = useToast()
  const [picking, setPicking] = useState(false)

  const pick = async (sourceType: 'camera' | 'album') => {
    setPicking(true)
    try {
      const { tempFilePaths } = await invokeNative('chooseImage', {
        count: 1,
        sourceType: [sourceType],
        sizeType: ['compressed'],
      })
      const path = tempFilePaths[0]
      if (!path) throw new Error('未获取到图片')
      const original = await fetch(path).then((response) => response.blob())
      const [photo, thumb] = await Promise.all([compressPhoto(original), compressThumb(original)])
      const draft = await createDraft({ photo, thumb })
      navigate(`/meal/new?draft=${draft.id}`)
    } catch (error) {
      if (error instanceof BridgeError && error.code === 'cancelled') return
      toast({ title: '照片获取失败，请重试', tone: 'danger' })
    } finally {
      setPicking(false)
    }
  }

  return (
    <div className="page">
      <img src={captureGuide} alt="从斜上方俯拍整盘食物的示意" className="mx-auto mt-2 w-full max-w-72" />

      <h2 className="mt-4 text-title font-semibold">这样拍，识别更准</h2>
      <Card className="mt-2">
        <ul>
          {TIPS.map(({ icon: Icon, title, detail }) => (
            <li key={title} className="list-row items-start py-3">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-medium">{title}</span>
                <span className="mt-0.5 block text-caption text-muted-foreground">{detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="mt-4 space-y-2">
        <Button size="lg" block loading={picking} onClick={() => pick('camera')}>
          <Camera className="size-5" aria-hidden />
          拍一张
        </Button>
        <Button size="lg" variant="outline" block disabled={picking} onClick={() => pick('album')}>
          <ImagePlus className="size-5" aria-hidden />
          从相册选择
        </Button>
      </div>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-caption text-muted-foreground">
        <Lock className="size-3.5" aria-hidden />
        照片与碳排放数据仅保存在本机
      </p>
    </div>
  )
}
