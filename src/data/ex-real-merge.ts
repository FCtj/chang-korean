// 판(일본어 · 영어) 레벨의 예문 ① 을 실제 문장(ex-real.ts)으로 덮어씀 — 앱 · 소리 만들기(tools/tts) · 검사가 모두 같은 예문을 봄
import type { EdLevel } from './edition-data'
import type { EdRealMap } from './edition-types'

export const withReal = (lv: EdLevel, real: EdRealMap): EdLevel => ({
  ...lv,
  EX: Object.fromEntries(Object.entries(lv.EX).map(([k, e]) => [k, real[k] ?? e])),
})
