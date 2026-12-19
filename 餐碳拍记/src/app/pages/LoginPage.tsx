import { ArrowRight, KeyRound, Leaf, MessageSquare } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import logo from '@/assets/logo.svg'
import { usePageTitle } from '../layout/PageTitle'
import { useAuthDraft } from '../components/AuthFlow'
import { isValidCNPhone } from '@/shared/auth/phone'
import { useAuth } from '@/shared/auth/AuthProvider'
import { Button } from '@/shared/ui/Button'
import { Card, CardBody } from '@/shared/ui/Card'
import { Input } from '@/shared/ui/Input'
import { useToast } from '@/shared/ui/Toast'

const RESEND_SECONDS = 60

/**
 * 登录页：手机号双模式（密码登录 / 验证码登录，同一表单切换）。
 * 未注册手机号用验证码即自动建号；建号后若没设过密码，进入设置密码 + 昵称的首次引导。
 */
export function LoginPage() {
  usePageTitle('登录')
  const navigate = useNavigate()
  const { toast } = useToast()
  const { draft, setDraft } = useAuthDraft()
  const {
    user,
    ready,
    available,
    signInWithPassword,
    signInWithOtp,
    verifyOtp,
    setPassword,
    updateNickname,
    markPasswordSet,
  } = useAuth()

  const [step, setStep] = useState<'form' | 'onboard'>('form')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [countdown, setCountdown] = useState(() =>
    Math.max(0, Math.ceil((draft.resendAt - Date.now()) / 1000)),
  )
  const [newPassword, setNewPassword] = useState('')
  const [nickname, setNickname] = useState('')

  /* 重发倒计时：基于 draft.resendAt 绝对时间，离开/返回都不重置 */
  useEffect(() => {
    if (countdown <= 0) return
    const timer = window.setTimeout(() => {
      const remaining = Math.max(0, Math.ceil((draft.resendAt - Date.now()) / 1000))
      setCountdown(remaining)
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [countdown, draft.resendAt])

  /* 已登录：设过密码的直接进应用；没设过（验证码新建的号）进首次引导 */
  useEffect(() => {
    if (!user) return
    if (user.user_metadata?.password_set) {
      navigate(-1)
    } else {
      setStep('onboard')
    }
  }, [user, navigate])

  /* 后端未启用：显示开通提示，不出表单 */
  if (!available) {
    return (
      <div className="page">
        <Card className="mt-6">
          <CardBody className="text-center">
            <p className="text-body font-medium">账号服务开通中</p>
            <p className="mt-1 text-caption text-muted-foreground">
              后端尚未启用，暂时无法登录；本地记录功能不受影响。
            </p>
          </CardBody>
        </Card>
      </div>
    )
  }

  const isOtp = draft.mode === 'otp'
  const phoneValid = isValidCNPhone(draft.phone)

  const submitPassword = async () => {
    setSubmitting(true)
    setError(undefined)
    setNotice(undefined)
    try {
      await signInWithPassword(draft.phone, draft.password)
      // 登录成功后由 user 变化统一处理跳转 / 引导
    } catch (submitError) {
      setError((submitError as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  const sendCode = async () => {
    setSubmitting(true)
    setError(undefined)
    setNotice(undefined)
    try {
      await signInWithOtp(draft.phone)
      const resendAt = Date.now() + RESEND_SECONDS * 1000
      setDraft((current) => ({ ...current, resendAt }))
      setCountdown(RESEND_SECONDS)
      setNotice('验证码已发送，注意查收短信')
    } catch (submitError) {
      setError((submitError as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  const submitCode = async () => {
    setSubmitting(true)
    setError(undefined)
    setNotice(undefined)
    try {
      await verifyOtp(draft.phone, draft.code)
    } catch (submitError) {
      setError((submitError as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  const submitOnboard = async () => {
    if (newPassword.length < 6) {
      setError('密码至少 6 位')
      return
    }
    setSubmitting(true)
    setError(undefined)
    try {
      await setPassword(newPassword)
      if (nickname.trim()) {
        await updateNickname(nickname)
      }
      await markPasswordSet()
      toast({ title: '设置完成，欢迎使用餐碳拍记', tone: 'success' })
      navigate(-1)
    } catch (submitError) {
      setError((submitError as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  /* ---------- 首次引导：设置密码 + 昵称 ---------- */
  if (step === 'onboard') {
    return (
      <div className="page">
        <header className="pt-2">
          <h2 className="text-title font-semibold">设置密码</h2>
          <p className="mt-1 text-caption text-muted-foreground">
            账号已创建。设个密码，以后可以用手机号 + 密码直接登录
          </p>
        </header>
        <Card className="mt-4">
          <CardBody className="space-y-3">
            <Input
              label="密码（至少 6 位）"
              type="password"
              placeholder="请输入密码"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
            <Input
              label="昵称（可选）"
              placeholder="怎么称呼你？"
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
            />
            {error && <p className="text-caption text-danger">{error}</p>}
            <Button size="lg" block loading={submitting} onClick={() => void submitOnboard()}>
              完成，进入应用
            </Button>
          </CardBody>
        </Card>
      </div>
    )
  }

  /* ---------- 登录表单 ---------- */
  return (
    <div className="page">
      <header className="flex flex-col items-center pt-4">
        <img src={logo} alt="" className="size-14" />
        <h2 className="mt-2 text-title font-semibold">登录餐碳拍记</h2>
        <p className="mt-1 text-caption text-muted-foreground">
          记录每一餐的碳排放，走向可持续未来
        </p>
      </header>

      <Card className="mt-5">
        <CardBody className="space-y-3">
          <Input
            label="手机号"
            inputMode="numeric"
            placeholder="请输入 11 位手机号"
            maxLength={11}
            value={draft.phone}
            onChange={(event) =>
              setDraft((current) => ({ ...current, phone: event.target.value.replace(/\D/g, '') }))
            }
            hint={draft.phone.length > 0 && !phoneValid ? '请输入 11 位大陆手机号' : undefined}
          />

          {isOtp ? (
            <div>
              <Input
                label="验证码"
                inputMode="numeric"
                placeholder="6 位验证码"
                maxLength={6}
                value={draft.code}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, code: event.target.value.replace(/\D/g, '') }))
                }
              />
              <div className="mt-2 flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!phoneValid || countdown > 0 || submitting}
                  onClick={() => void sendCode()}
                >
                  <MessageSquare className="size-4" aria-hidden />
                  {countdown > 0 ? `${countdown} 秒后重发` : '获取验证码'}
                </Button>
              </div>
            </div>
          ) : (
            <Input
              label="密码"
              type="password"
              placeholder="请输入密码"
              value={draft.password}
              onChange={(event) => setDraft((current) => ({ ...current, password: event.target.value }))}
            />
          )}

          {error && <p className="text-caption text-danger">{error}</p>}
          {notice && !error && (
            <p className="flex items-center gap-1.5 text-caption text-success">
              <Leaf className="size-3.5" aria-hidden />
              {notice}
            </p>
          )}

          <Button
            size="lg"
            block
            loading={submitting}
            disabled={!ready || !phoneValid || (isOtp ? draft.code.length !== 6 : draft.password.length === 0)}
            onClick={() => void (isOtp ? submitCode() : submitPassword())}
          >
            {isOtp ? '登录 / 注册' : '登录'}
            <ArrowRight className="size-4" aria-hidden />
          </Button>

          {/* 模式切换：只切模式，不清空已填内容、不发请求 */}
          <button
            type="button"
            onClick={() => {
              setDraft((current) => ({
                ...current,
                mode: current.mode === 'password' ? 'otp' : 'password',
              }))
              setError(undefined)
              setNotice(undefined)
            }}
            className="flex w-full items-center justify-center gap-1.5 py-1 text-caption text-primary"
          >
            <KeyRound className="size-3.5" aria-hidden />
            {isOtp ? '已有账号？用密码登录' : '还没有账号？用验证码注册 / 登录'}
          </button>
        </CardBody>
      </Card>

      <p className="mt-4 text-center text-caption text-muted-foreground">
        登录即代表同意
        <Link to="/auth/terms" className="px-0.5 text-primary underline-offset-2 hover:underline">
          《用户协议》
        </Link>
        和
        <Link to="/auth/privacy" className="px-0.5 text-primary underline-offset-2 hover:underline">
          《隐私政策》
        </Link>
      </p>
    </div>
  )
}
