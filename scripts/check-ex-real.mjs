// 실제 문장 예문(Tatoeba) 검사 — src/data/ja/ex-real.ts · src/data/en/ex-real.ts · src/data/ex-real.ts (tools/exreal/)
// - 키가 그 판에 있는 단어인지 · 칸이 다 있는지 · 글자 모양(일본어 읽기는 가나, 번역에 한글 등) · Tatoeba 번호가 겹치지 않는지
import { readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const R = resolve('.')
const imp = (p) => import(pathToFileURL(`${R}/${p}`).href)
let errors = 0
const fail = (m) => {
  errors++
  console.error('✗ ' + m)
}
const KANA = /^[぀-ヿー・、。！？「」『』（）　\s!?.,…〜～]+$/u
const H = /[가-힣]/
let total = 0
for (const app of ['ja', 'en']) {
  const { REAL } = await imp(`src/data/${app}/ex-real.ts`)
  const terms = new Set()
  for (const f of ['index.ts', 'daily.ts']) {
    const m = await imp(`src/data/${app}/${f}`)
    for (const lv of m.LEVELS ?? m.DAILY) for (const u of lv.UNITS) for (const w of u.words) terms.add(w[0])
  }
  const ids = new Set()
  for (const [k, e] of Object.entries(REAL)) {
    total++
    const at = `${app}/ex-real.ts "${k}"`
    if (!terms.has(k)) fail(`${at}: 판에 없는 단어`)
    if (!e.ex?.trim() || !H.test(e.ko ?? '')) fail(`${at}: 예문 · 한국어 번역이 비었음`)
    if (!Number.isInteger(e.src) || e.src <= 0) fail(`${at}: Tatoeba 번호(src)가 이상함`)
    if (ids.has(e.src)) fail(`${at}: 같은 Tatoeba 문장을 두 단어에 씀 (${e.src})`)
    ids.add(e.src)
    if (app === 'ja' && (!e.rom || !KANA.test(e.rom))) fail(`${at}: 읽기(rom)는 가나로만`)
    if (app === 'ja' && H.test(e.ex)) fail(`${at}: 일본어 예문에 한글`)
    if (app === 'en' && (e.rom || !/^[\x20-\x7e’‘“”—–]+$/.test(e.ex))) fail(`${at}: 영어 예문 글자 · rom 은 비워 둠`)
  }
}
{
  const { REAL } = await imp('src/data/ex-real.ts')
  const keys = new Set()
  for (const f of readdirSync(`${R}/src/data`).filter((f) => /^ex-.*\.ts$/.test(f) && f !== 'ex-real.ts')) {
    const m = await imp(`src/data/${f}`)
    for (const v of Object.values(m)) if (v && typeof v === 'object' && !Array.isArray(v)) for (const k of Object.keys(v)) keys.add(k)
  }
  const ids = new Set()
  for (const [k, e] of Object.entries(REAL)) {
    total++
    const at = `ex-real.ts "${k}"`
    if (!keys.has(k)) fail(`${at}: 원래 예문이 없는 단어 (덮어쓸 곳이 없음)`)
    if (!Number.isInteger(e.src) || e.src <= 0) fail(`${at}: Tatoeba 번호(src)가 이상함`)
    if (ids.has(e.src)) fail(`${at}: 같은 Tatoeba 문장을 두 단어에 씀 (${e.src})`)
    ids.add(e.src)
    if (!e.ar || !/[؀-ۿ]/.test(e.ar) || H.test(e.ar)) fail(`${at}: ar 은 아랍 문자로 (한글 없이)`)
    if (!e.lo || !/[຀-໿]/.test(e.lo)) fail(`${at}: lo 는 라오 문자로`)
    if (!e.th || !/[฀-๿]/.test(e.th)) fail(`${at}: th 는 태국 문자로`)
    // ex · rom · vi · mn 모양은 scripts/check-examples.mjs 가 봄 (ex-*.ts)
  }
}
if (errors) {
  console.error(`\n실제 문장 예문: ${errors}개 문제`)
  process.exit(1)
}
console.log(`✓ 실제 문장 예문 (Tatoeba) ${total}개`)
