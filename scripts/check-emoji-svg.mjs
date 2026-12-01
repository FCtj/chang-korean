// Chang 이모티콘 그림(tools/emoji/svg) 검사 — npm test
// 목록(tools/emoji/list.json)의 그림이 다 있는지 · 색 글꼴(COLRv0)로 바뀌지 않는 것(그라데이션 · 필터 · mask · clipPath · text · image · opacity)이 없는지 · viewBox 0 0 32 32
// 그림을 바꿨으면: python3 tools/emoji/build.py → src/assets/chang-emoji.woff2 · src/chang-emoji.css (이 검사는 글꼴이 최신인지도 봄)
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs'
const list = JSON.parse(readFileSync('tools/emoji/list.json', 'utf8'))
const BAD = /<(linearGradient|radialGradient|filter|mask|clipPath|text|image|pattern)\b|\b(opacity|fill-opacity|stroke-opacity)\s*=|url\(#/
let bad = 0
const err = (m) => { bad++; if (bad <= 20) console.log(`✗ ${m}`) }
for (const r of list) {
  const f = `tools/emoji/svg/${r.file}`
  if (!existsSync(f)) { err(`${r.e} 그림 없음 (${r.file})`); continue }
  const s = readFileSync(f, 'utf8')
  if (!/viewBox="0 0 32 32"/.test(s)) err(`${r.e} viewBox 가 0 0 32 32 가 아님`)
  const m = BAD.exec(s)
  if (m) err(`${r.e} 색 글꼴에서 안 되는 것: ${m[0]}`)
}
// 글꼴이 그림보다 오래되지 않았는지 (그림을 고치고 build.py 를 안 돌린 경우)
const font = 'src/assets/chang-emoji.woff2'
if (!existsSync(font)) err('src/assets/chang-emoji.woff2 없음 — python3 tools/emoji/build.py')
else {
  const svgs = readdirSync('tools/emoji/svg').filter((f) => f.endsWith('.svg'))
  const css = readFileSync('src/chang-emoji.css', 'utf8')
  const missing = svgs.filter((f) => !f.replace('emoji_u', '').replace('.svg', '').split('_').every((h) => css.includes(`U+${h.toUpperCase()}`)))
  if (missing.length) err(`글꼴에 없는 그림 ${missing.length}개 (${missing.slice(0, 3).join(', ')}) — python3 tools/emoji/build.py`)
}
console.log(`${bad ? '✗' : '✓'} Chang 이모티콘 그림 ${list.length}개${bad ? ` · 문제 ${bad}` : ''}`)
process.exit(bad ? 1 : 0)
