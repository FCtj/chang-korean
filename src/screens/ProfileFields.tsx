// 프로필: 내 사진 · 성별 (성별에 따라 테마가 바뀜: 여자 = 분홍, 남자 = 블랙)
import { useRef, useState } from 'react'
import { PUBLIC_PROFILE } from '../config'
import { useApp } from '../ctx'
import { setGender, update, useStore, type Gender } from '../store'
import { isUploadedAvatar, resetAvatar, uploadAvatar, useAuth } from '../backend'
import { Avatar } from '../ui'

/** 고른 사진을 가운데(얼굴 쪽으로 살짝 위) 정사각형으로 잘라 작게 줄임 */
export async function shrinkPhoto(file: File, size = 192): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = reject
      i.src = url
    })
    const w = img.naturalWidth
    const h = img.naturalHeight
    const side = Math.min(w, h)
    const c = document.createElement('canvas')
    c.width = c.height = size
    const ctx = c.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.drawImage(img, (w - side) / 2, (h - side) * 0.3, side, side, 0, 0, size, size)
    return c.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** 내 사진 고르기 — 로그인 안 함: 이 기기에만 저장 · 로그인함: 서버에 올려 다른 기기 · 랭킹에도 (src/backend.ts uploadAvatar) */
export function PhotoPicker({ name }: { name: string }) {
  const s = useStore()
  const auth = useAuth()
  const { t } = useApp()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [fail, setFail] = useState(false)
  const online = auth.status === 'in' && !!auth.me
  const photo = online ? auth.me!.avatar : s.photo
  /** 되돌리기 · 빼기 단추: 로그인했으면 내가 올린 사진일 때만(→ 카카오 등 로그인 사진으로) */
  const canRemove = online ? isUploadedAvatar(auth.me!.avatar) : !!s.photo
  const remove = async () => {
    if (!online) return update((st) => ({ ...st, photo: '' }))
    setBusy(true)
    setFail(!(await resetAvatar()))
    setBusy(false)
  }
  return (
    <div className="photo-picker">
      <button type="button" className="photo-circle" onClick={() => input.current?.click()} aria-label={photo ? t('changePhoto') : t('addPhoto')}>
        {photo ? <Avatar src={photo} name={name} size={76} /> : <span className="photo-empty" aria-hidden="true">📷</span>}
        <span className="photo-plus" aria-hidden="true">
          {photo ? '✎' : '+'}
        </span>
      </button>
      <div className="photo-side">
        <button type="button" className="btn btn-soft sm" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? '…' : photo ? t('changePhoto') : t('addPhoto')}
        </button>
        {canRemove && (
          <button type="button" className="link-btn" disabled={busy} onClick={remove}>
            {online ? t('photoBack') : t('removePhoto')}
          </button>
        )}
        {fail && <span className="note err">{t('photoUpFail')}</span>}
        {PUBLIC_PROFILE && !fail && <span className="note">{t('photoHint')}</span>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setBusy(true)
          setFail(false)
          try {
            if (online) setFail(!(await uploadAvatar(await shrinkPhoto(file, 320))))
            else {
              const small = await shrinkPhoto(file)
              update((st) => ({ ...st, photo: small }))
            }
          } catch {
            /* 못 읽는 사진이면 그냥 무시 */
          } finally {
            setBusy(false)
          }
        }}
      />
    </div>
  )
}

export function GenderPicker() {
  const s = useStore()
  const { t } = useApp()
  const opts: { id: Gender; icon: string; label: string }[] = [
    { id: 'f', icon: '👩', label: t('female') },
    { id: 'm', icon: '👨', label: t('male') },
  ]
  return (
    <div className="gender-picker" role="radiogroup" aria-label={t('gender')}>
      {opts.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={s.gender === o.id} className={`gender-btn g-${o.id} ${s.gender === o.id ? 'on' : ''}`} onClick={() => setGender(o.id)}>
          <span className="gender-icon" aria-hidden="true">
            {o.icon}
          </span>
          <span>{o.label}</span>
          <span className="gender-swatch" aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}
