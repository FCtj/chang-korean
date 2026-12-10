// 예문을 실제 문장으로 — 일본어 · 영어 · 한국어판 (tools/exreal/daily.sh 가 부름)
//
// 앱에서 새로 쓴 예문 ①(초안)을 Tatoeba(https://tatoeba.org, CC BY 2.0 FR)의 원어민이 쓴 실제 문장으로 조금씩 바꿈.
// 바꾼 예문은 판마다 따로 모아 둠 → 앱이 원래 예문 ① 위에 덮어씀 (예문 ②③ · 팁은 그대로)
//   일본어 src/data/ja/ex-real.ts · 영어 src/data/en/ex-real.ts · 한국어판 src/data/ex-real.ts
//   한 줄 = { ex, rom, ko(번역), src: Tatoeba 문장 번호 } — 번역(한국어 · 한국어판은 라오 · 태국 · 베트남 · 몽골 · 아랍어)은 초안
//
// node tools/exreal/real.mjs index                 Tatoeba 받은 파일 → 원어민이 쓴 짧은 문장만 모은 후보 (tools/_work/sources/tatoeba/pool-*.tsv)
// node tools/exreal/real.mjs pick <ja|en|ko> <n>    아직 안 바꾼 단어 n개 + 단어마다 후보 문장 → tools/_work/exreal/pick-<앱>.json
// node tools/exreal/real.mjs apply <ja|en|ko> <답.jsonl>
//                                                  Claude 가 고른 문장 · 번역을 검사해서 넣음 (못 쓴 단어는 state 에 남겨 다시 안 고름)
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const TAT = `${WORK}/sources/tatoeba`
const OUT = `${WORK}/exreal`
const imp = (p) => import(pathToFileURL(`${ROOT}/${p}`).href)
const readJson = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d)
const LANG = { ja: 'jpn', en: 'eng', ko: 'kor' }
const REAL_FILE = { ja: 'src/data/ja/ex-real.ts', en: 'src/data/en/ex-real.ts', ko: 'src/data/ex-real.ts' }
const STATE = (app) => `${ROOT}/tools/exreal/state-${app}.json`
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)

async function* lines(p) {
  yield* createInterface({ input: createReadStream(p, 'utf8'), crlfDelay: Infinity })
}

// ───────── 문장 모양 ─────────
const KANA = /^[぀-ヿー・、。！？「」『』（）　\s!?.,…〜～]+$/u
const HANGUL = /[가-힣]/
/** 후보로 쓸 만한 문장 (길이 · 글자) */
function goodText(lang, t) {
  if (/https?:|@|#|[<>{}\[\]_*=|\\]/.test(t)) return false
  if (lang === 'jpn') return t.length >= 6 && t.length <= 32 && /[぀-ゟ]/.test(t) && !/[A-Za-zＡ-Ｚａ-ｚ]/.test(t)
  if (lang === 'eng') {
    const n = t.split(/\s+/).length
    return n >= 4 && n <= 13 && /^[A-Z"']/.test(t) && /[.?!]["']?$/.test(t) && /^[\x20-\x7e’‘“”—–]+$/.test(t)
  }
  // 한국어판은 배울 말 자체라 해요체 · 합쇼체 문장만 (앱 예문과 같은 말투)
  return t.length >= 5 && t.length <= 40 && /(요|니다|니까)[.?!]?$/.test(t) && !/[A-Za-z一-鿿]/.test(t)
}

// ───────── index ─────────
async function index() {
  const native = {}
  for await (const l of lines(`${TAT}/user_languages.csv`)) {
    const [lang, level, user] = l.split('\t')
    if (level === '5' && user) (native[lang] ??= new Set()).add(user)
  }
  // 한국어 번역 (원어민이 쓴 것만 — 번역 참고용)
  const kor = new Map()
  for await (const l of lines(`${TAT}/kor_sentences_detailed.tsv`)) {
    const [id, , text, user] = l.split('\t')
    if (native.kor?.has(user)) kor.set(id, text)
  }
  const koOf = new Map()
  for (const f of ['jpn-kor_links.tsv', 'eng-kor_links.tsv'])
    for await (const l of lines(`${TAT}/${f}`)) {
      const [a, b] = l.split('\t')
      if (kor.has(b) && !koOf.has(a)) koOf.set(a, kor.get(b))
    }
  for (const lang of ['jpn', 'eng', 'kor']) {
    const out = []
    const seen = new Set()
    for await (const l of lines(`${TAT}/${lang}_sentences_detailed.tsv`)) {
      const [id, , text, user] = l.split('\t')
      const t = (text ?? '').trim()
      if (!native[lang]?.has(user) || !goodText(lang, t) || seen.has(t)) continue
      seen.add(t)
      out.push(`${id}\t${t.replace(/\t/g, ' ')}\t${(koOf.get(id) ?? '').replace(/\t/g, ' ')}`)
    }
    writeFileSync(`${TAT}/pool-${lang}.tsv`, out.join('\n') + '\n')
    console.log(`✓ pool-${lang}.tsv ${out.length}문장`)
  }
}

// ───────── 단어 목록 (코스 순서) ─────────
async function wordsOf(app) {
  if (app === 'ko') {
    // 한국어판: 예문 파일 순서 = 기초 → TOPIK → 일터 · 생활 (키가 't-…' 인 것은 같은 글자 다른 뜻 — 건너뜀)
    const order = (f) => (/^ex-basic/.test(f) ? 0 : /^ex-topik/.test(f) ? 1 : 2)
    const files = readdirSync(`${ROOT}/src/data`).filter((f) => /^ex-.*\.ts$/.test(f) && f !== 'ex-real.ts').sort((a, b) => order(a) - order(b) || a.localeCompare(b))
    const out = new Map()
    for (const f of files) {
      const m = await imp(`src/data/${f}`)
      for (const map of Object.values(m))
        if (map && typeof map === 'object' && !Array.isArray(map))
          for (const [k, e] of Object.entries(map)) if (!k.startsWith('t-') && e?.ex && !out.has(k)) out.set(k, { term: k, ex: e.ex, sense: e.vi })
    }
    return [...out.values()]
  }
  const { LEVELS } = await imp(`src/data/${app}/index.ts`)
  const { DAILY } = await imp(`src/data/${app}/daily.ts`)
  const out = new Map()
  for (const lv of [...LEVELS, ...DAILY])
    for (const u of lv.UNITS)
      for (const [term, reading, meaning] of u.words) {
        const e = lv.EX[term]
        if (e?.ex && !out.has(term)) out.set(term, { term, reading, meaning, ex: e.ex })
      }
  return [...out.values()]
}

// ───────── 단어 찾기 ─────────
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** 문장에 그 단어(활용형 포함)가 있는지 보는 정규식 — 마지막 판단은 Claude 가 뜻까지 봄 */
// 일본어 활용형: 5단 동사 끝 가나 → 다른 단 · 음편, 1단 동사(る) · する · い형용사
const GODAN = { う: 'いわえおっ', く: 'きかけこい', ぐ: 'ぎがげごい', す: 'しさせそ', つ: 'ちたてとっ', ぬ: 'になねのん', ぶ: 'びばべぼん', む: 'みまめもん', る: 'りられろっ' }
function jaForms(x) {
  const out = [esc(x)]
  const last = x.at(-1)
  if (x.length < 2 || !/[\u3040-\u309f]/.test(last)) return out
  if (/する$/.test(x)) {
    const st = x.slice(0, -2)
    if (st) out.push(esc(st) + '(し|さ|せ|す)')
    return out
  }
  const st = x.slice(0, -1)
  if (GODAN[last]) out.push(esc(st) + `[${GODAN[last]}]`)
  if (last === 'る') out.push(esc(st) + '(ない|ます|ました|ません|た|て|よう|られ|れば|ろ)')
  if (last === 'い' && st.length >= 1) out.push(esc(st) + '(く|かっ|けれ|さ)')
  return out
}
function matcher(app, term, reading) {
  const t = term.replace(/[～〜~]/g, '').replace(/\s*\([^)]*\)/g, '').trim()
  if (!t) return null
  if (app === 'ja') {
    // 표기 + 읽기(가나) 둘 다로 찾음 (在る · 有る 는 보통 ある 로 씀) — 활용형까지
    const forms = new Set()
    let shortKana = false
    // 한 글자 가나(歯 は · 二 に · 戸 と)는 조사와 같아서 읽기로는 안 찾음
    for (const x of new Set([t, reading].filter(Boolean).map((v) => v.replace(/[～〜~]/g, '').trim()).filter((v) => v.length >= 2 || /[\u4e00-\u9fff]/.test(v)))) {
      for (const f of jaForms(x)) forms.add(f)
      if (!/[\u4e00-\u9fff]/.test(x) && x.length <= 3) shortKana = true
    }
    if (!forms.size) return null
    const alt = [...forms].sort((a, b) => b.length - a.length).join('|')
    // 가나만인 짧은 말은 다른 말 속에 숨기 쉬움 → 앞이 가나 · 한자가 아닌 곳(문장 처음 · 문장 부호 · 조사 뒤 아님)에서 시작할 때만은 너무 좁아서,
    // 앞 글자가 한자 · 가타카나가 아닐 때만 (히라가나 조사 뒤는 허용) — 마지막 판단은 Claude 가 함
    if (shortKana) return new RegExp(`(^|[^\\u30a0-\\u30ff\\u4e00-\\u9fff])(${alt})`)
    return new RegExp(`(${alt})`)
  }
  if (app === 'en') {
    const w = t.toLowerCase()
    if (w.includes(' ')) return new RegExp(`\\b${esc(w)}`, 'i')
    const forms = new Set([w, w + 's', w + 'es', w + 'ed', w + 'd', w + 'ing', w + "'s"])
    if (/e$/.test(w)) forms.add(w.slice(0, -1) + 'ing')
    if (/[^aeiou]y$/.test(w)) for (const x of ['ies', 'ied']) forms.add(w.slice(0, -1) + x)
    if (/[^aeiou][aeiou][bdgmnprt]$/.test(w)) for (const x of ['ed', 'ing']) forms.add(w + w.at(-1) + x)
    return new RegExp(`\\b(${[...forms].map(esc).join('|')})\\b`, 'i')
  }
  // 한국어: 동사 · 형용사(…다)는 줄기 + 한글, 이름씨는 그대로
  if (/다$/.test(t) && t.length >= 2) {
    const stem = t.slice(0, -1).replace(/하$/, '')
    return new RegExp(`${esc(stem || t.slice(0, -1))}[가-힣]`)
  }
  return new RegExp(esc(t))
}

async function loadReal(app) {
  const f = `${ROOT}/${REAL_FILE[app]}`
  if (!existsSync(f)) return {}
  const m = await import(pathToFileURL(f).href + `?t=${Date.now()}`)
  return m.REAL ?? {}
}

// ───────── pick ─────────
const POLITE = /(です|ます|ました|ません|ませんか|でした|ください|ましょう)[。？！]?$/
function score(app, s) {
  const len = app === 'en' ? s.text.split(/\s+/).length : s.text.length
  const ideal = app === 'en' ? 8 : 14
  return Math.abs(len - ideal) - (app === 'ja' && POLITE.test(s.text) ? 4 : 0) - (s.ko ? 2 : 0)
}
async function pick(app, n) {
  const real = await loadReal(app)
  const st = readJson(STATE(app), { skip: {} })
  const todo = (await wordsOf(app)).filter((w) => !real[w.term] && !st.skip[w.term])
  const pool = []
  for await (const l of lines(`${TAT}/pool-${LANG[app]}.tsv`)) {
    const [id, text, ko] = l.split('\t')
    if (id) pool.push({ id: Number(id), text, ko: ko || undefined })
  }
  // 이미 다른 단어 예문으로 쓴 문장은 다시 안 씀
  const used = new Set(Object.values(real).map((e) => e.src))
  const picked = []
  const none = []
  for (const w of todo) {
    if (picked.length >= n) break
    const re = matcher(app, w.term, w.reading)
    if (!re) continue
    // 알맞은 길이(너무 짧지도 길지도 않게) · 일본어는 です·ます 문장 · 사람이 쓴 한국어 번역이 있는 문장을 앞으로
    const c = pool
      .filter((s) => !used.has(s.id) && re.test(s.text))
      .map((s) => ({ ...s, score: score(app, s) }))
      .sort((a, b) => a.score - b.score)
      .slice(0, 10)
      .map(({ score, ...s }) => s)
    if (!c.length) {
      none.push(w.term)
      continue
    }
    picked.push({ ...w, cands: c })
  }
  // 후보가 하나도 없는 단어는 다시 고르지 않게 (Tatoeba 를 새로 받으면 index 가 state 의 'none' 을 비움)
  for (const t of none) st.skip[t] = { why: 'none', at: today() }
  writeFileSync(STATE(app), JSON.stringify(st, null, 1) + '\n')
  mkdirSync(OUT, { recursive: true })
  writeFileSync(`${OUT}/pick-${app}.json`, JSON.stringify(picked, null, 1))
  console.log(`✓ ${app}: 남은 단어 ${todo.length}개 중 ${picked.length}개 골라 후보 붙임 · 후보 없는 단어 ${none.length}개는 건너뜀`)
}

// ───────── apply ─────────
const isKana = (s) => KANA.test(s)
function check(app, w, r, c) {
  if (!c) return '고른 문장 번호가 후보에 없음'
  if (app === 'ja') {
    if (!r.rom || !isKana(r.rom)) return '읽기(rom)가 가나가 아님'
    if (!HANGUL.test(r.ko ?? '')) return '한국어 번역 없음'
  }
  if (app === 'en' && !HANGUL.test(r.ko ?? '')) return '한국어 번역 없음'
  if (app === 'ko') {
    if (!r.rom || HANGUL.test(r.rom) || !/^[\x20-\x7e]+$/.test(r.rom)) return '로마자(rom)가 이상함'
    for (const k of ['lo', 'th', 'vi', 'mn', 'ar']) if (!r[k]?.trim()) return `${k} 번역 없음`
    if (!/[຀-໿]/.test(r.lo)) return 'lo 가 라오 문자가 아님'
    if (!/[฀-๿]/.test(r.th)) return 'th 가 태국 문자가 아님'
    if (!/[Ѐ-ӿ]/.test(r.mn)) return 'mn 이 키릴 문자가 아님'
    if (!/[؀-ۿ]/.test(r.ar)) return 'ar 이 아랍 문자가 아님'
    if (HANGUL.test(r.lo + r.th + r.vi + r.mn + r.ar)) return '번역에 한글이 섞임'
  }
  if (!matcher(app, w.term, w.reading)?.test(c.text)) return '문장에 단어가 없음'
  return ''
}

function tsLit(s) {
  return `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ')}'`
}
function writeReal(app, real) {
  const keys = Object.keys(real)
  const head =
    app === 'ko'
      ? `// 한국어판 예문 ① — 실제 문장 (Tatoeba 원어민 문장, CC BY 2.0 FR · https://tatoeba.org) · tools/exreal/ 가 매일 조금씩 더함
// src = Tatoeba 문장 번호 (https://tatoeba.org/sentences/show/번호). 라오 · 태국 · 베트남 · 몽골 · 아랍어 번역은 초안 (원어민 검수 전)
// 앱(src/examples.ts)이 원래 예문 ① 위에 덮어씀 — 예문 ②③ · 팁은 그대로. 고칠 때는 이 파일을 직접 고침 (npm test 가 검사)
import type { ExampleEntry } from './example-types'

export const REAL: Record<string, Omit<ExampleEntry, 'tip' | 'more'> & { src: number }> = {\n`
      : `// ${app === 'ja' ? '일본어' : '영어'}판 예문 ① — 실제 문장 (Tatoeba 원어민 문장, CC BY 2.0 FR · https://tatoeba.org) · tools/exreal/ 가 매일 조금씩 더함
// src = Tatoeba 문장 번호 (https://tatoeba.org/sentences/show/번호). 한국어 번역은 초안 (검수 전)
// 레벨 파일의 EX 위에 덮어씀 (src/data/${app}/index.ts · daily.ts) — 고칠 때는 이 파일을 직접 고침 (npm test 가 검사)
import type { EdRealMap } from '../edition-types'

export const REAL: EdRealMap = {\n`
  const body = keys
    .map((k) => {
      const e = real[k]
      const f = app === 'ko' ? ['ex', 'rom', 'lo', 'th', 'vi', 'mn', 'ar'] : ['ex', 'rom', 'ko']
      return `  ${tsLit(k)}: { ${f.map((x) => `${x}: ${tsLit(e[x] ?? '')}`).join(', ')}, src: ${Number(e.src)} },`
    })
    .join('\n')
  writeFileSync(`${ROOT}/${REAL_FILE[app]}`, head + body + (body ? '\n' : '') + '}\n')
}

async function apply(app, file) {
  const picked = readJson(`${OUT}/pick-${app}.json`, [])
  const byTerm = new Map(picked.map((w) => [w.term, w]))
  const real = await loadReal(app)
  const st = readJson(STATE(app), { skip: {} })
  const added = []
  const dropped = []
  const bad = []
  const seenTerm = new Set()
  const usedIds = new Set(Object.values(real).map((e) => e.src))
  for (const l of existsSync(file) ? readFileSync(file, 'utf8').split('\n') : []) {
    const s = l.trim().replace(/^```\w*$/, '')
    if (!s.startsWith('{')) continue
    let r
    try {
      r = JSON.parse(s)
    } catch {
      continue
    }
    const w = byTerm.get(r.term)
    if (!w || seenTerm.has(r.term)) continue
    seenTerm.add(r.term)
    if (r.drop) {
      st.skip[r.term] = { why: String(r.drop).slice(0, 80), at: today() }
      dropped.push({ term: r.term, why: String(r.drop).slice(0, 80) })
      continue
    }
    const c = w.cands.find((x) => x.id === Number(r.id))
    const why = c && usedIds.has(c.id) ? '다른 단어 예문으로 이미 쓴 문장' : check(app, w, r, c)
    if (why) {
      bad.push({ term: r.term, why })
      continue
    }
    const e = app === 'ko' ? { ex: c.text, rom: r.rom.trim(), lo: r.lo.trim(), th: r.th.trim(), vi: r.vi.trim(), mn: r.mn.trim(), ar: r.ar.trim(), src: c.id } : { ex: c.text, rom: app === 'ja' ? r.rom.trim() : '', ko: r.ko.trim(), src: c.id }
    real[r.term] = e
    usedIds.add(c.id)
    added.push({ term: r.term, old: w.ex, ...e, koHuman: c.ko })
  }
  writeReal(app, real)
  writeFileSync(STATE(app), JSON.stringify(st, null, 1) + '\n')
  writeFileSync(`${OUT}/applied-${app}.json`, JSON.stringify({ added, dropped, bad, total: Object.keys(real).length, left: (await wordsOf(app)).filter((w) => !real[w.term] && !st.skip[w.term]).length }, null, 1))
  console.log(`✓ ${app}: 실제 문장 +${added.length} (모두 ${Object.keys(real).length}) · 맞는 문장 없음 ${dropped.length} · 검사에 걸림 ${bad.length}${bad.length ? ' — ' + bad.map((b) => `${b.term}(${b.why})`).join(' · ') : ''}`)
}

/** 검사에 걸려 이번 것을 되돌렸을 때: 보고서에서도 '넣음' → '검사에 걸림' */
function unapply(app) {
  const f = `${OUT}/applied-${app}.json`
  const ap = readJson(f, null)
  if (!ap) return
  ap.bad = [...ap.bad, ...ap.added.map((a) => ({ term: a.term, why: '앱 검사(npm test)에 걸림' }))]
  ap.total -= ap.added.length
  ap.left += ap.added.length
  ap.added = []
  writeFileSync(f, JSON.stringify(ap, null, 1))
}
/** Tatoeba 를 새로 받았을 때: 후보가 없던 단어를 다시 찾아보게 */
function resetNone() {
  for (const app of Object.keys(LANG)) {
    const st = readJson(STATE(app), null)
    if (!st) continue
    for (const [k, v] of Object.entries(st.skip)) if (v.why === 'none') delete st.skip[k]
    writeFileSync(STATE(app), JSON.stringify(st, null, 1) + '\n')
  }
}

const [mode, app, arg] = process.argv.slice(2)
if (mode === 'index') await index()
else if (mode === 'reset-none') resetNone()
else if (mode === 'unapply' && LANG[app]) unapply(app)
else if (mode === 'pick' && LANG[app]) await pick(app, Number(arg) || 20)
else if (mode === 'apply' && LANG[app]) await apply(app, arg)
else {
  console.error('사용: node tools/exreal/real.mjs index | pick <ja|en|ko> <n> | apply <ja|en|ko> <답.jsonl>')
  process.exit(1)
}
