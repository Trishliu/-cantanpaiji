import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { CalendarDays, ChartColumn, ChevronLeft, Leaf } from 'lucide-react'

import { cn } from '@/shared/lib/cn'
import { PageTitleProvider } from './PageTitle'
import { TopBleedScrim } from './TopBleedScrim'

/** 一级（Tab）路由：不显示返回按钮。新增 Tab 页时把路径加到这里 */
const ROOT_ROUTES = new Set(['/', '/calendar', '/stats'])

/** 底部导航：图标 + 文案，只做导航、不放动作入口 */
const TABS = [
  { to: '/', label: '今餐', icon: Leaf },
  { to: '/calendar', label: '日历', icon: CalendarDays },
  { to: '/stats', label: '统计', icon: ChartColumn },
] as const

/**
 * App UI 外壳：可滚动内容区 + **按需出现的**顶栏 + 底部 Tab。
 *
 * 顶栏只在当前页声明了标题时才渲染（页面调 `usePageTitle('任务列表')` 才出顶栏）；
 * 没有顶栏时，滚动容器把顶部安全区垫成页面主体背景色。
 * 底部 Tab 是一级入口（今餐 / 日历 / 统计），其余页面是二级页（顶栏带返回箭头）。
 */
export function AppShell() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const [pageTitle, setPageTitle] = useState<string>()
  const [topBleed, setTopBleed] = useState(false)

  const isRoot = ROOT_ROUTES.has(pathname)
  const hasHeader = pageTitle !== undefined

  // 「顶部穿透」与顶栏二选一：同时声明时穿透被顶栏盖住、不会生效——dev 环境提示一下
  useEffect(() => {
    if (import.meta.env.DEV && hasHeader && topBleed) {
      console.warn('[app-shell] 本页同时声明了顶栏标题与 useTopBleed()：要穿透就不要 usePageTitle()（顶栏会盖住穿透区）。')
    }
  }, [hasHeader, topBleed])

  return (
    <div className="flex h-screen-dvh flex-col bg-background text-foreground">
      {hasHeader && (
        <header className="z-20 shrink-0 border-b border-border bg-surface/95 backdrop-blur pt-safe-top">
          {/* px-4：与 .page 的内容左右对齐 */}
          <div className="flex min-h-12 items-center gap-2 px-4">
            {!isRoot && (
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="返回"
                className="-ml-2 flex size-11 items-center justify-center rounded-md text-foreground active:bg-accent"
              >
                <ChevronLeft className="size-6" />
              </button>
            )}
            <h1 className="flex-1 truncate text-title font-semibold">{pageTitle}</h1>
          </div>
        </header>
      )}

      {/* 无顶栏时顶部安全区由滚动容器垫成页面背景色；顶部穿透页去掉垫色 */}
      <main
        ref={mainRef}
        className={cn('min-h-0 flex-1 scroll-y', !hasHeader && !topBleed && 'safe-top-backdrop')}
      >
        <PageTitleProvider onChange={setPageTitle} onTopBleedChange={setTopBleed}>
          <Outlet />
        </PageTitleProvider>
      </main>

      {/* 穿透页：状态栏垫底渐变 */}
      {topBleed && !hasHeader && <TopBleedScrim key={pathname} scroller={mainRef} />}

      {/* 底部 Tab：底色与分隔线通宽、内容吃安全区 */}
      <nav className="shrink-0 border-t border-border bg-surface pb-safe-bottom" aria-label="主导航">
        <ul className="flex">
          {TABS.map(({ to, label, icon: Icon }) => (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-tap flex-col items-center justify-center gap-0.5 py-2 text-caption',
                    isActive ? 'text-primary' : 'text-muted-foreground',
                  )
                }
              >
                <Icon className="size-5" aria-hidden />
                <span>{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
