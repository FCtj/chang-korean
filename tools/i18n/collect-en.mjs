// 영어 화면용 내용 제목 모으기: loc() 가 찾는 { ko, lo, th, vi, … } 칸(코스 · 단원 · 계급 · 보상 · 소식 · 나라 이름)의 한국어 → tools/_work/en-titles.json
// 사용: node tools/i18n/collect-en.mjs   → 번역해서 src/data/en-titles.ts (EN_TITLES) 에 넣기
// 단어 · 예문(rom · emoji · ex 칸이 있는 것)은 빼고, 이미 EN_TITLES 에 있는 것도 뺌
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'vite'
const ROOT = process.cwd()
// .ts 를 그대로 불러오려고 vite 의 ssrLoadModule 사용 (import.meta.env · 확장자 없는 import 처리)
const vite = await createServer({ root: ROOT, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } })
const load = (m) => vite.ssrLoadModule(`/${m}`)
const mods = ['src/data/words.ts', 'src/data/tracks.ts', 'src/data/courses.ts', 'src/data/shop.ts', 'src/data/news.ts', 'src/mascot.ts']
const { EN_TITLES } = await load('src/data/en-titles.ts')
const found = new Map() // 한국어 → 예 (다른 말 칸)
const seen = new Set()
function walk(v, depth = 0) {
  if (!v || typeof v !== 'object' || seen.has(v) || depth > 8) return
  seen.add(v)
  if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1))
  const keys = Object.keys(v)
  const isL10n = typeof v.ko === 'string' && (typeof v.lo === 'string' || typeof v.th === 'string') && !('rom' in v) && !('emoji' in v) && !('ex' in v) && !('id' in v)
  if (isL10n) {
    if (v.ko.trim() && !EN_TITLES[v.ko] && !v.en) found.set(v.ko, v.lo ?? v.th ?? '')
    return
  }
  for (const k of keys) walk(v[k], depth + 1)
}
for (const m of mods) {
  const mod = await load(m)
  for (const [, v] of Object.entries(mod)) walk(v)
}
// mascot.ts: 계급 동물 이름 (나라마다 다른 마스코트) — tierName() 결과도
try {
  const { tierName } = await load('src/mascot.ts')
  const { TIERS } = await load('src/data/words.ts')
  for (const tier of TIERS) for (const kind of ['elephant', 'tiger', 'buffalo', 'naga', 'horse', 'eagle', 'cedar', undefined]) walk(tierName(tier, kind))
} catch (e) {
  console.warn('tierName:', e.message)
}
// backend.ts 의 나라 이름 (모듈을 불러오지 않고 글자로)
const be = readFileSync(`${ROOT}/src/backend.ts`, 'utf8')
for (const m of be.matchAll(/\{ code: '[A-Z]{2}', flag: '[^']+', ko: '([^']+)', lo: '([^']+)'/g)) if (!EN_TITLES[m[1]]) found.set(m[1], m[2])
mkdirSync(`${ROOT}/tools/_work`, { recursive: true })
const list = [...found].map(([ko, lo]) => ({ ko, lo }))
writeFileSync(`${ROOT}/tools/_work/en-titles.json`, JSON.stringify(list, null, 1))
console.log(`영어로 옮길 제목 ${list.length}개 → tools/_work/en-titles.json (이미 있음 ${Object.keys(EN_TITLES).length})`)
await vite.close()
