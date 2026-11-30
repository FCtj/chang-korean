// 라오스어판 문장 → 낱말 나누기 (라오어는 띄어 쓰지 않음) → src/data/lo/seg.ts
// 앱은 이걸로 예문 · 상황 문장의 라오어 낱말과 한글 발음을 같은 색으로 맞춰 보여 줌 (src/lao.ts laoWords)
// 사용: node tools/lao/build-seg.mjs   (사전: tools/_work/lao/dl — tools/README.md 1. 라오스어판)
//   라오 데이터(src/data/lo/*.ts)나 src/lao.ts 음절 규칙을 바꾸면 다시 돌릴 것 (npm test 가 빠진 문장 수를 알려 줌)
// 방법: 음절(laoSyllables)로 자른 뒤, 사전에 있는 말(라오스 정부 사전 · 위키낱말사전 · Lao-Dictionary · 맞춤법 사전 + 앱 단어)로
//   가장 적은 조각이 되게 묶음 (사전에 없는 음절은 벌점). 예문은 그 단원 단어가 한 덩어리가 되게 먼저 자름
// 형식: SEG[ttsKey(문장)] = 라오어 덩어리(띄어쓰기 · 문장부호로 나뉜 부분)마다 낱말의 음절 수, 덩어리 사이는 공백 — 예 '3211 2'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const { laoNormalize: N, laoSyllables } = await import(pathToFileURL(`${ROOT}/src/lao.ts`).href)
const { ttsKey } = await import(pathToFileURL(`${ROOT}/src/ttsKey.ts`).href)
const { LEVELS } = await import(pathToFileURL(`${ROOT}/src/data/lo/index.ts`).href)
const { DAILY } = await import(pathToFileURL(`${ROOT}/src/data/lo/daily.ts`).href)
const C = `${WORK}/lao/dl/whl/laonlp/corpus`
if (!existsSync(`${C}/lao-eng-dictionary.csv`)) {
  console.error(`사전이 없어요: ${C} — tools/README.md 의 pip download laonlp 부분을 먼저`)
  process.exit(1)
}
const dict = new Set()
const app = new Set() // 앱 단어장에 있는 말 (한국어 뜻을 보여 줄 수 있음) — 이것으로 나누는 쪽을 더 좋아함
const add = (w, set = dict) => {
  const c = N(String(w).trim())
  if (c && /^[຀-໿]+$/.test(c)) set.add(c)
}
for (const line of readFileSync(`${C}/lao-eng-dictionary.csv`, 'utf8').split('\n').slice(1)) add(line.split(',')[1] ?? '')
for (const f of ['wiktionary-20210720.txt', 'Lao-Dictionary.txt', 'lo_spellcheck_dict.txt']) for (const w of readFileSync(`${C}/${f}`, 'utf8').split('\n')) add(w)
const levels = [...LEVELS, ...DAILY]
for (const lv of levels) for (const u of lv.UNITS) for (const r of u.words) (add(r[0]), add(r[0], app))

const MAXW = 8 // 낱말 하나 최대 음절 수
/** 음절 배열 → 낱말마다 음절 수 (앱 단어 1점 · 사전에만 있는 말 2.05점 · 없는 한 음절 2.2점 — 가장 적은 점수)
 *  사전에만 있는 긴 말은 앱 단어 둘로 나뉘면 나눔 (낱말마다 한국어 뜻을 보여 주려고: ຂອງຂ້ອຍ → ຂອງ | ຂ້ອຍ) */
function cut(syl) {
  const n = syl.length
  const best = new Array(n + 1).fill(Infinity)
  const from = new Array(n + 1).fill(0)
  best[0] = 0
  for (let i = 1; i <= n; i++)
    for (let j = Math.max(0, i - MAXW); j < i; j++) {
      const w = syl.slice(j, i).join('')
      const cost = app.has(w) ? 1 : dict.has(w) ? 2.05 : i - j === 1 ? 2.2 : Infinity
      if (best[j] + cost < best[i]) (best[i] = best[j] + cost), (from[i] = j)
    }
  const lens = []
  for (let i = n; i > 0; i = from[i]) lens.unshift(i - from[i])
  return lens
}
/** 문장 → '3211 2' (term 이 있으면 그 말은 한 낱말로) */
function segment(text, term) {
  const s = N(text)
  const t = term ? N(term) : ''
  const chunks = s.split(/(\s+|[^຀-໿\s]+)/).filter((p) => /[຀-໿]/.test(p))
  return chunks
    .map((ch) => {
      // 단원 단어는 앞뒤를 먼저 자름 (음절 경계와 맞을 때만)
      const parts = []
      let rest = ch
      const at = t && t.length > 1 ? rest.indexOf(t) : -1
      if (at >= 0) {
        const a = rest.slice(0, at)
        const b = rest.slice(at + t.length)
        const ok = (x) => !x || laoSyllables(x).join('') === x
        if (ok(a) && ok(b) && laoSyllables(a + t).length === laoSyllables(a).length + laoSyllables(t).length) {
          if (a) parts.push([a, false])
          parts.push([t, true])
          rest = b
        }
      }
      if (rest) parts.push([rest, false])
      const lens = parts.flatMap(([p, whole]) => (whole ? [laoSyllables(p).length] : cut(laoSyllables(p))))
      // 앱은 덩어리 전체를 laoSyllables 로 자르므로 합이 같아야 함
      return lens.reduce((x, y) => x + y, 0) === laoSyllables(ch).length ? lens.join('') : ''
    })
    .join(' ')
}

const SEG = new Map()
let words = 0
let unknown = 0
const put = (text, term) => {
  const k = ttsKey(text)
  if (SEG.has(k)) return
  const v = segment(text, term)
  if (!/^[1-9]+( [1-9]+)*$/.test(v)) return // 맞지 않으면 빼고 앱은 색 없이
  SEG.set(k, v)
}
for (const lv of levels) {
  for (const [term, e] of Object.entries(lv.EX ?? {})) put(e.ex, term)
  for (const u of lv.UNITS) for (const r of u.phrases ?? []) put(r[0])
}
for (const v of SEG.values()) for (const d of v.replace(/ /g, '')) (words++, d === '1' && unknown++)
const body = [...SEG].map(([k, v]) => `'${k}':'${v}'`).join(',')
writeFileSync(
  `${ROOT}/src/data/lo/seg.ts`,
  `// 라오스어판 문장 낱말 나누기 — node tools/lao/build-seg.mjs 가 만듦 (직접 고치지 말 것)
// SEG[ttsKey(문장)] = 라오어 덩어리마다 낱말의 음절 수 (덩어리 사이 공백). 앱: src/lao.ts laoWords
export const SEG: Record<string, string> = {${body}}
`,
)
console.log(`✓ src/data/lo/seg.ts: 문장 ${SEG.size} · 낱말 ${words} (한 음절 ${unknown})`)
