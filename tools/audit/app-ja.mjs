// 검수 어댑터 — 일본어판 (한국인이 일본어를 배움)
//   카드: 단어 [일본어, 읽기(가나), 한국어 뜻, 그림] + 예문 ①(EX) ②③(ex-more) · 문장 [일본어, 읽기, 뜻, 그림]
//   고칠 수 있는 칸: reading(단어 읽기) · ko(뜻) · ex/exrom/exko · ex2/ex2rom/ex2ko · ex3/… / 문장 term · reading · ko
//   단어 자체는 못 바꿈. 실제 문장(ex-real.ts)으로 덮인 예문 ① 은 검수에서 뺌
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const DIR = `${ROOT}/src/data/ja`
const FILES = ['n5', 'n4', 'n3', 'moe-1', 'moe-2', 'daily-1', 'daily-2', 'daily-3']
const NAME = { n5: 'JLPT N5', n4: 'JLPT N4', n3: 'JLPT N3', 'moe-1': '교육과정 기본 어휘 ①', 'moe-2': '교육과정 기본 어휘 ②', 'daily-1': '생활 회화 ①', 'daily-2': '생활 회화 ②', 'daily-3': '생활 회화 ③' }
const MORE_FILES = ['ex-more-1', 'ex-more-2', 'ex-more-3', 'ex-more-4']
const imp = (f) => import(pathToFileURL(`${DIR}/${f}.ts`).href)
const KANA_ONLY = /^[぀-ヿー\s、。！？!?・「」『』（）()〜～…,.0-9０-９a-zA-Z%％\-]+$/
const HANGUL = /[가-힣]/, JA = /[぀-ヿ一-鿿]/

export async function loadItems() {
  const real = (await imp('ex-real')).REAL
  const more = new Map()
  for (const f of MORE_FILES) for (const [k, v] of Object.entries((await imp(f)).MORE)) more.set(k, { v, file: f })
  const items = [], moreDone = new Set()
  for (const f of FILES) {
    const mod = await imp(f)
    for (const u of mod.UNITS) {
      for (const [term, reading, ko, emoji] of u.words) {
        const it = { id: `${f}|${u.key}|w|${term}`, file: f, ukey: u.key, course: NAME[f], unit: u.title, kind: 'word', term, reading, ko, emoji }
        const e = mod.EX[term]
        if (e && !real[term]) { it.ex = e.ex; it.exrom = e.rom; it.exko = e.ko }
        else if (real[term]) it.exreal = real[term].ex
        const m = more.get(term)
        if (m && !moreDone.has(term)) {
          moreDone.add(term)
          it.moreFile = m.file
          m.v.slice(0, 2).forEach((x, i) => { it[`ex${i + 2}`] = x.ex; it[`ex${i + 2}rom`] = x.rom; it[`ex${i + 2}ko`] = x.ko })
        }
        items.push(it)
      }
      u.phrases.forEach(([term, reading, ko], i) => items.push({ id: `${f}|${u.key}|p|${i}`, file: f, ukey: u.key, course: NAME[f], unit: u.title, kind: 'phrase', term, reading, ko }))
    }
  }
  return items
}
export const chunkKey = (it) => `${it.file}|${it.ukey}`
export const view = ({ id, file, ukey, moreFile, exrom, ex2rom, ex3rom, ...x }) => x // 예문 읽기는 검수자에게 안 보임 (예문을 고칠 때 새로 씀 — checkGroup 이 문장과 맞는지 확인)
export const brief = (it) => ({ course: it.course, unit: it.unit, kind: it.kind, term: it.term, ko: it.ko })

const GROUPS = { reading: '읽기', ko: '뜻', ex: '예문 ①', exrom: '예문 ①', exko: '예문 ①', ex2: '예문 ②', ex2rom: '예문 ②', ex2ko: '예문 ②', ex3: '예문 ③', ex3rom: '예문 ③', ex3ko: '예문 ③' }
const GF = { '읽기': ['reading'], '뜻': ['ko'], '예문 ①': ['ex', 'exrom', 'exko'], '예문 ②': ['ex2', 'ex2rom', 'ex2ko'], '예문 ③': ['ex3', 'ex3rom', 'ex3ko'], '문장': ['term', 'reading', 'ko'] }
/** 문장 속 가나가 읽기에 차례로 다 들어 있는지 (한자만 읽기로 바뀌어야 함) */
const kanaFits = (ja, rom) => { const hira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)); const r = hira(rom); let i = 0; for (const ch of hira(ja)) { if (!/[぀-ゟー]/.test(ch)) continue; i = r.indexOf(ch, i); if (i < 0) return false; i++ } return true }
export function checkField(it, f, v) {
  if (it.kind === 'phrase' ? !GF['문장'].includes(f) : !(f in GROUPS)) return `이 카드에서 못 바꾸는 칸: ${f}`
  if (it[f] === undefined) return '이 카드에 없는 칸'
  if (/[\n\t]/.test(v)) return '줄바꿈 · 탭'
  if (f === 'ko' || /ko$/.test(f)) return !HANGUL.test(v) ? '한국어가 아님' : f === 'ko' && it.kind === 'word' && v.length > 40 ? '뜻이 너무 김' : null
  if (f === 'reading' || /rom$/.test(f)) return KANA_ONLY.test(v) && !/[一-鿿]/.test(v) ? null : '읽기는 가나로만'
  if (!JA.test(v) || HANGUL.test(v)) return '일본어가 아님'
  if (it.kind === 'word' && v.length > 60) return '예문이 너무 김'
  return null
}
export const groupOf = (it, f) => (it.kind === 'phrase' ? '문장' : GROUPS[f])
export const groupFields = (it, g) => GF[g]
/** 묶음 단위 규칙: 일본어 문장을 바꾸면 읽기도 같이 와야 하고, 읽기가 문장과 맞아야 함 */
export function checkGroup(it, g, changes) {
  const [jf, rf] = g === '문장' ? ['term', 'reading'] : g.startsWith('예문') ? [GF[g][0], GF[g][1]] : []
  if (!jf) return null
  if (changes[jf] !== undefined && changes[rf] === undefined) return '문장을 바꿨는데 읽기가 없음'
  const ja = changes[jf] ?? it[jf], rom = changes[rf] ?? it[rf]
  if (!kanaFits(ja, rom)) return '읽기가 문장과 안 맞음'
  if (it.kind === 'word' && g.startsWith('예문') && changes[jf] !== undefined && it[jf].includes(it.term) && !changes[jf].includes(it.term)) return '예문에 단어가 그대로 없음'
  return null
}
export function context(it, g) {
  const c = { kind: it.kind, course: it.course, unit: it.unit, what: g }
  if (it.kind === 'word') {
    c.word = it.term
    if (g !== '읽기') c.reading = it.reading
    if (g !== '뜻') c.meaning = it.ko
    if (!g.startsWith('예문')) { const e = it.ex ?? it.exreal ?? it.ex2; if (e) c.ex = e }
  }
  return c
}

// ───────── 파일 고치기 ─────────
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const sq = (v) => `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const lit = (v) => `(?:${reEsc(sq(v))}|${reEsc(JSON.stringify(v))})`
const STR = `(?:'(?:[^'\\\\]|\\\\.)*'|"(?:[^"\\\\]|\\\\.)*")`
function replaceOnce(s, re, fn, from = 0, to = s.length) {
  const part = s.slice(from, to)
  const all = [...part.matchAll(new RegExp(re, 'g'))]
  if (all.length !== 1) return { s, err: all.length ? `${all.length}군데 맞음` : '못 찾음' }
  const m = all[0]
  return { s: s.slice(0, from) + part.slice(0, m.index) + fn(m) + part.slice(m.index + m[0].length) + s.slice(to) }
}
function unitRange(s, ukey) {
  const at = s.search(new RegExp(`key: ${lit(ukey)}`))
  if (at < 0) return null
  const rest = s.slice(at + 5)
  const nx = rest.search(/\n\s*key: |\nexport const /)
  return [at, nx < 0 ? s.length : at + 5 + nx]
}

export async function apply(accepted, before) {
  const texts = new Map()
  const text = (f) => (texts.has(f) ? texts.get(f) : texts.set(f, readFileSync(`${DIR}/${f}.ts`, 'utf8')).get(f))
  const failed = [], tried = []
  for (const r of accepted) {
    const it = before.get(r.id), c = r.changes
    if (!it) { failed.push({ ...r, err: '카드가 없어짐' }); continue }
    const g = r.group
    let file = it.file, res
    const s = () => text(file)
    if (g === '읽기' || g === '뜻' || g === '문장') {
      const rg = unitRange(s(), it.ukey)
      const [t, rd, ko] = [c.term ?? it.term, c.reading ?? it.reading, c.ko ?? it.ko]
      res = rg ? replaceOnce(s(), `\\[${lit(it.term)}, ${lit(it.reading)}, ${lit(it.ko)}, (${STR})\\]`, (m) => `[${sq(t)}, ${sq(rd)}, ${sq(ko)}, ${m[1]}]`, ...rg) : { err: '단원 못 찾음' }
    } else if (g === '예문 ①') {
      const at = s().indexOf('export const EX')
      res = replaceOnce(s(), `(${lit(it.term)}): \\{ ex: ${lit(it.ex)}, rom: ${lit(it.exrom)}, ko: ${lit(it.exko)} \\}`, (m) => `${m[1]}: { ex: ${sq(c.ex ?? it.ex)}, rom: ${sq(c.exrom ?? it.exrom)}, ko: ${sq(c.exko ?? it.exko)} }`, at)
    } else {
      file = it.moreFile
      const k = g === '예문 ②' ? 'ex2' : 'ex3'
      const head = new RegExp(`\\n  ${lit(it.term)}: \\[`).exec(s())
      if (!head) res = { err: '예문 ②③ 항목 못 찾음' }
      else {
        const end = s().indexOf('\n  ],', head.index)
        res = replaceOnce(s(), `\\{ ex: ${lit(it[k])}, rom: ${lit(it[`${k}rom`])}, ko: ${lit(it[`${k}ko`])} \\}`, () => `{ ex: ${sq(c[k] ?? it[k])}, rom: ${sq(c[`${k}rom`] ?? it[`${k}rom`])}, ko: ${sq(c[`${k}ko`] ?? it[`${k}ko`])} }`, head.index, end)
      }
    }
    if (res.err) failed.push({ ...r, err: res.err })
    else { texts.set(file, res.s); tried.push(r) }
  }
  for (const [f, s] of texts) writeFileSync(`${DIR}/${f}.ts`, s)
  const now = new Map(JSON.parse(execFileSync('node', ['tools/audit/app-ja.mjs', 'dump'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })).map((x) => [x.id, x]))
  const done = []
  for (const r of tried) {
    const it = now.get(r.id)
    const miss = !it ? '카드가 없어짐' : Object.entries(r.changes).find(([f, v]) => it[f] !== v)
    if (miss) failed.push({ ...r, err: typeof miss === 'string' ? miss : `반영 뒤 ${miss[0]} 값이 다름` })
    else done.push(r)
  }
  return { done, failed }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv[2] === 'dump') process.stdout.write(JSON.stringify(await loadItems()))
