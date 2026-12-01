// 📸 포토존: 내 사진을 꾸며서 공부 인증서 그림을 만들고 저장 · 공유(페이스북 등) · 프로필 사진으로
// 들어오는 곳: 단원 졸업 · 승급 시험 통과 화면(🏅 인증서 만들기), 홈(📸 포토존)
// 그리기는 src/photoZone.ts (캔버스 1080×1350)
import { useEffect, useMemo, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { useApp } from '../ctx'
import { ED_INFO, EDITION, IS_KO } from '../edition'
import { SITE_URL } from '../config'
import { learningRecord, update, useStore } from '../store'
import { useAuth } from '../backend'
import { logoUri } from '../logos'
import { drawCert, FRAMES, H, loadCertFonts, STICKERS, TONE_LIST, TONES, W, type Frame, type Tone } from '../photoZone'
import { Elephant, TopBar } from '../ui'

export interface PhotoZoneProps {
  /** 무엇을 기념하는지: 단원 졸업 · 승급 · 지금까지 기록 */
  kind?: 'exam' | 'promo' | 'record'
  /** 단원 이름 (졸업) */
  title?: string
  /** 승급 전 계급 */
  tierNo?: number
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image()
    i.onload = () => resolve(i)
    i.onerror = reject
    i.src = src
  })
const ymd = (d = new Date()) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
/** 이 판의 주소 (페이스북 공유 링크) */
const appUrl = () => SITE_URL + (IS_KO ? '' : `${EDITION}/`)

/** 고른 사진을 너무 크지 않게 (긴 쪽 1600px) */
async function readPhoto(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const max = 1600
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * s)
    c.height = Math.round(img.naturalHeight * s)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return await loadImage(c.toDataURL('image/jpeg', 0.9))
  } finally {
    URL.revokeObjectURL(url)
  }
}
/** 사진 → 프로필용 정사각형 (가운데 · 얼굴 쪽으로 살짝 위) */
function squareOf(img: HTMLImageElement, size = 192): string {
  const w = img.naturalWidth
  const h = img.naturalHeight
  const side = Math.min(w, h)
  const c = document.createElement('canvas')
  c.width = c.height = size
  c.getContext('2d')!.drawImage(img, (w - side) / 2, (h - side) * 0.3, side, side, 0, 0, size, size)
  return c.toDataURL('image/jpeg', 0.85)
}
const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'))
const FILE = 'chang-certificate.png'

function download(blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = FILE
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
/** 휴대폰 공유 창(페이스북 · 인스타 · 메신저 …)으로. 안 되면 false */
async function shareImage(blob: Blob, text: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
      const data = await new Promise<string>((resolve, reject) => {
        const r = new FileReader()
        r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
        r.onerror = reject
        r.readAsDataURL(blob)
      })
      const { uri } = await Filesystem.writeFile({ path: FILE, data, directory: Directory.Cache })
      await Share.share({ files: [uri], text, url: appUrl() })
      return true
    } catch {
      return false
    }
  }
  const file = new File([blob], FILE, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text })
      return true
    } catch (e) {
      // 사용자가 공유 창을 닫음 → 실패 아님
      return (e as Error)?.name === 'AbortError'
    }
  }
  return false
}

export default function PhotoZone({ kind = 'record', title, tierNo }: PhotoZoneProps) {
  const s = useStore()
  const auth = useAuth()
  const { t } = useApp()
  const canvas = useRef<HTMLCanvasElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const rec = learningRecord(s)
  const lang = IS_KO ? '한국어' : ED_INFO.lang
  const defaultCaption =
    kind === 'exam' && title ? `${title} 졸업!` : kind === 'promo' && tierNo ? `${tierNo + 1}계급 승급!` : `${lang} 단어 ${rec.words.toLocaleString()}개 외웠어요`
  const [frame, setFrame] = useState<Frame>(kind === 'record' ? 'polaroid' : 'ribbon')
  const [tone, setTone] = useState<Tone>(s.theme === 'ocean' ? 'blue' : 'rose')
  const [stickers, setStickers] = useState<string[]>(['✨', '🎀'])
  const [caption, setCaption] = useState(defaultCaption)
  const [name, setName] = useState((auth.me?.name ?? s.nickname ?? '').trim() || 'Me')
  const [src, setSrc] = useState<'photo' | 'profile' | 'mascot'>(s.photo || auth.me?.avatar ? 'profile' : 'mascot')
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null)
  const [profileImg, setProfileImg] = useState<HTMLImageElement | null>(null)
  const [logo, setLogo] = useState<HTMLImageElement | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [fontsReady, setFontsReady] = useState(false)

  const mascotBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    loadCertFonts().then(() => setFontsReady(true))
    // 사진 대신 그릴 마스코트: 화면에 숨겨 그린 코끼리(나라 · 테마 색) SVG → 그림. 안 되면 앱 로고
    const svg = mascotBox.current?.querySelector('svg')
    const l = logoUri(EDITION, s.theme)
    const fromSvg = svg ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)) : null
    const fallback = () => (l ? loadImage(l).then(setLogo, () => {}) : undefined)
    if (fromSvg) loadImage(fromSvg).then(setLogo, fallback)
    else fallback()
  }, [])
  useEffect(() => {
    const p = auth.me?.avatar || s.photo
    if (!p) return setProfileImg(null)
    const img = new Image()
    img.crossOrigin = 'anonymous' // 로그인 사진(카카오 등)도 캔버스에 그릴 수 있게
    img.onload = () => setProfileImg(img)
    img.onerror = () => setProfileImg(null)
    img.src = p
  }, [s.photo, auth.me?.avatar])

  const shown = src === 'photo' ? photo : src === 'profile' ? profileImg : null
  const stats = useMemo(
    () => [`📚 단어 ${rec.words.toLocaleString()}`, `🔥 ${Math.max(1, rec.streak)}일`, ...(rec.rounds ? [`🎓 단원 ${rec.rounds}`] : [])],
    [rec.words, rec.streak, rec.rounds],
  )
  const sub = `${lang} · ${ED_INFO.app}`
  const brand = `${ED_INFO.app} · NeedsLab`

  useEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    try {
      drawCert(ctx, { frame, tone, photo: shown, logo, stickers, name, caption, sub, stats, date: ymd(), brand })
    } catch {
      // 다른 곳 사진(로그인 사진)이 캔버스를 막으면 사진 없이
      drawCert(ctx, { frame, tone, photo: null, logo, stickers, name, caption, sub, stats, date: ymd(), brand })
    }
  }, [frame, tone, shown, logo, stickers, name, caption, stats, fontsReady])

  const toggleSticker = (e: string) => setStickers((list) => (list.includes(e) ? list.filter((x) => x !== e) : list.length >= 6 ? list : [...list, e]))
  const blob = async () => {
    const c = canvas.current
    if (!c) throw new Error('no canvas')
    try {
      return await toBlob(c)
    } catch {
      // 로그인 사진 때문에 저장이 막히면 사진 없이 다시 그려서
      drawCert(c.getContext('2d')!, { frame, tone, photo: src === 'photo' ? photo : null, logo, stickers, name, caption, sub, stats, date: ymd(), brand })
      return await toBlob(c)
    }
  }
  const shareText = `${caption} — ${ED_INFO.app} ${appUrl()}`
  const flash = (m: string) => {
    setMsg(m)
    setTimeout(() => setMsg(''), 3500)
  }
  const onSave = async () => {
    setBusy(true)
    try {
      const b = await blob()
      if (Capacitor.isNativePlatform()) await shareImage(b, shareText)
      else {
        download(b)
        flash(t('pzSaved'))
      }
    } finally {
      setBusy(false)
    }
  }
  const onShare = async (facebook: boolean) => {
    setBusy(true)
    try {
      const b = await blob()
      if (await shareImage(b, shareText)) return
      // 공유 창이 없는 곳(컴퓨터 등): 사진 저장 + 페이스북 공유 창(앱 링크) 열기
      download(b)
      flash(t('pzFbHint'))
      if (facebook) window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(appUrl())}`, '_blank', 'noopener')
    } finally {
      setBusy(false)
    }
  }
  const onSetProfile = () => {
    const img = src === 'photo' ? photo : null
    if (!img) return
    update((st) => ({ ...st, photo: squareOf(img) }))
    flash(t('pzProfileSet'))
  }

  return (
    <div className="screen pz">
      <TopBar title={t('pzTitle')} sub={t('pzSub')} />
      <div ref={mascotBox} className="pz-mascot-src" aria-hidden="true">
        <Elephant size={600} acc="grad" mood="happy" />
      </div>
      <div className="pz-body">
        <div className="pz-preview">
          <canvas ref={canvas} width={W} height={H} aria-label={caption} />
        </div>
        {msg && (
          <p className="pz-msg" role="status">
            {msg}
          </p>
        )}
        <div className="pz-actions">
          <button className="btn btn-pink btn-block" disabled={busy} onClick={() => onShare(true)}>
            <span className="fb-logo" aria-hidden="true">
              f
            </span>{' '}
            {t('pzFacebook')}
          </button>
          <div className="pz-actions-row">
            <button className="btn btn-soft" disabled={busy} onClick={onSave}>
              {t('pzSave')}
            </button>
            <button className="btn btn-soft" disabled={busy} onClick={() => onShare(false)}>
              {t('pzShare')}
            </button>
          </div>
        </div>

        <section className="panel pz-panel">
          <h3 className="pz-h">{t('pzPhoto')}</h3>
          <div className="pz-chips">
            <button className={src === 'photo' ? 'cchip on' : 'cchip'} onClick={() => input.current?.click()}>
              {t('pzPick')}
            </button>
            {(s.photo || auth.me?.avatar) && (
              <button className={src === 'profile' ? 'cchip on' : 'cchip'} onClick={() => setSrc('profile')}>
                🙂 {t('pzProfile')}
              </button>
            )}
            <button className={src === 'mascot' ? 'cchip on' : 'cchip'} onClick={() => setSrc('mascot')}>
              🐘 {t('pzMascot')}
            </button>
          </div>
          {src === 'photo' && photo && (
            <button className="link-btn pz-profile" onClick={onSetProfile}>
              ✓ {t('pzSetProfile')}
            </button>
          )}
          <input
            ref={input}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                setPhoto(await readPhoto(f))
                setSrc('photo')
              } catch {
                /* 못 읽는 사진 */
              }
            }}
          />

          <h3 className="pz-h">{t('pzFrame')}</h3>
          <div className="pz-chips">
            {FRAMES.map((f) => (
              <button key={f} className={frame === f ? 'cchip on' : 'cchip'} onClick={() => setFrame(f)}>
                {t(({ ribbon: 'pzRibbon', polaroid: 'pzPolaroid', booth: 'pzBooth', film: 'pzFilm' } as const)[f])}
              </button>
            ))}
          </div>

          <h3 className="pz-h">{t('pzColor')}</h3>
          <div className="pz-tones" role="radiogroup" aria-label={t('pzColor')}>
            {TONE_LIST.map((k) => (
              <button
                key={k}
                role="radio"
                aria-checked={tone === k}
                aria-label={k}
                className={tone === k ? 'pz-tone on' : 'pz-tone'}
                style={{ background: `linear-gradient(135deg, ${TONES[k].a}, ${TONES[k].b})` }}
                onClick={() => setTone(k)}
              />
            ))}
          </div>

          <h3 className="pz-h">{t('pzSticker')}</h3>
          <div className="pz-stickers">
            {STICKERS.map((e) => (
              <button key={e} className={stickers.includes(e) ? 'pz-st on' : 'pz-st'} aria-pressed={stickers.includes(e)} onClick={() => toggleSticker(e)}>
                {e}
              </button>
            ))}
          </div>

          <label className="pz-h" htmlFor="pz-caption">
            {t('pzCaption')}
          </label>
          <input id="pz-caption" className="input" maxLength={40} value={caption} onChange={(e) => setCaption(e.target.value)} />
          <label className="pz-h" htmlFor="pz-name">
            {t('pzName')}
          </label>
          <input id="pz-name" className="input" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />
        </section>
      </div>
    </div>
  )
}
