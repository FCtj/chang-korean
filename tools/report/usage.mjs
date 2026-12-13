// 사용자 현황 리포트 — Supabase usage_report 함수(숫자만)를 불러 메일 글을 만듦
// 쓰기: node tools/report/usage.mjs [--from 2026-12-07 --to 2026-12-13 | --days 7] [--json] [--out 폴더]
//   기본은 오늘 하루(한국 시간). --out 을 주면 subject.txt · body.html · body.txt · data.json 을 씀
// 비밀 단어: ~/.config/chang-report/key (저장소에 넣지 않음, 서버에는 해시만 — supabase/migrations/20261213000000_usage_report.sql)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
const cfg = readFileSync(join(ROOT, 'src/config.ts'), 'utf8')
const URL_ = cfg.match(/SUPABASE_URL = '([^']+)'/)[1]
const PUB = cfg.match(/SUPABASE_PUBLISHABLE_KEY = '([^']+)'/)[1]
const KEY = readFileSync(join(homedir(), '.config/chang-report/key'), 'utf8').trim()

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null }
const seoulToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)

const to = arg('--to') || seoulToday()
const days = Number(arg('--days') || 1)
const from = arg('--from') || addDays(to, -(days - 1))
const single = from === to

async function report(f, t) {
  const r = await fetch(`${URL_}/rest/v1/rpc/usage_report`, {
    method: 'POST',
    headers: { apikey: PUB, Authorization: `Bearer ${PUB}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_key: KEY, p_from: f, p_to: t }),
  })
  if (!r.ok) throw new Error(`usage_report ${r.status}: ${(await r.text()).slice(0, 300)}`)
  return r.json()
}

const main = await report(from, to)
// 하루 리포트에도 최근 7일 흐름을 같이 보여 줌
const trend = single ? await report(addDays(to, -6), to) : main

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ main, trend }, null, 2))
  process.exit(0)
}

// ── 글 만들기 ──
const region = new Intl.DisplayNames(['ko'], { type: 'region' })
const cname = (c) => (c && c !== '?' && /^[A-Z]{2}$/.test(c) ? region.of(c) : '모름')
const APP = { ko: '한국어판', ja: '일본어판', en: '영어판', lo: '라오어판' }
const PROV = { kakao: '카카오', google: '구글', facebook: '페이스북', apple: '애플', email: '이메일', unknown: '모름' }
const n = (x) => Number(x || 0).toLocaleString('ko-KR')
const hm = (s) => { s = Number(s || 0); const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h}시간 ${m}분` : `${m}분` }
const md = (d) => { const [, m, dd] = d.split('-'); const w = '일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()]; return `${+m}/${+dd}(${w})` }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const top = (obj, k = 5, name = (x) => x) => Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).slice(0, k).map(([c, v]) => `${name(c)} ${n(v)}`).join(' · ') || '없음'

const m = main
const period = single ? `${md(from)}` : `${md(from)} ~ ${md(to)}`
const studied = Number(m.active_users) + Number(m.anon_devices)
const subject = `[Chang] ${period} 사용자 현황 — 공부 ${n(studied)} · 새 가입 ${n(m.signups)}`

const cards = [
  ['공부한 사람', n(studied), `로그인 ${n(m.active_users)} · 로그인 안 함 ${n(m.anon_devices)}`],
  ['새 가입', n(m.signups), `전체 회원 ${n(m.members)}명`],
  ['처음 온 기기', n(m.new_devices), '앱을 처음 연 기기'],
  ['공부 시간', hm(m.study_seconds), '모든 판 합'],
]
const apps = ['ko', 'lo', 'ja', 'en'].map((a) => [APP[a], m.by_app?.[a] || {}])

const th = 'style="text-align:left;padding:6px 8px;border-bottom:1px solid #ddd;font-weight:600;color:#555"'
const td = 'style="padding:6px 8px;border-bottom:1px solid #eee"'
const tdr = 'style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right"'
const h2 = 'style="font-size:15px;margin:22px 0 8px"'

const html = `<div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:620px;color:#222;font-size:14px;line-height:1.5">
<h1 style="font-size:19px;margin:0 0 4px">Chang 사용자 현황 · ${esc(period)}</h1>
<div style="color:#777;font-size:12px">한국 시간 기준 · 숫자만 (개인정보 없음)</div>
<table style="border-collapse:separate;border-spacing:8px;margin:12px -8px 0;width:calc(100% + 16px)"><tr>
${cards.map(([t, v, s]) => `<td style="background:#f4f6f8;border-radius:10px;padding:10px 12px;vertical-align:top;width:25%"><div style="font-size:12px;color:#666">${esc(t)}</div><div style="font-size:22px;font-weight:700;margin:2px 0">${esc(v)}</div><div style="font-size:11px;color:#888">${esc(s)}</div></td>`).join('')}
</tr></table>

<h2 ${h2}>판별</h2>
<table style="border-collapse:collapse;width:100%"><tr><th ${th}>판</th><th ${th}>로그인 공부</th><th ${th}>로그인 안 함</th><th ${th}>처음 온 기기</th><th ${th}>공부 시간</th></tr>
${apps.map(([name, a]) => `<tr><td ${td}>${name}</td><td ${tdr}>${n(a.active_users)}</td><td ${tdr}>${n(a.anon_devices)}</td><td ${tdr}>${n(a.new_devices)}</td><td ${tdr}>${hm(a.seconds)}</td></tr>`).join('')}
</table>

<h2 ${h2}>${single ? '최근 7일' : '날짜별'}</h2>
<table style="border-collapse:collapse;width:100%"><tr><th ${th}>날짜</th><th ${th}>공부한 사람</th><th ${th}>새 가입</th><th ${th}>처음 온 기기</th><th ${th}>공부 시간</th></tr>
${trend.series.map((d) => `<tr${d.day === to && single ? ' style="background:#fffbe6"' : ''}><td ${td}>${md(d.day)}</td><td ${tdr}>${n(Number(d.active_users) + Number(d.anon_devices))}</td><td ${tdr}>${n(d.signups)}</td><td ${tdr}>${n(d.new_devices)}</td><td ${tdr}>${hm(d.seconds)}</td></tr>`).join('')}
</table>

<h2 ${h2}>그 밖에</h2>
<ul style="padding-left:18px;margin:0">
<li>새 가입 나라: ${esc(top(m.signups_by_country, 5, cname))}</li>
<li>새 가입 방법: ${esc(top(m.signups_by_provider, 5, (p) => PROV[p] || p))}</li>
<li>공부한 기기 나라: ${esc(top(m.device_countries, 6, cname))}</li>
<li>로그인: 성공 ${n(m.logins?.success)} · 실패 ${n(m.logins?.error)} · 중간에 그만 ${n(m.logins?.abandoned)}</li>
<li>틀린 곳 알리기: 새로 ${n(m.feedback_new)}건 · 아직 처리 안 함 ${n(m.feedback_open)}건</li>
</ul>
<p style="color:#999;font-size:11px;margin-top:22px">'공부한 사람' = 로그인한 계정 + 로그인하지 않고 공부한 기기. 같은 사람이 폰 두 대를 쓰면 두 번 셀 수 있어요.<br>${m.excluded_devices != null ? `운영자 테스트 기기 ${n(m.excluded_devices)}대 · 테스트 · 관리자 계정 ${n(m.excluded_users)}개는 빼고 셌어요. 자동 점검(캡처) 브라우저는 처음부터 기록되지 않아요.<br>` : ''}매일 밤 11시 이 맥에서 자동으로 보냄 (tools/report/daily.sh).</p>
</div>`

const text = [
  `Chang 사용자 현황 · ${period} (한국 시간)`,
  '',
  ...cards.map(([t, v, s]) => `${t}: ${v} (${s})`),
  '',
  '판별 — 로그인 공부 / 로그인 안 함 / 처음 온 기기 / 공부 시간',
  ...apps.map(([name, a]) => `  ${name}: ${n(a.active_users)} / ${n(a.anon_devices)} / ${n(a.new_devices)} / ${hm(a.seconds)}`),
  '',
  (single ? '최근 7일' : '날짜별') + ' — 공부한 사람 / 새 가입 / 처음 온 기기 / 공부 시간',
  ...trend.series.map((d) => `  ${md(d.day)}: ${n(Number(d.active_users) + Number(d.anon_devices))} / ${n(d.signups)} / ${n(d.new_devices)} / ${hm(d.seconds)}`),
  '',
  `새 가입 나라: ${top(m.signups_by_country, 5, cname)}`,
  `새 가입 방법: ${top(m.signups_by_provider, 5, (p) => PROV[p] || p)}`,
  `공부한 기기 나라: ${top(m.device_countries, 6, cname)}`,
  `로그인: 성공 ${n(m.logins?.success)} · 실패 ${n(m.logins?.error)} · 중간에 그만 ${n(m.logins?.abandoned)}`,
  `틀린 곳 알리기: 새로 ${n(m.feedback_new)}건 · 아직 처리 안 함 ${n(m.feedback_open)}건`,
  ...(m.excluded_devices != null ? ['', `(운영자 테스트 기기 ${n(m.excluded_devices)}대 · 테스트 · 관리자 계정 ${n(m.excluded_users)}개는 빼고 셈)`] : []),
].join('\n')

const out = arg('--out')
if (out) {
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'subject.txt'), subject)
  writeFileSync(join(out, 'body.html'), html)
  writeFileSync(join(out, 'body.txt'), text)
  writeFileSync(join(out, 'data.json'), JSON.stringify({ main, trend }, null, 2))
  console.log(subject)
} else {
  console.log(subject + '\n\n' + text)
}
