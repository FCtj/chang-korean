// 통역사 코스 추가 단원 파일 하나 검사 (tools/lao/situ/interp/*.mjs)
// 사용: node tools/lao/check-part.mjs tools/lao/situ/interp/<파일>.mjs
//   단어 = 라오스 정부 사전에 있는 말 · 예문에 그 단어 · 단원 안 그림/뜻 겹침 없음 · 기존 통역 단원과 겹침 없음 ·
//   Emoji 14 이후 그림 금지 · 단어 12~25개 · 문장 4~12개 · 예문 90자 이하 · key 형식
// 파일 형식: export default { units: [{ key: 'd7-NN', icon, title, words: [[라오, 뜻, 그림, 예문 라오, 예문 뜻]], phrases: [[라오, 뜻, 그림]] }] }
import { readFileSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const ROOT = new URL('../..', import.meta.url).pathname
const file = process.argv[2]
if (!file) {
  console.error('사용: node tools/lao/check-part.mjs <파일.mjs>')
  process.exit(2)
}
const { laoNormalize: N, laoSyllables, laoHangul } = await import(pathToFileURL(`${ROOT}src/lao.ts`).href)
const C = `${ROOT}tools/_work/lao/dl/whl/laonlp/corpus`
if (!existsSync(`${C}/lao-eng-dictionary.csv`)) {
  console.error('사전 없음 — tools/README.md 1. 라오스어판의 pip download laonlp')
  process.exit(2)
}
const dict = new Set()
for (const line of readFileSync(`${C}/lao-eng-dictionary.csv`, 'utf8').split('\n').slice(1)) {
  const w = line.split(',')[1]
  if (w) dict.add(N(w.trim()))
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
const inDict = (w) => {
  const c = N(w)
  if (dict.has(c)) return true
  const m = /^(ການ|ຄວາມ)(.+)$/.exec(c)
  return (m && dict.has(m[2])) || splits(c, 3)
}
const BANNED = new Set([...'🫠🫢🫣🫡🫥🫤🥹🫱🫲🫳🫴🫰🫵🫶🪸🪷🪹🪺🫘🫗🫙🛝🛞🛟🪬🪩🪫🩼🩻🫧🪪🟰🫨🩷🩵🩶🫏🪿🫎🪼🪽🪮🪭🫚🫛🪯🛜🪇🪈🫩🫆🪾🫜🪉🪏🫟🔞'])
const LAO = /[຀-໿]/
const HANGUL = /[가-힣]/

// 기존 통역 단원(daily-7.mjs 안의 기본 12단원)의 말
const base = (await import(pathToFileURL(`${ROOT}tools/lao/situ/daily-7-base.mjs`).href)).default.units
const taken = new Map()
for (const u of base) for (const r of [...u.words, ...u.phrases]) taken.set(N(r[0]), `기존 ${u.key}`)

const part = (await import(pathToFileURL(resolve(file)).href + `?t=${Date.now()}`)).default
let errors = 0
const fail = (m) => (errors++, console.log('✗ ' + m))
const seen = new Map()
let nw = 0
let np = 0
for (const u of part.units ?? []) {
  const where = u.key
  if (!/^d7-\d{2}$/.test(u.key ?? '')) fail(`${where}: key 는 'd7-NN'`)
  if (taken.has(u.key) || base.some((b) => b.key === u.key)) fail(`${where}: key 가 기존 단원과 같음`)
  if (!u.icon || !HANGUL.test(u.title ?? '')) fail(`${where}: icon · 한국어 title 필요`)
  const ws = u.words ?? []
  const ps = u.phrases ?? []
  if (ws.length < 12 || ws.length > 25) fail(`${where}: 단어 ${ws.length}개 (12~25)`)
  if (ps.length < 4 || ps.length > 12) fail(`${where}: 문장 ${ps.length}개 (4~12)`)
  const em = new Set()
  const mean = new Set()
  const row = (term, ko, e, kind) => {
    const w = `${where} ${kind} "${term}"`
    if (!LAO.test(term ?? '') || HANGUL.test(term)) fail(`${w}: 라오어 칸`)
    if (!HANGUL.test(ko ?? '')) fail(`${w}: 뜻은 한국어`)
    if (!e) fail(`${w}: 그림 없음`)
    if ([...(e ?? '')].some((ch) => BANNED.has(ch))) fail(`${w}: 그림 ${e} 은 Emoji 14 이후 (오래된 폰에서 안 보임)`)
    if (em.has(e)) fail(`${w}: 그림 ${e} 이 단원에 이미 있음`)
    em.add(e)
    if (mean.has(ko)) fail(`${w}: 뜻 "${ko}" 이 단원에 이미 있음`)
    mean.add(ko)
    const k = N(term)
    if (taken.has(k)) fail(`${w}: ${taken.get(k)} 에 이미 있음`)
    if (seen.has(k)) fail(`${w}: 이 파일 ${seen.get(k)} 에 이미 있음`)
    seen.set(k, where)
  }
  for (const r of ws) {
    if (!Array.isArray(r) || r.length !== 5) {
      fail(`${where} 단어 ${JSON.stringify(r)?.slice(0, 40)}: [라오, 뜻, 그림, 예문 라오, 예문 뜻] 5칸`)
      continue
    }
    const [term, ko, e, exLo, exKo] = r
    row(term, ko, e, '단어')
    if (/\s/.test(term)) fail(`${where} 단어 "${term}": 띄어쓰기 (단어는 한 덩어리)`)
    if (!inDict(term)) fail(`${where} 단어 "${term}": 라오스 정부 사전에 없음 → 다른 말로 바꾸거나 문장으로`)
    if (!exLo?.includes(term)) fail(`${where} 단어 "${term}": 예문에 그 단어가 그대로 없음 → ${exLo}`)
    if ((exLo ?? '').length > 90) fail(`${where} 단어 "${term}": 예문 너무 김 (${exLo.length}자, 90자까지)`)
    if (!HANGUL.test(exKo ?? '') || HANGUL.test(exLo ?? '')) fail(`${where} 단어 "${term}": 예문 뜻은 한국어, 예문은 라오어`)
    nw++
  }
  for (const r of ps) {
    if (!Array.isArray(r) || r.length !== 3) {
      fail(`${where} 문장 ${JSON.stringify(r)?.slice(0, 40)}: [라오, 뜻, 그림] 3칸`)
      continue
    }
    row(r[0], r[1], r[2], '문장')
    np++
  }
}
if (errors) {
  console.log(`\n${errors}개 문제`)
  process.exit(1)
}
console.log(`✓ ${file}: ${part.units.length}단원 · 단어 ${nw} · 문장 ${np}`)
// 읽기 확인용 (한글 발음이 이상하면 철자를 다시 볼 것)
if (process.argv.includes('--read')) for (const u of part.units) console.log(`${u.key} ${u.title}: ${u.words.map((r) => `${r[0]}(${laoHangul(r[0])})`).join(' ')}`)
