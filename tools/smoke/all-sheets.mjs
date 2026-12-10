// 전수 캡처(all-screens.mjs) 결과에서 골라 격자 그림으로 묶기 — 화면 종류별로 한눈에 보려고
//   node tools/smoke/all-sheets.mjs <이름표> <이름 정규식> [--flagged] [--cols=4] [--rows=2] [--out=이름] [--tag=정규식] [--first] [--max=장수]
//   예: node tools/smoke/all-sheets.mjs full 'help' --out=help      → tools/_work/all/full/pick-help-01.png …
//   --flagged: 자동 검사(가로 · 밖 · 잘림 · 넘침 · 겹침 · 가림 · 글자 · 그림 · 오류)에 걸린 화면만 · --first: 긴 화면의 첫 장만
import { readFileSync, existsSync, writeFileSync, readdirSync, openSync, readSync, closeSync, statSync } from 'fs'
import { createRequire } from 'module'
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const [label, pattern = '.'] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split('=').slice(1).join('=')
const DIR = `${process.env.CK_WORK || `${process.cwd()}/tools/_work`}/all/${label}`
// 검사 기록이 아직 없으면(캡처가 도는 중) 폴더의 그림만으로
const pngSize = (f) => { const fd = openSync(f, 'r'); const b2 = Buffer.alloc(24); readSync(fd, b2, 0, 24, 0); closeSync(fd); return `${b2.readUInt32BE(16)}×${b2.readUInt32BE(20)}` }
const scan = () => readdirSync(DIR).filter((d) => statSync(`${DIR}/${d}`).isDirectory()).flatMap((tag) => readdirSync(`${DIR}/${tag}`).filter((f) => f.endsWith('.png')).sort().map((f) => ({ n: f.slice(0, 3), tag, name: f.slice(4, -4), files: [`${DIR}/${tag}/${f}`], size: pngSize(`${DIR}/${tag}/${f}`) })))
const recs = existsSync(`${DIR}/report.jsonl`) ? readFileSync(`${DIR}/report.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : existsSync(`${DIR}/report.json`) ? JSON.parse(readFileSync(`${DIR}/report.json`, 'utf8')) : scan()
const re = new RegExp(pattern)
const tagRe = new RegExp(opt('tag', '.'))
const flagged = process.argv.includes('--flagged')
const isBad = (r) => !!(r.hscroll || r.off?.length || r.cut?.length || r.spill?.length || r.overlap?.length || r.covered?.length || r.bad?.length || r.img?.length || r.errors?.length || r.hangul?.length)
const cols = +opt('cols', 4), rows = +opt('rows', 2), out = opt('out', 'pick'), max = +opt('max', 999)
const items = []
for (const r of recs) {
  if (!re.test(r.name) || !tagRe.test(r.tag) || (flagged && !isBad(r))) continue
  for (const f of process.argv.includes('--first') ? r.files.slice(0, 1) : r.files) items.push([f, `${r.n} ${r.tag} ${r.name}${f.includes('~') ? ' ' + f.match(/~\d+/)[0] : ''}`, isBad(r), r.size])
}
const b = await chromium.launch()
const p = await (await b.newContext()).newPage()
const bySize = new Map()
for (const it of items.slice(0, max * cols * rows)) bySize.set(it[3], [...(bySize.get(it[3]) ?? []), it])
let n = 0
for (const [size, list] of bySize) {
  const [w, h] = size.split('×').map(Number)
  for (let i = 0; i < list.length; i += cols * rows) {
    const part = list.slice(i, i + cols * rows)
    const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:6px;font:13px sans-serif">${part.map(([f, cap, bad]) => `<div style="width:${w}px"><div style="background:${bad ? '#b00' : '#222'};color:#fff;padding:2px 6px;height:18px;overflow:hidden;white-space:nowrap">${cap}</div><img src="file://${f}" width="${w}" height="${h}"></div>`).join('')}</body>`
    writeFileSync(`${DIR}/_sheet.html`, html)
    await p.setViewportSize({ width: (w + 6) * cols, height: (h + 28) * Math.ceil(part.length / cols) })
    await p.goto(`file://${DIR}/_sheet.html`)
    await p.waitForTimeout(150)
    const f = `${DIR}/pick-${out}-${String(++n).padStart(2, '0')}.png`
    await p.screenshot({ path: f })
    console.log(f, `(${part.map((x) => x[1].split(' ')[0]).join(' ')})`)
  }
}
await b.close()
console.log(`${items.length}장 → 묶음 ${n}장`)
