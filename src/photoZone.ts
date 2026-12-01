// 📸 포토존 · 인증서 그리기 (캔버스 1080×1350, 페이스북 · 인스타 세로 4:5)
// 프레임 4가지(인증서 · 폴라로이드 · 포토존 · 필름) × 색 4가지 · 내 사진 · 앱이 정한 업적 문구 · 아래쪽 앱 로고 × NeedsLab 로고 → PNG
// 그 위에 손가락으로 옮기는 꾸미기(Deco): 이모지 스티커 · 인증 도장 5가지(참 잘했어요 · 합격 · 인증 · 금 메달 · 이름 도장)
// 화면: src/screens/PhotoZone.tsx

export type Frame = 'ribbon' | 'polaroid' | 'booth' | 'film'
export type Tone = 'rose' | 'blue' | 'mint' | 'gold'
export const FRAMES: Frame[] = ['ribbon', 'polaroid', 'booth', 'film']
export const TONE_LIST: Tone[] = ['rose', 'blue', 'mint', 'gold']
/** 스티커 (Emoji 12 이하만 — 오래된 폰에서도 보이게) */
export const STICKERS = [
  ...'✨⭐🌟🎉🎊🥳',
  ...'🏆🥇🏅👑💯🎓',
  ...'🎀🌸🌷🍀🌈🦋',
  ...'💖💕💗🐘🍓🍰',
  ...'😎🥰🤩🤓💪👍',
  '✌️', ...'🙌📚🔥✅', '✏️',
]
export type StampKind = 'good' | 'pass' | 'cert' | 'gold' | 'name'
export const STAMPS: StampKind[] = ['good', 'pass', 'cert', 'gold', 'name']
/** 도장 글자 말 (한국어판 · 라오스어판 = 한국어, 일본어판 = 일본어, 영어판 = 영어) */
export type StampLang = 'ko' | 'ja' | 'en'
/** 캔버스 위 꾸미기 하나: 가운데(x, y) · 크기 s(가로, 캔버스 px) · 기울기 r(도) */
export interface Deco {
  id: number
  kind: 'emoji' | 'stamp'
  v: string
  x: number
  y: number
  s: number
  r: number
}
export interface StampInfo {
  lang: StampLang
  name: string
  date: string
  /** 앱 이름 (Chang Korean …) */
  app: string
}

export const TONES: Record<Tone, { a: string; b: string; deep: string; soft: string; ink: string }> = {
  rose: { a: '#f5b3c9', b: '#bfa6ea', deep: '#d9578b', soft: '#fdeef4', ink: '#33262d' },
  blue: { a: '#79a2f6', b: '#5a55c9', deep: '#2853b8', soft: '#e9effd', ink: '#1c2740' },
  mint: { a: '#8fd3c1', b: '#5a9fd6', deep: '#1f8c7b', soft: '#e6f6f3', ink: '#17302b' },
  gold: { a: '#f1d39a', b: '#c99a4b', deep: '#9c7330', soft: '#fbf3e4', ink: '#2e2618' },
}

export interface CertData {
  frame: Frame
  tone: Tone
  photo: HTMLImageElement | null
  /** 사진이 없을 때 가운데에 그릴 앱 로고(코끼리 등) */
  logo: HTMLImageElement | null
  decos: Deco[]
  stamp: StampInfo
  name: string
  caption: string
  /** 작은 글씨 줄 (예: 'TOPIK 1급 · Chang Korean') */
  sub: string
  stats: string[]
  date: string
  /** 앱 이름 (Chang Korean …) — 아래쪽 '앱 로고 · 앱 이름 × NeedsLab' 줄 */
  app: string
  /** 앱 아이콘 (없으면 연분홍 네모 + logo) */
  appIcon: HTMLImageElement | null
  /** 니즈랩 로고 (src/assets/brand/needslab-mark.svg) */
  lab: HTMLImageElement | null
  /** 인증서 번호 (예: CK-20261201-4821) */
  no: string
}

export const W = 1080
export const H = 1350
const FONT = '"ChangEmoji", "Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans Lao Looped", "Noto Sans Thai", system-ui, sans-serif'
// Chang 이모티콘(직접 그린 글꼴 — src/chang-emoji.css)이 먼저, 없는 글자는 기기 이모티콘
const EMOJI = '"ChangEmoji", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
const font = (w: number, px: number) => `${w} ${px}px ${FONT}`

/** 캔버스에서 쓸 글꼴을 먼저 불러 둠 (안 불러 두면 첫 그림이 기본 글꼴로 나옴) */
export async function loadCertFonts(): Promise<void> {
  try {
    await Promise.all([...[700, 800, 500].map((w) => document.fonts.load(`${w} 40px "Pretendard Variable"`, '한국어 ABC')), document.fonts.load('40px "ChangEmoji"', '⭐🏆🔥🎉')])
  } catch {
    /* 없으면 기본 글꼴 */
  }
}

function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
/** 사진을 칸에 꽉 차게(가운데 · 얼굴 쪽으로 살짝 위) */
function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  const s = Math.max(w / iw, h / ih)
  const sw = w / s
  const sh = h / s
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) * 0.35, sw, sh, x, y, w, h)
}
/** 사진 칸 (사진이 없으면 연한 바탕 + 앱 로고) */
function photoBox(ctx: CanvasRenderingContext2D, d: CertData, x: number, y: number, w: number, h: number) {
  const t = TONES[d.tone]
  if (d.photo) return cover(ctx, d.photo, x, y, w, h)
  const g = ctx.createLinearGradient(x, y, x + w, y + h)
  g.addColorStop(0, t.soft)
  g.addColorStop(1, '#ffffff')
  ctx.fillStyle = g
  ctx.fillRect(x, y, w, h)
  const s = Math.min(w, h) * 0.62
  if (d.logo) ctx.drawImage(d.logo, x + (w - s) / 2, y + (h - s) / 2, s, s)
}
function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, f: string, color: string, align: CanvasTextAlign = 'center', spacing = 0) {
  ctx.font = f
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  try {
    ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`
  } catch {
    /* 오래된 브라우저 */
  }
  ctx.fillText(s, x, y)
  try {
    ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px'
  } catch {
    /* 오래된 브라우저 */
  }
}
/** 글이 길면 줄을 나눔 (띄어쓰기 기준, 없으면 글자 기준) — 최대 lines 줄 */
function wrap(ctx: CanvasRenderingContext2D, s: string, maxW: number, f: string, lines = 2): string[] {
  ctx.font = f
  const words = s.includes(' ') ? s.split(' ') : [...s]
  const sep = s.includes(' ') ? ' ' : ''
  const out: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? cur + sep + w : w
    if (ctx.measureText(next).width > maxW && cur) {
      out.push(cur)
      cur = w
    } else cur = next
  }
  if (cur) out.push(cur)
  if (out.length > lines) {
    const keep = out.slice(0, lines)
    keep[lines - 1] = keep[lines - 1].replace(/.{1}$/, '…')
    return keep
  }
  return out
}
function pills(ctx: CanvasRenderingContext2D, items: string[], cy: number, bg: string, fg: string, border?: string) {
  const f = font(650, 30)
  ctx.font = f
  const pad = 26
  const gap = 16
  const widths = items.map((s) => ctx.measureText(s).width + pad * 2)
  let x = (W - widths.reduce((a, b) => a + b, 0) - gap * (items.length - 1)) / 2
  items.forEach((s, i) => {
    rrect(ctx, x, cy - 32, widths[i], 64, 32)
    ctx.fillStyle = bg
    ctx.fill()
    if (border) {
      ctx.strokeStyle = border
      ctx.lineWidth = 2
      ctx.stroke()
    }
    text(ctx, s, x + widths[i] / 2, cy + 11, f, fg)
    x += widths[i] + gap
  })
}
function sticker(ctx: CanvasRenderingContext2D, e: string, size: number) {
  ctx.font = `${Math.round(size * 0.86)}px ${EMOJI}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(0,0,0,0.18)'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 4
  ctx.fillText(e, 0, size * 0.04)
}

/** 꾸미기 하나의 가로 · 세로 (캔버스 px) — 화면에서 손가락으로 잡는 칸도 같은 크기 */
export function decoBox(d: Pick<Deco, 'kind' | 'v' | 's'>): [number, number] {
  return [d.s, d.kind === 'stamp' ? d.s * (ASPECT[d.v as StampKind] ?? 1) : d.s]
}
/** 새로 붙일 때 크기 */
export const DECO_SIZE: Record<StampKind | 'emoji', number> = { emoji: 130, good: 250, pass: 270, cert: 250, gold: 190, name: 180 }

/** 프레임마다 처음 꾸미기 (도장 1~2개 + 스티커 2개) — 사용자가 옮기기 전까지는 프레임을 바꾸면 같이 바뀜 */
export function defaultDecos(frame: Frame, main: 'good' | 'pass' | 'gold'): Deco[] {
  const st = (v: string, x: number, y: number, s: number, r: number): Omit<Deco, 'id'> => ({ kind: 'stamp', v, x, y, s, r })
  const em = (v: string, x: number, y: number, s: number, r: number): Omit<Deco, 'id'> => ({ kind: 'emoji', v, x, y, s, r })
  // 크기: 참 잘했어요 230 · 합격 250 · 금 메달 200 (인증서 프레임은 금 메달이 늘 오른쪽 아래에 있어서, 사진 옆은 참 잘했어요)
  const sz = (v: string, base: number) => (v === 'good' ? base - 20 : v === 'gold' ? base - 50 : base)
  const list: Omit<Deco, 'id'>[] =
    frame === 'ribbon'
      ? [st(main === 'gold' ? 'good' : main, 760, 548, sz(main === 'gold' ? 'good' : main, 250), -12), st('gold', 878, 1196, 180, 0), em('✨', 186, 300, 100, -14), em('🎀', 892, 300, 100, 12)]
      : frame === 'polaroid'
        ? [st(main, 808, 790, sz(main, 250), main === 'gold' ? 0 : -14), em('✨', 150, 175, 120, -16), em('🎀', 935, 215, 110, 14)]
        : frame === 'booth'
          ? [st(main, 860, 760, sz(main, 250), main === 'gold' ? 0 : 12), em('✨', 140, 340, 110, -14), em('🎀', 945, 340, 110, 14)]
          : [st(main, 300, 830, sz(main, 240), main === 'gold' ? 0 : -12), em('✨', 230, 240, 100, -12), em('🎀', 850, 240, 100, 12)]
  return list.map((d, i) => ({ ...d, id: i + 1 }))
}

/** 앱 아이콘 (둥근 네모) */
function appIconAt(ctx: CanvasRenderingContext2D, d: CertData, x: number, y: number, s: number) {
  ctx.save()
  rrect(ctx, x, y, s, s, s * 0.26)
  ctx.clip()
  if (d.appIcon) ctx.drawImage(d.appIcon, x, y, s, s)
  else {
    ctx.fillStyle = '#fde4ee'
    ctx.fillRect(x, y, s, s)
    if (d.logo) ctx.drawImage(d.logo, x + s * 0.06, y + s * 0.08, s * 0.88, s * 0.88)
  }
  ctx.restore()
  ctx.save()
  rrect(ctx, x, y, s, s, s * 0.26)
  ctx.strokeStyle = 'rgba(0,0,0,0.08)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.restore()
}
/** 아래쪽 한 줄: [앱 아이콘] 앱 이름 × [니즈랩 로고] NeedsLab — 모든 프레임에 */
function brandBar(ctx: CanvasRenderingContext2D, d: CertData, x: number, y: number, align: 'center' | 'left', color: string, soft: string) {
  const S = 54
  const f1 = font(750, 31)
  const f2 = font(700, 29)
  ctx.font = f1
  const wApp = ctx.measureText(d.app).width
  ctx.font = f2
  const wLab = ctx.measureText('NeedsLab').width
  const gap = 12
  const sep = 40
  const total = S + gap + wApp + sep + S + gap * 0.7 + wLab
  let cx = align === 'center' ? x - total / 2 : x
  appIconAt(ctx, d, cx, y - S / 2, S)
  cx += S + gap
  text(ctx, d.app, cx, y + 11, f1, color, 'left')
  cx += wApp
  text(ctx, '×', cx + sep / 2, y + 10, font(500, 28), soft)
  cx += sep
  // 니즈랩 로고: 흰 둥근 네모 위에 (어떤 바탕에서도 보이게)
  ctx.save()
  rrect(ctx, cx, y - S / 2, S, S, S * 0.26)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.strokeStyle = 'rgba(0,0,0,0.08)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.restore()
  if (d.lab) ctx.drawImage(d.lab, cx + S * 0.1, y - S / 2 + S * 0.1, S * 0.8, S * 0.8)
  cx += S + gap * 0.7
  text(ctx, 'NeedsLab', cx, y + 10, f2, color, 'left')
}

export function drawCert(ctx: CanvasRenderingContext2D, d: CertData) {
  const t = TONES[d.tone]
  ctx.clearRect(0, 0, W, H)
  ctx.save()
  if (d.frame === 'ribbon') drawRibbon(ctx, d, t)
  else if (d.frame === 'polaroid') drawPolaroid(ctx, d, t)
  else if (d.frame === 'booth') drawBooth(ctx, d, t)
  else drawFilm(ctx, d, t)
  ctx.restore()
  for (const deco of d.decos) drawDeco(ctx, deco, d.stamp, t.deep)
}

export function drawDeco(ctx: CanvasRenderingContext2D, d: Deco, info: StampInfo, color: string) {
  ctx.save()
  ctx.translate(d.x, d.y)
  ctx.rotate((d.r * Math.PI) / 180)
  if (d.kind === 'emoji') sticker(ctx, d.v, d.s)
  else {
    const kind = d.v as StampKind
    const [w, h] = decoBox(d)
    if (kind === 'gold') {
      ctx.shadowColor = 'rgba(60,40,10,0.28)'
      ctx.shadowBlur = 16
      ctx.shadowOffsetY = 6
    } else ctx.globalAlpha = 0.93
    ctx.drawImage(stampImage(kind, info, color), -w / 2, -h / 2, w, h)
  }
  ctx.restore()
}

/* 🏅 인증서: 상아색 종이 · 겹선 테두리 · 동그란 사진 · 금빛 도장 */
function drawRibbon(ctx: CanvasRenderingContext2D, d: CertData, t: (typeof TONES)[Tone]) {
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#fffdf9')
  bg.addColorStop(1, t.soft)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  // 겹선 테두리
  ctx.strokeStyle = t.deep
  ctx.globalAlpha = 0.55
  ctx.lineWidth = 4
  rrect(ctx, 40, 40, W - 80, H - 80, 28)
  ctx.stroke()
  ctx.globalAlpha = 0.3
  ctx.lineWidth = 1.5
  rrect(ctx, 60, 60, W - 120, H - 120, 20)
  ctx.stroke()
  ctx.globalAlpha = 1
  // 모서리 다이아몬드
  for (const [x, y] of [[60, 60], [W - 60, 60], [60, H - 60], [W - 60, H - 60]]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.PI / 4)
    ctx.fillStyle = t.deep
    ctx.fillRect(-9, -9, 18, 18)
    ctx.restore()
  }
  text(ctx, 'CERTIFICATE', W / 2, 168, font(700, 40), t.deep, 'center', 16)
  text(ctx, '인증서 · OF ACHIEVEMENT', W / 2, 214, font(600, 24), '#9a8c92', 'center', 6)
  // 동그란 사진 + 그라데이션 고리
  const cx = W / 2
  const cy = 440
  const r = 168
  const ring = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
  ring.addColorStop(0, t.a)
  ring.addColorStop(1, t.b)
  ctx.beginPath()
  ctx.arc(cx, cy, r + 16, 0, Math.PI * 2)
  ctx.fillStyle = ring
  ctx.fill()
  ctx.beginPath()
  ctx.arc(cx, cy, r + 6, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.clip()
  photoBox(ctx, d, cx - r, cy - r, r * 2, r * 2)
  ctx.restore()
  text(ctx, d.name, W / 2, 720, font(800, 76), t.ink, 'center', -1)
  ctx.strokeStyle = t.deep
  ctx.globalAlpha = 0.35
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(W / 2 - 160, 760)
  ctx.lineTo(W / 2 + 160, 760)
  ctx.stroke()
  ctx.globalAlpha = 1
  const cf = font(800, 50)
  wrap(ctx, d.caption, 820, cf).forEach((line, i) => text(ctx, line, W / 2, 840 + i * 64, cf, t.deep, 'center', -0.5))
  text(ctx, d.sub, W / 2, 985, font(600, 28), '#8b7c82')
  if (d.stats.length) pills(ctx, d.stats, 1046, '#ffffff', t.ink, t.a)
  // 번호 · 날짜 · 앱 (왼쪽 아래)
  text(ctx, `No. ${d.no}`, 120, 1150, font(600, 22), '#a3949a', 'left', 2)
  text(ctx, d.date, 120, 1192, font(700, 30), t.ink, 'left')
  brandBar(ctx, d, 120, 1246, 'left', t.ink, '#b3a5ab')
}

/* 📷 폴라로이드: 색 그라데이션 바탕 · 기울어진 흰 사진 · 마스킹테이프 */
function drawPolaroid(ctx: CanvasRenderingContext2D, d: CertData, t: (typeof TONES)[Tone]) {
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, t.a)
  bg.addColorStop(1, t.b)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  // 빛망울
  for (const [x, y, r, a] of [[160, 140, 180, 0.18], [940, 380, 220, 0.14], [200, 1180, 240, 0.12], [900, 1220, 160, 0.16]]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(255,255,255,${a})`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.save()
  ctx.translate(W / 2, 560)
  ctx.rotate((-3.5 * Math.PI) / 180)
  ctx.shadowColor = 'rgba(30,20,40,0.28)'
  ctx.shadowBlur = 40
  ctx.shadowOffsetY = 18
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(-370, -420, 740, 880)
  ctx.shadowColor = 'transparent'
  photoBox(ctx, d, -330, -380, 660, 660)
  text(ctx, d.name, 0, 352, font(800, 54), t.ink, 'center', -1)
  text(ctx, d.date, 0, 404, font(600, 28), '#9a8c92', 'center', 2)
  // 마스킹테이프
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.save()
  ctx.translate(-250, -430)
  ctx.rotate((-24 * Math.PI) / 180)
  ctx.fillRect(-80, -24, 160, 48)
  ctx.restore()
  ctx.save()
  ctx.translate(250, -430)
  ctx.rotate((22 * Math.PI) / 180)
  ctx.fillRect(-80, -24, 160, 48)
  ctx.restore()
  ctx.restore()
  const cf = font(800, 54)
  wrap(ctx, d.caption, 900, cf).forEach((line, i) => text(ctx, line, W / 2, 1110 + i * 66, cf, '#ffffff', 'center', -0.5))
  if (d.stats.length) pills(ctx, d.stats, 1234, 'rgba(255,255,255,0.22)', '#ffffff', 'rgba(255,255,255,0.45)')
  brandBar(ctx, d, W / 2, 1304, 'center', '#ffffff', 'rgba(255,255,255,0.75)')
}

/* 🎪 포토존: 사진 가득 · 전구 간판 · 아래 어둡게 */
function drawBooth(ctx: CanvasRenderingContext2D, d: CertData, t: (typeof TONES)[Tone]) {
  photoBox(ctx, d, 0, 0, W, H)
  const shade = ctx.createLinearGradient(0, H * 0.45, 0, H)
  shade.addColorStop(0, 'rgba(10,8,20,0)')
  shade.addColorStop(1, 'rgba(10,8,20,0.78)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, W, H)
  // 흰 안쪽 테두리
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'
  ctx.lineWidth = 14
  rrect(ctx, 34, 34, W - 68, H - 68, 40)
  ctx.stroke()
  // 전구 간판
  const bx = 220
  const by = 90
  const bw = W - 440
  const bh = 150
  const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh)
  g.addColorStop(0, t.a)
  g.addColorStop(1, t.b)
  ctx.shadowColor = 'rgba(0,0,0,0.25)'
  ctx.shadowBlur = 24
  rrect(ctx, bx, by, bw, bh, 34)
  ctx.fillStyle = g
  ctx.fill()
  ctx.shadowColor = 'transparent'
  for (let i = 0; i < 16; i++) {
    const px = bx + 26 + (i * (bw - 52)) / 15
    for (const py of [by + 20, by + bh - 20]) {
      ctx.beginPath()
      ctx.arc(px, py, 7, 0, Math.PI * 2)
      ctx.fillStyle = i % 2 ? '#fff6c8' : '#ffffff'
      ctx.fill()
    }
  }
  text(ctx, 'PHOTO ZONE', W / 2, by + 96, font(800, 54), '#ffffff', 'center', 10)
  const cf = font(800, 64)
  const lines = wrap(ctx, d.caption, 900, cf)
  const top = 1010 - (lines.length - 1) * 76
  lines.forEach((line, i) => text(ctx, line, W / 2, top + i * 76, cf, '#ffffff', 'center', -1))
  text(ctx, `${d.name} · ${d.date}`, W / 2, 1090, font(650, 34), 'rgba(255,255,255,0.92)')
  if (d.stats.length) pills(ctx, d.stats, 1176, 'rgba(255,255,255,0.18)', '#ffffff', 'rgba(255,255,255,0.5)')
  brandBar(ctx, d, W / 2, 1258, 'center', '#ffffff', 'rgba(255,255,255,0.75)')
}

/* 🎞️ 필름: 검은 필름 · 구멍 · 주황 날짜 도장 */
function drawFilm(ctx: CanvasRenderingContext2D, d: CertData, t: (typeof TONES)[Tone]) {
  ctx.fillStyle = '#121216'
  ctx.fillRect(0, 0, W, H)
  for (let y = 40; y < H; y += 74) {
    for (const x of [44, W - 84]) {
      rrect(ctx, x, y, 40, 46, 8)
      ctx.fillStyle = '#f4f1ec'
      ctx.fill()
    }
  }
  const px = 140
  const py = 150
  const pw = W - 280
  const ph = 820
  photoBox(ctx, d, px, py, pw, ph)
  ctx.strokeStyle = t.a
  ctx.lineWidth = 6
  ctx.strokeRect(px - 10, py - 10, pw + 20, ph + 20)
  // 옛날 카메라 날짜 도장
  const dt = d.date.replace(/^20(\d\d)[-.](\d\d)[-.](\d\d)$/, "'$1 $2 $3")
  ctx.shadowColor = 'rgba(255,120,40,0.8)'
  ctx.shadowBlur = 10
  text(ctx, dt, px + pw - 30, py + ph - 34, font(700, 44), '#ff9a3c', 'right', 3)
  ctx.shadowColor = 'transparent'
  text(ctx, 'CHANG FILM · 400', px, py - 40, font(700, 26), t.a, 'left', 6)
  const cf = font(800, 50)
  const lines = wrap(ctx, d.caption, 820, cf)
  lines.forEach((line, i) => text(ctx, line, W / 2, 1062 + i * 60, cf, '#ffffff', 'center', -0.5))
  const ny = 1062 + lines.length * 60 + 2
  text(ctx, d.name, W / 2, ny, font(650, 34), t.a)
  if (d.stats.length) pills(ctx, d.stats, ny + 64, 'rgba(255,255,255,0.08)', '#f4f1ec', 'rgba(255,255,255,0.25)')
  brandBar(ctx, d, W / 2, 1306, 'center', '#f4f1ec', 'rgba(255,255,255,0.5)')
}

/* ═════════ 🔖 인증 도장 ═════════
   도장마다 한 번 그려 둔 그림(가로 440px)을 늘리고 돌려서 찍음. 잉크가 덜 묻은 듯한 얼룩은 같은 도장이면 늘 같은 모양 */
const ASPECT: Record<StampKind, number> = { good: 1, pass: 0.64, cert: 1, gold: 1.3, name: 1 }
const INK = '#d23a4a'
const BASE = 440
const STAMP_TEXT: Record<StampLang, { good: [string, string]; pass: [string, string] }> = {
  ko: { good: ['참', '잘했어요'], pass: ['합격', 'PASS'] },
  ja: { good: ['よく', 'できました'], pass: ['合格', 'PASS'] },
  en: { good: ['WELL', 'DONE!'], pass: ['PASSED', 'CERTIFIED'] },
}
const cache = new Map<string, HTMLCanvasElement>()
/** 글꼴을 다 불러온 뒤 다시 그리게 (먼저 그린 도장은 기본 글꼴일 수 있음) */
export const clearStampCache = () => cache.clear()

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
function rng(seed: number) {
  let a = seed || 1
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** 잉크 얼룩: 작은 빈 점 + 덜 찍힌 옅은 곳 */
function inkify(c: HTMLCanvasElement, seed: number) {
  const g = c.getContext('2d')!
  const rnd = rng(seed)
  g.save()
  g.globalCompositeOperation = 'destination-out'
  g.fillStyle = '#000'
  const n = Math.round((c.width * c.height) / 700)
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.3 + rnd() * 0.7
    g.beginPath()
    g.arc(rnd() * c.width, rnd() * c.height, 0.6 + rnd() * rnd() * 3.4, 0, Math.PI * 2)
    g.fill()
  }
  for (let i = 0; i < 8; i++) {
    const r = c.width * (0.08 + rnd() * 0.16)
    const x = rnd() * c.width
    const y = rnd() * c.height
    const gr = g.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, `rgba(0,0,0,${0.1 + rnd() * 0.18})`)
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.globalAlpha = 1
    g.fillStyle = gr
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  g.restore()
}
/** 글자 크기를 칸에 맞춤 */
function fit(g: CanvasRenderingContext2D, s: string, weight: number, max: number, maxW: number, spacing = 0): number {
  let px = max
  g.font = font(weight, px)
  const w = g.measureText(s).width + spacing * [...s].length
  if (w > maxW) px = Math.max(12, Math.floor((max * maxW) / w))
  return px
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r * 0.45 : r
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  g.closePath()
  g.fill()
}
/** 동그라미를 따라 글자 (고르게 한 바퀴) */
function ringText(g: CanvasRenderingContext2D, s: string, cx: number, cy: number, r: number, px: number) {
  g.font = font(800, px)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const chars = [...s]
  const widths = chars.map((ch) => g.measureText(ch).width)
  const gap = (Math.PI * 2 * r - widths.reduce((a, b) => a + b, 0)) / chars.length
  let a = -Math.PI / 2
  chars.forEach((ch, i) => {
    const half = (widths[i] + gap) / 2 / r
    a += half
    g.save()
    g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    g.rotate(a + Math.PI / 2)
    g.fillText(ch, 0, 0)
    g.restore()
    a += half
  })
}
const isCjk = (s: string) => /^[぀-ヿ㐀-鿿가-힣]+$/.test(s)

export function stampImage(kind: StampKind, info: StampInfo, color: string): HTMLCanvasElement {
  const L = STAMP_TEXT[info.lang]
  const key = [kind, info.lang, kind === 'name' ? info.name : '', kind === 'cert' ? `${info.app}|${info.date}` : '', kind === 'cert' || kind === 'gold' ? color : ''].join('|')
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = BASE
  c.height = Math.round(BASE * ASPECT[kind])
  const g = c.getContext('2d')!
  const w = c.width
  const h = c.height
  const cx = w / 2
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  const ink = kind === 'cert' ? color : INK
  g.fillStyle = ink
  g.strokeStyle = ink
  if (kind === 'good') {
    // 참 잘했어요: 굵은 겹 동그라미 · 별 두 개 · 두 줄
    const R = w / 2 - 12
    g.lineWidth = 16
    g.beginPath()
    g.arc(cx, h / 2, R - 8, 0, Math.PI * 2)
    g.stroke()
    g.lineWidth = 5
    g.beginPath()
    g.arc(cx, h / 2, R - 34, 0, Math.PI * 2)
    g.stroke()
    star(g, cx - 70, h / 2 - R * 0.5, 15)
    star(g, cx, h / 2 - R * 0.58, 20)
    star(g, cx + 70, h / 2 - R * 0.5, 15)
    const p1 = fit(g, L.good[0], 800, 74, R * 1.2)
    g.font = font(800, p1)
    g.fillText(L.good[0], cx, h / 2 - 2)
    const p2 = fit(g, L.good[1], 900, 98, R * 1.42)
    g.font = font(900, p2)
    g.fillText(L.good[1], cx, h / 2 + R * 0.46)
  } else if (kind === 'pass') {
    // 합격: 겹 네모 · 큰 글자 · 아래 작은 영어
    g.lineWidth = 14
    rrect(g, 12, 12, w - 24, h - 24, 22)
    g.stroke()
    g.lineWidth = 4
    rrect(g, 34, 34, w - 68, h - 68, 12)
    g.stroke()
    const big = L.pass[0]
    const px = fit(g, big, 900, 132, w - 150, isCjk(big) ? 0 : 4)
    g.font = font(900, px)
    try {
      ;(g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = isCjk(big) ? `${Math.round(px * 0.18)}px` : '4px'
    } catch {
      /* 오래된 브라우저 */
    }
    g.fillText(big, cx, h * 0.6)
    try {
      ;(g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '8px'
    } catch {
      /* 오래된 브라우저 */
    }
    g.font = font(800, 28)
    g.fillText(L.pass[1], cx + 4, h - 54)
    star(g, 74, h * 0.47, 15)
    star(g, w - 74, h * 0.47, 15)
  } else if (kind === 'cert') {
    // 인증: 동그라미 둘레 글자 · 가운데 체크 · 날짜
    const R = w / 2 - 10
    g.lineWidth = 10
    g.beginPath()
    g.arc(cx, h / 2, R - 5, 0, Math.PI * 2)
    g.stroke()
    g.lineWidth = 4
    g.beginPath()
    g.arc(cx, h / 2, R - 66, 0, Math.PI * 2)
    g.stroke()
    ringText(g, `CERTIFIED ★ ${info.app.toUpperCase()} ★ `, cx, h / 2, R - 36, 30)
    g.lineWidth = 20
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.beginPath()
    g.moveTo(cx - 62, h / 2 - 14)
    g.lineTo(cx - 16, h / 2 + 30)
    g.lineTo(cx + 70, h / 2 - 64)
    g.stroke()
    g.textAlign = 'center'
    g.textBaseline = 'alphabetic'
    g.font = font(800, 30)
    g.fillText(info.date, cx, h / 2 + 96)
  } else if (kind === 'gold') {
    // 금 메달: 리본 두 갈래 + 톱니 동그라미 + 별
    const sy = w / 2
    g.fillStyle = color
    for (const side of [-1, 1]) {
      g.beginPath()
      g.moveTo(cx + side * 30, sy + 40)
      g.lineTo(cx + side * 118, h - 18)
      g.lineTo(cx + side * 62, h - 50)
      g.lineTo(cx + side * 28, h - 4)
      g.lineTo(cx - side * 10, sy + 60)
      g.closePath()
      g.fill()
    }
    const seal = g.createRadialGradient(cx - 50, sy - 60, 20, cx, sy, w * 0.48)
    seal.addColorStop(0, '#fbe7b5')
    seal.addColorStop(0.6, '#e2b863')
    seal.addColorStop(1, '#b8873a')
    g.beginPath()
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2
      const rr = i % 2 ? w * 0.43 : w * 0.47
      g.lineTo(cx + Math.cos(a) * rr, sy + Math.sin(a) * rr)
    }
    g.closePath()
    g.fillStyle = seal
    g.fill()
    g.beginPath()
    g.arc(cx, sy, w * 0.35, 0, Math.PI * 2)
    g.strokeStyle = 'rgba(255,255,255,0.8)'
    g.lineWidth = 6
    g.stroke()
    g.beginPath()
    g.arc(cx, sy, w * 0.31, 0, Math.PI * 2)
    g.strokeStyle = 'rgba(150,105,35,0.45)'
    g.lineWidth = 3
    g.stroke()
    g.fillStyle = '#ffffff'
    star(g, cx, sy - 8, w * 0.17)
    g.font = font(800, 34)
    try {
      ;(g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '6px'
    } catch {
      /* 오래된 브라우저 */
    }
    g.fillText('BEST', cx + 3, sy + w * 0.2)
  } else {
    // 이름 도장: 빨간 네모에 이름을 파냄 (한글 · 한자 · 가나는 2×2, 나머지는 한두 줄)
    rrect(g, 14, 14, w - 28, h - 28, 34)
    g.fill()
    g.save()
    g.globalCompositeOperation = 'destination-out'
    g.strokeStyle = '#000'
    g.fillStyle = '#000'
    g.lineWidth = 7
    rrect(g, 40, 40, w - 80, h - 80, 20)
    g.stroke()
    const nm = info.name.trim() || 'Me'
    const inner = w - 120
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    if (isCjk(nm)) {
      // 세 글자 이름은 옛 도장처럼 '인/印' 을 붙여 네 글자로 (한글 이름 → 인, 한자 · 가나 → 印)
      let ch = [...nm].slice(0, 4)
      if (ch.length === 3) ch = [...ch, /[\uac00-\ud7a3]/.test(nm) ? '인' : '印']
      if (ch.length === 4) {
        // 오른쪽 줄 위→아래, 다음 왼쪽 줄 (옛 도장 읽는 순서)
        const px = inner * 0.46
        g.font = font(900, px)
        const pos = [[0.72, 0.29], [0.72, 0.71], [0.28, 0.29], [0.28, 0.71]]
        ch.forEach((t, i) => g.fillText(t, w * pos[i][0], h * pos[i][1] + px * 0.04))
      } else if (ch.length === 2) {
        const px = inner * 0.46
        g.font = font(900, px)
        g.fillText(ch[0], cx, h * 0.29)
        g.fillText(ch[1], cx, h * 0.71)
      } else {
        g.font = font(900, inner * 0.8)
        g.fillText(ch[0], cx, h / 2)
      }
    } else {
      const up = /^[\x20-\x7e]+$/.test(nm) ? nm.toUpperCase() : nm
      const words = up.split(/\s+/).slice(0, 2)
      const lines = words.length === 2 ? words : [up]
      const px = Math.min(...lines.map((l) => fit(g, l, 900, lines.length === 2 ? 110 : 140, inner)))
      g.font = font(900, px)
      if (lines.length === 2) {
        g.fillText(lines[0], cx, h * 0.36)
        g.fillText(lines[1], cx, h * 0.66)
      } else g.fillText(lines[0], cx, h / 2)
    }
    g.restore()
  }
  if (kind !== 'gold') inkify(c, hash(key))
  // 이름을 칠 때마다 새로 그리므로 오래된 것은 버림
  if (cache.size >= 24) cache.delete(cache.keys().next().value as string)
  cache.set(key, c)
  return c
}

/** 도장 고르기 칸의 작은 그림 */
export function drawStampThumb(c: HTMLCanvasElement, kind: StampKind, info: StampInfo, color: string) {
  const g = c.getContext('2d')
  if (!g) return
  g.clearRect(0, 0, c.width, c.height)
  const img = stampImage(kind, info, color)
  const pad = c.width * 0.08
  const s = Math.min((c.width - pad * 2) / img.width, (c.height - pad * 2) / img.height)
  const w = img.width * s
  const h = img.height * s
  g.save()
  g.translate(c.width / 2, c.height / 2)
  g.rotate(kind === 'gold' ? 0 : -0.14)
  g.drawImage(img, -w / 2, -h / 2, w, h)
  g.restore()
}
