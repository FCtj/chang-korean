// 라오스어판 '정부 공문서 말' 하루 3번 업데이트 (tools/lao/gov-daily.sh 가 부름) — 새 글만 더함
//   전체를 다시 만드는 길(gov-dict.mjs → build-lala.mjs)은 법률 OCR · 정부 글 6천 쪽이 있어야 해서,
//   여기서는 앱에 들어 있는 라-라 사전(src/data/lo/lala.ts)의 쪽 수 · 예문에 '이번에 새로 받은 글'만 더함
//
// node tools/lao/gov-daily.mjs pick [개수]
//   재료: tools/_work/sources/gov/new-pages.jsonl (tools/lao/gov-new.py) + 정부 사전(LaoNLP corpus)
//   1) 라-라 사전 갱신: 새 글에 나온 낱말은 쪽 수(k · s)를 더하고, 예문(x)을 가장 새 글의 문장으로 → src/data/lo/lala.ts
//   2) 새 낱말 후보(최대 [개수], 기본 5): 새 글에 나왔고 · 정부 사전에 있는 2음절 이상 · 다른 코스와 ko.tsv 에 없는 말 ·
//      지금까지 정부 글 3쪽 이상(라-라 사전 + 매일 모은 수) · 이번 새 글에서 90자 안 예문을 찾은 것 → tools/_work/sources/gov/daily-pick.json
//      (매일 모은 수: tools/_work/sources/gov/daily-pending.json — 기기에만, 글 본문 없이 낱말 · 쪽 수 · 예문 한 줄)
// node tools/lao/gov-daily.mjs apply <rows.tsv>
//   rows.tsv: 낱말 \t 한국어 뜻 \t 그림 \t 주제(gov·law·econ·soc·intl·land·admin) \t 예문 번역  (못 쓰는 말은: 낱말 \t DROP \t 까닭)
//   → tools/lao/lala/ko.tsv 끝에 더하고 (예문은 후보의 KPL 문장) src/data/lo/daily-8.ts 다시 만듦 (예전 단어 자리 · id 그대로)
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const GOV = `${WORK}/sources/gov`
const C = `${WORK}/lao/dl/whl/laonlp/corpus`
const KO = `${ROOT}/tools/lao/lala/ko.tsv`
const LALA_TS = `${ROOT}/src/data/lo/lala.ts`
const D8 = `${ROOT}/src/data/lo/daily-8.ts`
const { laoNormalize: N, laoSyllables, laoRoman, laoHangul } = await import(pathToFileURL(`${ROOT}/src/lao.ts`).href)
const esc = (s) => JSON.stringify(s)
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10) // 한국 날짜

/** lala.ts 쓰기 — 낱말 한 줄에 하나 (매일 바뀌는 곳만 diff 에 보이게). build-lala.mjs 와 같은 꼴 */
export function writeLala(path, head, laws, dict) {
  const body = Object.entries(dict)
    .map(([k, v]) => `  ${esc(k)}: ${esc(v)},`)
    .join('\n')
  writeFileSync(path, `${head}\nimport type { LalaEntry } from '../edition-data'\n\nexport const LALA_LAWS: [title: string, issued: string, url: string][] = ${esc(laws)}\nexport const LALA: Record<string, LalaEntry> = {\n${body}\n}\n`)
}

const mode = process.argv[2]
if (mode !== 'pick' && mode !== 'apply') {
  console.error('사용: node tools/lao/gov-daily.mjs pick [개수] | apply <rows.tsv>')
  process.exit(1)
}

// ───────── 공통 재료 ─────────
const lalaMod = await import(pathToFileURL(LALA_TS).href + `?t=${Date.now()}`)
const LAWS = lalaMod.LALA_LAWS
const LALA = lalaMod.LALA
const lalaSrc = readFileSync(LALA_TS, 'utf8')
const HEAD = lalaSrc.slice(0, lalaSrc.indexOf('\nimport type'))

const koLines = readFileSync(KO, 'utf8').split('\n')
const koTerms = new Set(
  koLines
    .slice(1)
    .map((l) => (l.startsWith('# DROP ') ? l.slice(7).split(' — ')[0] : l.startsWith('#') ? '' : l.split('\t')[0]))
    .map((t) => N((t ?? '').trim()))
    .filter(Boolean),
)

if (mode === 'pick') {
  const LIMIT = Number(process.argv[3]) || 5
  // 정부 사전 (gov-dict.mjs 와 같음)
  const dict = new Map()
  const addW = (w, en = '') => {
    w = N(w.trim())
    if (!w || !/[຀-໿]/.test(w)) return
    if (!dict.has(w) || (en && !dict.get(w))) dict.set(w, en)
  }
  for (const line of readFileSync(`${C}/lao-eng-dictionary.csv`, 'utf8').split('\n').slice(1)) {
    const cells = []
    let cur = ''
    let q = false
    for (const ch of line) {
      if (ch === '"') q = !q
      else if (ch === ',' && !q) {
        cells.push(cur)
        cur = ''
      } else cur += ch
    }
    cells.push(cur)
    addW(cells[1] ?? '', (cells[2] ?? '').trim())
  }
  for (const f of ['wiktionary-20210720.txt', 'Lao-Dictionary.txt', 'lo_spellcheck_dict.txt']) for (const w of readFileSync(`${C}/${f}`, 'utf8').split('\n')) addW(w)
  const STOP = new Set(readFileSync(`${C}/stopwords_lao.txt`, 'utf8').split('\n').map((w) => N(w.trim())).filter(Boolean))
  const GRAM = new Set([...STOP, ...['ມີ', 'ການ', 'ໃຫ້', 'ເປັນ', 'ເຂົ້າ', 'ໃນ', 'ໄດ້', 'ແລະ', 'ຂອງ', 'ທີ່', 'ຈະ', 'ກໍ', 'ແມ່ນ', 'ໂດຍ', 'ຕໍ່', 'ກັບ', 'ຈາກ', 'ໄປ', 'ມາ', 'ແລ້ວ', 'ຢູ່', 'ຄວາມ', 'ອອກ', 'ດ້ວຍ', 'ເພື່ອ', 'ນີ້', 'ນັ້ນ', 'ຊຶ່ງ', 'ເຊິ່ງ', 'ຍັງ', 'ຕ້ອງ', 'ເຖິງ', 'ຕາມ'].map(N)])
  const lalaKeys = new Set(Object.keys(LALA))
  const known = (x) => dict.has(x) || lalaKeys.has(x)
  const MAXW = 8
  function segment(syl, isKnown) {
    const n = syl.length
    const best = new Array(n + 1).fill(Infinity)
    const back = new Array(n + 1).fill(0)
    best[0] = 0
    for (let i = 0; i < n; i++) {
      if (best[i] === Infinity) continue
      for (let j = i + 1; j <= Math.min(n, i + MAXW); j++) {
        const w = syl.slice(i, j).join('')
        const c = isKnown(w) ? 1 : j === i + 1 ? 2.2 : Infinity
        if (best[i] + c < best[j]) {
          best[j] = best[i] + c
          back[j] = i
        }
      }
    }
    const out = []
    for (let j = n; j > 0; j = back[j]) out.unshift(syl.slice(back[j], j).join(''))
    return out
  }
  const SPLIT = /[\s,.;:()“”"'‘’!?\-–/]+/
  const wordsOf = (text) => {
    const set = new Set()
    for (const chunk of text.split(SPLIT)) if (/[຀-໿]/.test(chunk)) for (const w of segment(laoSyllables(chunk), known)) if (known(w)) set.add(w)
    return set
  }
  const allGram = (w) => segment(laoSyllables(w), (x) => GRAM.has(x)).every((p) => GRAM.has(p))

  // 다른 코스에 이미 있는 말
  const { LEVELS } = await import(pathToFileURL(`${ROOT}/src/data/lo/index.ts`).href)
  const other = new Set()
  const meaning = new Map() // 낱말 → 한국어 뜻 (보고서용)
  for (const lv of [...LEVELS, ...(await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map((i) => import(pathToFileURL(`${ROOT}/src/data/lo/daily-${i}.ts`).href))))])
    for (const u of lv.UNITS)
      for (const r of [...u.words, ...u.phrases]) {
        other.add(N(r[0]))
        if (!meaning.has(N(r[0]))) meaning.set(N(r[0]), r[2])
      }

  // 이번에 받은 글
  const SRCS = ['kpl', 'na', 'mof']
  const site = /\s*[-–]\s*The National Assembly[\w\s.]*$/gm
  let pages = existsSync(`${GOV}/new-pages.jsonl`)
    ? readFileSync(`${GOV}/new-pages.jsonl`, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
        .map((a) => ({ ...a, title: (a.title ?? '').replace(site, ''), text: N(a.text ?? '').replace(site, '') }))
    : []
  // 메뉴 · 바닥글: 같은 곳의 새 글 여러 쪽에 똑같이 나오는 문단은 지움
  for (const src of SRCS) {
    const ps = pages.filter((a) => a.src === src)
    const cnt = new Map()
    for (const a of ps) for (const p of new Set(a.text.split('\n'))) cnt.set(p, (cnt.get(p) ?? 0) + 1)
    if (ps.length >= 3) for (const a of ps) a.text = a.text.split('\n').filter((p) => (cnt.get(p) ?? 0) < Math.max(2, ps.length * 0.5)).join('\n')
  }
  // 기사 끝 기자 · 편집자 줄 '(ບັນນາທິການຂ່າວ: …) ຮຽບຮຽງ ຂ່າວໂດຍ: 이름' · 사진 설명은 지움
  //   · 바닥글 '(ສະຫງວນລິຂະສິດ @ 2014 (ຂປລ) ສຳນັກຂ່າວສານປະເທດລາວ' (저작권) — 새 글이 1~2쪽이면 위 방법으로 못 거름
  const BYLINE = /ບັນນາທິການຂ່າວ|ຮຽບຮຽງ\s*ຂ່າວ|ຂ່າວ\s*ໂດຍ\s*:|ພາບ\s*ໂດຍ\s*:|ຂ່າວ-ພາບ\s*:|ສະຫງວນ\s*ລິຂະສິດ|ສະຫງວນ\s*ສິດ|©|copyright/i
  for (const a of pages) a.text = a.text.split('\n').filter((p) => !(BYLINE.test(p) && p.length < 160)).join('\n')
  pages = pages.filter((a) => a.text.length > 150).sort((a, b) => (b.date || '').localeCompare(a.date || ''))

  // 예문: 그 말이 낱말로 든 40~160자 문장 (가장 새 글부터, 90자에 가까운 것)
  const sentences = (a) => a.text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length >= 40 && s.length <= 160)
  const exampleIn = (a, w) => {
    let best = null
    for (const s of sentences(a)) if (s.includes(w) && wordsOf(s).has(w) && (!best || Math.abs(s.length - 90) < Math.abs(best.length - 90))) best = s
    return best
  }
  /** 예문을 90자 안으로 (띄어쓰기 덩어리 단위로 낱말 둘레만) — build-lala.mjs 와 같음 */
  function excerpt(text, w) {
    const parts = text.split(/\s+/)
    const at = parts.findIndex((p) => p.includes(w))
    if (at < 0) return ''
    const len = (x, y) => parts.slice(x, y + 1).join(' ').length
    if (len(at, at) > 88) return ''
    let a = at
    let b = at
    let grew = true
    while (grew) {
      grew = false
      if (b + 1 < parts.length && len(a, b + 1) <= 88) {
        b++
        grew = true
      }
      if (a > 0 && len(a - 1, b) <= 88) {
        a--
        grew = true
      }
    }
    return parts.slice(a, b + 1).join(' ').replace(/^[,;:]+|[,;:]+$/g, '').trim()
  }

  // 1) 라-라 사전 쪽 수 · 예문
  const pendPath = `${GOV}/daily-pending.json`
  const pending = existsSync(pendPath) ? JSON.parse(readFileSync(pendPath, 'utf8')) : {}
  const runCount = new Map()
  const fresh = new Map() // 이번 글에서 찾은 예문 (새 낱말은 이것만 씀)
  let touched = 0
  let newEx = 0
  for (const a of pages) {
    const si = Math.max(0, SRCS.indexOf(a.src))
    for (const w of wordsOf(a.text)) {
      if (laoSyllables(w).length < 2 && !LALA[w]) continue
      runCount.set(w, (runCount.get(w) ?? 0) + 1)
      const v = LALA[w]
      if (v) {
        if (!v._t) touched++
        v._t = 1
        v.k++
        if (v.s) v.s[si]++
        // 예문은 글 하나에서 한 번만 (가장 새 글이 먼저라 처음 찾은 것)
        if (!v._x) {
          const s = exampleIn(a, w)
          if (s) {
            v.x = [s, a.title, a.date, a.url]
            v._x = 1
            fresh.set(w, v.x)
            newEx++
          }
        }
      } else if (dict.has(w) && !STOP.has(w)) {
        const p = (pending[w] ??= { k: 0, s: [0, 0, 0], first: today })
        p.k++
        p.s[si]++
        if (!p._x) {
          const s = exampleIn(a, w)
          if (s) {
            p.x = [s, a.title, a.date, a.url]
            p._x = 1
            fresh.set(w, p.x)
          }
        }
      }
    }
  }
  for (const v of Object.values(LALA)) delete v._t, delete v._x
  for (const p of Object.values(pending)) delete p._x
  // 오래 안 나온 말은 정리 (60일 넘고 1쪽뿐)
  const old = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10)
  for (const [w, p] of Object.entries(pending)) if (p.k <= 1 && p.first < old) delete pending[w]

  // 머리말의 쪽 수 · 날짜
  const add = SRCS.map((s) => pages.filter((a) => a.src === s).length)
  let head = HEAD.replace(/누리집 글 (\d+)쪽 — 국영 통신사 KPL\(kpl\.gov\.la\) (\d+) · 국회\(na\.gov\.la\) (\d+) · 재무부\(mof\.gov\.la\) (\d+)/, (_, t, a, b, c) => `누리집 글 ${+t + pages.length}쪽 — 국영 통신사 KPL(kpl.gov.la) ${+a + add[0]} · 국회(na.gov.la) ${+b + add[1]} · 재무부(mof.gov.la) ${+c + add[2]}`)
  head = head.replace(/\. (\d{4}-\d\d-\d\d) 모음(?: · 매일 새 글 더함 \(마지막 \d{4}-\d\d-\d\d\))?/, (_, d) => `. ${d} 모음 · 매일 새 글 더함 (마지막 ${today})`)

  // 2) 새 낱말 후보
  const cands = []
  for (const [w, n] of runCount) {
    if (other.has(w) || koTerms.has(w) || !dict.has(w) || STOP.has(w) || allGram(w)) continue
    if (laoSyllables(w).length < 2 || w.length > 30 || /[^຀-໿]/.test(w)) continue
    const v = LALA[w]
    const p = pending[w]
    const total = (v?.k ?? 0) + (v ? 0 : p?.k ?? 0)
    const x = fresh.get(w)
    if (total < 3 || !x) continue
    const ex = excerpt(x[0], w)
    if (ex.length < w.length + 10) continue
    const score = (v?.d?.length ? 40 : 0) + Math.min(total, 60) + n * 5
    cands.push({ term: w, score, total, run: n, en: dict.get(w) ?? '', law: v?.d?.[0] ? { def: v.d[0][0].slice(0, 200), title: LAWS[v.d[0][1]]?.[0] ?? '', art: v.d[0][2] } : null, ex, exFrom: { title: x[1], date: x[2], url: x[3] }, s: v?.s ?? p?.s ?? null })
  }
  cands.sort((a, b) => b.score - a.score)
  const pick = cands.slice(0, LIMIT).map((c) => ({ ...c, roman: laoRoman(c.term), hangul: laoHangul(c.term) }))
  // 코스에 들어갈 말이 라-라 사전에 없으면 넣음 (단어 '?' 창에 쪽 수 · 예문이 보이게)
  for (const c of pick) if (!LALA[c.term]) LALA[c.term] = { k: c.total, l: 0, s: c.s ?? [0, 0, 0], x: [c.ex, c.exFrom.title, c.exFrom.date, c.exFrom.url] }

  writeLala(LALA_TS, head, LAWS, LALA)
  writeFileSync(pendPath, JSON.stringify(pending))
  writeFileSync(`${GOV}/daily-pick.json`, JSON.stringify(pick, null, 1))
  // 보고서 재료 (tools/lao/gov-report.mjs record 가 읽음): 받은 글 목록 · 이번에 자주 나온 말
  const top = [...runCount]
    .filter(([w]) => LALA[w] && laoSyllables(w).length >= 2 && !allGram(w))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([w, n]) => ({ term: w, hangul: laoHangul(w), n, k: LALA[w].k, ko: meaning.get(w) ?? '' }))
  writeFileSync(
    `${GOV}/daily-run.json`,
    JSON.stringify({ pages: pages.map((a) => ({ src: a.src, title: a.title, url: a.url, date: a.date })), add, touched, newEx, cands: cands.length, top }),
  )
  console.log(`새 글 ${pages.length}쪽 (KPL ${add[0]} · 국회 ${add[1]} · 재무부 ${add[2]}) → 라-라 사전 낱말 ${touched}개 쪽 수 갱신 · 새 예문 ${newEx}개`)
  console.log(`새 낱말 후보 ${cands.length}개 중 ${pick.length}개 → ${GOV}/daily-pick.json${pick.length ? ': ' + pick.map((c) => c.term).join(' ') : ''}`)
  process.exit(0)
}

// ───────── apply: 한국어 뜻을 ko.tsv 에 더하고 daily-8.ts 다시 만들기 ─────────
const TOPICS = [
  ['gov', '🏛️', '나라 · 정부 · 국회'],
  ['law', '⚖️', '법 · 재판 · 치안'],
  ['econ', '💰', '경제 · 재정 · 무역'],
  ['soc', '🏥', '사회 · 교육 · 보건'],
  ['intl', '🌏', '외교 · 국제 협력'],
  ['land', '🌾', '농업 · 환경 · 자원'],
  ['admin', '📋', '공문서 표현'],
]
const rowsPath = process.argv[3]
const picks = existsSync(`${GOV}/daily-pick.json`) ? JSON.parse(readFileSync(`${GOV}/daily-pick.json`, 'utf8')) : []
const byPick = new Map(picks.map((p) => [N(p.term), p]))
const added = []
const dropped = []
const addedInfo = [] // 보고서용
const droppedInfo = []
const skipped = []
const HANGUL = /[가-힣]/
if (rowsPath) {
  for (const l of readFileSync(rowsPath, 'utf8').split('\n')) {
    const c = l.split('\t').map((x) => x.trim())
    const term = N(c[0] ?? '')
    const p = byPick.get(term)
    if (!p || koTerms.has(term)) continue
    if (c[1] === 'DROP') {
      dropped.push(`# DROP ${term} — ${(c[2] ?? '').replace(/\s+/g, ' ').slice(0, 80)}`)
      droppedInfo.push({ term, hangul: laoHangul(term), why: (c[2] ?? '').replace(/\s+/g, ' ').slice(0, 80) })
      koTerms.add(term)
      continue
    }
    const [, ko, emoji, topic, exKo] = c
    // 뜻 · 예문 번역은 한글이 있어야 함 (없으면 npm test 가 실패해서 이번 새 낱말이 다 빠짐 — 이 말만 건너뜀, 다음에 다시 후보)
    const why = !ko || !emoji || !exKo ? '칸이 모자람' : !TOPICS.some((t) => t[0] === topic) ? `모르는 주제 ${topic}` : !HANGUL.test(ko) || !HANGUL.test(exKo) ? '뜻 · 예문 번역에 한글이 없음' : ''
    if (why) {
      console.error(`건너뜀 (${why}): ${l.slice(0, 120)}`)
      skipped.push({ term, why })
      continue
    }
    added.push([term, ko, emoji, topic, p.ex, exKo, `자동 ${today}`].join('\t'))
    addedInfo.push({ term, hangul: laoHangul(term), ko, emoji, topic, ex: p.ex, exKo, from: p.exFrom, law: p.law?.title ?? '' })
    koTerms.add(term)
  }
  if (added.length || dropped.length) {
    const text = readFileSync(KO, 'utf8').replace(/\n*$/, '\n')
    writeFileSync(KO, text + [...added, ...dropped].join('\n') + '\n')
  }
}

// daily-8.ts: build-lala.mjs 의 코스 부분과 같은 방법 (ko.tsv 순서대로 주제별 25개씩 — 예전 단어 자리 · id 그대로)
//   출처(SRC): 예전 단어는 원래 글 그대로 두고 쪽 수만 지금 라-라 사전 수로 · 새 단어는 라-라 사전에서 새로 씀
const old8 = await import(pathToFileURL(D8).href + `?t=${Date.now()}`)
const rows = readFileSync(KO, 'utf8')
  .split('\n')
  .slice(1)
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l) => {
    const [term, ko, emoji, topic, ex, exKo] = l.split('\t').map((x) => (x ?? '').trim())
    return { term: N(term), ko, emoji, topic, ex: N(ex), exKo }
  })
const host = (u) => (/na\.gov\.la/.test(u) ? '국회 누리집' : /mof\.gov\.la/.test(u) ? '재무부 누리집' : 'KPL 기사')
const countText = (v) => `라오스 정부 글 ${v.k}쪽${v.s ? ` (KPL ${v.s[0]} · 국회 ${v.s[1]} · 재무부 ${v.s[2]})` : ''}`
const units = []
const EX = {}
const SRC = {}
for (const [key, icon, title] of TOPICS) {
  const list = rows.filter((r) => r.topic === key)
  for (let i = 0; i < list.length; i += 25) {
    const part = list.slice(i, i + 25)
    const no = Math.floor(i / 25) + 1
    const used = new Set()
    const spare = [...'📋📑📌📎📁📂📝🔖📇📒📓📔📕📗📘📙🧾📐📏🔗🧩🧭🔑🏁🎯🧱🔧🧮💼🏢🏤🏦🏫🏭📆📅⏳📣📢🔔🏅🥇🌐🌍🌎🌏']
    const words = part.map((r) => {
      let em = r.emoji
      if (used.has(em)) em = spare.find((e) => !used.has(e) && !part.some((x) => x.emoji === e)) ?? em
      used.add(em)
      return [r.term, laoRoman(r.term), r.ko, em]
    })
    units.push({ key: `gv-${key}-${no}`, icon, title: list.length > 25 ? `${title} ${'①②③④⑤⑥⑦⑧⑨⑩'[no - 1] ?? no}` : title, words, phrases: [] })
    for (const r of part) {
      EX[r.term] = { ex: r.ex, rom: laoHangul(r.ex), ko: r.exKo }
      const v = LALA[r.term]
      const prev = old8.SRC?.[r.term]
      if (prev !== undefined) SRC[r.term] = v ? prev.replace(/라오스 정부 글 \d+쪽(?: \(KPL \d+ · 국회 \d+ · 재무부 \d+\))?/, countText(v)) : prev
      else {
        const p = byPick.get(r.term)
        const d = v?.d?.[0]
        const from = p?.exFrom ?? (v?.x ? { title: v.x[1], date: v.x[2], url: v.x[3] } : null)
        SRC[r.term] = [d ? `라오스 관보 「${LAWS[d[1]]?.[0] ?? ''}」 제${d[2]}조 용어 풀이` : '', v ? `${countText(v)}${from ? ` — 예문: ${host(from.url)} 「${from.title}」 ${from.date}` : ''}` : ''].filter(Boolean).join(' · ')
      }
    }
  }
}
const unknown = rows.filter((r) => !TOPICS.some((t) => t[0] === r.topic))
if (unknown.length) throw new Error(`주제를 모르는 줄: ${unknown.map((r) => r.term).join(', ')}`)
const d8src = readFileSync(D8, 'utf8')
const d8head = d8src.slice(0, d8src.indexOf('\nimport type'))
writeFileSync(D8, `${d8head}\nimport type { EdUnit, EdExampleMap } from '../edition-types'\n\nexport const UNITS: EdUnit[] = ${esc(units)}\n\nexport const EX: EdExampleMap = ${esc(EX)}\n\nexport const SRC: Record<string, string> = ${esc(SRC)}\n`)
// 보고서 재료 (tools/lao/gov-report.mjs record): 들어간 말은 단원 이름까지
const unitOf = new Map(units.flatMap((u) => u.words.map((w) => [w[0], u.title])))
writeFileSync(`${GOV}/daily-applied.json`, JSON.stringify({ added: addedInfo.map((a) => ({ ...a, unit: unitOf.get(a.term) ?? '' })), dropped: droppedInfo, skipped, total: rows.length }))
console.log(`✓ ko.tsv +${added.length}${dropped.length ? ` (DROP ${dropped.length})` : ''} · daily-8.ts ${units.length}단원 · 단어 ${rows.length}`)
