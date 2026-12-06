// 라-라 사전 → 앱 (라오스어판) — 전체 다시 만들기. 매일 새 글만 더하는 것은 tools/lao/gov-daily.mjs (lala.ts 꼴 · 코스 만드는 법을 같게 둘 것)
//   node tools/lao/build-lala.mjs --pick [개수]   후보 고르기 → tools/_work/sources/gov/pick.tsv (한국어 뜻 쓰기 전)
//   node tools/lao/build-lala.mjs                 앱 데이터 만들기:
//       src/data/lo/lala.ts     라-라 사전 (낱말 → 법이 정한 뜻 · KPL 기사 수 · 예문) — 모든 라오어 단어 '?' 창
//       src/data/lo/daily-8.ts  코스 '정부 공문서 말' (단원 · 예문 · 출처)
// 재료: tools/_work/sources/gov/lala.json (tools/lao/gov-dict.mjs) + tools/lao/lala/ko.tsv (한국어 뜻 · 그림 · 예문 번역 — 앱에서 쓴 초안)
// 고르는 기준: 다른 라오스어판 코스에 없는 말 · 철자 확인됨 · KPL 기사 예문이 있음 · 법이 뜻을 정한 말 먼저, 그다음 기사에 많이 나오는 순
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const { laoNormalize: N, laoRoman, laoHangul } = await import(pathToFileURL(`${ROOT}/src/lao.ts`).href)
const LALA = JSON.parse(readFileSync(`${WORK}/sources/gov/lala.json`, 'utf8'))
const KO = `${ROOT}/tools/lao/lala/ko.tsv`

// 다른 코스에 이미 있는 말 (같은 말을 두 번 배우지 않게)
const { LEVELS } = await import(pathToFileURL(`${ROOT}/src/data/lo/index.ts`).href)
const dailyFiles = [1, 2, 3, 4, 5, 6, 7].map((i) => `${ROOT}/src/data/lo/daily-${i}.ts`)
const other = new Set()
for (const lv of [...LEVELS, ...(await Promise.all(dailyFiles.map((f) => import(pathToFileURL(f).href))))]) for (const u of lv.UNITS) for (const r of [...u.words, ...u.phrases]) other.add(N(r[0]))

/** KPL 예문을 90자 안으로 (띄어쓰기 덩어리 단위로 낱말 둘레만) — 덩어리 하나가 너무 길면 '' */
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
  return parts
    .slice(a, b + 1)
    .join(' ')
    .replace(/^[,;:]+|[,;:]+$/g, '')
    .trim()
}

const entries = LALA.entries.filter((e) => !/\s/.test(e.term))

if (process.argv.includes('--pick')) {
  const n = Number(process.argv[process.argv.indexOf('--pick') + 1]) || 220
  const cand = entries
    .filter((e) => !other.has(N(e.term)) && e.ex && e.kpl >= 2 && excerpt(e.ex.text, e.term).length >= e.term.length + 10)
    .map((e) => ({ ...e, score: (e.defs.length ? 40 : 0) + Math.min(e.kpl, 60) + Math.min(e.laws, 20) * 0.5 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
  const rows = cand.map((e) => [e.term, e.kind, e.kpl, e.laws, e.en.replace(/\t/g, ' ').slice(0, 80), (e.defs[0]?.def ?? '').slice(0, 160), excerpt(e.ex.text, e.term)].join('\t'))
  writeFileSync(`${WORK}/sources/gov/pick.tsv`, ['낱말\t종류\tKPL\t법률\t영어(사전)\t법이 정한 뜻\t예문(KPL 90자)'].concat(rows).join('\n'))
  console.log(`후보 ${cand.length}개 → tools/_work/sources/gov/pick.tsv (다른 코스와 겹치는 말 ${entries.filter((e) => other.has(N(e.term))).length}개 뺌)`)
  process.exit(0)
}

// ───────── 앱 데이터 ─────────
const byTerm = new Map(entries.map((e) => [N(e.term), e]))
// 1) 라-라 사전: 법이 뜻을 정한 말 + 기사에 3건 이상 나오는 말
const laws = []
const lawNo = new Map()
const lawRef = (d) => {
  const k = d.url || d.title
  if (!lawNo.has(k)) {
    lawNo.set(k, laws.length)
    laws.push([d.title, d.issued, d.url])
  }
  return lawNo.get(k)
}
const dict = {}
for (const e of entries) {
  if (!e.defs.length && e.kpl < 3) continue
  const v = { k: e.kpl, l: e.laws, s: e.src }
  if (e.defs.length) v.d = e.defs.slice(0, 4).map((d) => [d.def.length > 320 ? d.def.slice(0, 318) + '…' : d.def, lawRef(d), d.art])
  if (e.ex) v.x = [e.ex.text.length > 220 ? excerpt(e.ex.text, e.term) : e.ex.text, e.ex.title, e.ex.date, e.ex.url]
  dict[N(e.term)] = v
}
const esc = (s) => JSON.stringify(s)
writeFileSync(
  `${ROOT}/src/data/lo/lala.ts`,
  `// 라-라 사전 (라오어를 라오어로 풀이 — 라오스 정부 공문서 속 뜻 · 쓰임) — tools/lao/build-lala.mjs 가 만듦 (직접 고치지 말 것)
// 출처: 라오스 관보(laoofficialgazette.gov.la, 법무부) 현행 법률 ${LALA.laws}건의 '용어 풀이' 조(스캔 글자 인식 → 정부 사전 · 기사 글자로 철자 고침)
//       + 라오스 정부 누리집 글 ${LALA.kpl}쪽 — 국영 통신사 KPL(kpl.gov.la) ${LALA.pages?.[0] ?? 0} · 국회(na.gov.la) ${LALA.pages?.[1] ?? 0} · 재무부(mof.gov.la) ${LALA.pages?.[2] ?? 0} (나오는 쪽 수 · 예문). ${LALA.made.slice(0, 10)} 모음
import type { LalaEntry } from '../edition-data'

export const LALA_LAWS: [title: string, issued: string, url: string][] = ${esc(laws)}
export const LALA: Record<string, LalaEntry> = {
${Object.entries(dict)
  .map(([k, v]) => `  ${esc(k)}: ${esc(v)},`)
  .join('\n')}
}
`,
)

// 2) 코스: tools/lao/lala/ko.tsv (낱말 · 한국어 뜻 · 그림 · 주제 · 예문 · 예문 번역)
//    --merge: 나눠 쓴 초안 tools/lao/lala/part-*.tsv 를 ko.tsv 하나로 (DROP 줄은 '# DROP …' 주석으로 남김)
if (process.argv.includes('--merge')) {
  const { readdirSync } = await import('node:fs')
  const dir = `${ROOT}/tools/lao/lala`
  const out = ['낱말\t뜻\t그림\t주제\t예문\t예문번역']
  for (const f of readdirSync(dir).filter((f) => /^part-\d+\.tsv$/.test(f)).sort())
    for (const l of readFileSync(`${dir}/${f}`, 'utf8').split('\n').slice(1)) {
      if (!l.trim()) continue
      const c = l.split('\t')
      out.push(c[1]?.trim() === 'DROP' ? `# DROP ${c[0]} — ${c[2] ?? ''}` : l)
    }
  writeFileSync(KO, out.join('\n') + '\n')
  console.log(`✓ ko.tsv — ${out.length - 1}줄 (DROP ${out.filter((l) => l.startsWith('# DROP')).length})`)
}
if (!existsSync(KO)) {
  console.log(`✓ lala.ts — ${Object.keys(dict).length}낱말 (코스는 ${KO} 가 아직 없어서 건너뜀)`)
  process.exit(0)
}
const rows = readFileSync(KO, 'utf8')
  .split('\n')
  .slice(1)
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l) => {
    const [term, ko, emoji, topic, ex, exKo] = l.split('\t').map((x) => (x ?? '').trim())
    return { term: N(term), ko, emoji, topic, ex: N(ex), exKo }
  })
const TOPICS = [
  ['gov', '🏛️', '나라 · 정부 · 국회'],
  ['law', '⚖️', '법 · 재판 · 치안'],
  ['econ', '💰', '경제 · 재정 · 무역'],
  ['soc', '🏥', '사회 · 교육 · 보건'],
  ['intl', '🌏', '외교 · 국제 협력'],
  ['land', '🌾', '농업 · 환경 · 자원'],
  ['admin', '📋', '공문서 표현'],
]
const units = []
const EX = {}
const SRC = {}
for (const [key, icon, title] of TOPICS) {
  const list = rows.filter((r) => r.topic === key)
  for (let i = 0; i < list.length; i += 25) {
    const part = list.slice(i, i + 25)
    const no = Math.floor(i / 25) + 1
    // 같은 단원 안에 같은 그림이 있으면 공문서 그림 모음에서 아직 안 쓴 것으로 (check-edition: 단원 안 그림은 겹치면 안 됨)
    const used = new Set()
    // (변형 선택자 없이도 그림으로 나오는 것만 — ✒ ⚙ 🗂 같은 것은 흑백 글자로 나올 수 있어 뺌)
    const spare = [...'📋📑📌📎📁📂📝🔖📇📒📓📔📕📗📘📙🧾📐📏🔗🧩🧭🔑🏁🎯🧱🔧🧮💼🏢🏤🏦🏫🏭📆📅⏳📣📢🔔🏅🥇🌐🌍🌎🌏']
    const words = part.map((r) => {
      let em = r.emoji
      if (used.has(em)) em = spare.find((e) => !used.has(e) && !part.some((x) => x.emoji === e)) ?? em
      used.add(em)
      return [r.term, laoRoman(r.term), r.ko, em]
    })
    units.push({ key: `gv-${key}-${no}`, icon, title: list.length > 25 ? `${title} ${'①②③④⑤'[no - 1]}` : title, words, phrases: [] })
    for (const r of part) {
      EX[r.term] = { ex: r.ex, rom: laoHangul(r.ex), ko: r.exKo }
      const e = byTerm.get(r.term)
      const d = e?.defs?.[0]
      const where = e?.ex ? { kpl: 'KPL 기사', na: '국회 누리집', mof: '재무부 누리집' }[e.ex.src] ?? 'KPL 기사' : ''
      SRC[r.term] = [d ? `라오스 관보 「${d.title}」 제${d.art}조 용어 풀이` : '', e ? `라오스 정부 글 ${e.kpl}쪽 (KPL ${e.src[0]} · 국회 ${e.src[1]} · 재무부 ${e.src[2]})${e.ex ? ` — 예문: ${where} 「${e.ex.title}」 ${e.ex.date}` : ''}` : ''].filter(Boolean).join(' · ')
    }
  }
}
const unknown = rows.filter((r) => !TOPICS.some((t) => t[0] === r.topic))
if (unknown.length) throw new Error(`주제를 모르는 줄: ${unknown.map((r) => r.term).join(', ')}`)
writeFileSync(
  `${ROOT}/src/data/lo/daily-8.ts`,
  `// 라오스어판 — 정부 공문서 말 (라-라 사전): 라오스 정부가 실제로 쓰는 말 · 단어마다 출처 (아래 SRC)
// 원본: tools/lao/lala/ko.tsv (한국어 뜻 · 그림 · 예문 번역) + tools/_work/sources/gov/lala.json → node tools/lao/build-lala.mjs (이 파일을 직접 고치지 말 것)
// 말 고르기: 라오스 관보 현행 법률 '용어 풀이' 조에 뜻이 정해진 말 · 라오스 국영 통신사 KPL 기사에 자주 나오는 말 (철자는 정부 사전 · 기사 글자로 확인)
// 예문: KPL 기사 문장 일부 (90자 안) · 한국어 뜻 · 예문 번역은 앱에서 새로 씀 (초안, 원어민 · 전문가 검수 필요)
import type { EdUnit, EdExampleMap } from '../edition-types'

export const UNITS: EdUnit[] = ${esc(units)}

export const EX: EdExampleMap = ${esc(EX)}

export const SRC: Record<string, string> = ${esc(SRC)}
`,
)
console.log(`✓ lala.ts — ${Object.keys(dict).length}낱말 · 법률 ${laws.length}건\n✓ daily-8.ts — ${units.length}단원 · 단어 ${rows.length}`)
