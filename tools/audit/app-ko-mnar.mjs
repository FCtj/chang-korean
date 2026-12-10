// 검수 어댑터 — 한국어판 mnar (tools/audit/ko.mjs)
import { make } from './ko.mjs'
const a = make('mnar')
export const { loadItems, chunkKey, view, brief, checkField, groupOf, groupFields, context, apply } = a
