// 라오스어판 상황별 — 순서를 바꾸지 말 것 (트랙 id daily-1 … daily-6 = 이 순서, 진도가 묶임)
// 1~3: 한국어판 일터 단원에서 온 말 (가이드·호텔 · 식당·가게 · 공장·일터)
// 4~6: 한국 사람이 라오스에서 바로 쓰는 말 (라오스 여행 · 연애·데이트 · 친구·생활 — 원본 tools/lao/situ)
// 7: 통역사 분야별 단어 (통역 기본 · 의료 · 법률 · 비즈니스 · ODA · 건설 · 노동 · 시사)
// 8: 정부 공문서 말 — 라-라 사전 (라오스 관보 법률 · KPL · 국회 · 재무부 글, tools/lao/build-lala.mjs)
// 화면에 보이는 순서는 src/edition.ts 의 daily.levels[].order
import type { EdLevel } from '../edition-data'
import * as D1 from './daily-1.ts'
import * as D2 from './daily-2.ts'
import * as D3 from './daily-3.ts'
import * as D4 from './daily-4.ts'
import * as D5 from './daily-5.ts'
import * as D6 from './daily-6.ts'
import * as D7 from './daily-7.ts'
import * as D8 from './daily-8.ts'

export const DAILY: EdLevel[] = [D1, D2, D3, D4, D5, D6, D7, D8]
