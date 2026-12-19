import { cn } from '@/shared/lib/cn'
import { useObjectUrl } from '@/shared/hooks/useObjectUrl'

/**
 * 餐食贴图：定尺寸容器 + object-cover 铺满（口径见 ui-design 02 §8）。
 * `tilt` 给一点随机小角度，让日历格子里的照片像"贴上去的"（贴纸感）。
 */
export function MealThumb({
  blob,
  alt = '餐食照片',
  tilt = 0,
  className,
}: {
  blob: Blob | undefined
  alt?: string
  /** 倾斜角度（deg），0 为不倾斜 */
  tilt?: number
  className?: string
}) {
  const url = useObjectUrl(blob)

  return (
    <div
      className={cn('overflow-hidden rounded-md bg-muted', className)}
      style={tilt ? { transform: `rotate(${tilt}deg)` } : undefined}
    >
      {url && <img src={url} alt={alt} className="size-full object-cover" />}
    </div>
  )
}
