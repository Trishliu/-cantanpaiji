import type { ReactNode } from 'react'

import { usePageTitle } from '../layout/PageTitle'

/**
 * 协议页（用户协议 / 隐私政策）：普通二级页，路由注册在 AppShell 内。
 * usePageTitle 让 AppShell 渲染标准顶栏（标题 + 返回箭头），正文由滚动容器滚动。
 */
export function LegalPage({
  title,
  updatedAt,
  children,
}: {
  title: string
  updatedAt?: string
  children: ReactNode
}) {
  usePageTitle(title)

  return (
    <div className="page">
      {updatedAt && <p className="pb-3 text-caption text-muted-foreground">更新日期：{updatedAt}</p>}
      <article className="space-y-3 text-body [&>h2]:pt-2 [&>h2]:text-title [&>h2]:font-semibold">
        {children}
      </article>
    </div>
  )
}
