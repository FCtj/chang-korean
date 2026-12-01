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
/** 라-라 사전 한 낱말 (라오스어판만 — tools/lao/build-lala.mjs) */
export interface LalaEntry {
  /** 법이 정한 뜻: [뜻(라오어), 법(ED_LALA_LAWS 번호), 조] */
  d?: [def: string, law: number, art: number][]
  /** 정부 웹 글 몇 쪽 · 관보 법률 몇 건에 나오는지 */
  k: number
  l: number
  /** 곳마다 몇 쪽: [KPL 국영 통신사, 국회, 재무부] */
  s?: [kpl: number, na: number, mof: number]
  /** 정부 웹 글 속 쓰임: [문장, 글 제목, 날짜, 주소] */
  x?: [text: string, title: string, date: string, url: string]
}
/** 라-라 사전: 라오어 낱말 → 정부 공문서 속 뜻 · 쓰임 (다른 판은 비어 있음) */
export const ED_LALA: Record<string, LalaEntry> = {}
/** 라-라 사전의 법률 목록: [라오어 이름, 공포일, 관보 PDF 주소] */
export const ED_LALA_LAWS: [title: string, issued: string, url: string][] = []
