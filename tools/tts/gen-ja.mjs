// 일본어판 소리 만들기 (Microsoft Azure 신경망 음성 ja-JP-NanamiNeural) — tools/tts/gen-lao.mjs 와 같은 방식
// 사용: AZURE_SPEECH_KEY=… [AZURE_SPEECH_REGION=…] node tools/tts/gen-ja.mjs <폴더>
//   GitHub Actions(.github/workflows/ja-tts.yml)에서 저장소 비밀값으로 돌림 — 키를 파일·저장소에 쓰지 말 것
// 만드는 것: 단어(JLPT · 교육과정 · 생활) → 예문 ① → 예문 ②③ 순서. 이미 있는 파일은 건너뜀(이어서 만들기). <폴더>/index.json = 있는 파일 이름 목록
// 파일 이름 = src/ttsKey.ts 의 ttsKey(읽을 글자) + .mp3 — 앱(src/audio.ts)이 읽는 글자 그대로:
//   단어 = 가나 읽기(한자 읽기 실수 방지, 가나 한 글자는 가타카나 — 歯 は → ハ, 조사 わ 로 안 읽히게) · 예문 = 문장 글자 그대로(한자 섞인 문장)
import { mkdirSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = resolve(new URL('../..', import.meta.url).pathname)
const OUT = resolve(process.argv[2] || 'audio-ja')
const KEY = process.env.AZURE_SPEECH_KEY
const VOICE = process.env.JA_VOICE || 'ja-JP-NanamiNeural'
const RATE = process.env.JA_RATE || '-5%'
const MAX_MIN = Number(process.env.MAX_MINUTES || 300)
const CONC = Number(process.env.CONCURRENCY || 3)
const ONLY_INDEX = process.argv.includes('--index-only')
const t0 = Date.now()

const { ttsKey } = await import(pathToFileURL(join(ROOT, 'src/ttsKey.ts')).href)
const { LEVELS } = await import(pathToFileURL(join(ROOT, 'src/data/ja/index.ts')).href)
const { DAILY } = await import(pathToFileURL(join(ROOT, 'src/data/ja/daily.ts')).href)
const { EX_MORE } = await import(pathToFileURL(join(ROOT, 'src/data/ja/ex-more.ts')).href)

// 앱 src/audio.ts speechOf 와 같은 규칙 (바꾸면 둘 다)
const toKatakana = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
const tidy = (s) => s.replace(/[～〜]/g, '').replace(/\s*\([^)]*\)/g, '').replace(/\//g, ', ').trim()
function wordSpeech(ja, rom) {
  if (rom) {
    const kana = rom.replace(/[～〜\s]/g, '')
    const say = kana.length === 1 ? toKatakana(kana) : rom
    return tidy(say) || ja
  }
  return tidy(ja) || ja
}

// 읽을 글자 모으기 (단어·문장 먼저, 예문은 뒤)
const first = []
const later = []
for (const lv of [...LEVELS, ...DAILY]) {
  for (const u of lv.UNITS) {
    for (const r of u.words ?? []) first.push(wordSpeech(r[0], r[1]))
    for (const r of u.phrases ?? []) first.push(tidy(r[0]) || r[0])
  }
  for (const e of Object.values(lv.EX ?? {})) if (e?.ex) later.push(e.ex.trim())
}
for (const list of Object.values(EX_MORE ?? {})) for (const m of list ?? []) if (m?.ex) later.push(m.ex.trim())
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
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ja-JP"><voice name="${VOICE}"><prosody rate="${RATE}">${esc(it.text)}</prosody></voice></speak>`
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: { 'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'User-Agent': 'chang-korean-tts' },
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
