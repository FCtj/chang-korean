// 검수 어댑터 — 한국어판 (외국인이 한국어를 배움). 언어 묶음마다 따로 돌림: app-ko-lo(라오어) · app-ko-thvi(태국 · 베트남) · app-ko-mnar(몽골 · 아랍)
//   카드 = 같은 한국어 + 같은 뜻(5개 언어)인 단어들을 하나로 (ids). 예문은 그 한국어가 처음 나오는 카드에만 붙임
//   고칠 수 있는 칸: 뜻 <언어> → src/data/tr-fix.ts FIX (단어 id 마다 덮어쓰기) · 예문 번역 ex<언어> → ex-*.ts / exmn-*.ts / exar-*.ts 의 그 칸
//   못 바꾸는 것: 한국어 단어 · 한국어 예문(ex) — 문제가 있으면 note (예문은 실제 문장 작업 tools/exreal 이 따로 바꿈)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const DATA = `${ROOT}/src/data`
const imp = (f) => import(pathToFileURL(`${DATA}/${f}`).href)
const LANGS = ['lo', 'th', 'vi', 'mn', 'ar']
const SCRIPT = { lo: /[຀-໿]/, th: /[฀-๿]/, vi: /[a-zA-Zà-ỹÀ-Ỹ]/, mn: /[Ѐ-ӿ]/, ar: /[؀-ۿ]/ }
const HANGUL = /[가-힣]/

export async function loadItems() {
  const W = await imp('words.ts'), T = await imp('tracks.ts')
  const rounds = [...W.ROUNDS.map((r) => ['기본', r]), ...W.PACKS.map((r) => ['주제 묶음', r]), ...T.TRACKS.flatMap((t) => t.units.map((u) => [t.title.ko, u]))]
  // 예문: 파일 · 키마다 어디 있는지 기억 (고칠 때 씀)
  const ex = new Map(), mn = new Map(), ar = new Map()
  for (const f of readdirSync(DATA).filter((f) => /^ex(mn|ar)?-.*\.ts$/.test(f) && !/^ex-real/.test(f))) {
    const mod = await imp(f)
    const into = f.startsWith('exmn-') ? mn : f.startsWith('exar-') ? ar : ex
    for (const v of Object.values(mod)) if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k, e] of Object.entries(v)) into.set(k, { ...e, file: f })
  }
  const real = (await imp('ex-real.ts')).REAL
  const cards = new Map(), exDone = new Set(), items = []
  for (const [course, r] of rounds) {
    for (const w of r.words) {
      const key = [w.kind ?? 'word', w.ko, ...LANGS.map((L) => w[L])].join('\u0001')
      let it = cards.get(key)
      if (it) { it.ids.push(w.id); continue }
      it = { id: w.id, ids: [w.id], course, unit: r.title.ko, kind: w.kind ?? 'word', ko: w.ko, rom: w.rom, emoji: w.emoji }
      for (const L of LANGS) it[L] = w[L]
      // 예문: 단어 id 로 따로 둔 것이 먼저, 없으면 한국어 글자로 (src/examples.ts pick 과 같음). 실제 문장(ex-real)으로 덮인 단어는 뺌
      const own = ex.get(w.id)
      const e = own ?? ex.get(w.ko)
      const exKey = own ? w.id : w.ko
      if (e && !exDone.has(exKey) && !(real[exKey] && !own)) {
        exDone.add(exKey)
        it.ex = e.ex
        it.exw = { key: exKey, file: e.file }
        for (const L of ['lo', 'th', 'vi']) it[`ex${L}`] = e[L]
        const m = e.mn !== undefined ? { v: e.mn, file: e.file } : own ? null : mn.get(w.ko) && { v: mn.get(w.ko).mn, file: mn.get(w.ko).file }
        const a = e.ar !== undefined ? { v: e.ar, file: e.file } : own ? null : ar.get(w.ko) && { v: ar.get(w.ko).ar, file: ar.get(w.ko).file }
        if (m) { it.exmn = m.v; it.exw.mn = m.file }
        if (a) { it.exar = a.v; it.exw.ar = a.file }
      }
      cards.set(key, it)
      items.push(it)
    }
  }
  return items
}

export function make(pass) {
  const L = { lo: ['lo'], thvi: ['th', 'vi'], mnar: ['mn', 'ar'] }[pass]
  const fields = [...L, ...L.map((x) => `ex${x}`)]
  const langOf = (f) => f.replace(/^ex/, '')
  return {
    loadItems,
    chunkKey: (it) => `${it.course}|${it.unit}`,
    view: (it) => {
      const v = { course: it.course, unit: it.unit, kind: it.kind, ko: it.ko, emoji: it.emoji }
      for (const x of L) v[x] = it[x]
      if (it.ex) { v.ex = it.ex; for (const x of L) if (it[`ex${x}`] !== undefined) v[`ex${x}`] = it[`ex${x}`] }
      return v
    },
    brief: (it) => ({ course: it.course, unit: it.unit, kind: it.kind, ko: it.ko, ex: it.ex }),
    checkField: (it, f, v) => {
      if (!fields.includes(f)) return `이 검수에서 못 바꾸는 칸: ${f}`
      if (it[f] === undefined) return '이 카드에 없는 칸'
      if (/[\n\t]/.test(v)) return '줄바꿈 · 탭'
      if (!SCRIPT[langOf(f)].test(v)) return '그 언어 글자가 아님'
      if (langOf(f) !== 'ko' && HANGUL.test(v) && !HANGUL.test(it[f])) return '한글이 섞임'
      if (!f.startsWith('ex') && v.length > 70) return '뜻이 너무 김'
      return null
    },
    groupOf: (it, f) => f,
    groupFields: (it, g) => [g],
    context: (it, g) => {
      const c = { kind: it.kind, course: it.course, unit: it.unit, lang: langOf(g), what: g.startsWith('ex') ? '예문 번역' : it.kind === 'phrase' ? '문장 번역' : '단어 뜻', ko: it.ko }
      if (g.startsWith('ex')) { c.ex = it.ex; c.meaning = it[langOf(g)] } else if (it.ex) c.ex = it.ex
      return c
    },
    apply,
  }
}

// ───────── 파일 고치기 ─────────
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const sq = (v) => `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const lit = (v) => `(?:${reEsc(sq(v))}|${reEsc(JSON.stringify(v))})`

/** ex 파일에서 키의 항목 범위: "  '키': {" 줄부터 다음 2칸 들여쓴 줄(다음 항목 · 주석 · 닫는 괄호) 앞까지 */
function entryRange(s, key) {
  // 키는 따옴표가 있을 수도 없을 수도 ('생명 윤리': { · 덕목: {)
  const m = new RegExp(`\\n  (?:${lit(key)}|${reEsc(key)}): \\{`).exec(s)
  if (!m) return null
  const from = m.index + 1
  const rest = s.slice(from + 1)
  const nx = rest.search(/\n(?:  (?:['"/])|\})/)
  return [from, nx < 0 ? s.length : from + 1 + nx]
}

async function apply(accepted, before) {
  const failed = [], done = []
  const fix = {} // id → { 언어: 뜻 }
  const texts = new Map()
  const text = (f) => (texts.has(f) ? texts.get(f) : texts.set(f, readFileSync(`${DATA}/${f}`, 'utf8')).get(f))
  const alignDrop = [] // [문장, 언어]
  for (const r of accepted) {
    const it = before.get(r.id)
    if (!it) { failed.push({ ...r, err: '카드가 없어짐' }); continue }
    for (const [f, v] of Object.entries(r.changes)) {
      if (!f.startsWith('ex')) {
        for (const id of it.ids) (fix[id] ??= {})[f] = v
        if (it.kind === 'phrase') alignDrop.push([it.ko, f])
        done.push(r)
        continue
      }
      const L = f.slice(2)
      const file = L === 'mn' ? it.exw.mn : L === 'ar' ? it.exw.ar : it.exw.file
      const s = text(file)
      const rg = entryRange(s, it.exw.key)
      if (!rg) { failed.push({ ...r, err: `${file} 에서 항목 못 찾음` }); continue }
      const part = s.slice(...rg)
      const all = [...part.matchAll(new RegExp(`\\b${L}: ${lit(it[f])}`, 'g'))]
      // 팁(tip: { lo: … }) 안의 같은 글과 헷갈리지 않게 — 맨 앞의 것(항목 칸이 팁보다 먼저 옴)
      if (!all.length) { failed.push({ ...r, err: `${file} 에서 값 못 찾음` }); continue }
      const m = all[0]
      texts.set(file, s.slice(0, rg[0]) + part.slice(0, m.index) + `${L}: ${sq(v)}` + part.slice(m.index + m[0].length) + s.slice(rg[1]))
      done.push(r)
    }
  }
  for (const [f, s] of texts) writeFileSync(`${DATA}/${f}`, s)

  // tr-fix.ts: FIX 표에 더함 (TOPIK 넓히기 쪽 덮어쓰기 TOPIK_CORE_FIX 가 있던 id 는 그 값도 같이 옮겨 와야 안 사라짐)
  if (Object.keys(fix).length) {
    const p = `${DATA}/tr-fix.ts`
    let s = readFileSync(p, 'utf8')
    const mod = await import(`${pathToFileURL(p).href}?${Date.now()}`)
    const core = (await imp('track-topik-core.ts')).TOPIK_CORE_FIX
    const all = { ...mod.FIX }
    for (const [id, v] of Object.entries(fix)) all[id] = { ...(all[id] ?? core[id] ?? {}), ...v }
    const body = Object.keys(all).sort().map((id) => `  ${sq(id)}: { ${Object.entries(all[id]).map(([k, v]) => `${k}: ${sq(v)}`).join(', ')} },`).join('\n')
    const a = s.indexOf('export const FIX'), b = s.indexOf('\n}\n', a)
    s = `${s.slice(0, s.indexOf('{', s.indexOf('=', a)) + 1)}\n${body}${s.slice(b)}`
    writeFileSync(p, s)
  }
  // 문장 낱말 맞춤: 번역이 바뀐 언어 칸은 지움 (맞춤이 어긋나느니 색 없이 보이게)
  if (alignDrop.length) {
    const p = `${DATA}/ko-align.ts`
    const lines = readFileSync(p, 'utf8').split('\n')
    for (const [ko, L] of alignDrop) {
      const head = `  ${JSON.stringify(ko)}: `
      const i = lines.findIndex((l) => l.startsWith(head))
      if (i < 0) continue
      const v = JSON.parse(lines[i].slice(head.length).replace(/,$/, ''))
      delete v[L]
      lines[i] = `${head}${JSON.stringify(v)},`
    }
    writeFileSync(p, lines.join('\n'))
  }
  // 실제로 들어갔는지 새로 읽어서 확인
  const now = JSON.parse(execFileSync('node', ['tools/audit/ko.mjs', 'dump'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }))
  const byId = new Map()
  for (const x of now) for (const id of x.ids) byId.set(id, x)
  const ok = []
  for (const r of done) {
    const it = byId.get(r.id)
    const miss = !it ? '카드가 없어짐' : Object.entries(r.changes).find(([f, v]) => it[f] !== v && !(f.startsWith('ex') && it[f] === undefined))
    if (miss) failed.push({ ...r, err: typeof miss === 'string' ? miss : `반영 뒤 ${miss[0]} 값이 다름` })
    else ok.push(r)
  }
  return { done: ok, failed }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv[2] === 'dump') process.stdout.write(JSON.stringify(await loadItems()))
