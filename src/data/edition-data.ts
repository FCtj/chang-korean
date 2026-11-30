// 일본어·영어판 단어 모음 — 기본(한국어판)은 비어 있음
// VITE_EDITION=ja|en 으로 빌드하면 vite.config.ts 가 이 파일 대신 edition-data-ja.ts / edition-data-en.ts 를 씀
import type { EdUnit, EdExampleMap, EdExampleMoreMap } from './edition-types'

export interface EdLevel {
  UNITS: EdUnit[]
  EX: EdExampleMap
  /** 단어 → 출처 (라오스어판 통역사 코스처럼 단어마다 출처가 있는 레벨만) */
  SRC?: Record<string, string>
}
export const ED_LEVELS: EdLevel[] = []
/** 두 번째 코스(생활·학교) 레벨 */
export const ED_DAILY: EdLevel[] = []
/** 예문 ②③ (판마다, 없으면 빈 것) */
export const ED_EX_MORE: EdExampleMoreMap = {}
/** 문장 낱말 나누기 (라오스어판만 — tools/lao/build-seg.mjs) */
export const ED_SEG: Record<string, string> = {}
