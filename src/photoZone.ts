// 📸 포토존 · 인증서 그리기 (캔버스 1080×1350, 페이스북 · 인스타 세로 4:5)
// 프레임 4가지(인증서 · 폴라로이드 · 포토존 · 필름) × 색 4가지 · 스티커 · 내 사진 · 한 줄 문구 → PNG
// 화면: src/screens/PhotoZone.tsx

export type Frame = 'ribbon' | 'polaroid' | 'booth' | 'film'
export type Tone = 'rose' | 'blue' | 'mint' | 'gold'
export const FRAMES: Frame[] = ['ribbon', 'polaroid', 'booth', 'film']
export const TONE_LIST: Tone[] = ['rose', 'blue', 'mint', 'gold']
export const STICKERS = ['✨', '🎀', '🌸', '⭐', '🏆', '🎉', '💖', '👑', '🌈', '💯']

export const TONES: Record<Tone, { a: string; b: string; deep: string; soft: string; ink: string }> = {
  rose: { a: '#e8a7ba', b: '#a685c2', deep: '#b4506f', soft: '#f9ebef', ink: '#2f2529' },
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
  stickers: string[]
  name: string
  caption: string
  /** 작은 글씨 줄 (예: 'TOPIK 1급 · Chang Korean') */
  sub: string
  stats: string[]
  date: string
  brand: string
}

export const W = 1080
export const H = 1350
const FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans Lao Looped", "Noto Sans Thai", system-ui, sans-serif'
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
const font = (w: number, px: number) => `${w} ${px}px ${FONT}`

/** 캔버스에서 쓸 글꼴을 먼저 불러 둠 (안 불러 두면 첫 그림이 기본 글꼴로 나옴) */
export async function loadCertFonts(): Promise<void> {
  try {
    await Promise.all([700, 800, 500].map((w) => document.fonts.load(`${w} 40px "Pretendard Variable"`, '한국어 ABC')))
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
function sticker(ctx: CanvasRenderingContext2D, e: string, x: number, y: number, size: number, rot: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate((rot * Math.PI) / 180)
  ctx.font = `${size}px ${EMOJI}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(0,0,0,0.18)'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 4
  ctx.fillText(e, 0, 0)
  ctx.restore()
}
// 프레임마다 스티커 자리 [x, y, 크기, 기울기]
const SPOTS: Record<Frame, [number, number, number, number][]> = {
  ribbon: [[190, 300, 92, -14], [890, 300, 92, 12], [150, 640, 70, 8], [930, 640, 70, -10], [220, 1080, 80, -8], [540, 245, 60, 0], [900, 470, 64, 16], [180, 470, 64, -16], [760, 1250, 56, 6], [320, 1250, 56, -6]],
  polaroid: [[150, 170, 110, -16], [935, 210, 100, 14], [120, 1000, 96, 10], [960, 960, 104, -12], [880, 1235, 84, 8], [200, 1240, 84, -8], [540, 120, 70, 0], [990, 600, 70, 18], [90, 600, 70, -18], [540, 1290, 60, 0]],
  booth: [[140, 330, 100, -14], [945, 330, 100, 14], [120, 820, 90, 10], [960, 800, 90, -10], [180, 1180, 80, -6], [900, 1180, 80, 6], [540, 330, 64, 0], [320, 260, 60, -10], [760, 260, 60, 10], [540, 1270, 56, 0]],
  film: [[230, 230, 96, -12], [850, 230, 96, 12], [230, 860, 86, 10], [850, 760, 86, -10], [540, 1170, 70, 0], [340, 1240, 60, -8], [740, 1240, 60, 8], [540, 210, 60, 0], [400, 520, 56, -6], [680, 520, 56, 6]],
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
  d.stickers.forEach((e, i) => {
    const s = SPOTS[d.frame][i % SPOTS[d.frame].length]
    sticker(ctx, e, s[0], s[1], s[2], s[3])
  })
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
  // 도장 (오른쪽 아래)
  const sx = 870
  const sy = 1186
  ctx.fillStyle = t.deep
  ctx.beginPath()
  ctx.moveTo(sx - 40, sy + 40)
  ctx.lineTo(sx - 62, sy + 130)
  ctx.lineTo(sx - 30, sy + 112)
  ctx.lineTo(sx - 10, sy + 140)
  ctx.lineTo(sx, sy + 50)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(sx + 40, sy + 40)
  ctx.lineTo(sx + 62, sy + 130)
  ctx.lineTo(sx + 30, sy + 112)
  ctx.lineTo(sx + 10, sy + 140)
  ctx.lineTo(sx, sy + 50)
  ctx.closePath()
  ctx.fill()
  const seal = ctx.createRadialGradient(sx - 20, sy - 20, 10, sx, sy, 86)
  seal.addColorStop(0, '#f6dea4')
  seal.addColorStop(1, '#c99a4b')
  ctx.beginPath()
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    const rr = i % 2 ? 80 : 88
    ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fillStyle = seal
  ctx.fill()
  ctx.beginPath()
  ctx.arc(sx, sy, 62, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'
  ctx.lineWidth = 3
  ctx.stroke()
  text(ctx, 'PASS', sx, sy + 13, font(800, 38), '#ffffff', 'center', 4)
  // 날짜 · 앱 (왼쪽 아래)
  text(ctx, d.date, 120, 1196, font(700, 30), t.ink, 'left')
  text(ctx, d.brand, 120, 1240, font(600, 24), '#9a8c92', 'left', 1)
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
  if (d.stats.length) pills(ctx, d.stats, 1250, 'rgba(255,255,255,0.22)', '#ffffff', 'rgba(255,255,255,0.45)')
  text(ctx, d.brand, W / 2, 1325, font(600, 22), 'rgba(255,255,255,0.85)', 'center', 2)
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
  if (d.stats.length) pills(ctx, d.stats, 1180, 'rgba(255,255,255,0.18)', '#ffffff', 'rgba(255,255,255,0.5)')
  text(ctx, d.brand, W / 2, 1268, font(600, 24), 'rgba(255,255,255,0.8)', 'center', 2)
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
  const cf = font(800, 54)
  const lines = wrap(ctx, d.caption, 820, cf)
  lines.forEach((line, i) => text(ctx, line, W / 2, 1080 + i * 66, cf, '#ffffff', 'center', -0.5))
  text(ctx, d.name, W / 2, 1080 + lines.length * 66 + 4, font(650, 34), t.a)
  if (d.stats.length) pills(ctx, d.stats, 1268, 'rgba(255,255,255,0.08)', '#f4f1ec', 'rgba(255,255,255,0.25)')
}
