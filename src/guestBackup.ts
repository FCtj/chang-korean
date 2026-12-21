// 로그인하지 않은 사람(손님)의 학습 기록을 서버에도 보관 — 폰 기록이 지워져도 '되살리기 코드'로 다시 불러옴
// 왜: 손님 기록은 폰(localStorage)에만 있어서 브라우저 정리 · 앱 다시 설치 · 아이폰 사파리의 오래 안 쓴 사이트 정리 때
//     모두 사라졌음 (2026-12-21 사용자 요청 "처음 유저가 공부할 때 데이터가 삭제되지 않게")
// · 처음 화면(시작하기)에서 동의 → backupConsent 에 시각. 예전부터 쓰던 사람은 홈에서 한 번 물어봄
// · 보내는 것: 외운 단어 · 진도 · 점수 같은 학습 기록만 (계정 동기화와 같은 항목, 이름 · 사진 · 연락처 없음)
// · 열쇠: 기기가 만든 12자리 코드 (설정에 보임). 서버는 코드의 해시만 앎 — supabase/migrations/20261221000000_guest_backup.sql
// · 로그인하면 계정 동기화가 대신하므로 보내지 않음
import { EDITION, IS_KO } from './edition'
import { getState, subscribe, update, type State } from './store'
import { getAuth, getDeviceId, mergeProgress, snapshot, supabase, type Synced } from './backend'

const APP = IS_KO ? 'ko' : EDITION
const CODE_KEY = 'chang-backup-code'
// 헷갈리는 글자(0 · O · 1 · I)는 뺌
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export const backupOn = (s: State = getState()) => !!supabase && !!s.backupConsent && s.backupConsent !== 'no'

/** 이 기기의 되살리기 코드 (없으면 만듦) */
export function backupCode(): string {
  try {
    const old = localStorage.getItem(CODE_KEY)
    if (old && /^[A-Z2-9]{12}$/.test(old)) return old
    const bytes = new Uint8Array(12)
    crypto.getRandomValues(bytes)
    const code = [...bytes].map((b) => ALPHA[b % ALPHA.length]).join('')
    localStorage.setItem(CODE_KEY, code)
    return code
  } catch {
    return ''
  }
}
export const prettyCode = (c: string) => c.replace(/(.{4})(?=.)/g, '$1-')
const cleanCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '')

let timer: ReturnType<typeof setTimeout> | null = null
let lastSent = ''
export let lastBackup: { at: number; ok: boolean } | null = null

async function save() {
  timer = null
  const s = getState()
  if (!supabase || !backupOn(s) || getAuth().status === 'in') return
  // 아직 아무것도 공부하지 않았으면 보내지 않음
  if (!s.studyDays.length && !Object.keys(s.known).length && !Object.keys(s.steps).length && !s.placementDone) return
  const code = backupCode()
  if (!code) return
  const data = snapshot(s)
  const body = JSON.stringify(data)
  if (body === lastSent) return
  const { error } = await supabase.rpc('guest_backup_save', { p_code: code, p_app: APP, p_data: data, p_device: getDeviceId() })
  lastBackup = { at: Date.now(), ok: !error }
  if (!error) lastSent = body
}
function schedule(ms = 6000) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => save().catch(() => {}), ms)
}

/** 동의 (처음 화면 · 홈 질문) — 브라우저에도 '이 사이트 기록은 함부로 지우지 말아 달라'고 부탁 */
export function consentBackup(yes: boolean) {
  update((s) => ({ ...s, backupConsent: yes ? new Date().toISOString() : 'no' }))
  if (yes) {
    backupCode()
    navigator.storage?.persist?.().catch(() => {})
    schedule(1500)
  }
}

/** 코드로 되살리기: 서버 기록을 이 기기 기록과 합침 (외운 단어 · 통과는 합집합, 진도는 큰 쪽) */
export async function restoreBackup(input: string): Promise<'ok' | 'none' | 'bad' | 'error'> {
  const code = cleanCode(input)
  if (!/^[A-Z2-9]{12}$/.test(code)) return 'bad'
  if (!supabase) return 'error'
  const { data, error } = await supabase.rpc('guest_backup_load', { p_code: code, p_app: APP })
  if (error) return /bad_code/.test(error.message) ? 'bad' : 'error'
  if (!data) return 'none'
  const remote = data as Partial<Synced>
  try {
    localStorage.setItem(CODE_KEY, code)
  } catch {
    /* 무시 */
  }
  update((s) => {
    const merged = mergeProgress(s, remote)
    return {
      ...merged,
      // 되살린 사람은 처음 화면 · 수준 테스트를 다시 보지 않음
      started: true,
      introDone: true,
      placementDone: merged.placementDone || !!remote.placementDone,
      native: s.started ? s.native : (remote.native ?? s.native),
      ui: s.started ? s.ui : (remote.ui ?? s.ui),
      course: s.course ?? remote.course ?? null,
      topikLevel: remote.topikLevel ?? s.topikLevel,
      totalPoints: Math.max(s.totalPoints, remote.totalPoints ?? 0),
      backupConsent: s.backupConsent && s.backupConsent !== 'no' ? s.backupConsent : new Date().toISOString(),
    }
  })
  lastSent = ''
  schedule(1500)
  return 'ok'
}

/** 내 기록 지우기 (손님): 서버에 보관한 기록 + 이 기기의 손님 랭킹 점수 · 사용 기록 */
export async function deleteGuestData(): Promise<boolean> {
  if (!supabase) return true
  let code = ''
  try {
    code = localStorage.getItem(CODE_KEY) ?? ''
  } catch {
    /* 무시 */
  }
  const { error } = await supabase.rpc('guest_backup_delete', { p_code: code || null, p_device: getDeviceId() })
  if (error) return false
  try {
    localStorage.removeItem(CODE_KEY)
  } catch {
    /* 무시 */
  }
  lastSent = ''
  return true
}

export function initGuestBackup() {
  if (!supabase) return
  subscribe(() => {
    if (backupOn() && getAuth().status !== 'in') schedule()
  })
  // 화면을 떠날 때(앱 전환 · 탭 닫기) 바로 한 번
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && timer) {
      clearTimeout(timer)
      save().catch(() => {})
    }
  })
  if (backupOn()) {
    navigator.storage?.persist?.().catch(() => {})
    schedule(8000)
  }
}
