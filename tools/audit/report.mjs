// 검수 기록 대시보드: node tools/audit/report.mjs html <out.html> [--standalone]
//   tools/audit/log-<판>.json (core.mjs apply 가 씀) → 한 쪽 (모양 tools/audit/report.html) — scripts/make-needslab.mjs 가 needslab.co.kr/fix-updates/ 로 만듦
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
const ROOT = process.cwd()
// [기록 파일 이름, 화면 이름, 검수한 카드 수]
const APPS = [['lo', '라오스어판', 5136], ['ko-lo', '한국어판 · 라오어 뜻', 5453], ['ko-thvi', '한국어판 · 태국 · 베트남어 뜻', 5453], ['ko-mnar', '한국어판 · 몽골 · 아랍어 뜻', 5453], ['ja', '일본어판', 5245]]
const out = process.argv[3] || `${ROOT}/tools/_work/audit/report.html`
const kst = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' ')
const apps = APPS.map(([k, name, cards]) => ({ key: k, name, cards, log: existsSync(`${ROOT}/tools/audit/log-${k}.json`) ? JSON.parse(readFileSync(`${ROOT}/tools/audit/log-${k}.json`, 'utf8')).map(({ id, at, ...r }) => r) : [] }))
const json = JSON.stringify({ made: kst, apps }).replace(/</g, '\\u003c')
let page = readFileSync(new URL('./report.html', import.meta.url), 'utf8').replace('/*__DATA__*/null', () => json)
if (process.argv.includes('--standalone')) {
  const at = page.indexOf('<div class="wrap">')
  page = `<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="robots" content="noindex,nofollow">\n${page.slice(0, at)}</head>\n<body>\n${page.slice(at)}</body>\n</html>\n`
}
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, page)
console.log(`✓ 검수 기록 → ${out} (${apps.map((a) => `${a.key} ${a.log.length}`).join(' · ')})`)
