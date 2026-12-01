// 라-라 사전 (라오어를 라오어로 풀이 — 라오스 정부 공문서 속 뜻 · 쓰임) — tools/lao/build-lala.mjs 가 만듦 (직접 고치지 말 것)
import type { LalaEntry } from '../edition-data'

export const LALA_LAWS: [title: string, issued: string, url: string][] = []
export const LALA: Record<string, LalaEntry> = {}
