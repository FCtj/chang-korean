// 라오스어판 빌드용 단어 모음 (vite.config.ts 가 edition-data.ts 대신 씀)
export type { EdLevel } from './edition-data'
export { SEG as ED_SEG } from './lo/seg.ts' // 예문 · 문장 낱말 나누기 (색 맞춤)
export { LEVELS as ED_LEVELS } from './lo/index.ts'
export { DAILY as ED_DAILY } from './lo/daily.ts'
export { ED_EX_MORE } from './edition-data' // 예문 ②③ 아직 없음
export { LALA as ED_LALA, LALA_LAWS as ED_LALA_LAWS } from './lo/lala.ts' // 라-라 사전 (tools/lao/build-lala.mjs)
