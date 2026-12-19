import { useState, type Dispatch, type SetStateAction } from 'react'
import { Outlet, useOutletContext } from 'react-router-dom'

/**
 * 登录流程容器：登录页 + 两个协议页共用一份草稿（手机号 / 密码 / 验证码 / 模式 / 重发时间）。
 * 草稿只存内存：离开登录流程（含登录成功）或刷新即清空，不写 localStorage / URL / 日志
 * （口径见 app-creator-skill 的 references/14-phone-otp.md「登录页的隐私 / 用户协议」）。
 */
interface AuthDraft {
  phone: string
  password: string
  code: string
  mode: 'password' | 'otp'
  resendAt: number
}

interface AuthDraftContext {
  draft: AuthDraft
  setDraft: Dispatch<SetStateAction<AuthDraft>>
}

const EMPTY_DRAFT: AuthDraft = { phone: '', password: '', code: '', mode: 'password', resendAt: 0 }

export function AuthFlow() {
  const [draft, setDraft] = useState<AuthDraft>(EMPTY_DRAFT)

  return <Outlet context={{ draft, setDraft } satisfies AuthDraftContext} />
}

export function useAuthDraft() {
  return useOutletContext<AuthDraftContext>()
}
