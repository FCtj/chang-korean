// 통역사 코스(출처 기반) 단원 파일 검사 — tools/lao/situ/interp2/*.mjs
// 사용: node tools/lao/check-src-part.mjs tools/lao/situ/interp2/<파일>.mjs [--read]
// 단어 줄 [라오, 뜻, 그림, 예문 라오, 예문 뜻, 출처] — 출처는 아래 넷 중 하나이고 실제 자료에 있어야 함
//   'EPS1:p153' / 'EPS2:p358'  고용허가제 한국어 표준교재 라오스어판 1·2권 어휘 색인 (그 쪽에 라오어 또는 한국어가 같은 항목)
//   'BOK:경제성장률'            한국은행 경제금융용어 700선 찾아보기 항목 — 라오어는 라오스 정부 사전에 있어야 함
//   'PENAL:224'                라오스 형법전(2017 제정 · 2018 시행, 관보) 제224조 — 라오어 원문(스캔 → 글자 인식) 조 제목에
//                              그 말이 들어 있어야 하고(인식 오류 감안), 라오스 정부 사전에도 있어야 함. 뜻은 정부 영어본(2020) 조 제목 참고
//   'DRUG:12'                  라오스 약사법(ຢາ ແລະ ຜະລິດຕະພັນການແພດ, 2025 개정, 관보) 제12조 — 위와 같음 (영어본 없음)
//   'LAW:bank:3'               라오스 관보 현행 경제 법률(tools/lao/gazette-econ.py → laws.json) 제3조 — 조 제목이나
//                              그 조의 용어 풀이(「… ໝາຍເຖິງ」)에 그 말이 있어야 하고, 라오스 정부 사전에도 있어야 함
//   'NUT:p27'                  라오스 「영양 용어 사전」(ຄຳສັບໂພຊະນາການ, 2023, 보건부 국가영양센터 · SUN CSA Laos) 27쪽 — 그 쪽 라오어 줄(글자 인식)에
//                              그 말이 있어야 하고 라오스 정부 사전에도 있어야 함 (python3 tools/lao/nutrition-sources.py)
//   'LAW:bank:3|BOK:예금'      출처 둘 — 라오어는 법률, 한국어 용어는 한국은행 700선 (둘 다 맞아야 함)
// (1994 워싱턴주 법률 용어집 · 2011 Hesperian 낱말 풀이는 오래돼서 뺌 — 2026-11-30)
// 자료(공개 PDF 에서 뽑은 목록)는 tools/_work/sources/*.json — 저장소에는 넣지 않음 (tools/README.md 참고)
import { readFileSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const ROOT = new URL('../..', import.meta.url).pathname
const SRC = `${ROOT}tools/_work/sources`
const file = process.argv[2]
if (!file) {
  console.error('사용: node tools/lao/check-src-part.mjs <파일.mjs> [--read]')
  process.exit(2)
}
const { laoNormalize: N, laoSyllables, laoHangul } = await import(pathToFileURL(`${ROOT}src/lao.ts`).href)
for (const f of ['eps-index.json', 'bok700.json', 'penal-pairs.json', 'drug-titles.json']) if (!existsSync(`${SRC}/${f}`)) (console.error(`자료 없음: ${SRC}/${f}`), process.exit(2))
const C = `${ROOT}tools/_work/lao/dl/whl/laonlp/corpus`
const dict = new Set()
for (const line of readFileSync(`${C}/lao-eng-dictionary.csv`, 'utf8').split('\n').slice(1)) {
  const w = line.split(',')[1]
  if (w) dict.add(N(w.trim()))
}
for (const f of ['wiktionary-20210720.txt', 'Lao-Dictionary.txt']) for (const w of readFileSync(`${C}/${f}`, 'utf8').split('\n')) if (w.trim()) dict.add(N(w.trim()))
function splits(w, depth) {
  const syl = laoSyllables(w)
  const go = (i, d) => {
    if (i === syl.length) return true
    if (d === 0) return false
    for (let j = syl.length; j > i; j--) {
      const piece = syl.slice(i, j).join('')
      if (piece.length >= 2 && dict.has(piece) && !(i === 0 && j === syl.length) && go(j, d - 1)) return true
    }
    return false
  }
  return syl.length >= 2 && go(0, depth)
}
const inDict = (w) => {
  const c = N(w)
  if (dict.has(c)) return true
  const m = /^(ການ|ຄວາມ)(.+)$/.exec(c)
  return (m && dict.has(m[2])) || splits(c, 3)
}
const nos = (s) => N(String(s ?? '')).replace(/[\s​]/g, '')
const koBare = (s) => String(s ?? '').replace(/\([^)]*\)/g, '').replace(/\s/g, '')
const EPS = JSON.parse(readFileSync(`${SRC}/eps-index.json`, 'utf8'))
const BOK = JSON.parse(readFileSync(`${SRC}/bok700.json`, 'utf8'))
const PENAL = JSON.parse(readFileSync(`${SRC}/penal-pairs.json`, 'utf8'))
const DRUG = JSON.parse(readFileSync(`${SRC}/drug-titles.json`, 'utf8'))
const LAWS = existsSync(`${SRC}/laws.json`) ? JSON.parse(readFileSync(`${SRC}/laws.json`, 'utf8')) : {}
const NUT = existsSync(`${SRC}/nutrition.json`) ? JSON.parse(readFileSync(`${SRC}/nutrition.json`, 'utf8')) : {}
// 글자 인식(OCR) 오류를 감안한 비교: 헷갈리는 글자를 하나로 · 띄어쓰기 · 성조 부호 빼고, 조 제목 안에서 가장 가까운 부분과의 거리
const ocrCanon = (x) =>
  N(String(x ?? ''))
    .replace(/[\s\u200b]/g, '')
    .replace(/າໍ|ໍາ/g, 'ຳ')
    .replace(/[່້໊໋]/g, '')
    .replace(/[ຫທ]/g, 'ທ')
    .replace(/[ຄລດ]/g, 'ລ')
    .replace(/[ໃໂ]/g, 'ໂ')
    .replace(/[ບປ]/g, 'ບ')
function nearIn(term, text) {
  const a = ocrCanon(term)
  const b = ocrCanon(text)
  if (!a || !b) return false
  // 근사 부분 문자열 거리 (Sellers)
  let prev = new Array(b.length + 1).fill(0)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return Math.min(...prev) <= Math.max(1, Math.floor(a.length * 0.2))
}

/** 출처가 맞는지 → 문제 문장 또는 '' ('|' 로 둘 이상이면 모두 맞아야 함) */
function checkSource(src, term, ko) {
  const parts = String(src ?? '').split('|')
  for (const p of parts) {
    const bad = checkOne(p.trim(), term, ko)
    if (bad) return bad
  }
  return ''
}
function checkOne(src, term, ko) {
  let l
  if ((l = /^NUT:p(\d{1,3})$/.exec(src))) {
    const pg = NUT[l[1]]
    if (!pg) return `영양 용어 사전 ${l[1]}쪽이 없음 (python3 tools/lao/nutrition-sources.py)`
    // 한 줄 안에서 (낱말이 두 줄로 나뉘면 이웃한 두 줄을 이어서)
    const lines = pg.lo.flatMap((x, i) => [x, x + (pg.lo[i + 1] ?? '')])
    if (!lines.some((x) => nearIn(term, x))) return `영양 용어 사전 ${l[1]}쪽에 이 말이 없음`
    return inDict(term) ? '' : '라오어가 라오스 정부 사전에 없음'
  }
  if ((l = /^LAW:([a-z0-9-]+):(\d{1,3})$/.exec(src))) {
    const law = LAWS[l[1]]
    if (!law) return `법률 코드 ${l[1]} 가 laws.json 에 없음 (python3 tools/lao/gazette-econ.py)`
    const art = law.arts[l[2]]
    if (!art) return `${law.name} 제${l[2]}조가 없음`
    const inTitle = nearIn(term, art.title)
    const inDefs = (art.defs ?? []).some((d) => nearIn(term, d))
    if (!inTitle && !inDefs) return `${law.name} 제${l[2]}조 제목·용어 풀이에 이 말이 없음 (제목: ${art.title}${art.en ? ` / ${art.en}` : ''}${art.defs ? ` · 용어 ${art.defs.length}개` : ''})`
    return inDict(term) ? '' : '라오어가 라오스 정부 사전에 없음'
  }
  const m = /^(EPS[12]):p(\d{1,3})$|^(BOK|PENAL|DRUG):(.+)$/.exec(src ?? '')
  if (!m) return `출처 형식이 아님 → ${src}`
  if (m[1]) {
    const book = m[1].slice(3)
    const page = Number(m[2])
    const hits = EPS.filter((e) => e.book === book && e.page === page)
    if (!hits.length) return `교재 ${book}권 ${page}쪽 색인 항목이 없음`
    const ok = hits.some((e) => e.lo.split(/[,،]/).some((x) => nos(x) === nos(term)) || koBare(e.ko) === koBare(ko) || koBare(ko).includes(koBare(e.ko)))
    return ok ? '' : `교재 ${book}권 ${page}쪽 색인에 이 라오어·한국어가 없음 (그 쪽: ${hits.map((e) => `${e.ko}=${e.lo}`).join(' / ').slice(0, 120)})`
  }
  const key = m[4].trim()
  if (m[3] === 'PENAL' || m[3] === 'DRUG') {
    const art = (m[3] === 'PENAL' ? PENAL : DRUG)[key]
    const lo = art?.lo_ocr
    if (!lo) return `${m[3] === 'PENAL' ? '형법전' : '약사법'} 제${key}조 제목이 없음`
    if (!nearIn(term, lo)) return `제${key}조 라오어 제목에 이 말이 없음 (제목: ${lo}${art.en ? ` / ${art.en}` : ''})`
    return inDict(term) ? '' : '라오어가 라오스 정부 사전에 없음'
  }
  if (m[3] === 'BOK') {
    if (!BOK.some((e) => e.ko.split('/').some((x) => koBare(x) === koBare(key)) || koBare(e.ko).includes(koBare(key)))) return `한국은행 700선 찾아보기에 "${key}" 없음`
    return inDict(term) ? '' : '라오어가 라오스 정부 사전에 없음'
  }
  return '알 수 없는 출처'
}

const BANNED = new Set([...'🫠🫢🫣🫡🫥🫤🥹🫱🫲🫳🫴🫰🫵🫶🪸🪷🪹🪺🫘🫗🫙🛝🛞🛟🪬🪩🪫🩼🩻🫧🪪🟰🫨🩷🩵🩶🫏🪿🫎🪼🪽🪮🪭🫚🫛🪯🛜🪇🪈🫩🫆🪾🫜🪉🪏🫟🔞'])
const LAO = /[຀-໿]/
const HANGUL = /[가-힣]/
const part = (await import(pathToFileURL(resolve(file)).href + `?t=${Date.now()}`)).default
let errors = 0
const fail = (m) => (errors++, console.log('✗ ' + m))
const seen = new Map()
let nw = 0
let np = 0
const bySrc = {}
for (const u of part.units ?? []) {
  const where = u.key
  if (!/^v[mlew]-\d{2}$/.test(u.key ?? '')) fail(`${where}: key 는 vm-NN(의료) · vl-NN(법률) · ve-NN(경제) · vw-NN(노동·행정)`)
  if (!u.icon || !HANGUL.test(u.title ?? '')) fail(`${where}: icon · 한국어 title 필요`)
  const ws = u.words ?? []
  const ps = u.phrases ?? []
  if (ws.length < 12 || ws.length > 25) fail(`${where}: 단어 ${ws.length}개 (12~25)`)
  if (ps.length < 3 || ps.length > 12) fail(`${where}: 문장 ${ps.length}개 (3~12)`)
  const em = new Set()
  const mean = new Set()
  const row = (term, ko, e, kind) => {
    const w = `${where} ${kind} "${term}"`
    if (!LAO.test(term ?? '') || HANGUL.test(term)) fail(`${w}: 라오어 칸`)
    if (!HANGUL.test(ko ?? '')) fail(`${w}: 뜻은 한국어`)
    if (!e || [...e].some((ch) => BANNED.has(ch))) fail(`${w}: 그림 없음 또는 Emoji 14 이후 (${e})`)
    if (em.has(e)) fail(`${w}: 그림 ${e} 이 단원에 이미 있음`)
    em.add(e)
    if (mean.has(ko)) fail(`${w}: 뜻 "${ko}" 이 단원에 이미 있음`)
    mean.add(ko)
    const k = N(term)
    if (seen.has(k)) fail(`${w}: 이 파일 ${seen.get(k)} 에 이미 있음`)
    seen.set(k, where)
  }
  for (const r of ws) {
    if (!Array.isArray(r) || r.length !== 6) {
      fail(`${where} 단어 ${JSON.stringify(r)?.slice(0, 50)}: [라오, 뜻, 그림, 예문 라오, 예문 뜻, 출처] 6칸`)
      continue
    }
    const [term, ko, e, exLo, exKo, src] = r
    row(term, ko, e, '단어')
    if (/\s/.test(term)) fail(`${where} 단어 "${term}": 띄어쓰기 (라오어는 단어 사이를 띄지 않으니 붙여 쓸 것)`)
    const bad = checkSource(src, term, ko)
    if (bad) fail(`${where} 단어 "${term}" (${ko}): ${bad}`)
    else bySrc[String(src).split(':')[0].replace(/[12]$/, '')] = (bySrc[String(src).split(':')[0].replace(/[12]$/, '')] ?? 0) + 1
    if (!exLo?.includes(term)) fail(`${where} 단어 "${term}": 예문에 그 단어가 그대로 없음 → ${exLo}`)
    if ((exLo ?? '').length > 90) fail(`${where} 단어 "${term}": 예문 너무 김 (${exLo.length}자)`)
    if (!HANGUL.test(exKo ?? '') || HANGUL.test(exLo ?? '')) fail(`${where} 단어 "${term}": 예문은 라오어, 예문 뜻은 한국어`)
    nw++
  }
  for (const r of ps) {
    if (!Array.isArray(r) || r.length !== 3) {
      fail(`${where} 문장 ${JSON.stringify(r)?.slice(0, 40)}: [라오, 뜻, 그림] 3칸`)
      continue
    }
    row(r[0], r[1], r[2], '문장')
    np++
  }
}
if (errors) {
  console.log(`\n${errors}개 문제`)
  process.exit(1)
}
console.log(`✓ ${file}: ${part.units.length}단원 · 단어 ${nw} · 문장 ${np} · 출처 ${JSON.stringify(bySrc)}`)
if (process.argv.includes('--read')) for (const u of part.units) console.log(`${u.key} ${u.title}: ${u.words.map((r) => `${r[0]}(${laoHangul(r[0])})`).join(' ')}`)
