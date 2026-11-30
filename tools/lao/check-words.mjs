// 라오어 단어가 라오스 정부 사전(lao-eng-dictionary) · 위키낱말사전에 있는지 + 영어 뜻 · 한글 읽기
// 사용: node tools/lao/check-words.mjs ຂໍ້ຄວາມ ໂຮງໝໍ ...
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const ROOT = new URL('../..', import.meta.url).pathname
const { laoNormalize: N, laoSyllables, laoHangul } = await import(pathToFileURL(`${ROOT}src/lao.ts`).href)
const C = `${ROOT}tools/_work/lao/dl/whl/laonlp/corpus`
const gloss = new Map()
const dict = new Set()
for (const line of readFileSync(`${C}/lao-eng-dictionary.csv`, 'utf8').split('\n').slice(1)) {
  const [, w, en] = line.split(',')
  if (!w) continue
  const k = N(w.trim())
  dict.add(k)
  if (en) gloss.set(k, [gloss.get(k), en.trim()].filter(Boolean).join(' / '))
}
for (const f of ['wiktionary-20210720.txt', 'Lao-Dictionary.txt']) for (const w of readFileSync(`${C}/${f}`, 'utf8').split('\n')) if (w.trim()) dict.add(N(w.trim()))
function splits(w, depth) {
  const syl = laoSyllables(w)
  const go = (i, d) => {
    if (i === syl.length) return true
    if (d === 0) return false
    for (let j = syl.length; j > i; j--) {
      const piece = syl.slice(i, j).join('')
      if (piece.length >= 2 && dict.has(piece) && !(i === 0 && j === syl.length) && go(j, d - 1)) return true
    }
    return false
  }
  return syl.length >= 2 && go(0, depth)
}
for (const w of process.argv.slice(2)) {
  const k = N(w)
  const how = dict.has(k) ? '사전 그대로' : /^(ການ|ຄວາມ)(.+)$/.test(k) && dict.has(k.replace(/^(ການ|ຄວາມ)/, '')) ? 'ການ/ຄວາມ+사전 단어' : splits(k, 3) ? '사전 단어를 이은 말' : '✗ 사전에 없음'
  console.log(`${w}\t${how}\t${laoHangul(w)}\t${(gloss.get(k) ?? '').slice(0, 80)}`)
}
