// 손님 학습 기록 보관 화면 조각 — 처음 화면 '예전 기록 되살리기' · 홈 질문 · 설정 '기록 보관' · 설정 맨 아래 '내 기록 모두 지우기'
// 동작은 src/guestBackup.ts
import { useState } from 'react'
import type { StrKey } from '../i18n'
import { IS_KO } from '../edition'
import { resetAll, update, useStore } from '../store'
import { backendReady, deleteMyData, useAuth } from '../backend'
import { backupCode, backupOn, consentBackup, deleteGuestData, prettyCode, restoreBackup } from '../guestBackup'

type T = (k: StrKey) => string

/** 처음 화면: 작은 '예전 기록 되살리기' → 코드 넣기 */
export function RestoreLink({ t, onDone }: { t: T; onDone?: () => void }) {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  if (!backendReady) return null
  if (!open)
    return (
      <button className="link-btn center restore-link" onClick={() => setOpen(true)}>
        🔑 {t('restoreLink')}
      </button>
    )
  return (
    <div className="restore-box">
      <label className="label" htmlFor="restore-code">
        🔑 {t('backupCode')}
      </label>
      <div className="restore-row">
        <input
          id="restore-code"
          className="input num"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={16}
          placeholder="ABCD-EFGH-JK23"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        <button
          className="btn btn-pink sm"
          disabled={busy || code.replace(/[^A-Za-z0-9]/g, '').length < 12}
          onClick={async () => {
            setBusy(true)
            const r = await restoreBackup(code)
            setBusy(false)
            setMsg({ ok: r === 'ok', text: t(r === 'ok' ? 'restoreOk' : r === 'none' ? 'restoreNone' : r === 'bad' ? 'restoreBad' : 'restoreFail') })
            if (r === 'ok') onDone?.()
          }}
        >
          {t('restoreBtn')}
        </button>
      </div>
      {msg && <p className={msg.ok ? 'note center ok' : 'note center err'}>{msg.text}</p>}
    </div>
  )
}

/** 홈: 예전부터 쓰던 손님에게 한 번만 묻기 */
export function HomeBackupAsk({ t }: { t: T }) {
  const s = useStore()
  const auth = useAuth()
  if (!IS_KO || !backendReady || auth.status === 'in' || s.backupConsent !== null || !s.started) return null
  return (
    <section className="panel consent-card">
      <h2 className="h3">☁️ {t('backupTitle')}</h2>
      <p className="note">{t('backupAsk')}</p>
      <div className="consent-row">
        <button className="btn btn-pink sm" onClick={() => consentBackup(true)}>
          {t('backupYes')}
        </button>
        <button className="btn btn-soft sm" onClick={() => consentBackup(false)}>
          {t('backupNo')}
        </button>
      </div>
    </section>
  )
}

/** 설정 > 개인정보: 기록 보관 켜짐 · 되살리기 코드 · 그만하기 */
export function BackupPanel({ t }: { t: T }) {
  const s = useStore()
  const auth = useAuth()
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!IS_KO || !backendReady || auth.status === 'in') return null
  const on = backupOn(s)
  const code = on ? prettyCode(backupCode()) : ''
  return (
    <section className="panel form backup-panel">
      <span className="label">☁️ {t('backupTitle')}</span>
      {on ? (
        <>
          <p className="note">{t('backupIsOn')}</p>
          <div className="backup-code-row">
            <code className="backup-code num">{code}</code>
            <button
              className="btn btn-soft sm"
              onClick={() => {
                navigator.clipboard?.writeText(code).then(() => setCopied(true), () => {})
              }}
            >
              {copied ? '✓' : t('backupCopy')}
            </button>
          </div>
          <p className="note">{t('backupCodeHint')}</p>
          <button
            className="link-btn backup-stop"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              await deleteGuestData()
              setBusy(false)
              update((st) => ({ ...st, backupConsent: 'no' }))
            }}
          >
            {t('backupStop')}
          </button>
        </>
      ) : (
        <>
          <p className="note">{t('backupIsOff')}</p>
          <button className="btn btn-pink btn-block" onClick={() => consentBackup(true)}>
            ☁️ {t('backupYes')}
          </button>
        </>
      )}
    </section>
  )
}

/** 설정 맨 아래 작은 글씨: 내 기록 모두 지우기 (두 번 눌러야) — 이 폰 기록 + 서버 기록(손님 보관 · 로그인 계정) */
export function DeleteMine({ t, onDone }: { t: T; onDone: () => void }) {
  const auth = useAuth()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  return (
    <div className="delete-mine">
      <button
        className={confirm ? 'link-btn delete-mine-btn danger' : 'link-btn delete-mine-btn'}
        disabled={busy}
        onClick={async () => {
          if (!confirm) return setConfirm(true)
          setBusy(true)
          const guestOk = await deleteGuestData().catch(() => false)
          const accountOk = auth.status === 'in' ? await deleteMyData().catch(() => false) : true
          setBusy(false)
          setConfirm(false)
          if (!guestOk || !accountOk) return setMsg({ ok: false, text: t('deleteMineFail') })
          resetAll()
          // 다시 공부하면 보관할지 다시 물어봄
          update((st) => ({ ...st, backupConsent: null }))
          setMsg({ ok: true, text: t('deleteMineDone') })
          onDone()
        }}
      >
        {confirm ? t('deleteMineConfirm') : t('deleteMine')}
      </button>
      {msg && <p className={msg.ok ? 'note center ok' : 'note center err'}>{msg.text}</p>}
    </div>
  )
}
