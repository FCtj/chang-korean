// 예문 실제 문장 업데이트 — 보고서 (tools/exreal/daily.sh 가 부름)
//
// node tools/exreal/report.mjs record <ok|retry|fail> [메모]
//   이번 실행을 tools/exreal/daily-log.json 에 한 줄 더함 (최근 120일만) — 재료: tools/_work/exreal/applied-<앱>.json
// node tools/exreal/report.mjs summary      커밋 제목용 한 줄 (일본어 +n · 영어 +n · 한국어판 +n)
// node tools/exreal/report.mjs html <out.html> [--standalone]
//   대시보드 한 쪽 (모양 tools/exreal/report.html) — scripts/make-needslab.mjs 가 needslab.co.kr/ex-updates/ 로 만듦
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const OUT = `${WORK}/exreal`
const LOG = `${ROOT}/tools/exreal/daily-log.json`
const APPS = ['ja', 'en', 'ko']
const NAME = { ja: '일본어', en: '영어', ko: '한국어판' }
const kst = (t = Date.now()) => new Date(t + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' ')
const readJson = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d)
const writeLog = (log) => writeFileSync(LOG, `[\n${log.map((e) => JSON.stringify(e)).join(',\n')}\n]\n`)
const applied = (a) => readJson(`${OUT}/applied-${a}.json`, null)
const skipped = (a) => Object.keys(readJson(`${ROOT}/tools/exreal/state-${a}.json`, { skip: {} }).skip).length

const mode = process.argv[2]

if (mode === 'record') {
  const status = process.argv[3]
  if (!['ok', 'retry', 'fail'].includes(status)) throw new Error('상태: ok | retry | fail')
  const note = (process.argv[4] ?? '').trim()
  const e = { at: process.env.EX_AT || kst(), status }
  if (note) e.note = note
  if (status !== 'fail') {
    e.apps = {}
    for (const a of APPS) {
      const ap = applied(a)
      if (!ap) continue
      // 문장 · 번역은 보고서에 그대로 (한국어판은 베트남어 · 라오어만 — 다섯 말 다 넣으면 기록이 너무 커짐)
      const added = ap.added.map((x) => (a === 'ko' ? { term: x.term, old: x.old, ex: x.ex, rom: x.rom, vi: x.vi, lo: x.lo, src: x.src } : { term: x.term, old: x.old, ex: x.ex, rom: x.rom || undefined, ko: x.ko, human: x.koHuman || undefined, src: x.src }))
      e.apps[a] = { added, dropped: ap.dropped, bad: ap.bad, real: ap.total, left: ap.left, skip: skipped(a) }
    }
  }
  const cut = kst(Date.now() - 120 * 86400_000)
  const log = readJson(LOG, []).filter((x) => x.at >= cut && x.at !== e.at)
  log.push(e)
  log.sort((x, y) => x.at.localeCompare(y.at))
  writeLog(log)
  console.log(`✓ 보고서 기록: ${e.at} ${status}${note ? ` — ${note}` : ''}`)
  process.exit(0)
}

if (mode === 'summary') {
  console.log(APPS.map((a) => `${NAME[a]} +${applied(a)?.added.length ?? 0}`).join(' · '))
  process.exit(0)
}

if (mode !== 'html') {
  console.error('사용: node tools/exreal/report.mjs record <ok|retry|fail> [메모] | summary | html <out.html> [--standalone]')
  process.exit(1)
}

const out = process.argv[3] || `${OUT}/report.html`
const standalone = process.argv.includes('--standalone')
const log = readJson(LOG, [])
const data = { made: kst(), log }
const json = JSON.stringify(data).replace(/</g, '\\u003c')
const tpl = readFileSync(new URL('./report.html', import.meta.url), 'utf8')
let page = tpl.replace('/*__DATA__*/null', () => json)
if (standalone) {
  const at = page.indexOf('<div class="wrap">')
  page = `<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="robots" content="noindex,nofollow">\n${page.slice(0, at)}</head>\n<body>\n${page.slice(at)}</body>\n</html>\n`
}
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, page)
console.log(`✓ 대시보드 → ${out} (실행 ${log.length}번)`)
