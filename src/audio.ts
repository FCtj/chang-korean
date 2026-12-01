// 발음 소리 + 효과음
// 1순위: 녹음 파일(public/audio/<id>.mp3, AUDIO_READY 목록)
//        라오스어판: 미리 만든 원어민 소리 audio-lo/<ttsKey>.mp3 (audio-lo/index.json 목록, tools/tts/gen-lao.mjs)
//        한국어판: 미리 만든 자연스러운 한국어 소리 audio-ko/<ttsKey>.mp3 (tools/tts/gen-ko.mjs — Azure 신경망 음성)
// 2순위: 안드로이드 앱 → 기기 TTS 엔진 (@capacitor-community/text-to-speech)
//        웹 → 브라우저 음성 합성 (speechSynthesis)
import { ED_INFO, EDITION, IS_KO } from './edition'
import { Capacitor } from '@capacitor/core'
import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { AUDIO_READY, type Lang, type Word } from './data/words'
import { ttsKey } from './ttsKey'
import { SITE_URL } from './config'

const BCP47: Record<Lang, string> = IS_KO
  ? { ko: 'ko-KR', lo: 'lo-LA', th: 'th-TH', vi: 'vi-VN', mn: 'mn-MN', ar: 'ar-LB' }
  : { ko: ED_INFO.bcp47, lo: 'ko-KR', th: 'ko-KR', vi: 'ko-KR', mn: 'ko-KR', ar: 'ko-KR' }
const native = Capacitor.isNativePlatform()

let webVoices: SpeechSynthesisVoice[] = []
function refreshVoices() {
  try {
    webVoices = window.speechSynthesis?.getVoices() ?? []
  } catch {
    webVoices = []
  }
}
if (!native && typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices()
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices)
}

function pickWebVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  const prefix = BCP47[lang].slice(0, 2).toLowerCase()
  if (webVoices.length === 0) refreshVoices()
  const list = webVoices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(prefix))
  // 기기에 설치된 음성이 먼저 (온라인 음성은 더 자연스럽지만 가끔 소리 없이 실패함) → 그다음 구글/자연스러운 음성
  return list.find((v) => v.localService && /google|natural|enhanced|premium/i.test(v.name)) ?? list.find((v) => v.localService) ?? list.find((v) => /google|natural|online/i.test(v.name)) ?? list[0]
}

export async function hasVoice(lang: Lang): Promise<boolean> {
  try {
    if (native) return (await TextToSpeech.isLanguageSupported({ lang: BCP47[lang] })).supported
    if (!('speechSynthesis' in window)) return false
    if (webVoices.length === 0) {
      refreshVoices()
      if (webVoices.length === 0) await new Promise((r) => setTimeout(r, 400))
      refreshVoices()
    }
    return !!pickWebVoice(lang)
  } catch {
    return false
  }
}

export async function openVoiceInstall() {
  if (native) await TextToSpeech.openInstall().catch(() => {})
}

let currentAudio: HTMLAudioElement | null = null

export function stopSpeaking() {
  try {
    currentAudio?.pause()
    currentAudio = null
    if (native) TextToSpeech.stop().catch(() => {})
    else window.speechSynthesis?.cancel()
  } catch {
    /* 무시 */
  }
}

// ───────── 미리 만든 소리: 라오스어판(폰에 라오어 음성이 거의 없어서) · 한국어판(기기 음성보다 자연스럽게) ─────────
// 갤럭시 앱(APK)에는 소리 파일을 넣지 않음 → 웹 사이트의 것을 씀 (인터넷이 없거나 아직 없는 말은 기기 음성)
// 일본어판(2026-12-01): ja-JP-NanamiNeural (tools/tts/gen-ja.mjs · ja-audio 브랜치) — 단어는 가나 읽기, 예문은 문장 그대로
const PRE_DIR = EDITION === 'lo' ? 'lo/audio-lo/' : EDITION === 'ja' ? 'ja/audio-ja/' : IS_KO ? 'audio-ko/' : ''
// 웹은 그 앱 폴더 안(audio-lo/ · audio-ja/ · audio-ko/), 갤럭시 앱은 needslab.co.kr/lo/audio-lo/ · /ja/audio-ja/ · /ko/audio-ko/
const LO_AUDIO = !PRE_DIR ? '' : native ? `${SITE_URL}${EDITION === 'lo' ? 'lo/audio-lo/' : EDITION === 'ja' ? 'ja/audio-ja/' : 'ko/audio-ko/'}` : PRE_DIR.replace(/^(lo|ja)\//, '')
let loIndex: Promise<Set<string>> | null = null
function loAudioIndex(): Promise<Set<string>> {
  loIndex ??= fetch(`${LO_AUDIO}index.json`, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : { keys: [] }))
    .then((j: { keys?: string[] }) => new Set(Array.isArray(j.keys) ? j.keys : []))
    .catch(() => {
      loIndex = null // 다음에 다시 (오프라인이었을 수 있음)
      return new Set<string>()
    })
  return loIndex
}
// 라오스어판은 앱을 열 때 목록을 미리 받아 둠 (첫 카드부터 바로 소리)
if ((EDITION === 'lo' || EDITION === 'ja') && typeof window !== 'undefined') void loAudioIndex()

// 곧 나올 카드의 소리 파일을 미리 받아 둠 → 카드가 나오는 순간 바로 재생 (최근 16개만 기억)
const preloaded = new Map<string, HTMLAudioElement>()
function preloadUrl(url: string) {
  if (preloaded.has(url)) return
  try {
    const a = new Audio()
    a.preload = 'auto'
    a.src = url
    a.load()
    preloaded.set(url, a)
    if (preloaded.size > 16) preloaded.delete(preloaded.keys().next().value as string)
  } catch {
    /* 무시 */
  }
}
function audioFor(url: string): HTMLAudioElement {
  const a = preloaded.get(url)
  if (!a) return new Audio(url)
  try {
    a.currentTime = 0
  } catch {
    /* 아직 못 받았으면 처음부터 */
  }
  return a
}
/** 곧 보여 줄 단어들의 소리를 미리 받아 둠 (녹음 파일 · 라오스어 원어민 소리가 있는 것만) */
export async function preloadWords(words: Word[]): Promise<void> {
  for (const w of words) if (AUDIO_READY.has(w.id)) preloadUrl(`audio/${w.id}.mp3`)
  if (!LO_AUDIO) return
  const keys = await loAudioIndex()
  for (const w of words) {
    const key = ttsKey(speechOf(w))
    if (keys.has(key)) preloadUrl(`${LO_AUDIO}${key}.mp3`)
  }
}

/** 원어민 소리 파일이 있으면 틀고 true, 없으면 false (→ 기기 음성) */
async function playLoAudio(text: string, rate: number, my: number): Promise<boolean> {
  const keys = await loAudioIndex()
  const key = ttsKey(text)
  if (!keys.has(key) || my !== speakSeq) return keys.has(key)
  try {
    const a = audioFor(`${LO_AUDIO}${key}.mp3`)
    a.playbackRate = Math.min(1.5, Math.max(0.5, rate / 0.9))
    currentAudio = a
    return await new Promise<boolean>((resolve) => {
      a.onended = () => resolve(true)
      a.onerror = () => resolve(false)
      a.play().catch(() => resolve(false))
      setTimeout(() => resolve(true), Math.max(4000, text.length * 220))
    })
  } catch {
    return false
  }
}

let speakSeq = 0
/** 텍스트를 읽어줌. 말이 끝나면(또는 최대 4초 후) resolve */
export async function speakText(text: string, lang: Lang, rate = 0.9): Promise<void> {
  const my = ++speakSeq
  // 미리 만든 소리 (라오스어판 라오어 · 한국어판 한국어 — 두 판 모두 lang 'ko' 가 배우는 말)
  if (LO_AUDIO && lang === 'ko') {
    stopSpeaking()
    if (await playLoAudio(text, rate, my)) return
    if (my !== speakSeq) return
  }
  const ss = !native && typeof window !== 'undefined' ? window.speechSynthesis : undefined
  // 크롬: 말하는 중에 cancel() 하고 바로 speak() 하면 새 말이 무시되는 일이 있음 → 끊고 잠깐 쉬었다가 말함
  const busy = !!ss && (ss.speaking || ss.pending)
  stopSpeaking()
  if (busy) await new Promise((r) => setTimeout(r, 90))
  if (my !== speakSeq) return // 그사이 다른 말을 요청함
  const timeout = new Promise<void>((r) => setTimeout(r, Math.max(4000, text.length * 180)))
  try {
    if (native) {
      await Promise.race([TextToSpeech.speak({ text, lang: BCP47[lang], rate, category: 'playback' }), timeout])
      return
    }
    if (!ss) return
    ss.resume?.()
    const done = new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(text)
      u.lang = BCP47[lang]
      u.rate = rate
      const v = pickWebVoice(lang)
      if (v) u.voice = v
      u.onend = () => resolve()
      u.onerror = () => resolve()
      window.speechSynthesis.speak(u)
    })
    await Promise.race([done, timeout])
  } catch {
    /* 소리가 안 나도 학습은 계속 */
  }
}

/** 단어의 한국어 발음 */
export async function speakWord(w: Word, rate = 0.9): Promise<void> {
  if (AUDIO_READY.has(w.id)) {
    stopSpeaking()
    try {
      const a = audioFor(`audio/${w.id}.mp3`)
      currentAudio = a
      await new Promise<void>((resolve) => {
        a.onended = () => resolve()
        a.onerror = () => resolve()
        a.play().catch(() => resolve())
        setTimeout(resolve, 4000)
      })
      return
    } catch {
      /* TTS로 대체 */
    }
  }
  return speakText(speechOf(w), 'ko', rate)
}

/** 소리 내어 읽을 글자: 일본어판은 가나 읽기(한자 읽기 실수 · 기호 건너뜀 방지), 물결표 ～ 와 괄호 메모는 뺌
 *  (tools/tts/gen-ja.mjs wordSpeech 와 같은 규칙 — 바꾸면 둘 다: 소리 파일 이름이 이 글자로 정해짐) */
function speechOf(w: Word): string {
  if (IS_KO) return w.ko
  if (EDITION === 'ja' && w.kind !== 'phrase' && w.rom) {
    const kana = w.rom.replace(/[～〜\s]/g, '')
    // 가나 한 글자(歯 は · 二 に · 戸 と)는 히라가나면 조사(わ·え)로, 한자면 다른 읽기(し·じ)로 읽혀서
    // 가타카나(ハ · ニ · ト)로 읽힘 — 가타카나는 조사로 읽히지 않음
    const say = kana.length === 1 ? toKatakana(kana) : w.rom
    return say.replace(/[～〜]/g, '').replace(/\s*\([^)]*\)/g, '').replace(/\//g, ', ').trim() || w.ko
  }
  return w.ko.replace(/[～〜]/g, '').replace(/\s*\([^)]*\)/g, '').replace(/\//g, ', ').trim() || w.ko
}

function toKatakana(s: string): string {
  return s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
}

// ───────── 효과음 (Web Audio, 파일 없음) ─────────
let ctx: AudioContext | null = null
function ac(): AudioContext | null {
  try {
    ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)()
    if (ctx.state === 'suspended') ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.12) {
  const c = ac()
  if (!c) return
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0, c.currentTime + start)
  g.gain.linearRampToValueAtTime(gain, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.05)
}

export const sfx = {
  correct() {
    tone(784, 0, 0.12, 'triangle')
    tone(1175, 0.09, 0.18, 'triangle')
  },
  wrong() {
    tone(220, 0, 0.22, 'sawtooth', 0.06)
  },
  fanfare() {
    ;[523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, 'triangle'))
  },
  tick() {
    tone(1400, 0, 0.03, 'square', 0.03)
  },
  pop() {
    tone(660, 0, 0.06, 'sine', 0.1)
    tone(990, 0.04, 0.08, 'sine', 0.08)
  },
  combo(n: number) {
    const base = 600 + Math.min(n, 8) * 70
    tone(base, 0, 0.08, 'triangle')
    tone(base * 1.5, 0.07, 0.12, 'triangle')
  },
  levelUp() {
    ;[523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.3, 'triangle', 0.1))
  },
}
