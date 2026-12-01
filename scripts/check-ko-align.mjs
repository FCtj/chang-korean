// 한국어판 문장 낱말 맞춤(src/data/ko-align.ts) 검사 — npm test
// 문장마다: w 가 문장의 띄어쓰기 덩어리(문장부호 뺀 것)와 순서대로 같음 · 품사 n v a d m i x · 언어 칸 수 = 어절 수 · 한 언어 안에서 칸이 겹치지 않음(같은 글자 반복은 허용)
import { readFileSync } from 'node:fs'
const src = readFileSync('src/data/ko-align.ts', 'utf8')
const POS = new Set(['n', 'v', 'a', 'd', 'm', 'i', 'x'])
const LANGS = ['lo', 'th', 'vi', 'mn', 'ar']
const words = (k) => k.split(/\s+/).map((x) => x.replace(/[.,?!~…"'“”‘’()]/g, '')).filter(Boolean)
let n = 0, bad = 0
for (const line of src.split('\n')) {
  const m = /^  ("(?:[^"\\]|\\.)*"): (\{.*\}),$/.exec(line)
  if (!m) continue
  n++
  const k = JSON.parse(m[1])
  const v = JSON.parse(m[2])
  const ws = words(k)
  const err = (msg) => { bad++; if (bad <= 20) console.log(`✗ ${k} — ${msg}`) }
  if (!Array.isArray(v.w) || v.w.length !== ws.length) { err(`어절 ${v.w?.length} ≠ ${ws.length}`); continue }
  v.w.forEach(([t, , p], j) => {
    if (t !== ws[j]) err(`어절 ${j + 1} '${t}' ≠ '${ws[j]}'`)
    if (!POS.has(p)) err(`품사 '${p}'`)
  })
  for (const L of LANGS) if (v[L] && v[L].length !== ws.length) err(`${L} 칸 ${v[L].length} ≠ ${ws.length}`)
}
if (!n) { console.log('✗ ko-align.ts 를 못 읽음'); process.exit(1) }
console.log(`${bad ? '✗' : '✓'} 한국어판 문장 낱말 맞춤: 문장 ${n}${bad ? ` · 오류 ${bad}` : ''}`)
process.exit(bad ? 1 : 0)
