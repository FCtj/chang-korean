// ✉️ 메일 가입 · 로그인 (아래에서 올라오는 창) + 메일의 '비밀번호 바꾸기' 링크로 들어왔을 때 새 비밀번호 창
// 가입: 메일 · 비밀번호(8자+) · 이름 → 서버가 '메일 확인'을 켜 두었으면 확인 메일 → 링크를 누르면 로그인
// 카카오(· Facebook)는 아래 '또는' 에 작게 — 예전에 카카오로 가입한 사람용
import { useState } from 'react'
import { useApp } from '../ctx'
import { useStore } from '../store'
import type { StrKey } from '../i18n'
import {
  endRecovery,
  FB_LOGIN_ON,
  resendConfirmEmail,
  sendPasswordReset,
  setNewPassword,
  signInEmailUser,
  signInWithFacebook,
  signInWithKakao,
  signUpWithEmail,
  useAuth,
  useProviders,
  type EmailAuthError,
} from '../backend'

const ERR_KEY: Record<EmailAuthError, StrKey> = {
  badLogin: 'errBadLogin',
  notConfirmed: 'errNotConfirmed',
  exists: 'errExists',
  tooMany: 'errTooMany',
  pwShort: 'errPwShort',
  emailBad: 'errEmailBad',
  mailFail: 'errMailFail',
  slow: 'errMailSlow',
  generic: 'errGeneric',
}

/** before: 카카오 · Facebook 으로 떠나기 직전 (처음 화면 선택 저장 등) · onDone: 메일로 로그인됐거나 확인 메일을 보내고 닫을 때 */
export default function EmailAuth({ onClose, start = 'signup', before, onDone }: { onClose: () => void; start?: 'signup' | 'login'; before?: () => void; onDone?: () => void }) {
  const { t } = useApp()
  const s = useStore()
  const p = useProviders()
  const [mode, setMode] = useState<'signup' | 'login' | 'forgot'>(start)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [name, setName] = useState(s.nickname)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [sent, setSent] = useState<'' | 'confirm' | 'reset'>('')
  const [again, setAgain] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setErr('')
    setBusy(true)
    const finish = () => {
      onDone?.()
      onClose()
    }
    try {
      if (mode === 'signup') {
        const r = await signUpWithEmail(email, pw, name)
        if (!r.ok) {
          setErr(t(ERR_KEY[r.error]))
          if (r.error === 'exists') setMode('login')
        } else if (r.needConfirm) setSent('confirm')
        else finish()
      } else if (mode === 'login') {
        const r = await signInEmailUser(email, pw)
        if (!r.ok) setErr(t(ERR_KEY[r.error]))
        else finish()
      } else {
        const r = await sendPasswordReset(email)
        if (!r.ok) setErr(t(ERR_KEY[r.error]))
        else setSent('reset')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet ea-sheet" role="dialog" aria-label={t('emailStart')} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" aria-hidden="true" />
        {sent ? (
          <div className="ea-sent">
            <span className="ea-sent-icon" aria-hidden="true">
              📬
            </span>
            <p className="ea-sent-text">{t(sent === 'confirm' ? 'emailCheckInbox' : 'pwResetSent')}</p>
            <p className="ea-mail num">{email.trim()}</p>
            {sent === 'confirm' && (
              <button
                className="link-btn"
                disabled={again}
                onClick={async () => {
                  const r = await resendConfirmEmail(email)
                  if (r.ok) setAgain(true)
                  else setErr(t(ERR_KEY[r.error]))
                }}
              >
                {again ? `✓ ${t('emailSentAgain')}` : t('emailResend')}
              </button>
            )}
            {err && <p className="ea-err">{err}</p>}
            <button
              className="btn btn-pink btn-block"
              onClick={() => {
                if (sent === 'confirm') onDone?.()
                onClose()
              }}
            >
              {t('ok')}
            </button>
          </div>
        ) : (
          <form className="ea-form" onSubmit={submit} noValidate>
            {mode !== 'forgot' ? (
              <div className="ea-tabs" role="tablist">
                {(['signup', 'login'] as const).map((m) => (
                  <button key={m} type="button" role="tab" aria-selected={mode === m} className={mode === m ? 'ea-tab on' : 'ea-tab'} onClick={() => (setMode(m), setErr(''))}>
                    {t(m === 'signup' ? 'emailSignup' : 'emailLogin')}
                  </button>
                ))}
              </div>
            ) : (
              <h2 className="h3">🔑 {t('pwForgot')}</h2>
            )}
            <label className="field">
              <span className="label">{t('emailLabel')}</span>
              <input className="input" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            {mode !== 'forgot' && (
              <label className="field">
                <span className="label">{t('pwLabel')}</span>
                <input className="input" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} required />
              </label>
            )}
            {mode === 'signup' && (
              <label className="field">
                <span className="label">{t('nicknamePlain')}</span>
                <input className="input" type="text" autoComplete="nickname" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            )}
            {err && (
              <p className="ea-err" role="alert">
                {err}
              </p>
            )}
            <button className="btn btn-pink btn-block btn-big" type="submit" disabled={busy}>
              {busy ? '…' : t(mode === 'signup' ? 'emailSignup' : mode === 'login' ? 'emailLogin' : 'pwSave')}
            </button>
            {mode === 'login' && (
              <button type="button" className="link-btn center" onClick={() => (setMode('forgot'), setErr(''))}>
                {t('pwForgot')}
              </button>
            )}
            {mode === 'forgot' && (
              <button type="button" className="link-btn center" onClick={() => (setMode('login'), setErr(''))}>
                ← {t('emailLogin')}
              </button>
            )}
            {mode !== 'forgot' && (p.kakao || FB_LOGIN_ON) && (
              <>
                <div className="ea-or">
                  <span>{t('orOther')}</span>
                </div>
                <div className="ea-social">
                  {p.kakao && (
                    <button type="button" className="kakao-btn" onClick={() => (before?.(), signInWithKakao())}>
                      💬 {t('kakaoLogin')}
                    </button>
                  )}
                  {FB_LOGIN_ON && p.facebook !== false && (
                    <button type="button" className="fb-btn" onClick={() => (before?.(), signInWithFacebook())}>
                      <span className="fb-logo" aria-hidden="true">
                        f
                      </span>{' '}
                      {t('fbLogin')}
                    </button>
                  )}
                </div>
              </>
            )}
          </form>
        )}
      </section>
    </div>
  )
}

/** 메일의 '비밀번호 바꾸기' 링크로 들어왔을 때 (App 전체 — 로그인된 채로 새 비밀번호) */
export function PasswordRecovery() {
  const { t } = useApp()
  const auth = useAuth()
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  if (!auth.recovery && !done) return null
  return (
    <div className="sheet-backdrop">
      <section className="sheet ea-sheet" role="dialog" aria-label={t('pwNew')}>
        <div className="sheet-handle" aria-hidden="true" />
        {done ? (
          <div className="ea-sent">
            <span className="ea-sent-icon" aria-hidden="true">
              ✅
            </span>
            <p className="ea-sent-text">{t('pwChanged')}</p>
            <button className="btn btn-pink btn-block" onClick={() => setDone(false)}>
              {t('ok')}
            </button>
          </div>
        ) : (
          <form
            className="ea-form"
            onSubmit={async (e) => {
              e.preventDefault()
              const r = await setNewPassword(pw)
              if (r.ok) setDone(true)
              else setErr(t(ERR_KEY[r.error]))
            }}
          >
            <h2 className="h3">🔑 {t('pwNew')}</h2>
            <label className="field">
              <span className="label">{t('pwLabel')}</span>
              <input className="input" type="password" autoComplete="new-password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
            </label>
            {err && <p className="ea-err">{err}</p>}
            <button className="btn btn-pink btn-block btn-big" type="submit">
              {t('pwSave')}
            </button>
            <button type="button" className="link-btn center" onClick={() => endRecovery()}>
              {t('later')}
            </button>
          </form>
        )}
      </section>
    </div>
  )
}

/** '✉️ 메일로 가입 · 로그인' 버튼 하나 — 누르면 위 창 (처음 화면 · 체험 · 소개 장면의 로그인 링크 자리) */
export function EmailEntry({ className = 'link-btn center', before, onDone, start, label }: { className?: string; before?: () => void; onDone?: () => void; start?: 'signup' | 'login'; label?: string }) {
  const { t } = useApp()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {label ?? t('emailStart')}
      </button>
      {open && <EmailAuth onClose={() => setOpen(false)} before={before} onDone={onDone} start={start} />}
    </>
  )
}
