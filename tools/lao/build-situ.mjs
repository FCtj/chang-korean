// 라오스어판 상황별 ② — 한국 사람이 라오스에서 바로 쓰는 말 (여행 · 연애 · 생활) · 통역사 분야별 단어
// 원본: tools/lao/situ/daily-N.mjs (사람이 직접 쓴 단어 · 문장 · 예문)
//   단어 줄  [라오, 뜻, 그림, 예문 라오, 예문 뜻]
//   문장 줄  [라오, 뜻, 그림]
// 출력: src/data/lo/daily-N.ts (읽기는 src/lao.ts 규칙으로 자동: 단어 = 로마자, 문장·예문 = 한글)
// 검사: 단어는 라오스 정부 사전(lao-eng-dictionary, MIT) · 위키낱말사전 · Lao-Dictionary 에 있는 말만
//       (그대로 / ການ·ຄວາມ + 사전 단어 / 사전 단어 2~3개를 이은 말), 예문에 그 단어가 들어 있어야 함
// 사용: node tools/lao/build-situ.mjs   (사전: tools/_work/lao/dl — tools/README.md 1. 라오스어판)
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const { laoNormalize: N, laoRoman, laoHangul, laoSyllables } = await import(pathToFileURL(`${ROOT}/src/lao.ts`).href)
const C = `${WORK}/lao/dl/whl/laonlp/corpus`
if (!existsSync(`${C}/lao-eng-dictionary.csv`)) {
  console.error(`사전이 없어요: ${C} — tools/README.md 의 pip download laonlp 부분을 먼저`)
  process.exit(1)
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

const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
// 묶음마다 같은 단어가 두 번 나오면 안 됨 (4~6 생활 코스 · 7 통역사 단어는 따로 — 통역에도 '병원' 같은 말이 필요)
const FILES = [4, 5, 6, 7]
const GROUP = { 4: 'life', 5: 'life', 6: 'life', 7: 'interpret' }
const seenBy = {}
let errors = 0
const fail = (m) => (errors++, console.error('✗ ' + m))
const out = []
for (const n of FILES) {
  const src = `${ROOT}/tools/lao/situ/daily-${n}.mjs`
  const { default: C } = await import(pathToFileURL(src).href)
  const seen = (seenBy[GROUP[n]] ??= new Map())
  const units = []
  const ex = []
  for (const u of C.units) {
    const em = new Set()
    const mean = new Set()
    const check = (term, ko, e, where) => {
      if (seen.has(term)) fail(`${where} "${term}": 이미 있음 (${seen.get(term)})`)
      seen.set(term, `${n}/${u.key}`)
      if (em.has(e)) fail(`${where} "${term}": 그림 ${e} 이 단원에 이미 있음`)
      em.add(e)
      if (mean.has(ko)) fail(`${where} "${term}": 뜻 "${ko}" 이 단원에 이미 있음`)
      mean.add(ko)
    }
    const words = u.words.map(([term, ko, e, exLo, exKo]) => {
      check(term, ko, e, `daily-${n}/${u.key} 단어`)
      if (/\s/.test(term)) fail(`daily-${n}/${u.key} 단어 "${term}": 띄어쓰기`)
      if (!inDict(term)) fail(`daily-${n}/${u.key} 단어 "${term}": 사전에 없음`)
      if (!exLo.includes(term)) fail(`daily-${n}/${u.key} 단어 "${term}": 예문에 단어가 없음 → ${exLo}`)
      ex.push(`  ${q(term)}: { ex: ${q(exLo)}, rom: ${q(laoHangul(exLo))}, ko: ${q(exKo)} },`)
      return `      [${q(term)}, ${q(laoRoman(term))}, ${q(ko)}, ${q(e)}],`
    })
    const phrases = u.phrases.map(([term, ko, e]) => {
      check(term, ko, e, `daily-${n}/${u.key} 문장`)
      return `      [${q(term)}, ${q(laoHangul(term))}, ${q(ko)}, ${q(e)}],`
    })
    units.push(`  {\n    key: ${q(u.key)},\n    icon: ${q(u.icon)},\n    title: ${q(u.title)},\n    words: [\n${words.join('\n')}\n    ],\n    phrases: [\n${phrases.join('\n')}\n    ],\n  },`)
  }
  const nw = C.units.reduce((a, u) => a + u.words.length, 0)
  const np = C.units.reduce((a, u) => a + u.phrases.length, 0)
  out.push([n, `// 라오스어판 — 상황별 ② ${C.title}: 한국 사람이 라오스에서 바로 쓰는 말
// 원본: tools/lao/situ/daily-${n}.mjs → node tools/lao/build-situ.mjs 로 만듦 (이 파일을 직접 고치지 말고 원본을 고칠 것)
// 단어: 라오스 정부 사전(E-Government Center, Ministry of Posts and Telecommunications of Laos — lao-eng-dictionary, MIT) ·
//   위키낱말사전 라오어 목록에 있는 말만 · 문장 · 예문 · 뜻: 앱에서 새로 씀 (초안, 원어민 검수 필요)
// 읽기: 단어 = 로마자, 문장 · 예문 = 한글 (src/lao.ts 규칙, 성조 표시 없음) · 자세한 출처: ./SOURCES.md
import type { EdUnit, EdExampleMap } from '../edition-types'

export const UNITS: EdUnit[] = [
${units.join('\n')}
]

export const EX: EdExampleMap = {
${ex.join('\n')}
}
`, `${C.units.length}단원 · 단어 ${nw} · 문장 ${np}`])
}
if (errors) {
  console.error(`\n${errors}개 문제 — 고친 뒤 다시`)
  process.exit(1)
}
for (const [n, s, info] of out) {
  writeFileSync(`${ROOT}/src/data/lo/daily-${n}.ts`, s)
  console.log(`✓ src/data/lo/daily-${n}.ts: ${info}`)
}
