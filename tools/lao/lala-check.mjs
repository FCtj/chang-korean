// tools/lao/lala/ko.tsv 의 예문이 낱말을 '낱말 경계에서' 담고 있는지 (글자만 들어 있으면 ✗) — 안 맞으면 새 예문 후보(lala.json)도 보여 줌
// 사용: node tools/lao/lala-check.mjs
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const { laoNormalize: N, laoSyllables } = await import(pathToFileURL(`${ROOT}/src/lao.ts`).href)
const C = `${WORK}/lao/dl/whl/laonlp/corpus`
const dict = new Set()
for (const l of readFileSync(`${C}/lao-eng-dictionary.csv`, 'utf8').split('\n').slice(1)) dict.add(N((l.split(',')[1] ?? '').trim()))
for (const f of ['wiktionary-20210720.txt', 'Lao-Dictionary.txt', 'lo_spellcheck_dict.txt']) for (const w of readFileSync(`${C}/${f}`, 'utf8').split('\n')) dict.add(N(w.trim()))
function segment(syl, known) {
  const n = syl.length
  const best = new Array(n + 1).fill(Infinity)
  const back = new Array(n + 1).fill(0)
  best[0] = 0
  for (let i = 0; i < n; i++) {
    if (best[i] === Infinity) continue
    for (let j = i + 1; j <= Math.min(n, i + 8); j++) {
      const c = known(syl.slice(i, j).join('')) ? 1 : j === i + 1 ? 2.2 : Infinity
      if (best[i] + c < best[j]) {
        best[j] = best[i] + c
        back[j] = i
      }
    }
  }
  const out = []
  for (let j = n; j > 0; j = back[j]) out.unshift(syl.slice(back[j], j).join(''))
  return out
}
export function aligned(text, w) {
  const ws = laoSyllables(w)
  for (const chunk of N(text).split(/[\s,.;:()“”"'‘’!?–]+/)) {
    if (!chunk.includes(w)) continue
    const syl = laoSyllables(chunk)
    const b = new Set([0])
    let at = 0
    for (const part of segment(syl, (x) => dict.has(x) || x === w)) b.add((at += laoSyllables(part).length))
    for (let i = 0; i + ws.length <= syl.length; i++) if (b.has(i) && b.has(i + ws.length) && syl.slice(i, i + ws.length).join('') === w) return true
  }
  return false
}
const lala = JSON.parse(readFileSync(`${WORK}/sources/gov/lala.json`, 'utf8'))
const byTerm = new Map(lala.entries.map((e) => [N(e.term), e]))
let bad = 0
for (const l of readFileSync(`${ROOT}/tools/lao/lala/ko.tsv`, 'utf8').split('\n').slice(1)) {
  if (!l.trim() || l.startsWith('#')) continue
  const [term, ko, , , ex, , mark] = l.split('\t')
  // 사람이 보고 '낱말로 맞게 쓰임'(합성어 안 · ການ/ຄວາມ + 낱말)이라고 적은 줄은 넘어감
  if (mark?.trim() === '경계 확인' || aligned(ex ?? '', N(term))) continue
  bad++
  const e = byTerm.get(N(term))
  console.log(`✗ ${term} (${ko}) — 예문: ${ex}\n   새 후보: ${e?.ex ? e.ex.text.slice(0, 160) : '(없음 — 낱말 경계에서 쓰인 글이 없음)'}`)
}
console.log(bad ? `\n${bad}줄: 예문이 낱말을 낱말 경계에서 담고 있지 않음` : '✓ 모든 예문이 낱말을 낱말 경계에서 담고 있음')
