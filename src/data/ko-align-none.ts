// 일본어 · 영어 · 라오스어판 빌드에서 ko-align.ts 대신 (vite.config.ts alias) — 한국어판 문장 풀이는 한국어판에서만
import type { KoAlign } from './ko-align'
export const KO_ALIGN: Record<string, KoAlign> = {}
