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

/** 출처 열(통역사 코스) → 사람이 읽는 출처 (앱 '?' 창 · SOURCES) — 'LAW:bank:3|BOK:예금' 처럼 둘이면 '라오어 … · 한국어 …' */
function srcLabel(src) {
  const parts = String(src).split('|')
  if (parts.length > 1) return parts.map((p, i) => (i === 0 ? '라오어: ' : '한국어 용어: ') + srcLabel(p.trim())).join(' · ')
  let m
  if ((m = /^EPS([12]):p(\d+)$/.exec(src))) return `고용허가제 한국어 표준교재 라오스어판 ${m[1]}권 ${m[2]}쪽 (고용노동부·한국산업인력공단, 2019)`
  if ((m = /^PENAL:(\d+)$/.exec(src))) return `라오스 형법전 제${m[1]}조 (관보, 2018 시행)`
  if ((m = /^DRUG:(\d+)$/.exec(src))) return `라오스 약사법 제${m[1]}조 (관보, 2025 개정)`
  if ((m = /^NUT:p(\d+)$/.exec(src))) return `라오스 보건부 「영양 용어집」 ${m[1]}쪽 (국가영양센터, 2023)`
  if ((m = /^BOK:(.+)$/.exec(src))) return `한국은행 경제금융용어 700선 「${m[1]}」 (2020)`
  if ((m = /^LAW:([a-z0-9-]+):(\d+)$/.exec(src))) {
    if (!LAWS[m[1]]) fail(`출처 ${src}: 법률 코드가 ${WORK}/sources/laws.json 에 없음 (python3 tools/lao/gazette-econ.py)`)
    return `${LAWS[m[1]]?.name ?? m[1]} 제${m[2]}조 (관보, ${LAWS[m[1]]?.year ?? '?'})`
  }
  return src
}
// 관보 법령 이름 (LAW:<코드>:<조>) — tools/_work/sources/laws.json 이 있으면 거기서
const LAWS = existsSync(`${WORK}/sources/laws.json`) ? JSON.parse(readFileSync(`${WORK}/sources/laws.json`, 'utf8')) : {}
const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
// 묶음마다 같은 단어가 두 번 나오면 안 됨 (4~6 생활 코스 · 7 통역사 단어는 따로 — 통역에도 '병원' 같은 말이 필요)
const FILES = [4, 5, 6, 7] // 7 = 통역사 단어 (출처 열 있음 — tools/lao/check-src-part.mjs 로 출처 검사)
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
  const srcs = []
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
    const words = u.words.map(([term, ko, e, exLo, exKo, src]) => {
      check(term, ko, e, `daily-${n}/${u.key} 단어`)
      if (/\s/.test(term)) fail(`daily-${n}/${u.key} 단어 "${term}": 띄어쓰기`)
      // 출처 열이 있는 말(교재 · 법령 원문)은 그 자료가 근거 — 사전 확인은 check-src-part.mjs 가 출처별로 함
      if (src) srcs.push(`  ${q(term)}: ${q(srcLabel(src))},`)
      else if (!inDict(term)) fail(`daily-${n}/${u.key} 단어 "${term}": 사전에 없음`)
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
  const head = srcs.length
    ? `// 라오스어판 — ${C.title}: 단어마다 출처가 있음 (아래 SRC · ./SOURCES.md)
// 원본: tools/lao/situ/daily-${n}.mjs(+ interp2/*.mjs) → node tools/lao/build-situ.mjs 로 만듦 (이 파일을 직접 고치지 말고 원본을 고칠 것)
// 출처: 고용허가제 한국어 표준교재 라오스어판(2019) · 라오스 관보 현행 법령(형법전 2018 · 약사법 2025 …) · 한국은행 경제금융용어 700선(2020)
//   예문 · 상황 문장 · 한국어 뜻은 앱에서 새로 씀 (초안, 원어민 · 전문가 검수 필요)
// 읽기: 단어 = 로마자, 문장 · 예문 = 한글 (src/lao.ts 규칙, 성조 표시 없음)`
    : ''
  out.push([n, (head ? head + '\n' : '') + `// 라오스어판 — 상황별 ② ${C.title}: 한국 사람이 라오스에서 바로 쓰는 말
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
${srcs.length ? `\n/** 단어 → 출처 (앱 '?' 창에 보임) */\nexport const SRC: Record<string, string> = {\n${srcs.join('\n')}\n}\n` : ''}`, `${C.units.length}단원 · 단어 ${nw} · 문장 ${np}`])
}
if (errors) {
  console.error(`\n${errors}개 문제 — 고친 뒤 다시`)
  process.exit(1)
}
for (const [n, s0, info] of out) {
  // 출처가 있는 파일(통역사 코스)은 위의 출처 머리말만 (예전 '사전에 있는 말만' 머리말은 뺌)
  const s = s0.startsWith('// 라오스어판 — 상황별 ②') ? s0 : s0.replace(/\/\/ 라오스어판 — 상황별 ②[\s\S]*?\nimport type/, 'import type')
  writeFileSync(`${ROOT}/src/data/lo/daily-${n}.ts`, s)
  console.log(`✓ src/data/lo/daily-${n}.ts: ${info}`)
}
