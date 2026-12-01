// 한국어판 문장 낱말 맞춤 → 앱 데이터 src/data/ko-align.ts
// 재료: tools/_work/koalign/out-N.json (+ 같은 번호 in-N.jsonl) — 문장마다 어절 · 사전꼴 · 품사 + 언어마다 번역 속 그 부분
// 사용: node tools/i18n/ko-align-build.mjs   (먼저 tools/i18n/ko-align-check.mjs 로 파일마다 검사)
// 번역 속 부분이 지금 번역에 그대로 없으면(번역을 고친 뒤 등) 그 칸은 빈칸으로 — 앱은 빈칸이면 색 없이
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
const D = 'tools/_work/koalign'
const LANGS = ['lo', 'th', 'vi', 'mn', 'ar']
const out = {}
let n = 0, cells = 0, kept = 0
for (let i = 1; i <= 20; i++) {
  const of = `${D}/out-${i}.json`, inf = `${D}/in-${i}.jsonl`
  if (!existsSync(of) || !existsSync(inf)) continue
  let res
  try {
    res = JSON.parse(readFileSync(of, 'utf8'))
  } catch {
    console.warn(`건너뜀 (아직 쓰는 중이거나 JSON 오류): ${of}`)
    continue
  }
  const src = new Map(readFileSync(inf, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((x) => [x.k, x]))
  for (const o of res) {
    const s = src.get(o.k)
    if (!s || !Array.isArray(o.w)) continue
    const rec = { w: o.w.map((x) => (x[0] === x[1] ? [x[0], '', x[2]] : x)) }
    for (const L of LANGS) {
      if (!Array.isArray(o[L]) || o[L].length !== o.w.length || !s[L]) continue
      const arr = o[L].map((seg) => {
        cells++
        if (seg && s[L].includes(seg)) { kept++; return seg }
        return ''
      })
      if (arr.some(Boolean)) rec[L] = arr
    }
    out[o.k] = rec
    n++
  }
}
const body = Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')
writeFileSync('src/data/ko-align.ts', `// 한국어판 상황 문장 낱말 맞춤 — 처음은 tools/i18n/ko-align-build.mjs 가 만듦 (2026-12-01). 이제 이 파일이 원본 — 문장 · 번역을 고치면 그 줄도 고칠 것 (검사 scripts/check-ko-align.mjs)
// 문장마다 w = [어절, 사전꼴('' = 어절과 같음), 품사 n 명사 · v 동사 · a 형용사 · d 부사 · m 꾸밈말 · i 인사·감탄 · x 기타]
// lo · th · vi · mn · ar = 어절마다 그 언어 번역 속 같은 뜻 부분 ('' = 없음). 초안 (앱에서 만든 맞춤 — 원어민 검수 필요)
export type KoAlign = { w: [string, string, string][]; lo?: string[]; th?: string[]; vi?: string[]; mn?: string[]; ar?: string[] }
export const KO_ALIGN: Record<string, KoAlign> = {
${body}
}
`)
console.log(`✓ src/data/ko-align.ts — 문장 ${n} · 번역 칸 ${kept}/${cells}`)
