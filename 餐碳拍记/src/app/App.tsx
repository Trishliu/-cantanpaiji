import { Navigate, Route, Routes } from 'react-router-dom'

import { AppShell } from './layout/AppShell'
import { AuthFlow } from './components/AuthFlow'
import { AnalyzePage } from './pages/AnalyzePage'
import { CalendarPage } from './pages/CalendarPage'
import { CapturePage } from './pages/CapturePage'
import { DayPage } from './pages/DayPage'
import { PrivacyPage, TermsPage } from './pages/LegalPages'
import { LoginPage } from './pages/LoginPage'
import { MealDetailPage } from './pages/MealDetailPage'
import { StatsPage } from './pages/StatsPage'
import { TodayPage } from './pages/TodayPage'

/**
 * App UI 路由表。新增页面：在 pages/ 下建文件 → 在这里挂一条 Route（不要在组件里内联定义页面）。
 *
 * 一级（Tab）页：/（今天）、/calendar（饮食日历）、/stats（碳排统计）——路径同步登记在
 * AppShell 的 ROOT_ROUTES（决定是否显示返回箭头）。
 * 二级页：/auth（手机号登录 + 两个协议页）、/capture（拍照指引）、/meal/new（食材分析）、
 * /meal/:id（餐食详情）、/day/:date（当日详情）。
 */
export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<TodayPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="capture" element={<CapturePage />} />
        <Route path="meal/new" element={<AnalyzePage />} />
        <Route path="meal/:id" element={<MealDetailPage />} />
        <Route path="day/:date" element={<DayPage />} />
        <Route path="auth" element={<AuthFlow />}>
          <Route index element={<LoginPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
