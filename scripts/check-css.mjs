// styles.css 괄호 짝 검사 (npm test) — 합치다가 } 하나가 빠지면 그 뒤 규칙이 통째로 안 먹음 (2026-12-11 실제로 있었음)
import { readFileSync } from 'node:fs'
const s = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
const open = []
s.split('\n').forEach((l, i) => { for (const ch of l) { if (ch === '{') open.push(i + 1); else if (ch === '}' && !open.pop()) { console.log(`✗ styles.css ${i + 1}줄: 짝 없는 }`); process.exit(1) } } })
if (open.length) { console.log(`✗ styles.css: 닫히지 않은 { (${open.slice(-3).join(', ')}줄)`); process.exit(1) }
console.log('✓ styles.css 괄호 짝')
