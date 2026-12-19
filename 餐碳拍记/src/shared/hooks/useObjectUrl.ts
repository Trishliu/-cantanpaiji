import { useEffect, useState } from 'react'

/**
 * Blob → object URL，blob 变化或组件卸载时自动 revoke。
 * 记录里的照片 / 缩略图都经它渲染，避免每个页面各写一份释放逻辑。
 */
export function useObjectUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>()

  useEffect(() => {
    if (!blob) {
      setUrl(undefined)
      return
    }
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [blob])

  return url
}
