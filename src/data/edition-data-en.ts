// 영어판 빌드용 단어 모음 (vite.config.ts 가 edition-data.ts 대신 씀)
export type { EdLevel } from './edition-data'
export { ED_SEG, ED_LALA, ED_LALA_LAWS } from './edition-data'
export { LEVELS as ED_LEVELS } from './en/index.ts'
export { DAILY as ED_DAILY } from './en/daily.ts'
export { ED_EX_MORE } from './edition-data' // 예문 ②③ 아직 없음
