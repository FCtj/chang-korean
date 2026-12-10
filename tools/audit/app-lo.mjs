// 검수 어댑터 — 라오스어판 (tools/audit/core.mjs 가 부름)
//   카드: 단어 [라오, 읽기, 뜻, 그림] + 예문 EX · 문장 [라오, 읽기, 뜻, 그림]
//   고칠 수 있는 칸: 단어 ko(뜻) · ex(예문) · exko(예문 번역) / 문장 lo · ko — 단어 자체는 못 바꿈 (id · 소리 · 사전 확인이 묶임)
//   반영: level · freq · daily-1~3 은 src/data/lo/*.ts 를 바로, daily-4~7 은 원본 tools/lao/situ/**.mjs 와 .ts 를 같이,
//         daily-8 은 tools/lao/lala/ko.tsv 와 daily-8.ts 를 같이 → 읽기 다시(refresh-readings) · 낱말 색 다시(build-seg)
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const FILES = ['level-1', 'freq-1', 'level-2', 'freq-2', 'level-3', 'daily-4', 'daily-5', 'daily-6', 'daily-1', 'daily-2', 'daily-3', 'daily-7', 'daily-8']
const NAME = { 'level-1': '입문', 'freq-1': '필수 ①', 'level-2': '초급', 'freq-2': '필수 ②', 'level-3': '중급', 'daily-1': '가이드·호텔', 'daily-2': '식당·가게', 'daily-3': '공장·일터', 'daily-4': '라오스 여행', 'daily-5': '연애·데이트', 'daily-6': '친구·생활', 'daily-7': '통역사', 'daily-8': '정부 공문서 말' }
const LAO = /[຀-໿]/, HANGUL = /[가-힣]/

function loadDict() {
  const dict = new Map()
  const csv = `${WORK}/lao/dl/whl/laonlp/corpus/lao-eng-dictionary.csv`
  if (!existsSync(csv)) return dict
  // 칸: ID,LaoWord,English,Pronunciation,Type (따옴표 안 쉼표 있음)
  const cells = (line) => { const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = '' } else cur += ch } out.push(cur); return out }
  for (const line of readFileSync(csv, 'utf8').split('\n').slice(1)) {
    const c = cells(line)
    if (c.length < 3) continue
    const k = c[1].trim(), en = `${c[2].trim()}${c[4]?.trim() ? ` (${c[4].trim()})` : ''}`
    if (!k || !c[2].trim()) continue
    const prev = dict.get(k)
    if (!prev) dict.set(k, en.slice(0, 140))
    else if (prev.length < 200 && !prev.includes(c[2].trim())) dict.set(k, `${prev}; ${en}`.slice(0, 240))
  }
  return dict
}

export async function loadItems() {
  const dict = loadDict()
  const LALA = (await import(pathToFileURL(`${ROOT}/src/data/lo/lala.ts`).href)).LALA
  const items = []
  for (const f of FILES) {
    const mod = await import(pathToFileURL(`${ROOT}/src/data/lo/${f}.ts`).href)
    for (const u of mod.UNITS) {
      for (const [lo, , ko, emoji] of u.words) {
        const e = mod.EX[lo]
        const it = { id: `${f}|${u.key}|w|${lo}`, file: f, ukey: u.key, course: NAME[f], unit: u.title, kind: 'word', lo, ko, emoji }
        if (dict.has(lo)) it.dict = dict.get(lo)
        if (mod.SRC?.[lo]) it.src = mod.SRC[lo].slice(0, 160)
        if (f === 'daily-8' && LALA[lo]?.d?.[0]) it.lawdef = LALA[lo].d[0][0].slice(0, 300)
        if (e) { it.ex = e.ex; it.exko = e.ko }
        items.push(it)
      }
      u.phrases.forEach(([lo, , ko], i) => items.push({ id: `${f}|${u.key}|p|${i}`, file: f, ukey: u.key, course: NAME[f], unit: u.title, kind: 'phrase', lo, ko }))
    }
  }
  return items
}
/** 묶음을 나눌 때 같이 둘 단위 (단원) */
export const chunkKey = (it) => `${it.file}|${it.ukey}`
/** 검수자에게 보일 칸 */
export const view = ({ id, file, ukey, ...x }) => x
export const brief = (it) => ({ course: it.course, unit: it.unit, kind: it.kind, lo: it.lo, ko: it.ko })

export function checkField(it, field, v) {
  const ok = it.kind === 'word' ? ['ko', 'ex', 'exko'] : ['lo', 'ko']
  if (!ok.includes(field)) return `이 카드에서 못 바꾸는 칸: ${field}`
  if (/[\n\t]/.test(v)) return '줄바꿈 · 탭'
  if (field === 'ex' || field === 'lo') {
    if (!LAO.test(v) || HANGUL.test(v)) return '라오 글자가 아님'
    if (field === 'ex') {
      if (it.file === 'daily-8') return '정부 글 예문은 못 바꿈'
      if (!v.includes(it.lo)) return '예문에 단어가 없음'
      if (v.length > 110) return '예문이 너무 김'
    }
  } else {
    if (!HANGUL.test(v) || LAO.test(v)) return '한국어가 아님'
    if (field === 'ko' && it.kind === 'word' && v.length > 45) return '뜻이 너무 김'
    if (field === 'ko' && it.kind === 'word' && /^\[/.test(it.ko) !== /^\[/.test(v)) return '품사 표시 형식이 다름'
  }
  return null
}
export const groupOf = (it, field) => (it.kind === 'phrase' ? '문장' : field === 'ko' ? '뜻' : '예문')
export const groupFields = (it, g) => (g === '문장' ? ['lo', 'ko'] : g === '뜻' ? ['ko'] : ['ex', 'exko'])
/** 확인하는 쪽에 보일 배경 (바뀌는 칸은 A/B 로 따로 감) */
export function context(it, g) {
  const c = { kind: it.kind, course: it.course, unit: it.unit, what: g }
  if (it.kind === 'word') {
    c.word = it.lo
    if (it.dict) c.dict = it.dict
    if (it.lawdef) c.lawdef = it.lawdef
    if (g === '예문') c.meaning = it.ko
    else { c.ex = it.ex; c.exko = it.exko }
  }
  return c
}

// ───────── 파일 고치기 ─────────
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const sq = (v) => `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const dq = (v) => JSON.stringify(v)
/** 값 v 인 문자열 리터럴(작은따옴표 · 큰따옴표)과 맞는 정규식 조각 */
const lit = (v) => `(?:${reEsc(sq(v))}|${reEsc(dq(v))})`
const STR = `(?:'(?:[^'\\\\]|\\\\.)*'|"(?:[^"\\\\]|\\\\.)*")`
const SEP = `,\\s*`

/** 한 번만 맞을 때 바꿈 (범위 [from, to) 안에서) */
function replaceOnce(s, re, fn, from = 0, to = s.length) {
  const part = s.slice(from, to)
  const all = [...part.matchAll(new RegExp(re, 'g'))]
  if (all.length !== 1) return { s, err: all.length ? `${all.length}군데 맞음` : '못 찾음' }
  const m = all[0]
  return { s: s.slice(0, from) + part.slice(0, m.index) + fn(m) + part.slice(m.index + m[0].length) + s.slice(to) }
}
/** .ts 파일에서 단원 블록 범위 (key: '…' 부터 다음 key: 또는 UNITS 끝까지) */
function unitRange(s, ukey) {
  const at = s.search(new RegExp(`key: ${lit(ukey)}`))
  if (at < 0) return null
  const rest = s.slice(at + 5)
  const nx = rest.search(/\n\s*key: |\nexport const /)
  return [at, nx < 0 ? s.length : at + 5 + nx]
}

function applyTs(file, rows, before) {
  const p = `${ROOT}/src/data/lo/${file}.ts`
  let s = readFileSync(p, 'utf8')
  const failed = []
  for (const r of rows) {
    const it = before.get(r.id), c = r.changes
    let res
    if (r.group === '뜻') {
      const rg = unitRange(s, it.ukey)
      res = rg ? replaceOnce(s, `\\[(${lit(it.lo)})${SEP}(${STR})${SEP}${lit(it.ko)}${SEP}(${STR})\\]`, (m) => `[${m[1]}, ${m[2]}, ${sq(c.ko)}, ${m[3]}]`, ...rg) : { s, err: '단원 못 찾음' }
    } else if (r.group === '예문') {
      const at = s.indexOf('export const EX')
      res = replaceOnce(s, `(${lit(it.lo)}): \\{ ex: ${lit(it.ex)}${SEP}rom: (${STR})${SEP}ko: ${lit(it.exko)} \\}`, (m) => `${m[1]}: { ex: ${sq(c.ex ?? it.ex)}, rom: ${m[2]}, ko: ${sq(c.exko ?? it.exko)} }`, at)
    } else {
      const rg = unitRange(s, it.ukey)
      res = rg ? replaceOnce(s, `\\[${lit(it.lo)}${SEP}(${STR})${SEP}${lit(it.ko)}${SEP}(${STR})\\]`, (m) => `[${sq(c.lo ?? it.lo)}, ${m[1]}, ${sq(c.ko ?? it.ko)}, ${m[2]}]`, ...rg) : { s, err: '단원 못 찾음' }
    }
    if (res.err) failed.push({ ...r, err: res.err })
    else s = res.s
  }
  writeFileSync(p, s)
  return failed
}

// daily-4~7: 원본(.mjs) 단어 [라오, 뜻, 그림, 예문, 예문 뜻(, 출처)] · 문장 [라오, 뜻, 그림]
const SITU = { 'daily-4': ['daily-4.mjs'], 'daily-5': ['daily-5.mjs'], 'daily-6': ['daily-6.mjs'], 'daily-7': ['interp2/legal.mjs', 'interp2/medical.mjs', 'interp2/work.mjs', 'interp2/economy.mjs'] }
function applySitu(file, rows, before) {
  const paths = SITU[file].map((f) => `${ROOT}/tools/lao/situ/${f}`)
  const src = paths.map((p) => readFileSync(p, 'utf8'))
  const failed = []
  for (const r of rows) {
    const it = before.get(r.id), c = r.changes
    const re = it.kind === 'word'
      ? `\\[(${lit(it.lo)})${SEP}${lit(it.ko)}${SEP}(${STR})${SEP}${lit(it.ex)}${SEP}${lit(it.exko)}`
      : `\\[${lit(it.lo)}${SEP}${lit(it.ko)}${SEP}(${STR})\\]`
    const fn = it.kind === 'word'
      ? (m) => `[${m[1]}, ${sq(c.ko ?? it.ko)}, ${m[2]}, ${sq(c.ex ?? it.ex)}, ${sq(c.exko ?? it.exko)}`
      : (m) => `[${sq(c.lo ?? it.lo)}, ${sq(c.ko ?? it.ko)}, ${m[1]}]`
    let hit = false, err = '못 찾음'
    for (let i = 0; i < src.length && !hit; i++) {
      // 단원 블록 안에서만 (같은 문장이 다른 단원에도 있을 수 있음)
      const rg = unitRange(src[i], it.ukey)
      if (!rg) continue
      const res = replaceOnce(src[i], re, fn, ...rg)
      if (res.err) err = res.err
      else { src[i] = res.s; hit = true }
    }
    if (!hit) failed.push({ ...r, err })
  }
  paths.forEach((p, i) => writeFileSync(p, src[i]))
  return failed
}

// daily-8: ko.tsv (낱말 뜻 그림 주제 예문 예문번역 확인) + daily-8.ts (JSON 한 줄)
function applyGov(rows, before) {
  const tsvP = `${ROOT}/tools/lao/lala/ko.tsv`, tsP = `${ROOT}/src/data/lo/daily-8.ts`
  const lines = readFileSync(tsvP, 'utf8').split('\n')
  let ts = readFileSync(tsP, 'utf8')
  const failed = []
  for (const r of rows) {
    const it = before.get(r.id), c = r.changes
    const i = lines.findIndex((l) => l.split('\t')[0] === it.lo)
    if (i < 0) { failed.push({ ...r, err: 'ko.tsv 에 없음' }); continue }
    const cols = lines[i].split('\t')
    let res
    if (r.group === '뜻') {
      if (cols[1] !== it.ko) { failed.push({ ...r, err: 'ko.tsv 뜻이 다름' }); continue }
      res = replaceOnce(ts, `\\[${reEsc(dq(it.lo))},(${STR}),${reEsc(dq(it.ko))},(${STR})\\]`, (m) => `[${dq(it.lo)},${m[1]},${dq(c.ko)},${m[2]}]`)
      if (!res.err) cols[1] = c.ko
    } else {
      if (cols[5] !== it.exko) { failed.push({ ...r, err: 'ko.tsv 예문 번역이 다름' }); continue }
      res = replaceOnce(ts, `(${reEsc(dq(it.lo))}:\\{"ex":${STR},"rom":${STR},"ko":)${reEsc(dq(it.exko))}\\}`, (m) => `${m[1]}${dq(c.exko)}}`)
      if (!res.err) cols[5] = c.exko
    }
    if (res.err) { failed.push({ ...r, err: res.err }); continue }
    ts = res.s
    lines[i] = cols.join('\t')
  }
  writeFileSync(tsvP, lines.join('\n'))
  writeFileSync(tsP, ts)
  return failed
}

const run = (...a) => execFileSync('node', a, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 1 << 28 })
export async function apply(accepted, before) {
  const byFile = {}
  const failed = []
  for (const r of accepted) {
    const it = before.get(r.id)
    if (!it) { failed.push({ ...r, err: '카드가 없어짐' }); continue }
    ;(byFile[it.file] ??= []).push(r)
  }
  for (const [file, rows] of Object.entries(byFile)) {
    if (SITU[file]) {
      // 원본(.mjs)과 만든 파일(.ts)을 같은 값으로 같이 고침 — build-situ.mjs 는 출처 자료(tools/_work/sources)가 있어야 돌아서 여기서는 안 돌림
      //   (나중에 build-situ.mjs 를 돌려도 같은 결과가 나옴). 원본에서 못 찾은 것은 .ts 도 안 고침
      const f1 = applySitu(file, rows, before)
      const skip = new Set(f1.map((r) => r.id + r.group))
      failed.push(...f1, ...applyTs(file, rows.filter((r) => !skip.has(r.id + r.group)), before))
    } else if (file === 'daily-8') failed.push(...applyGov(rows, before))
    else failed.push(...applyTs(file, rows, before))
  }
  console.log(run('tools/lao/refresh-readings.mjs').trim().split('\n').slice(-2).join('\n'))
  try { console.log(run('tools/lao/build-seg.mjs').trim().split('\n').slice(-1)[0]) } catch (e) { console.log(`build-seg 실패: ${String(e.stderr ?? e.message).slice(0, 300)}`) }
  // 실제로 들어갔는지 새로 읽어서 확인
  const now = new Map(JSON.parse(run('tools/audit/app-lo.mjs', 'dump')).map((x) => [x.id, x]))
  const bad = new Set(failed.map((r) => r.id + r.group))
  const done = []
  for (const r of accepted) {
    if (bad.has(r.id + r.group)) continue
    let id = r.id
    const it = now.get(id)
    const miss = !it ? '카드가 없어짐' : Object.entries(r.changes).find(([f, v]) => it[f] !== v)
    if (miss) failed.push({ ...r, err: typeof miss === 'string' ? miss : `반영 뒤 ${miss[0]} 값이 다름` })
    else done.push(r)
  }
  return { done, failed }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv[2] === 'dump') {
  process.stdout.write(JSON.stringify(await loadItems()))
}
