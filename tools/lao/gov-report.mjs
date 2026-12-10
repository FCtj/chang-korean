// 라오스어판 정부 글 자동 업데이트 — 보고서 (tools/lao/gov-daily.sh 가 부름)
//
// node tools/lao/gov-report.mjs record <ok|retry|none|fail> [메모]
//   이번 실행을 tools/lao/lala/daily-log.json 에 한 줄 더함 (최근 120일만 남김)
//   재료: tools/_work/sources/gov/daily-run.json (gov-daily.mjs pick) · daily-applied.json (gov-daily.mjs apply)
//   시작 시각은 GOV_AT='YYYY-MM-DD HH:MM' (없으면 지금, 한국 시각)
// node tools/lao/gov-report.mjs html <out.html> [--standalone]
//   대시보드 한 쪽 (데이터를 쪽 안에 넣음, 모양은 tools/lao/gov-report.html)
//   --standalone: 보통 웹 쪽으로 (doctype · 검색 제외) — scripts/make-needslab.mjs 가 needslab.co.kr/lo-updates/ 로 만듦
//   (빼면 Claude 아티팩트용 — 머리 없이 내용만)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const GOV = `${WORK}/sources/gov`
const LOG = `${ROOT}/tools/lao/lala/daily-log.json`
const KO = `${ROOT}/tools/lao/lala/ko.tsv`
const { laoHangul, laoNormalize: N } = await import(pathToFileURL(`${ROOT}/src/lao.ts`).href)
const kst = (t = Date.now()) => new Date(t + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' ')
const readJson = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d)
const readLog = () => readJson(LOG, [])
/** 실행 시작 '날짜 시' → 그 실행의 커밋 (커밋 시각의 '날짜 시'가 같음) */
function commitsByHour() {
  const m = new Map()
  try {
    const txt = execFileSync('git', ['log', '-300', '--format=%H|%ad', '--date=format:%Y-%m-%d %H', '--grep=정부 글'], { encoding: 'utf8', maxBuffer: 1 << 24 })
    for (const l of txt.split('\n').filter(Boolean)) {
      const [h, hour] = l.split('|')
      if (!m.has(hour)) m.set(hour, h.slice(0, 8))
    }
  } catch {}
  return m
}
/** 한 줄에 실행 하나 (매번 끝에 한 줄만 diff 에 보이게) */
const writeLog = (log) => writeFileSync(LOG, `[\n${log.map((e) => JSON.stringify(e)).join(',\n')}\n]\n`)

const mode = process.argv[2]

if (mode === 'record') {
  const status = process.argv[3]
  if (!['ok', 'retry', 'none', 'fail'].includes(status)) throw new Error('상태: ok | retry | none | fail')
  const note = process.argv[4] ?? ''
  const e = { at: process.env.GOV_AT || kst(), status }
  if (note) e.note = note
  if (status === 'ok' || status === 'retry') {
    const run = readJson(`${GOV}/daily-run.json`, null)
    const ap = readJson(`${GOV}/daily-applied.json`, null)
    if (run) Object.assign(e, { add: run.add, touched: run.touched, newEx: run.newEx, cands: run.cands, top: run.top, pages: run.pages.slice(0, 60) })
    if (ap) Object.assign(e, { added: ap.added, dropped: ap.dropped, skipped: ap.skipped, total: ap.total })
  }
  const cut = kst(Date.now() - 120 * 86400_000)
  const log = readLog().filter((x) => x.at >= cut && x.at !== e.at)
  // 지난 실행들의 커밋 (기록은 커밋 전에 써서 자기 커밋은 모름 — 다음 실행 때 채움)
  const ch = commitsByHour()
  for (const x of log) if (!x.commit && ch.has(x.at.slice(0, 13))) x.commit = ch.get(x.at.slice(0, 13))
  log.push(e)
  log.sort((a, b) => a.at.localeCompare(b.at))
  writeLog(log)
  console.log(`✓ 보고서 기록: ${e.at} ${status}${note ? ` — ${note}` : ''}`)
  process.exit(0)
}

if (mode !== 'html') {
  console.error('사용: node tools/lao/gov-report.mjs record <ok|retry|none|fail> [메모] | html <out.html>')
  process.exit(1)
}

// ───────── html ─────────
const out = process.argv[3] || `${GOV}/report.html`
const standalone = process.argv.includes('--standalone')
const log = readLog()
const ch = commitsByHour() // 배포 워크플로처럼 얕게 받은 저장소면 비어 있음 (기록에 적힌 커밋만 보임)
for (const e of log) if (!e.commit && ch.has(e.at.slice(0, 13))) e.commit = ch.get(e.at.slice(0, 13))
// 코스 (단원 · 단어 수) · 자동으로 넣은 낱말 전체
const d8 = await import(pathToFileURL(`${ROOT}/src/data/lo/daily-8.ts`).href)
const unitOf = new Map(d8.UNITS.flatMap((u) => u.words.map((w) => [N(w[0]), u.title])))
const auto = []
for (const l of readFileSync(KO, 'utf8').split('\n').slice(1)) {
  if (!l.trim() || l.startsWith('#')) continue
  const [term, ko, emoji, topic, ex, exKo, mark] = l.split('\t').map((x) => (x ?? '').trim())
  const m = /^자동 (\d{4}-\d\d-\d\d)/.exec(mark ?? '')
  if (m) auto.push({ term, hangul: laoHangul(term), ko, emoji, topic, unit: unitOf.get(N(term)) ?? '', ex, exKo, date: m[1] })
}
const course = { units: d8.UNITS.length, words: d8.UNITS.reduce((n, u) => n + u.words.length, 0) }
const data = { made: kst(), course, log, auto }
const json = JSON.stringify(data).replace(/</g, '\\u003c')
const tpl = readFileSync(new URL('./gov-report.html', import.meta.url), 'utf8')
let page = tpl.replace('/*__DATA__*/null', () => json)
if (standalone) {
  const at = page.indexOf('<div class="wrap">') // 앞은 제목 · 글꼴 · 꾸밈 → <head>
  page = `<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="robots" content="noindex,nofollow">\n${page.slice(0, at)}</head>\n<body>\n${page.slice(at)}</body>\n</html>\n`
}
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, page)
console.log(`✓ 대시보드 → ${out} (실행 ${log.length}번 · 자동 낱말 ${auto.length}개)`)
