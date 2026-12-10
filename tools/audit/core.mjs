// 검수 공통 — 판마다 어댑터(tools/audit/app-<판>.mjs)가 카드 읽기 · 규칙 · 파일 고치기를 맡음
//   node tools/audit/core.mjs <판> export [크기] 검수 일감(in-*.json, 카드마다 번호 n) + index.json(n → id)
//   node tools/audit/core.mjs <판> collect      검수 답(out-*.jsonl) 모으기 → findings.json · notes.json
//   node tools/audit/core.mjs <판> vprep [크기] 눈 가린 확인 일감(v-in-*.json, 어느 쪽이 지금 것인지 숨김) + 열쇠 v-key.json
//   node tools/audit/core.mjs <판> vcollect     확인 답(v-out-*.jsonl) 모으기 → accepted.json
//   node tools/audit/core.mjs <판> apply        accepted.json 을 데이터 파일에 반영 (어댑터) → 기록 tools/audit/log-<판>.json
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const [app, mode, arg] = process.argv.slice(2)
if (!app || !mode) { console.error('사용: node tools/audit/core.mjs <판> collect|vprep|vcollect|apply'); process.exit(1) }
const DIR = `${WORK}/audit/${app}`
const A = await import(pathToFileURL(`${ROOT}/tools/audit/app-${app}.mjs`).href)
const readJson = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d)
const jsonLines = (p) => readFileSync(p, 'utf8').split('\n').map((l) => l.trim().replace(/^```.*$/, '')).filter((l) => l.startsWith('{')).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
const files = (re) => readdirSync(DIR).filter((f) => re.test(f)).sort()
const kst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' ')

if (mode === 'export') {
  const size = Number(arg || 40)
  const items = await A.loadItems()
  mkdirSync(DIR, { recursive: true })
  for (const f of files(/^(in|out)-\d+\.jsonl?$/)) (await import('node:fs')).rmSync(`${DIR}/${f}`)
  const chunks = [[]]
  let last = ''
  const index = {}
  items.forEach((it, i) => {
    const k = A.chunkKey(it)
    if (k !== last && chunks[chunks.length - 1].length >= size) chunks.push([])
    chunks[chunks.length - 1].push({ n: i + 1, ...A.view(it) })
    index[i + 1] = it.id
    last = k
  })
  chunks.forEach((c, i) => writeFileSync(`${DIR}/in-${String(i + 1).padStart(3, '0')}.json`, `[${c.map((x) => JSON.stringify(x)).join(',\n')}]`))
  writeFileSync(`${DIR}/index.json`, JSON.stringify(index))
  console.log(`${app}: 카드 ${items.length} → ${chunks.length}묶음 (${DIR})`)
  process.exit(0)
}

if (mode === 'collect') {
  const items = new Map((await A.loadItems()).map((x) => [x.id, x]))
  const index = readJson(`${DIR}/index.json`, {})
  const out = [], notes = [], bad = []
  const seen = new Set(), checked = new Set()
  for (const f of files(/^out-\d+\.jsonl$/)) {
    for (const r of jsonLines(`${DIR}/${f}`)) {
      if (r.none || r.ok) { if (r.n) checked.add(r.n); continue }
      if (r.n) { checked.add(r.n); r.id = index[r.n] }
      const it = items.get(r.id)
      if (!it) { bad.push({ ...r, err: '없는 id' }); continue }
      if (r.field === 'note') { notes.push({ id: r.id, why: r.why, card: A.brief(it) }); continue }
      const key = `${r.id}|${r.field}`
      if (seen.has(key)) continue
      const err = typeof r.new !== 'string' || !r.new.trim() ? '빈 값' : A.checkField(it, r.field, r.new.trim())
      if (err) { bad.push({ ...r, err }); continue }
      if (it[r.field] === r.new.trim()) continue
      seen.add(key)
      out.push({ id: r.id, field: r.field, old: it[r.field], new: r.new.trim(), why: r.why ?? '', sev: r.sev ?? 2 })
    }
  }
  writeFileSync(`${DIR}/findings.json`, JSON.stringify(out, null, 1))
  writeFileSync(`${DIR}/notes.json`, JSON.stringify(notes, null, 1))
  writeFileSync(`${DIR}/bad.json`, JSON.stringify(bad, null, 1))
  const by = {}
  for (const r of out) by[r.field] = (by[r.field] ?? 0) + 1
  console.log(`${app}: 고칠 후보 ${out.length} (${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(' · ')}) · 메모 ${notes.length} · 규칙에 걸려 버림 ${bad.length} · 답 ${files(/^out-\d+\.jsonl$/).length}묶음 · 판정 받은 카드 ${checked.size}/${Object.keys(index).length}`)
  process.exit(0)
}

// 한 카드에서 같이 움직이는 칸끼리 묶음 (예문 + 예문 번역) → 확인 단위
function grouped(items, findings) {
  const m = new Map()
  for (const r of findings) {
    const it = items.get(r.id)
    if (!it) continue
    const g = A.groupOf(it, r.field)
    const k = `${r.id}|${g}`
    if (!m.has(k)) m.set(k, { id: r.id, group: g, changes: {}, why: [], sev: 0 })
    const u = m.get(k)
    u.changes[r.field] = r.new
    if (r.why) u.why.push(r.why)
    u.sev = Math.max(u.sev, r.sev ?? 2)
  }
  // 묶음 단위 규칙(어댑터)에 걸리면 버림
  return [...m.values()].filter((u) => !A.checkGroup?.(items.get(u.id), u.group, u.changes))
}

if (mode === 'vprep') {
  const size = Number(arg || 50)
  const items = new Map((await A.loadItems()).map((x) => [x.id, x]))
  const units = grouped(items, readJson(`${DIR}/findings.json`, []))
  const key = {}
  let seed = 12345
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  const rows = units.map((u, i) => {
    const it = items.get(u.id)
    const cur = {}, neu = {}
    for (const f of A.groupFields(it, u.group)) { cur[f] = it[f]; neu[f] = u.changes[f] ?? it[f] }
    const flip = rnd() < 0.5
    key[i + 1] = { id: u.id, group: u.group, proposed: flip ? 'A' : 'B', changes: u.changes, why: u.why.join(' / '), sev: u.sev }
    return { n: i + 1, ...A.context(it, u.group), A: flip ? neu : cur, B: flip ? cur : neu }
  })
  for (const f of files(/^v-in-\d+\.json$/)) writeFileSync(`${DIR}/${f}`, '') // 예전 일감 비움
  let n = 0
  for (let i = 0; i < rows.length; i += size) writeFileSync(`${DIR}/v-in-${String(++n).padStart(3, '0')}.json`, `[${rows.slice(i, i + size).map((r) => JSON.stringify(r)).join(',\n')}]`)
  for (const f of files(/^v-in-\d+\.json$/)) if (!readFileSync(`${DIR}/${f}`, 'utf8')) (await import('node:fs')).rmSync(`${DIR}/${f}`)
  writeFileSync(`${DIR}/v-key.json`, JSON.stringify(key))
  console.log(`${app}: 확인 단위 ${rows.length} → ${n}묶음`)
  process.exit(0)
}

if (mode === 'vcollect') {
  const key = readJson(`${DIR}/v-key.json`, {})
  const acc = [], rej = []
  const seen = new Set()
  for (const f of files(/^v-out-\d+\.jsonl$/)) {
    for (const r of jsonLines(`${DIR}/${f}`)) {
      const k = key[r.n]
      if (!k || seen.has(r.n)) continue
      seen.add(r.n)
      const row = { ...k, pick: r.pick, vwhy: r.why ?? '' }
      if (r.pick === k.proposed) acc.push(row)
      else rej.push(row)
    }
  }
  const missing = Object.keys(key).filter((n) => !seen.has(Number(n))).length
  writeFileSync(`${DIR}/accepted.json`, JSON.stringify(acc, null, 1))
  writeFileSync(`${DIR}/rejected.json`, JSON.stringify(rej, null, 1))
  const same = rej.filter((r) => r.pick === 'same').length
  console.log(`${app}: 확인 통과 ${acc.length} · 탈락 ${rej.length} (비슷함 ${same} · 지금 것이 나음 ${rej.length - same}) · 답 없음 ${missing}`)
  process.exit(0)
}

if (mode === 'apply') {
  const acc = readJson(arg || `${DIR}/accepted.json`, []) // 다른 파일을 주면 그것을 (손으로 고른 수정 묶음)
  const before = new Map((await A.loadItems()).map((x) => [x.id, x]))
  const res = await A.apply(acc, before) // → { done: [...행], failed: [{...행, err}] }
  const LOG = `${ROOT}/tools/audit/log-${app}.json`
  const log = readJson(LOG, [])
  const at = kst()
  for (const r of res.done) {
    const it = before.get(r.id)
    const old = {}
    for (const f of Object.keys(r.changes)) old[f] = it[f]
    log.push({ at, id: r.id, card: A.brief(it), group: r.group, old, new: r.changes, why: r.why, sev: r.sev })
  }
  writeFileSync(LOG, `[\n${log.map((e) => JSON.stringify(e)).join(',\n')}\n]\n`)
  writeFileSync(`${DIR}/apply-failed.json`, JSON.stringify(res.failed, null, 1))
  console.log(`${app}: 반영 ${res.done.length} · 못 넣음 ${res.failed.length}${res.failed.length ? ` (${DIR}/apply-failed.json)` : ''}`)
  process.exit(0)
}
console.error(`모르는 방식: ${mode}`)
process.exit(1)
