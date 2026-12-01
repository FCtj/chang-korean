// 이모티콘 그림 확인판: node tools/emoji/sheet.mjs <A~F|all> [출력.png] — 원래 이모티콘 · 내 그림 64px · 20px (글자 속)
import { createRequire } from 'module'
import { readFileSync, existsSync } from 'fs'
const group = process.argv[2] || 'all'
const out = process.argv[3] || `tools/_work/shots/emoji-${group}.png`
const list = JSON.parse(readFileSync('tools/emoji/list.json', 'utf8')).filter((r) => group === 'all' || r.group === group)
const { chromium } = createRequire(import.meta.url)('playwright')
const cell = (r) => {
  const f = `tools/emoji/svg/${r.file}`
  const svg = existsSync(f) ? readFileSync(f, 'utf8') : ''
  const uri = svg ? `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}` : ''
  return `<div class=c><div class=o>${r.e}</div>${uri ? `<img src="${uri}" width=64 height=64><span class=t>가나 <img src="${uri}" width=20 height=20> 다</span>` : '<div class=m>없음</div>'}<small>${r.file.replace('emoji_u', '').replace('.svg', '')}</small></div>`
}
const html = `<style>body{margin:0;padding:12px;font:13px sans-serif;background:#fff}.g{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}
.c{border:1px solid #eee;border-radius:10px;padding:8px;display:grid;justify-items:center;gap:4px}.o{font-size:26px}.t{font-size:18px}.t img{vertical-align:-3px}.m{color:#c00;height:64px}small{color:#999;font-size:10px}</style><div class=g>${list.map(cell).join('')}</div>`
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 900, height: 400 }, deviceScaleFactor: 1 })
await p.setContent(html)
await p.waitForTimeout(500)
await p.screenshot({ path: out, fullPage: true })
await b.close()
console.log(`✓ ${out} (${list.length}개)`)
