// 한국어판 문장 낱말 맞춤(ko-align) 검사: node tools/i18n/ko-align-check.mjs <out.json> <in.jsonl>
// out.json = [{ k, w: [[어절, 사전꼴, 품사]], lo: [...], th: [...], vi: [...], mn: [...], ar: [...] }] (in.jsonl 과 같은 순서 · 같은 문장)
// 규칙: w = 문장의 띄어쓰기 덩어리(문장부호 뺀 것)를 순서대로 모두 · 품사 n v a d m i x
//       언어마다 w 와 같은 길이, 칸마다 그 언어 번역 안에 글자 그대로 있는 부분(겹치지 않게) 또는 ""
import { readFileSync } from 'node:fs'
const [outF, inF] = process.argv.slice(2)
const out = JSON.parse(readFileSync(outF, 'utf8'))
const inp = readFileSync(inF, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
const LANGS = ['lo', 'th', 'vi', 'mn', 'ar']
const POS = new Set(['n', 'v', 'a', 'd', 'm', 'i', 'x'])
const words = (k) => k.split(/\s+/).map((x) => x.replace(/[.,?!~…"'“”‘’()]/g, '')).filter(Boolean)
let bad = 0, cells = 0, filled = 0
const err = (i, msg) => { bad++; if (bad <= 60) console.log(`#${i + 1} ${inp[i]?.k ?? ''} — ${msg}`) }
if (out.length !== inp.length) console.log(`문장 수가 달라요: out ${out.length} / in ${inp.length}`)
inp.forEach((src, i) => {
  const o = out[i]
  if (!o || o.k !== src.k) return err(i, `문장이 다름/없음 (${o?.k})`)
  const ws = words(src.k)
  if (!Array.isArray(o.w) || o.w.length !== ws.length) return err(i, `w 길이 ${o.w?.length} ≠ 어절 ${ws.length} (${ws.join(' | ')})`)
  o.w.forEach((x, j) => {
    if (!Array.isArray(x) || x.length !== 3) return err(i, `w[${j}] 모양`)
    if (x[0] !== ws[j]) err(i, `w[${j}] 어절 '${x[0]}' ≠ '${ws[j]}'`)
    if (!POS.has(x[2])) err(i, `w[${j}] 품사 '${x[2]}'`)
    if (!x[1]) err(i, `w[${j}] 사전꼴 없음`)
  })
  for (const L of LANGS) {
    const tr = src[L]
    if (!tr) continue
    const arr = o[L]
    if (!Array.isArray(arr) || arr.length !== ws.length) { err(i, `${L} 길이 ${arr?.length} ≠ ${ws.length}`); continue }
    const used = []
    arr.forEach((seg, j) => {
      cells++
      if (seg === '') return
      filled++
      // 겹치지 않는 자리 찾기
      let at = -1, from = 0
      while ((at = tr.indexOf(seg, from)) >= 0) {
        if (used.every(([a, b]) => at + seg.length <= a || at >= b)) break
        from = at + 1
      }
      if (at < 0) return err(i, `${L}[${j}] '${seg}' 가 번역에 없음/겹침: ${tr}`)
      used.push([at, at + seg.length])
    })
  }
})
console.log(`${bad ? '✗' : '✓'} 문장 ${inp.length} · 오류 ${bad} · 칸 채움 ${filled}/${cells} (${((100 * filled) / Math.max(1, cells)).toFixed(0)}%)`)
process.exit(bad ? 1 : 0)
