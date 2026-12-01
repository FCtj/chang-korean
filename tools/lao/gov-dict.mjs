// 라-라 사전(라오어를 라오어로 풀이): 라오스 정부 공문서에서 '쓸 수 있는 말'만 골라 출처와 함께 → tools/_work/sources/gov/lala.json
// 재료 (모두 tools/_work, 저장소 밖):
//   · 관보 법률 글자(OCR): sources/law/gz/<번호>-ocr.txt + index.json — tools/lao/gazette-list.py → gazette-all.py
//   · 정부 웹 글(사람이 입력한 깨끗한 글자): KPL(국영 통신사) 기사 gov/kpl-lo*.jsonl — tools/lao/kpl-corpus.py
//     + 국회(na.gov.la) gov/na-lo*.jsonl · 재무부(mof.gov.la) gov/mof-lo*.jsonl — tools/lao/gov-sites.py (메뉴 · 바닥글 문단은 뺌)
//     아래 'KPL' 이라 쓴 곳은 이 세 곳을 합친 것
//   · 맞춤법 확인용 사전: lao/dl/whl/laonlp/corpus (라오스 정부 라-영 사전 · 위키낱말사전 · Lao-Dictionary · 맞춤법 사전)
// 하는 일:
//   1) OCR 고치기: 스캔 글자는 성조 부호(່ ້)가 자주 빠짐(ຄ່າ→ຄາ, ທີ່→ທີ) → 사전 · KPL 에 있는 같은 꼴(성조 뺀 모양)로 바꿈
//   2) 법이 정한 뜻: '용어 풀이' 조의 「N. 낱말 ໝາຍເຖິງ 뜻;」 → 낱말 · 뜻 · 법 이름 · 조 번호 · PDF 주소
//   3) 쓸 수 있는 말만: 낱말 철자가 사전이나 KPL(깨끗한 글자)에 그대로 있거나, 모두 아는 말로 된 합성어가 법률 2건 이상에 · 뜻 글은 아는 음절 90% 이상
//   4) 쓰임: KPL 기사 몇 건에 나오는지 + 짧은 예문(기사 제목 · 날짜 · 주소) · 법률 몇 건에 나오는지
//   5) 법이 뜻을 정하지 않았어도 KPL 기사 · 법률 양쪽에 자주 나오는 공문서 말(사전에 있는 2음절 이상)
// 사용: node tools/lao/gov-dict.mjs   → lala.json · lala.tsv(검토용)
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const { laoNormalize: N, laoSyllables } = await import(pathToFileURL(`${ROOT}/src/lao.ts`).href)
const C = `${WORK}/lao/dl/whl/laonlp/corpus`
const LAWD = `${WORK}/sources/law/gz`
const OUT = `${WORK}/sources/gov`

// ───────── 사전 ─────────
const dict = new Map() // 낱말 → 영어 뜻(있으면)
const addW = (w, en = '') => {
  w = N(w.trim())
  if (!w || !/[຀-໿]/.test(w)) return
  if (!dict.has(w) || (en && !dict.get(w))) dict.set(w, en)
}
function csvRows(text) {
  const rows = []
  for (const line of text.split('\n').slice(1)) {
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
    rows.push(cells)
  }
  return rows
}
for (const r of csvRows(readFileSync(`${C}/lao-eng-dictionary.csv`, 'utf8'))) addW(r[1] ?? '', (r[2] ?? '').trim())
for (const f of ['wiktionary-20210720.txt', 'Lao-Dictionary.txt', 'lo_spellcheck_dict.txt']) for (const w of readFileSync(`${C}/${f}`, 'utf8').split('\n')) addW(w)
const STOP = new Set(readFileSync(`${C}/stopwords_lao.txt`, 'utf8').split('\n').map((w) => N(w.trim())).filter(Boolean))
const MAXW = 8

// ───────── 정부 웹 글 (사람이 입력한 깨끗한 글자) ─────────
// kpl-lo*.jsonl(국영 통신사 KPL 기사) · na-lo*.jsonl(국회) · mof-lo*.jsonl(재무부) — tools/lao/kpl-corpus.py · gov-sites.py
const SRCS = ['kpl', 'na', 'mof']
let kpl = []
for (const f of readdirSync(OUT)) {
  const m = /^(kpl|na|mof)-lo(-\w+)?\.jsonl$/.exec(f)
  if (!m) continue
  for (const line of readFileSync(`${OUT}/${f}`, 'utf8').split('\n')) {
    if (!line) continue
    let a
    try {
      a = JSON.parse(line)
    } catch {
      continue
    }
    if (!a.text || a.text.length < 200) continue
    // 국회 누리집은 글 제목 뒤에 ' - The National Assembly of Lao PDR' 가 붙어 문단에도 들어옴 → 뗌
    const site = /\s*[-–]\s*The National Assembly[\w\s.]*$/gm
    kpl.push({ src: m[1], title: (a.title ?? '').replace(site, ''), date: a.date ?? '', url: a.url ?? `https://kpl.gov.la/detail.aspx?id=${a.id}`, text: N(a.text).replace(site, '') })
  }
}
// 메뉴 · 바닥글 · 표어처럼 같은 곳(국회 · 재무부)의 여러 쪽에 똑같이 나오는 문단은 지움
for (const src of SRCS) {
  const pages = kpl.filter((a) => a.src === src)
  const cnt = new Map()
  for (const a of pages) for (const p of new Set(a.text.split('\n'))) cnt.set(p, (cnt.get(p) ?? 0) + 1)
  const lim = Math.max(3, pages.length * 0.05)
  for (const a of pages) a.text = a.text.split('\n').filter((p) => (cnt.get(p) ?? 0) <= lim).join('\n')
}
kpl = kpl.filter((a) => a.text.length > 150)
// 같은 주소가 두 번 모였으면 하나만
kpl = [...new Map(kpl.map((a) => [a.url, a])).values()]

// 음절 나누기 + 사전으로 가장 적은 조각 (모르는 음절은 벌점)
function segment(syl, known) {
  const n = syl.length
  const best = new Array(n + 1).fill(Infinity)
  const back = new Array(n + 1).fill(0)
  best[0] = 0
  for (let i = 0; i < n; i++) {
    if (best[i] === Infinity) continue
    for (let j = i + 1; j <= Math.min(n, i + MAXW); j++) {
      const w = syl.slice(i, j).join('')
      const c = known(w) ? 1 : j === i + 1 ? 2.2 : Infinity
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
// KPL 낱말 빈도 (기사 수)
const kplDf = new Map()
for (const a of kpl) {
  const seen = new Set()
  for (const chunk of a.text.split(/[\s,.;:()“”"'‘’!?\-–]+/)) {
    if (!/[຀-໿]/.test(chunk)) continue
    for (const w of segment(laoSyllables(chunk), (x) => dict.has(x))) if (dict.has(w)) seen.add(w)
  }
  for (const w of seen) kplDf.set(w, (kplDf.get(w) ?? 0) + 1)
}

// ───────── 1) OCR 고치기 ─────────
const TONE = /[່-໋]/g
const key = (w) => N(w).replace(TONE, '').replace(/[ໍ]/g, '')
const byKey = new Map() // 성조 뺀 꼴 → 가장 흔한 바른 꼴
for (const w of dict.keys()) {
  const k = key(w)
  const cur = byKey.get(k)
  const score = (kplDf.get(w) ?? 0) + (w.length > 2 ? 0.1 : 0)
  if (!cur || score > cur.score) byKey.set(k, { w, score })
}
const knownOrFix = (w) => dict.has(w) || byKey.has(key(w))
/** OCR 글 한 덩어리 → [고친 글, 아는 음절 비율] */
function correct(text) {
  let total = 0
  let ok = 0
  const out = text.split(/(\s+)/).map((tok) => {
    if (!/[຀-໿]/.test(tok)) return tok
    const syl = laoSyllables(tok)
    total += syl.length
    return segment(syl, knownOrFix)
      .map((w) => {
        if (dict.has(w)) {
          ok += laoSyllables(w).length
          const f = byKey.get(key(w))
          if (f && f.w !== w && f.score >= 10 * ((kplDf.get(w) ?? 0) + 1)) return f.w
          return w
        }
        const f = byKey.get(key(w))
        if (f) {
          ok += laoSyllables(w).length
          return f.w
        }
        return w
      })
      .join('')
  })
  // 숫자 앞 'ທີ່' 는 '번째(ທີ)' (ມາດຕາ ທີ 3)
  return [out.join('').replace(/ທີ່(\s*[0-9໐-໙])/g, 'ທີ$1').replace(/\s+/g, ' ').trim(), total ? ok / total : 0]
}

// ───────── 2) 법률이 정한 뜻 ─────────
const lawIndex = existsSync(`${LAWD}/index.json`) ? JSON.parse(readFileSync(`${LAWD}/index.json`, 'utf8')) : {}
const laws = Object.entries(lawIndex)
  .filter(([k]) => existsSync(`${LAWD}/${k}-ocr.txt`))
  .map(([k, v]) => ({ key: k, ...v, text: N(readFileSync(`${LAWD}/${k}-ocr.txt`, 'utf8')) }))
const MEANS = /(?:ໝ|ຫມ|ໜ|ຫນ|ຫຼ|ຫ)າຍ\s*ເຖ[ິີ]ງ/
const defs = [] // {term, def, conf, law, art}
for (const law of laws) {
  // '용어 풀이' 조: 「ອະທິບາຍຄຳສັບ」 제목부터 다음 'ມາດຕາ N' 까지 (여러 법에 한 번씩)
  const t = law.text
  const heads = [...t.matchAll(/ມາດຕາ\s*(\d{1,3})[^\n]{0,30}ອະທິບາຍ\s*ຄ[ຳໍ]າ?\s*ສັບ/g)]
  for (const h of heads) {
    const start = h.index + h[0].length
    const nextArt = t.slice(start).search(/\nມາດຕາ\s*\d{1,3}\s/)
    const body = t.slice(start, nextArt > 0 ? start + nextArt : start + 20000)
    const items = body.split(/\n\s*(?=\d{1,2}\s*[.)])/)
    for (const it of items) {
      const m = /^\s*\d{1,2}\s*[.)]\s*([\s\S]{1,90}?)\s*(?:ໝ|ຫມ|ໜ|ຫນ|ຫຼ|ຫ)າຍ\s*ເຖ[ິີ]ງ\s*([\s\S]*)$/.exec(it)
      if (!m) continue
      const [term, tconf] = correct(m[1].replace(/\s+/g, ' ').replace(/\s*\(.*$/, '').replace(/[“”"«»:]/g, '').trim())
      let raw = m[2].replace(/\s+/g, ' ').trim()
      // 괄호 속 영어(OCR 로 깨짐) · 라오 글자가 아닌 찌꺼기 덩어리 지우기
      raw = raw.replace(/\([^()]*[A-Za-z0-9#\[\]!/|][^()]*\)?/g, '').replace(/(?:^|\s)[^\s\u0e80-\u0eff,.;:()\-–/]+(?=\s|$)/g, ' ')
      raw = raw.replace(/[;:]\s*(ແລະ)?\s*$/, '').replace(/\s*\d{1,3}\s*$/, '')
      const [def, conf] = correct(raw)
      defs.push({ term, tconf, def: def.replace(/\s*[;:.]+$/, ''), conf: Math.round(conf * 100) / 100, law: law.key, art: Number(h[1]) })
    }
  }
}

// ───────── 3) 쓸 수 있는 말만 ─────────
// 글자만 들어 있는 것은 세지 않음: 그 덩어리를 낱말로 나눴을 때 낱말의 앞뒤가 낱말 경계와 맞아야 함
//   (ອາຊີ ← ອາຊີບ · ວາລະ ← ວາລະສານ · ພັນທະ ← ກອງພັນ+ທະຫານ · ການວາງ ← ໂຄງການ+ວາງແຜນ 은 안 셈)
const bounds = new Map() // 덩어리 → 낱말 경계(음절 번호) (사전 낱말이면 같은 덩어리는 다시 나누지 않음)
function aligned(text, w) {
  if (!text.includes(w)) return false
  const ws = laoSyllables(w)
  const inDict = dict.has(w)
  for (const chunk of text.split(/[\s,.;:()“”"'‘’!?–]+/)) {
    if (!chunk.includes(w)) continue
    const syl = laoSyllables(chunk)
    let b = inDict ? bounds.get(chunk) : null
    if (!b) {
      b = new Set([0])
      let at = 0
      for (const part of segment(syl, (x) => dict.has(x) || x === w)) b.add((at += laoSyllables(part).length))
      if (inDict) bounds.set(chunk, b)
    }
    for (let i = 0; i + ws.length <= syl.length; i++) if (b.has(i) && b.has(i + ws.length) && syl.slice(i, i + ws.length).join('') === w) return true
  }
  return false
}
const inKpl = (w) => kpl.reduce((n, a) => n + (aligned(a.text, w) ? 1 : 0), 0)
/** 곳마다 몇 쪽: [KPL, 국회, 재무부] */
const bySrc = (w) => SRCS.map((src) => kpl.reduce((n, a) => n + (a.src === src && aligned(a.text, w) ? 1 : 0), 0))
const lawKeys = laws.map((l) => key(l.text))
const inLaws = (w) => lawKeys.reduce((n, t) => n + (t.includes(key(w)) ? 1 : 0), 0)
const okTerm = (w, tconf) => {
  const s = w.replace(/\s/g, '')
  if (laoSyllables(s).length < 2 || s.length > 45) return false
  if (/[^\u0e80-\u0eff\s\-]/.test(w)) return false
  if (dict.has(s) || dict.has(w) || inKpl(w) > 0) return true
  // OCR 로 잘못 읽힌 말은 여러 법에 똑같이 나오기 어려움
  return tconf === 1 && inLaws(w) >= 2
}
function example(w) {
  // 짧은 문장 하나 (40~160자) — 기사에서 그 말이 든 덩어리
  let best = null
  for (const a of kpl) {
    const i = a.text.indexOf(w)
    if (i < 0) continue
    for (const sent of a.text.split(/(?<=[.!?])\s+|\n+/)) {
      if (!sent.includes(w) || sent.length < 40 || sent.length > 160 || !aligned(sent, w)) continue
      if (!best || Math.abs(sent.length - 90) < Math.abs(best.text.length - 90)) best = { text: sent.trim(), title: a.title, date: a.date, url: a.url, src: a.src }
    }
  }
  return best
}

const entries = new Map()
const lawOf = (k) => ({ title: lawIndex[k]?.title ?? k, issued: lawIndex[k]?.issued ?? '', url: lawIndex[k]?.url ?? '' })
let dropTerm = 0
let dropDef = 0
for (const d of defs) {
  if (!okTerm(d.term, d.tconf)) {
    dropTerm++
    continue
  }
  const e = entries.get(d.term) ?? { term: d.term, en: dict.get(d.term.replace(/\s/g, '')) ?? dict.get(d.term) ?? '', defs: [], kind: 'law' }
  if (d.conf >= 0.9 && d.def.length >= 8) e.defs.push({ def: d.def, conf: d.conf, art: d.art, ...lawOf(d.law) })
  else dropDef++
  entries.set(d.term, e)
}
// 5) 법이 뜻을 정하지 않은 공문서 말: KPL 기사 5건 이상 + 법률 3건 이상 + 사전에 있는 2음절 이상
//    (불용어 · 문법 낱말끼리 붙은 말 ມີການ · ໃຫ້ມີ · ເປັນການ · ເຂົ້າໃນ 은 빼고)
const GRAM = new Set([...STOP, ...['ມີ', 'ການ', 'ໃຫ້', 'ເປັນ', 'ເຂົ້າ', 'ໃນ', 'ໄດ້', 'ແລະ', 'ຂອງ', 'ທີ່', 'ຈະ', 'ກໍ', 'ແມ່ນ', 'ໂດຍ', 'ຕໍ່', 'ກັບ', 'ຈາກ', 'ໄປ', 'ມາ', 'ແລ້ວ', 'ຢູ່', 'ຄວາມ', 'ອອກ', 'ດ້ວຍ', 'ເພື່ອ', 'ນີ້', 'ນັ້ນ', 'ຊຶ່ງ', 'ເຊິ່ງ', 'ຍັງ', 'ຕ້ອງ', 'ເຖິງ', 'ຕາມ'].map(N)])
const allGram = (w) => {
  const parts = segment(laoSyllables(w), (x) => GRAM.has(x))
  return parts.every((p) => GRAM.has(p))
}
for (const [w, n] of kplDf) {
  if (entries.has(w) || n < 5 || STOP.has(w) || laoSyllables(w).length < 2 || allGram(w)) continue
  const nl = inLaws(w)
  if (nl < 3) continue
  entries.set(w, { term: w, en: dict.get(w) ?? '', defs: [], kind: 'common' })
}
for (const e of entries.values()) {
  e.kpl = inKpl(e.term)
  e.src = bySrc(e.term)
  e.laws = inLaws(e.term)
  e.ex = example(e.term)
}
// 자주 나오는 말 중 '더 긴 말의 앞부분'(ລັດຖະ ← ລັດຖະບານ · ວັດທະນະ ← ວັດທະນະທຳ)은 뺌:
// 기사에서 낱말로 따로 쓰인 경우(낱말 나누기 결과)가 글자로 들어 있는 경우의 40% 이상이어야 함
let bound = 0
for (const [w, e] of entries) {
  if (e.kind !== 'common') continue
  const alone = kplDf.get(w) ?? 0
  if (alone < 0.4 * e.kpl) {
    entries.delete(w)
    bound++
  }
}
const list = [...entries.values()].filter((e) => e.kind === 'common' || e.defs.length || e.kpl > 0).sort((a, b) => b.kpl - a.kpl || b.laws - a.laws)
writeFileSync(`${OUT}/lala.json`, JSON.stringify({ made: new Date().toISOString(), laws: laws.length, kpl: kpl.length, pages: SRCS.map((src) => kpl.filter((a) => a.src === src).length), entries: list }, null, 1))
writeFileSync(
  `${OUT}/lala.tsv`,
  ['낱말\t종류\tKPL기사\t법률\t영어\t법이 정한 뜻(첫째)\t출처'].concat(list.map((e) => [e.term, e.kind, e.kpl, e.laws, e.en, e.defs[0]?.def ?? '', e.defs[0] ? `${e.defs[0].title} 제${e.defs[0].art}조` : ''].join('\t'))).join('\n'),
)
const nDef = list.filter((e) => e.defs.length).length
console.log(`법률 ${laws.length}건 · 정부 웹 글 ${kpl.length}쪽 (KPL ${kpl.filter((a) => a.src === 'kpl').length} · 국회 ${kpl.filter((a) => a.src === 'na').length} · 재무부 ${kpl.filter((a) => a.src === 'mof').length}) · 사전 ${dict.size}낱말`)
console.log(`용어 풀이 ${defs.length}개 → 철자 확인 안 된 낱말 ${dropTerm}개 뺌 · 뜻 글이 흐린 것 ${dropDef}개 뺌`)
console.log(`더 긴 말의 앞부분이라 뺀 말 ${bound}개`)
console.log(`라-라 사전: ${list.length}낱말 (법이 뜻을 정한 말 ${nDef} · 공문서에 자주 나오는 말 ${list.filter((e) => e.kind === 'common').length})`)
