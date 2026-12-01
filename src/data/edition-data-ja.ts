// 일본어판 빌드용 단어 모음 (vite.config.ts 가 edition-data.ts 대신 씀)
export type { EdLevel } from './edition-data'
export { ED_SEG, ED_LALA, ED_LALA_LAWS } from './edition-data'
export { LEVELS as ED_LEVELS } from './ja/index.ts'
export { DAILY as ED_DAILY } from './ja/daily.ts'
export { EX_MORE as ED_EX_MORE } from './ja/ex-more.ts'
