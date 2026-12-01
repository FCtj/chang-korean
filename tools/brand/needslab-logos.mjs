// 니즈랩(NeedsLab) 로고 시안 v3 — "사람의 필요를 연구해서, 꼭 필요한 것을 만든다" (2026-12-01)
//   A 빈 칸 채우기: 반듯한 칸(연구소) 중 비어 있던 칸(필요)을 채움
//     a1 네 칸 중 빈 칸으로 조각이 들어감   a2 4×4 칸에서 파랑 두 칸이 채워져 N 이 완성됨
//   C 사람 N: N 글자 안에 사람
//     c1 왼쪽 획 위에 머리 = 사람이 필요(오른쪽)를 향해 손을 뻗음   c2 양쪽에 머리 = 사람과 사람을 이음
//   파일마다 mark(기호) · full(기호 + 글자) · icon(흰 둥근 네모) · dark(어두운 바탕 가로 로고)
//   글자는 Pretendard(SIL OFL)를 '선(path)'으로 바꿔 넣음 → 어느 컴퓨터에서도 똑같이 보임
// 사용: npm i --no-save opentype.js@1.3.4 && node tools/brand/needslab-logos.mjs
//   (또는 OPENTYPE=<opentype.js 경로> node tools/brand/needslab-logos.mjs) → site/needslab/logo-options/
// 예전 시안: v1 귀여운 캐릭터 · v2 말풍선 — '말풍선은 채팅 회사 같다'고 해서 git 기록에만
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const ot = require(process.env.OPENTYPE || 'opentype.js')
const root = new URL('../../', import.meta.url)
const OUT = new URL('site/needslab/logo-options/', root)
mkdirSync(OUT, { recursive: true })
for (const f of readdirSync(OUT)) if (f.endsWith('.svg')) rmSync(new URL(f, OUT))

const load = (w) => {
  const b = readFileSync(new URL(`node_modules/pretendard/dist/public/static/Pretendard-${w}.otf`, root))
  return ot.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}
const F = { semibold: load('SemiBold'), bold: load('Bold') }
const r1 = (n) => Math.round(n * 10) / 10
/** 글자 → path (왼쪽 x, 기준선 y). spacing = 글자 사이(px). [d, 너비] */
function textPath(s, x, y, size, font, spacing = 0) {
  let cx = x
  const ds = []
  const chars = [...s]
  chars.forEach((ch, i) => {
    const g = font.charToGlyph(ch)
    ds.push(g.getPath(cx, y, size).toPathData(1))
    cx += (g.advanceWidth / font.unitsPerEm) * size
    if (i < chars.length - 1) cx += (font.getKerningValue(g, font.charToGlyph(chars[i + 1])) / font.unitsPerEm) * size + spacing
  })
  return [ds.join(''), r1(cx - x)]
}

// 색: 남색(믿음) + 포인트 하나
const NAVY = '#14233F'
const EMPTY = '#E3E8F0'
const BLUE = '#2F6BFF'
const CORAL = '#FF6B4A'

// ───────── 기호 (120×120) — {ink} {empty} 자리는 밝은 · 어두운 바탕에 따라 바꿈 ─────────
const cells = (list) => list.map(([x, y, s, fill]) => `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${r1(s * 0.22)}" fill="${fill}"/>`).join('')
const MARKS = {
  a1: {
    group: 'A 빈 칸 채우기',
    name: '네 칸',
    idea: '반듯한 네 칸(연구소) 중 비어 있던 한 칸에 파란 조각이 들어감 = 사람의 빈 곳(필요)을 찾아 채움',
    accent: BLUE,
    svg: cells([
      [9, 65, 46, '{ink}'],
      [65, 65, 46, '{ink}'],
      [9, 9, 46, '{ink}'],
      [65, 9, 46, '{empty}'],
      [72, 2, 46, BLUE],
    ]),
  },
  a2: {
    group: 'A 빈 칸 채우기',
    name: '칸으로 만든 N',
    idea: '4×4 칸(데이터 · 연구)에서 파랑 두 칸이 채워지면 N 이 완성됨 = 필요를 채우면 니즈랩',
    accent: BLUE,
    svg: (() => {
      const s = 22
      const g = 6
      const o = 7
      const list = []
      for (let c = 0; c < 4; c++)
        for (let r = 0; r < 4; r++) {
          const on = c === 0 || c === 3
          const diag = (c === 1 && r === 1) || (c === 2 && r === 2)
          list.push([o + c * (s + g), o + r * (s + g), s, diag ? BLUE : on ? '{ink}' : '{empty}'])
        }
      return cells(list)
    })(),
  },
  c1: {
    group: 'C 사람 N',
    name: '손 뻗는 사람',
    idea: 'N 의 왼쪽 획 위에 머리 = 사람. 사선은 필요를 향해 뻗은 팔 — 니즈랩의 중심은 사람',
    accent: CORAL,
    svg: `<path d="M22 98 V50 H42 L78 79 V22 H98 V98 H78 L42 69 V98 Z" fill="{ink}"/><circle cx="32" cy="30" r="11.5" fill="${CORAL}"/>`,
  },
  c2: {
    group: 'C 사람 N',
    name: '이어진 두 사람',
    idea: '양쪽 획 위에 머리 = 두 사람, 사선이 둘을 이음 — 사람과 사람의 필요를 잇는 회사',
    accent: CORAL,
    svg: `<path d="M22 100 V52 H42 L78 81 V52 H98 V100 H78 L42 71 V100 Z" fill="{ink}"/><circle cx="32" cy="31" r="11.5" fill="${CORAL}"/><circle cx="88" cy="31" r="11.5" fill="{ink}"/>`,
  },
}
const paint = (s, dark) => s.replaceAll('{ink}', dark ? '#FFFFFF' : NAVY).replaceAll('{empty}', dark ? 'rgba(255,255,255,0.16)' : EMPTY)
/** 글자: NeedsLab (Lab 은 포인트 색) + 아래 한 줄 '사람의 필요를 연구합니다' */
function word(x, y, accent, dark) {
  const ink = dark ? '#FFFFFF' : NAVY
  const [d1, w1] = textPath('Needs', x, y - 8, 54, F.bold, -0.8)
  const [d2, w2] = textPath('Lab', x + w1 + 0.5, y - 8, 54, F.bold, -0.8)
  const [d3] = textPath('사람의 필요를 연구합니다', x + 2, y + 20, 15.5, F.semibold, 0.6)
  return [`<path d="${d1}" fill="${ink}"/><path d="${d2}" fill="${accent}"/><path d="${d3}" fill="${dark ? 'rgba(255,255,255,0.7)' : '#6B778A'}"/>`, w1 + w2 + 1]
}

const svg = (w, h, body, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`
const sheet = []
for (const [k, m] of Object.entries(MARKS)) {
  const title = `NeedsLab 니즈랩 — ${m.group} · ${m.name}`
  writeFileSync(new URL(`${k}-mark.svg`, OUT), svg(120, 120, paint(m.svg, false), title))
  writeFileSync(new URL(`${k}-icon.svg`, OUT), svg(120, 120, `<rect width="120" height="120" rx="28" fill="#FFFFFF"/><g transform="translate(18 18) scale(.7)">${paint(m.svg, false)}</g>`, title))
  const [wl, ww] = word(142, 76, m.accent, false)
  const W = Math.ceil(142 + ww + 12)
  writeFileSync(new URL(`${k}-full.svg`, OUT), svg(W, 120, `${paint(m.svg, false)}${wl}`, title))
  const [wd] = word(142 + 24, 76 + 24, m.accent, true)
  writeFileSync(new URL(`${k}-dark.svg`, OUT), svg(W + 48, 168, `<rect width="${W + 48}" height="168" rx="20" fill="${NAVY}"/><g transform="translate(24 24)">${paint(m.svg, true)}</g>${wd}`, title))
  sheet.push({ k, ...m, W })
}
writeFileSync(new URL('README.md', OUT), `# 니즈랩 로고 시안 v3 (2026-12-01)

**한 문장**: 사람의 필요를 연구해서, 꼭 필요한 것을 만든다 — 담을 것: 사람 · 필요(빈 곳) · 연구(Lab)

\`node tools/brand/needslab-logos.mjs\` 로 만듦 — 글자는 Pretendard(SIL OFL)를 선으로 바꿔 넣음.
v1(귀여운 캐릭터) · v2(말풍선)는 git 기록에만.

| 시안 | 뜻 | 파일 |
|---|---|---|
${sheet.map((m) => `| ${m.group} — ${m.k} ${m.name} | ${m.idea} | \`${m.k}-mark.svg\` · \`${m.k}-full.svg\` · \`${m.k}-icon.svg\` · \`${m.k}-dark.svg\` |`).join('\n')}
`)
console.log(sheet.map((m) => `✓ ${m.k} ${m.group} · ${m.name} (full ${m.W}×120)`).join('\n'))
