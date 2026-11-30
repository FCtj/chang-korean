// 한국어판(라오스 · 태국 · 베트남 · 몽골 · 레바논 사람이 배우는 한국어) 소리 만들기 — Microsoft Azure 신경망 음성 ko-KR-SunHiNeural
//   기기 음성(폰마다 다르고 기계 같은 소리) 대신 미리 만든 자연스러운 소리. tools/tts/gen-lao.mjs 와 같은 방식
// 사용: AZURE_SPEECH_KEY=… [AZURE_SPEECH_REGION=…] node tools/tts/gen-ko.mjs <폴더>
//   GitHub Actions(.github/workflows/ko-tts.yml)에서 저장소 비밀값으로 돌림 — 키를 파일·저장소에 쓰지 말 것
// 만드는 것: 단어 · 상황 문장(모든 코스) → 예문(src/data/ex-*.ts, ②③ 포함) 순서. 이미 있는 파일은 건너뜀. <폴더>/index.json = 있는 파일 목록
// 파일 이름 = src/ttsKey.ts 의 ttsKey(읽을 글자) + .mp3 — 앱(src/audio.ts)이 읽는 글자 그대로 (한국어판은 단어 글자 그대로)
import { mkdirSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = resolve(new URL('../..', import.meta.url).pathname)
const OUT = resolve(process.argv[2] || 'audio-ko')
const KEY = process.env.AZURE_SPEECH_KEY
const VOICE = process.env.KO_VOICE || 'ko-KR-SunHiNeural'
const RATE = process.env.KO_RATE || '-5%'
const MAX_MIN = Number(process.env.MAX_MINUTES || 300)
const CONC = Number(process.env.CONCURRENCY || 3)
const ONLY_INDEX = process.argv.includes('--index-only')
const t0 = Date.now()

const { ttsKey } = await import(pathToFileURL(join(ROOT, 'src/ttsKey.ts')).href)
const { ALL_WORDS, PACKS } = await import(pathToFileURL(join(ROOT, 'src/data/words.ts')).href)
const { TRACKS } = await import(pathToFileURL(join(ROOT, 'src/data/tracks.ts')).href)

// 읽을 글자 모으기 (단어·문장 먼저, 예문은 뒤) — 앱은 한국어판 단어를 글자 그대로 읽음 (src/audio.ts speechOf)
const first = []
const later = []
for (const w of ALL_WORDS) first.push(w.ko)
for (const p of PACKS ?? []) for (const w of p.words ?? []) first.push(w.ko)
for (const t of TRACKS) for (const u of t.units) for (const w of u.words) first.push(w.ko)
for (const f of readdirSync(join(ROOT, 'src/data')).filter((f) => /^ex-.*\.ts$/.test(f)).sort()) {
  const mod = await import(pathToFileURL(join(ROOT, 'src/data', f)).href)
  for (const map of Object.values(mod))
    if (map && typeof map === 'object')
      for (const e of Object.values(map)) {
        if (e?.ex) later.push(String(e.ex).trim())
        for (const m of e?.more ?? []) if (m?.ex) later.push(String(m.ex).trim())
      }
}
const seen = new Set()
const items = []
for (const text of [...first, ...later]) {
  if (!text || seen.has(text)) continue
  seen.add(text)
  items.push({ text, key: ttsKey(text) })
}
mkdirSync(OUT, { recursive: true })
const have = () => new Set(readdirSync(OUT).filter((f) => f.endsWith('.mp3') && statSync(join(OUT, f)).size > 500).map((f) => f.slice(0, -4)))
const writeIndex = () => {
  const h = have()
  // 지금 앱에 있는 글자의 파일만 목록에 (지운 단어의 파일은 남아도 목록에서 빠짐)
  const keys = [...new Set(items.map((i) => i.key))].filter((k) => h.has(k)).sort()
  writeFileSync(join(OUT, 'index.json'), JSON.stringify({ voice: VOICE, n: keys.length, keys }))
  return keys.length
}
const todo = items.filter((i) => !have().has(i.key))
console.log(`읽을 글자 ${items.length}개 (단어·문장 ${new Set(first).size} · 예문 ${new Set(later).size}) · 이미 있음 ${items.length - todo.length} · 만들 것 ${todo.length}`)
if (ONLY_INDEX || !todo.length) {
  console.log(`index.json: ${writeIndex()}개`)
  process.exit(0)
}
if (!KEY) {
  console.error('AZURE_SPEECH_KEY 가 없어요 (GitHub 저장소 Settings → Secrets and variables → Actions)')
  process.exit(1)
}

// 지역: 비밀값에 있으면 그것, 없으면 토큰 주소로 찾아봄
const REGIONS = ['koreacentral', 'southeastasia', 'eastasia', 'japaneast', 'eastus', 'westus2', 'westeurope', 'centralindia', 'australiaeast', 'westus', 'eastus2', 'northeurope', 'uksouth', 'francecentral', 'germanywestcentral', 'swedencentral', 'canadacentral', 'centralus', 'southcentralus', 'westcentralus', 'japanwest', 'brazilsouth', 'westus3', 'koreasouth', 'switzerlandnorth', 'norwayeast', 'uaenorth', 'southafricanorth', 'qatarcentral', 'italynorth']
let region = (process.env.AZURE_SPEECH_REGION || '').trim().toLowerCase().replace(/\s+/g, '')
if (!region) {
  for (const r of REGIONS) {
    const res = await fetch(`https://${r}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, { method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': KEY, 'Content-Length': '0' } }).catch(() => null)
    if (res?.status === 200) {
      region = r
      break
    }
  }
  if (!region) {
    console.error('키에 맞는 지역을 찾지 못했어요 — AZURE_SPEECH_REGION 비밀값에 Azure 포털의 위치(예: koreacentral)를 넣어 주세요')
    process.exit(1)
  }
}
console.log(`지역 ${region} · 목소리 ${VOICE} · 속도 ${RATE}`)

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let made = 0
let failed = 0
let stop = false
async function one(it) {
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ko-KR"><voice name="${VOICE}"><prosody rate="${RATE}">${esc(it.text)}</prosody></voice></speak>`
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: { 'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'User-Agent': 'chang-tts' },
      body: ssml,
    }).catch((e) => ({ status: 0, err: e }))
    if (res.status === 200) {
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length > 500) {
        writeFileSync(join(OUT, `${it.key}.mp3`), buf)
        made++
        return
      }
    }
    if (res.status === 401 || res.status === 403) {
      console.error(`키가 거절됐어요 (${res.status}) — 키 · 지역을 확인해 주세요`)
      stop = true
      return
    }
    // 무료 요금제는 1분에 20번 정도 — 너무 많으면 쉬었다가 다시
    const wait = res.status === 429 ? Number(res.headers?.get?.('retry-after') || 0) * 1000 || 15000 * (attempt + 1) : 3000 * (attempt + 1)
    await sleep(wait)
  }
  failed++
  console.warn('실패:', it.text)
}
let i = 0
async function worker() {
  while (!stop && i < todo.length) {
    if ((Date.now() - t0) / 60000 > MAX_MIN) {
      stop = true
      console.log(`시간 제한 ${MAX_MIN}분 — 다음 실행에서 이어서 만들어요`)
      break
    }
    const it = todo[i++]
    await one(it)
    if (made && made % 200 === 0) console.log(`… ${made}개 만듦`)
  }
}
await Promise.all(Array.from({ length: CONC }, worker))
const n = writeIndex()
console.log(`이번에 ${made}개 만듦 · 실패 ${failed} · 전체 ${n}/${new Set(items.map((x) => x.key)).size}개`)
if (stop && made === 0 && failed === 0 && !existsSync(join(OUT, 'index.json'))) process.exit(1)
