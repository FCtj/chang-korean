// 라오스어판 데이터의 읽기를 src/lao.ts 규칙으로 다시 만듦 (규칙을 고친 뒤 돌림)
//   단어: [라오, 로마자, 뜻, 그림] 의 로마자 · 문장: [라오, 한글 읽기, 뜻, 그림] 의 한글 · 예문 EX: rom(한글)
// 사용: node tools/lao/refresh-readings.mjs [--dry]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const ROOT = new URL('../..', import.meta.url).pathname
const { laoRoman, laoHangul } = await import(pathToFileURL(join(ROOT, 'src/lao.ts')).href)
const dry = process.argv.includes('--dry')
const DIR = join(ROOT, 'src/data/lo')
const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const unq = (s) => s.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, '\\')
const STR = `'(?:[^'\\\\]|\\\\.)*'`
let total = { w: 0, p: 0, e: 0 }
for (const f of readdirSync(DIR).filter((f) => /^(level|freq|daily)-\d\.ts$/.test(f))) {
  const p = join(DIR, f)
  let s = readFileSync(p, 'utf8')
  const mod = await import(pathToFileURL(p).href)
  const phraseSet = new Set(mod.UNITS.flatMap((u) => u.phrases.map((r) => r[0])))
  let changed = { w: 0, p: 0, e: 0 }
  // 단어·문장 줄: ['라오', '읽기', '뜻', '그림']
  s = s.replace(new RegExp(`\\[(${STR}), (${STR}), (${STR}), (${STR})\\]`, 'g'), (m, a, b, c, d) => {
    const term = unq(a)
    if (!/[຀-໿]/.test(term)) return m
    const isPh = phraseSet.has(term)
    const want = isPh ? laoHangul(term) : laoRoman(term)
    if (unq(b) === want) return m
    isPh ? changed.p++ : changed.w++
    return `[${a}, ${q(want)}, ${c}, ${d}]`
  })
  // 예문: { ex: '라오', rom: '한글', ko: … }
  s = s.replace(new RegExp(`\\{ ex: (${STR}), rom: (${STR}),`, 'g'), (m, a, b) => {
    const want = laoHangul(unq(a))
    if (unq(b) === want) return m
    changed.e++
    return `{ ex: ${a}, rom: ${q(want)},`
  })
  if (changed.w + changed.p + changed.e) {
    console.log(`${f}: 단어 로마자 ${changed.w} · 문장 ${changed.p} · 예문 ${changed.e}`)
    if (!dry) writeFileSync(p, s)
  }
  for (const k of Object.keys(total)) total[k] += changed[k]
}
console.log(`합계: 단어 로마자 ${total.w} · 문장 한글 ${total.p} · 예문 한글 ${total.e}${dry ? ' (--dry: 안 고침)' : ''}`)
