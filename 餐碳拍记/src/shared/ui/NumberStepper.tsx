import { Minus, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'

import { cn } from '@/shared/lib/cn'

/**
 * 克重步进器：[-] 数值 [+]。数值可直接输入（inputMode=numeric 唤起数字键盘）。
 * 步进 10g、可点区域 ≥44px；数值非法时回退到上一个合法值。
 */
export function NumberStepper({
  value,
  onChange,
  step = 10,
  min = 5,
  max = 3000,
  className,
}: {
  value: number
  onChange: (value: number) => void
  step?: number
  min?: number
  max?: number
  className?: string
}) {
  const [draft, setDraft] = useState(String(value))

  useEffect(() => {
    setDraft(String(value))
  }, [value])

  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next)))

  const commit = (text: string) => {
    const parsed = Number(text)
    if (Number.isFinite(parsed) && parsed > 0) {
      onChange(clamp(parsed))
    } else {
      setDraft(String(value))
    }
  }

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <button
        type="button"
        aria-label="减少克重"
        onClick={() => onChange(clamp(value - step))}
        className="flex size-11 items-center justify-center rounded-md border border-border bg-surface text-foreground active:bg-accent"
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value.replace(/[^\d]/g, ''))}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit((event.target as HTMLInputElement).value)
        }}
        inputMode="numeric"
        aria-label="克重（克）"
        className="h-11 w-16 rounded-md border border-input bg-surface text-center text-body text-surface-foreground"
      />
      <button
        type="button"
        aria-label="增加克重"
        onClick={() => onChange(clamp(value + step))}
        className="flex size-11 items-center justify-center rounded-md border border-border bg-surface text-foreground active:bg-accent"
      >
        <Plus className="size-4" aria-hidden />
      </button>
      <span className="pl-0.5 text-caption text-muted-foreground">g</span>
    </div>
  )
}
