// 📸 포토존: 내 사진을 꾸며서 공부 인증서 그림을 만들고 저장 · 공유(페이스북 등) · 프로필 사진으로
// 들어오는 곳: 단원 졸업 · 승급 시험 통과 화면(🏅 인증서 만들기), 홈(📸 포토존), 랭킹(📸 자랑하기)
// 화면은 휴대폰 사진 편집 앱처럼: 위 = 닫기 · 되돌리기 · 자랑하기, 가운데 = 그림(늘 보임), 아래 = 고를 것 줄 + 도구 탭
// 그리기는 src/photoZone.ts (캔버스 1080×1350)
// 스티커 · 도장은 미리보기 위에서 손가락으로 끌어 옮기고, ↻ 손잡이(또는 두 손가락)로 크기 · 기울기를 바꿈
//   손잡이 · 테두리는 화면(DOM)에만 있고 저장하는 그림에는 안 들어감
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Capacitor } from '@capacitor/core'
import { useApp } from '../ctx'
import { ED_INFO, EDITION, IS_KO } from '../edition'
import { appUrlOf } from '../config'
import { learningRecord, update, useStore } from '../store'
import { countryOf, uploadAvatar, useAuth } from '../backend'
import { logoUri } from '../logos'
import {
  clearStampCache,
  decoBox,
  DECO_SIZE,
  defaultDecos,
  drawCert,
  drawStampThumb,
  FRAMES,
  H,
  loadCertFonts,
  STAMPS,
  STICKERS,
  TONE_LIST,
  TONES,
  W,
  type Deco,
  type Frame,
  type StampInfo,
  type StampKind,
  type Tone,
  type CertData,
} from '../photoZone'
import { Elephant, Icon } from '../ui'
import needslabMark from '../assets/brand/needslab-mark.svg?raw'

/** 랭킹에서 '자랑하기'로 들어올 때 내 순위 */
export interface RankBrag {
  n: number
  points: number
  period: 'today' | 'month'
  /** 'country' 면 그 나라 안 순위 */
  scope: 'country' | 'all'
  country?: string
}
export interface PhotoZoneProps {
  /** 무엇을 기념하는지: 단원 졸업 · 승급 · 랭킹 · 지금까지 기록 */
  kind?: 'exam' | 'promo' | 'record' | 'rank'
  /** 단원 이름 (졸업) */
  title?: string
  /** 승급 전 계급 */
  tierNo?: number
  rank?: RankBrag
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
const appUrl = () => appUrlOf(IS_KO ? 'ko' : EDITION)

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

/** 문구 = 앱에 쌓인 기록으로 정말 해낸 것만 (사용자가 글을 쓰지 않음). 첫 번째가 처음 고른 문구 */
/** 랭킹 순위 한 줄 (예: '이번 달 라오스 랭킹 2위!') */
const rankLine = (r: RankBrag) => `${r.period === 'today' ? '오늘' : '이번 달'} ${r.scope === 'country' && r.country ? `${countryOf(r.country).ko} ` : ''}랭킹 ${r.n}위!`
function achievements(kind: PhotoZoneProps['kind'], title: string | undefined, tierNo: number | undefined, rec: ReturnType<typeof learningRecord>, lang: string, rank?: RankBrag): string[] {
  const out: string[] = []
  if (kind === 'rank' && rank) out.push(rankLine(rank))
  if (kind === 'exam' && title) out.push(`${title} 졸업!`)
  if (kind === 'promo' && tierNo) out.push(`${tierNo + 1}계급 승급!`)
  if (rec.words > 0) out.push(`${lang} 단어 ${rec.words.toLocaleString()}개 외웠어요`)
  if (rec.rounds > 0) out.push(`단원 ${rec.rounds}개 졸업했어요`)
  if (rec.streak >= 2) out.push(`${rec.streak}일 연속 공부 중!`)
  if (rec.days >= 2) out.push(`${rec.days}일 동안 공부했어요`)
  if (rec.minutes >= 10) {
    const h = Math.floor(rec.minutes / 60)
    const m = rec.minutes % 60
    out.push(`모두 ${[h ? `${h}시간` : '', m ? `${m}분` : ''].filter(Boolean).join(' ')} 공부했어요`)
  }
  if (rec.tier > 1 && kind !== 'promo') out.push(`${rec.tier}계급 달성!`)
  if (!out.length) out.push(`${lang} 공부를 시작했어요`)
  return out
}

/** 인증서 번호: 앱 · 날짜 · 이 기기로 정해짐 (같은 날 다시 만들어도 같음) */
function certNo(date: string): string {
  let dev = ''
  try {
    dev = localStorage.getItem('chang-device-id') ?? ''
  } catch {
    /* 저장소 없음 */
  }
  let h = 7
  for (const ch of dev + date) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const pre = ({ ko: 'CK', ja: 'CJ', en: 'CE', lo: 'CL' } as Record<string, string>)[IS_KO ? 'ko' : EDITION] ?? 'CK'
  return `${pre}-${date.replace(/\D/g, '')}-${String(h % 10000).padStart(4, '0')}`
}
const clampDeco = (d: Deco): Deco => {
  const s = Math.min(900, Math.max(40, d.s))
  let r = ((((d.r + 180) % 360) + 360) % 360) - 180
  if (Math.abs(r) < 2.5) r = 0 // 거의 똑바르면 똑바로
  return { ...d, s, r, x: Math.min(W, Math.max(0, d.x)), y: Math.min(H, Math.max(0, d.y)) }
}
type Pt = { x: number; y: number }
interface Gesture {
  id: number
  mode: 'move' | 'turn'
  pts: Map<number, Pt>
  start: Deco
  p0: Pt
  dist0: number
  ang0: number
}
const mid = (pts: Pt[]): Pt => ({ x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length })

function StampThumb({ kind, info, color, ready }: { kind: StampKind; info: StampInfo; color: string; ready: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) drawStampThumb(ref.current, kind, info, color)
  }, [kind, info.lang, info.name, info.date, info.app, color, ready])
  return <canvas ref={ref} width={132} height={132} aria-hidden="true" />
}

/** 프레임 고르기 칸: 지금 사진 · 문구로 그 프레임을 작게 그려 보여 줌 (사진 앱의 필터 줄처럼) */
function FrameThumb({ data }: { data: CertData }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const id = requestAnimationFrame(() => {
      ctx.save()
      ctx.setTransform(c.width / W, 0, 0, c.width / W, 0, 0)
      try {
        drawCert(ctx, data)
      } catch {
        drawCert(ctx, { ...data, photo: null })
      }
      ctx.restore()
    })
    return () => cancelAnimationFrame(id)
  }, [data])
  return <canvas ref={ref} width={144} height={180} aria-hidden="true" />
}

type Tab = 'frame' | 'stamp' | 'sticker' | 'text' | 'photo' | 'color'
const TABS: { id: Tab; icon: string; label: 'pzFrame' | 'pzTabStamp' | 'pzSticker' | 'pzTabText' | 'pzPhoto' | 'pzColor' }[] = [
  { id: 'frame', icon: '🖼️', label: 'pzFrame' },
  { id: 'stamp', icon: '🔖', label: 'pzTabStamp' },
  { id: 'sticker', icon: '😊', label: 'pzSticker' },
  { id: 'text', icon: '🏆', label: 'pzTabText' },
  { id: 'photo', icon: '📷', label: 'pzPhoto' },
  { id: 'color', icon: '🎨', label: 'pzColor' },
]
/** 되돌리기용으로 남기는 한 장면 */
interface Snap {
  frame: Frame
  tone: Tone
  decos: Deco[]
  caption: string
  custom: boolean
}

export default function PhotoZone({ kind = 'record', title, tierNo, rank }: PhotoZoneProps) {
  const s = useStore()
  const auth = useAuth()
  const { t, pop } = useApp()
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const rec = learningRecord(s)
  const lang = IS_KO ? '한국어' : ED_INFO.lang
  const achv = achievements(kind, title, tierNo, rec, lang, rank)
  // 처음 도장: 기록 = 참 잘했어요 · 시험 통과 = 합격 · 랭킹 3위 안 = 금 메달
  const main: 'good' | 'pass' | 'gold' = kind === 'rank' ? (rank && rank.n <= 3 ? 'gold' : 'good') : kind === 'record' ? 'good' : 'pass'
  const firstFrame: Frame = kind === 'record' ? 'polaroid' : 'ribbon'
  const [frame, setFrame] = useState<Frame>(firstFrame)
  const [tone, setTone] = useState<Tone>(s.theme === 'ocean' ? 'blue' : 'rose')
  const [decos, setDecos] = useState<Deco[]>(() => defaultDecos(firstFrame, main))
  /** 사용자가 꾸미기를 건드렸는지 (안 건드렸으면 프레임을 바꿀 때 그 프레임의 처음 꾸미기로) */
  const [custom, setCustom] = useState(false)
  const [sel, setSel] = useState<number | null>(null)
  const [tab, setTab] = useState<Tab>('frame')
  const [sheet, setSheet] = useState(false)
  const nextId = useRef(100)
  const [captionPick, setCaption] = useState(achv[0])
  // 기록이 바뀌어 고른 문구가 목록에 없으면 첫 번째로
  const caption = achv.includes(captionPick) ? captionPick : achv[0]
  // 이름은 내 정보(로그인 이름 · 닉네임) 그대로 — 바꾸려면 설정 → 내 정보
  const name = (auth.me?.name ?? s.nickname ?? '').trim() || 'Me'
  const [src, setSrc] = useState<'photo' | 'profile' | 'mascot'>(s.photo || auth.me?.avatar ? 'profile' : 'mascot')
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null)
  const [profileImg, setProfileImg] = useState<HTMLImageElement | null>(null)
  const [logo, setLogo] = useState<HTMLImageElement | null>(null)
  const [appIcon, setAppIcon] = useState<HTMLImageElement | null>(null)
  const [lab, setLab] = useState<HTMLImageElement | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [fontsReady, setFontsReady] = useState(false)
  const [pw, setPw] = useState(0)

  const mascotBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    loadCertFonts().then(() => {
      clearStampCache()
      setFontsReady(true)
    })
    // 사진 대신 그릴 마스코트: 화면에 숨겨 그린 코끼리(나라 · 테마 색) SVG → 그림. 안 되면 앱 로고
    const svg = mascotBox.current?.querySelector('svg')
    const l = logoUri(EDITION, s.theme)
    const fromSvg = svg ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)) : null
    const fallback = () => (l ? loadImage(l).then(setLogo, () => {}) : undefined)
    if (fromSvg) loadImage(fromSvg).then(setLogo, fallback)
    else fallback()
    // 아래쪽 줄: 앱 아이콘(일본어 · 영어 · 라오스어판 로고, 한국어판은 코끼리) · 니즈랩 로고
    if (l) loadImage(l).then(setAppIcon, () => {})
    loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(needslabMark)).then(setLab, () => {})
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
  // 그림 크기: 가운데 칸(위 · 아래 도구 사이)에 4:5 로 꽉 차게
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const on = () => setPw(Math.max(120, Math.floor(Math.min(el.clientWidth - 24, ((el.clientHeight - 20) * W) / H))))
    on()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', on)
      return () => window.removeEventListener('resize', on)
    }
    const ro = new ResizeObserver(on)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const k = pw / W

  const shown = src === 'photo' ? photo : src === 'profile' ? profileImg : null
  const stats = useMemo(
    // 0 인 것은 빼고 (있는 기록만). 랭킹에서 오면 순위 · 점수부터
    () => [
      ...(kind === 'rank' && rank ? [`🏆 ${rank.n}위`, `⭐ ${rank.points.toLocaleString()}`] : []),
      ...(rec.words ? [`📚 단어 ${rec.words.toLocaleString()}`] : []),
      ...(rec.streak ? [`🔥 ${rec.streak}일 연속`] : []),
      ...(rec.rounds && kind !== 'rank' ? [`🎓 단원 ${rec.rounds}`] : []),
    ],
    [kind, rank, rec.words, rec.streak, rec.rounds],
  )
  const sub = `${lang} · ${ED_INFO.app}`
  const date = ymd()
  const no = useMemo(() => certNo(date), [date])
  const stamp: StampInfo = useMemo(() => ({ lang: EDITION === 'ja' ? 'ja' : EDITION === 'en' ? 'en' : 'ko', name, date, app: ED_INFO.app }), [name, date])
  const data = (p: HTMLImageElement | null): CertData => ({ frame, tone, photo: p, logo, decos, stamp, name, caption, sub, stats, date, app: ED_INFO.app, appIcon, lab, no })
  // 프레임 고르기 칸의 작은 그림 (꾸미기 없이 — 끄는 동안 다시 그리지 않게)
  const thumbData = useMemo(
    () => ({ frame, tone, photo: shown, logo, decos: [], stamp, name, caption, sub, stats, date, app: ED_INFO.app, appIcon, lab, no }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tone, shown, logo, stamp, name, caption, stats, appIcon, lab, fontsReady],
  )

  // 그리기 (끄는 동안 너무 자주 그리지 않게 한 화면에 한 번)
  useEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const raf = requestAnimationFrame(() => {
      try {
        drawCert(ctx, data(shown))
      } catch {
        // 다른 곳 사진(로그인 사진)이 캔버스를 막으면 사진 없이
        drawCert(ctx, data(null))
      }
    })
    return () => cancelAnimationFrame(raf)
  }, [frame, tone, shown, logo, appIcon, lab, decos, stamp, name, caption, stats, fontsReady])

  // ── 되돌리기 (↶) ──
  const decosRef = useRef(decos)
  decosRef.current = decos
  const hist = useRef<Snap[]>([])
  const [histN, setHistN] = useState(0)
  const commit = () => {
    hist.current = [...hist.current.slice(-29), { frame, tone, decos: decosRef.current, caption, custom }]
    setHistN(hist.current.length)
  }
  const undo = () => {
    const last = hist.current.pop()
    setHistN(hist.current.length)
    if (!last) return
    setFrame(last.frame)
    setTone(last.tone)
    setDecos(last.decos)
    setCaption(last.caption)
    setCustom(last.custom)
    setSel(null)
  }

  const pickFrame = (f: Frame) => {
    if (f === frame) return
    commit()
    setFrame(f)
    if (!custom) {
      setDecos(defaultDecos(f, main))
      setSel(null)
    }
  }
  const pickTone = (v: Tone) => {
    if (v === tone) return
    commit()
    setTone(v)
  }
  const pickCaption = (v: string) => {
    if (v === caption) return
    commit()
    setCaption(v)
  }
  const change = (id: number, f: (d: Deco) => Deco) => {
    setCustom(true)
    setDecos((list) => list.map((d) => (d.id === id ? clampDeco(f(d)) : d)))
  }
  /** 아래 도구 단추(−/+/↺/↻): 한 번 누를 때마다 되돌리기 한 칸 */
  const tool = (id: number, f: (d: Deco) => Deco) => {
    commit()
    change(id, f)
  }
  const add = (kind: Deco['kind'], v: string) => {
    commit()
    const n = decos.length
    const id = nextId.current++
    // 가운데 둘레에 조금씩 비켜서 붙임
    const spots: Pt[] = [{ x: 540, y: 620 }, { x: 360, y: 520 }, { x: 720, y: 520 }, { x: 380, y: 780 }, { x: 700, y: 780 }, { x: 540, y: 420 }]
    const p = spots[n % spots.length]
    const size = kind === 'emoji' ? DECO_SIZE.emoji : DECO_SIZE[v as StampKind]
    setCustom(true)
    setDecos((list) => [...list, { id, kind, v, x: p.x, y: p.y, s: size, r: kind === 'stamp' && v !== 'gold' ? -10 : 0 }].slice(-24))
    setSel(id)
  }
  const remove = (id: number) => {
    commit()
    setCustom(true)
    setDecos((list) => list.filter((d) => d.id !== id))
    setSel(null)
  }
  const copy = (id: number) => {
    const d = decos.find((x) => x.id === id)
    if (!d) return
    commit()
    const nid = nextId.current++
    setCustom(true)
    setDecos((list) => [...list, clampDeco({ ...d, id: nid, x: d.x + 60, y: d.y + 60 })].slice(-24))
    setSel(nid)
  }

  // ── 손가락으로 옮기기 · 크기 · 기울기 ──
  const gest = useRef<Gesture | null>(null)
  const rebase = (g: Gesture) => {
    if (g.mode === 'turn') return
    const cur = decosRef.current.find((d) => d.id === g.id)
    if (cur) g.start = cur
    const pts = [...g.pts.values()]
    g.p0 = mid(pts)
    if (pts.length >= 2) {
      g.dist0 = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1
      g.ang0 = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x)
    }
  }
  const down = (d: Deco, mode: Gesture['mode']) => (e: RPointerEvent<HTMLElement>) => {
    e.preventDefault()
    e.stopPropagation()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* 오래된 브라우저 */
    }
    const p = { x: e.clientX, y: e.clientY }
    const g = gest.current
    if (g && g.id === d.id) {
      // 두 번째 손가락: 같은 것을 잡으면 집게(크기 · 기울기)
      if (g.mode === 'move' && mode === 'move') {
        g.pts.set(e.pointerId, p)
        rebase(g)
      }
      return
    }
    commit()
    // 잡은 것을 맨 앞으로
    if (sel !== d.id) setDecos((list) => [...list.filter((x) => x.id !== d.id), d])
    setSel(d.id)
    const ng: Gesture = { id: d.id, mode, pts: new Map([[e.pointerId, p]]), start: d, p0: p, dist0: 1, ang0: 0 }
    if (mode === 'turn') {
      const r = wrap.current!.getBoundingClientRect()
      const c = { x: r.left + d.x * k, y: r.top + d.y * k }
      ng.p0 = c
      ng.dist0 = Math.hypot(p.x - c.x, p.y - c.y) || 1
      ng.ang0 = Math.atan2(p.y - c.y, p.x - c.x)
    }
    gest.current = ng
  }
  const move = (e: RPointerEvent<HTMLElement>) => {
    const g = gest.current
    if (!g || !g.pts.has(e.pointerId) || !k) return
    e.preventDefault()
    g.pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = [...g.pts.values()]
    const st = g.start
    if (g.mode === 'turn') {
      const p = pts[0]
      const dist = Math.hypot(p.x - g.p0.x, p.y - g.p0.y)
      const ang = Math.atan2(p.y - g.p0.y, p.x - g.p0.x)
      return change(g.id, (d) => ({ ...d, s: (st.s * dist) / g.dist0, r: st.r + ((ang - g.ang0) * 180) / Math.PI }))
    }
    const c = mid(pts)
    let { s: size, r } = st
    if (pts.length >= 2) {
      size = (st.s * Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)) / g.dist0
      r = st.r + ((Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) - g.ang0) * 180) / Math.PI
    }
    change(g.id, (d) => ({ ...d, x: st.x + (c.x - g.p0.x) / k, y: st.y + (c.y - g.p0.y) / k, s: size, r }))
  }
  const up = (e: RPointerEvent<HTMLElement>) => {
    const g = gest.current
    if (!g) return
    g.pts.delete(e.pointerId)
    if (g.pts.size === 0) gest.current = null
    else rebase(g)
  }
  const selected = decos.find((d) => d.id === sel) ?? null

  const blob = async () => {
    const c = canvas.current
    if (!c) throw new Error('no canvas')
    // 끄는 중에 남은 한 장면이 아니라 지금 상태 그대로
    try {
      drawCert(c.getContext('2d')!, data(shown))
      return await toBlob(c)
    } catch {
      // 로그인 사진 때문에 저장이 막히면 사진 없이 다시 그려서
      drawCert(c.getContext('2d')!, data(src === 'photo' ? photo : null))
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
      setSheet(false)
    } finally {
      setBusy(false)
    }
  }
  const onShare = async (facebook: boolean) => {
    setBusy(true)
    try {
      const b = await blob()
      setSheet(false)
      if (await shareImage(b, shareText)) return
      // 공유 창이 없는 곳(컴퓨터 등): 사진 저장 + 페이스북 공유 창(앱 링크) 열기
      download(b)
      flash(t('pzFbHint'))
      if (facebook) window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(appUrl())}`, '_blank', 'noopener')
    } finally {
      setBusy(false)
    }
  }
  const onSetProfile = async () => {
    const img = src === 'photo' ? photo : null
    if (!img) return
    // 로그인했으면 서버에 올려 다른 기기 · 랭킹에도, 아니면 이 기기에만
    if (auth.status === 'in') {
      setBusy(true)
      const ok = await uploadAvatar(squareOf(img, 320))
      setBusy(false)
      return flash(t(ok ? 'pzProfileSet' : 'photoUpFail'))
    }
    update((st) => ({ ...st, photo: squareOf(img) }))
    flash(t('pzProfileSet'))
  }

  /** 아래 '고를 것' 줄: 무언가 골라져 있으면 그것을 고치는 도구, 아니면 지금 탭의 것 */
  const tray = selected ? (
    <div className="pz-tools" role="toolbar">
      <div className="pz-tools-row">
        <button className="pz-tool" aria-label="−" onClick={() => tool(selected.id, (d) => ({ ...d, s: d.s / 1.15 }))}>
          <span className="pz-tool-ico">−</span>
        </button>
        <button className="pz-tool" aria-label="+" onClick={() => tool(selected.id, (d) => ({ ...d, s: d.s * 1.15 }))}>
          <span className="pz-tool-ico">+</span>
        </button>
        <button className="pz-tool" aria-label="↺" onClick={() => tool(selected.id, (d) => ({ ...d, r: d.r - 15 }))}>
          <span className="pz-tool-ico">↺</span>
        </button>
        <button className="pz-tool" aria-label="↻" onClick={() => tool(selected.id, (d) => ({ ...d, r: d.r + 15 }))}>
          <span className="pz-tool-ico">↻</span>
        </button>
      </div>
      <div className="pz-tools-row">
        <button className="pz-tool wide" onClick={() => copy(selected.id)}>
          {t('pzCopy')}
        </button>
        <button className="pz-tool wide pz-del" onClick={() => remove(selected.id)}>
          {t('pzDel')}
        </button>
        <button className="pz-tool wide on" onClick={() => setSel(null)}>
          ✓ {t('pzDone')}
        </button>
      </div>
    </div>
  ) : tab === 'frame' ? (
    <div className="pz-row">
      {FRAMES.map((f) => (
        <button key={f} className={frame === f ? 'pz-frame on' : 'pz-frame'} aria-pressed={frame === f} onClick={() => pickFrame(f)}>
          <FrameThumb data={{ ...thumbData, frame: f }} />
          <span>{t(({ ribbon: 'pzRibbon', polaroid: 'pzPolaroid', booth: 'pzBooth', film: 'pzFilm' } as const)[f])}</span>
        </button>
      ))}
    </div>
  ) : tab === 'stamp' ? (
    <>
      <p className="pz-tip">{t('pzTapAdd')}</p>
      <div className="pz-row">
        {STAMPS.map((v) => (
          <button key={v} className="pz-stamp" onClick={() => add('stamp', v)}>
            <StampThumb kind={v} info={stamp} color={TONES[tone].deep} ready={fontsReady} />
          </button>
        ))}
      </div>
    </>
  ) : tab === 'sticker' ? (
    <div className="pz-emoji-grid">
      {STICKERS.map((e) => (
        <button key={e} className="pz-st" onClick={() => add('emoji', e)}>
          {e}
        </button>
      ))}
    </div>
  ) : tab === 'text' ? (
    <>
      <p className="pz-tip">{t('pzCaptionTip')}</p>
      <div className="pz-row pz-chip-row" role="radiogroup" aria-label={t('pzCaption')}>
        {achv.map((a) => (
          <button key={a} role="radio" aria-checked={caption === a} className={caption === a ? 'cchip on' : 'cchip'} onClick={() => pickCaption(a)}>
            {a}
          </button>
        ))}
      </div>
    </>
  ) : tab === 'photo' ? (
    <>
      <div className="pz-row pz-chip-row">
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
        <button className="link-btn pz-profile" disabled={busy} onClick={onSetProfile}>
          ✓ {t('pzSetProfile')}
        </button>
      )}
    </>
  ) : (
    <div className="pz-row pz-tones" role="radiogroup" aria-label={t('pzColor')}>
      {TONE_LIST.map((v) => (
        <button
          key={v}
          role="radio"
          aria-checked={tone === v}
          aria-label={v}
          className={tone === v ? 'pz-tone on' : 'pz-tone'}
          style={{ background: `linear-gradient(135deg, ${TONES[v].a}, ${TONES[v].b})` }}
          onClick={() => pickTone(v)}
        />
      ))}
    </div>
  )

  return (
    <div className="screen pz">
      <header className="pz-top">
        <button className="bubble-btn" onClick={pop} aria-label={t('back')}>
          <Icon name="back" />
        </button>
        <div className="pz-top-title">{t('pzTitle')}</div>
        <button className="pz-undo" disabled={!histN} onClick={undo} aria-label={t('pzUndo')} title={t('pzUndo')}>
          ↶
        </button>
        <button
          className="btn btn-pink sm pz-brag"
          disabled={busy}
          onClick={() => {
            setSel(null)
            setSheet(true)
          }}
        >
          {t('brag')}
        </button>
      </header>
      <div ref={mascotBox} className="pz-mascot-src" aria-hidden="true">
        <Elephant size={600} acc="grad" mood="happy" />
      </div>

      <div
        ref={stage}
        className="pz-stage"
        onPointerDown={(e) => {
          if (!(e.target as HTMLElement).closest('.pz-item')) setSel(null)
        }}
      >
        <div ref={wrap} className="pz-preview" style={pw ? { width: pw, height: Math.round((pw * H) / W) } : undefined}>
          <canvas ref={canvas} width={W} height={H} aria-label={caption} />
          {k > 0 &&
            // 화면 순서는 그대로 두고(잡고 있는 동안 옮기면 손가락을 놓침) 겹치는 순서만 zIndex 로
            [...decos]
              .sort((a, b) => a.id - b.id)
              .map((d) => {
                const [bw, bh] = decoBox(d)
                // 손가락으로 잡기 쉽게 최소 48px
                const w = Math.max(48, bw * k)
                const h = Math.max(48, bh * k)
                const on = d.id === sel
                return (
                  <div
                    key={d.id}
                    className={on ? 'pz-item on' : 'pz-item'}
                    style={{ left: d.x * k - w / 2, top: d.y * k - h / 2, width: w, height: h, transform: `rotate(${d.r}deg)`, zIndex: on ? 99 : decos.indexOf(d) + 1 }}
                    onPointerDown={down(d, 'move')}
                    onPointerMove={move}
                    onPointerUp={up}
                    onPointerCancel={up}
                  >
                    {on && (
                      <>
                        <button
                          className="pz-x"
                          aria-label={t('pzDel')}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation()
                            remove(d.id)
                          }}
                        >
                          ×
                        </button>
                        <span className="pz-turn" aria-hidden="true" onPointerDown={down(d, 'turn')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                          ↻
                        </span>
                      </>
                    )}
                  </div>
                )
              })}
        </div>
        {msg && (
          <p className="pz-msg" role="status">
            {msg}
          </p>
        )}
      </div>

      <div className="pz-tray">{tray}</div>
      <nav className="pz-tabs" role="tablist" aria-label={t('pzTitle')}>
        {TABS.map((x) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={!selected && tab === x.id}
            className={!selected && tab === x.id ? 'pz-tab on' : 'pz-tab'}
            onClick={() => {
              setSel(null)
              setTab(x.id)
            }}
          >
            <span className="pz-tab-ico" aria-hidden="true">
              {x.icon}
            </span>
            <span className="pz-tab-label">{t(x.label)}</span>
          </button>
        ))}
      </nav>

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

      {sheet && (
        <div className="sheet-backdrop" onClick={() => setSheet(false)}>
          <div className="sheet pz-sheet" role="dialog" aria-label={t('pzShareTitle')} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" aria-hidden="true" />
            <h2 className="h3">📣 {t('pzShareTitle')}</h2>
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
            {src === 'photo' && photo && (
              <button className="link-btn" disabled={busy} onClick={onSetProfile}>
                ✓ {t('pzSetProfile')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
