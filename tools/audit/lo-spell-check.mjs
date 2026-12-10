// 라오어 철자 두 가지 중 어느 쪽이 근거가 있는지 세어 봄: node tools/audit/lo-spell-check.mjs <옛> <새> [<옛> <새> …]
//   정부 사전(lao-eng-dictionary) · 다른 사전(Lao-Dictionary · 위키낱말사전) 에 있는지, 정부 글(라-라 사전 예문 + 매일 받는 글)에 몇 번 나오는지, 앱에 몇 번 있는지
import { readFileSync, readdirSync, existsSync } from 'node:fs'
const ROOT = process.cwd(), C = `${ROOT}/tools/_work/lao/dl/whl/laonlp/corpus`
const gov = new Set(readFileSync(`${C}/lao-eng-dictionary.csv`, 'utf8').split('\n').map((l) => l.split(',')[1]?.trim()))
const other = new Set(['Lao-Dictionary.txt', 'wiktionary-20210720.txt'].flatMap((f) => readFileSync(`${C}/${f}`, 'utf8').split('\n').map((x) => x.trim())))
const GOVDIR = process.env.GOV_TEXT || `${ROOT}/../lao-gov-daily/tools/_work/sources/gov`
let text = readFileSync(`${ROOT}/src/data/lo/lala.ts`, 'utf8')
if (existsSync(GOVDIR)) for (const f of readdirSync(GOVDIR).filter((f) => f.endsWith('.jsonl'))) text += readFileSync(`${GOVDIR}/${f}`, 'utf8')
const app = readdirSync(`${ROOT}/src/data/lo`).filter((f) => /^(level|freq|daily)-[1-7]\.ts$/.test(f)).map((f) => readFileSync(`${ROOT}/src/data/lo/${f}`, 'utf8')).join('\n')
const count = (s, w) => s.split(w).length - 1
export const evidence = (w) => ({ gov: gov.has(w), other: other.has(w), text: count(text, w), head: count(app, `['${w}',`), app: count(app, w) })
if (process.argv[1].endsWith('lo-spell-check.mjs')) {
  const a = process.argv.slice(2)
  for (let i = 0; i < a.length; i += 2) {
    for (const w of [a[i], a[i + 1]]) { const e = evidence(w); console.log(`${w}\t정부사전 ${e.gov ? 'O' : 'X'} · 다른사전 ${e.other ? 'O' : 'X'} · 정부글 ${e.text} · 앱 표제어 ${e.head} · 앱 전체 ${e.app}`) }
    console.log()
  }
}
