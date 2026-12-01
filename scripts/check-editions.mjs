// 일본어판(JLPT)·영어판(TOEIC) 단어 검사 (npm test)
// 레벨 파일마다 형식·개수·중복을 보고, 아래 레벨에 있는 말이 위 레벨에 또 나오지 않는지 확인
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

// 시험 코스 · 생활 코스는 따로 검사 (두 코스 사이에는 같은 단어가 있어도 됨)
const SETS = [
  ['ja', ['n5', 'n4', 'n3', 'n2', 'n1']],
  ['en', ['toeic-450', 'toeic-600', 'toeic-700', 'toeic-800', 'toeic-900']],
  ['ja', ['daily-1', 'daily-2', 'daily-3']],
  ['en', ['moe-1', 'moe-2', 'moe-3']],
  ['ja', ['moe-1', 'moe-2']],
  ['lo', ['level-1', 'freq-1', 'level-2', 'freq-2', 'level-3']],
  ['lo', ['daily-1', 'daily-2', 'daily-3']],
  // 라오스어판 상황별 ② (한국 사람이 라오스에서) — 위 상황별 ① 과 겹치는 단어가 있어도 됨
  ['lo', ['daily-4', 'daily-5', 'daily-6']],
  // 라오스어판 통역사 분야별 단어 — 생활 코스와 겹치는 단어가 있어도 됨
  ['lo', ['daily-7']],
  // 라오스어판 정부 공문서 말 (라-라 사전) — 다른 코스에 없는 말만 고르지만(build-lala.mjs) 따로 검사
  ['lo', ['daily-8']],
]
let failed = false
for (const [lang, levels] of SETS) {
  const files = levels.map((l) => `src/data/${lang}/${l}.ts`).filter((f) => existsSync(f))
  if (!files.length) continue
  files.forEach((f, i) => {
    try {
      execFileSync('node', ['scripts/check-edition.mjs', lang, f, ...files.slice(0, i)], { stdio: ['ignore', 'inherit', 'pipe'] })
    } catch (e) {
      failed = true
      process.stderr.write(String(e.stderr ?? e.message))
    }
  })
}
if (failed) process.exit(1)

// 라오스어판 예문 · 문장 낱말 색(src/data/lo/seg.ts)이 빠진 문장 수 — 실패는 아님 (사전이 있어야 만들 수 있어서)
{
  const { pathToFileURL } = await import('node:url')
  const root = new URL('..', import.meta.url)
  const imp = (p) => import(pathToFileURL(new URL(p, root).pathname).href)
  const [{ LEVELS }, { DAILY }, { SEG }, { ttsKey }, { laoWords }] = await Promise.all([imp('src/data/lo/index.ts'), imp('src/data/lo/daily.ts'), imp('src/data/lo/seg.ts'), imp('src/ttsKey.ts'), imp('src/lao.ts')])
  let all = 0
  let miss = 0
  for (const lv of [...LEVELS, ...DAILY]) {
    const texts = [...Object.values(lv.EX).map((e) => e.ex), ...lv.UNITS.flatMap((u) => u.phrases.map((r) => r[0]))]
    for (const t of texts) (all++, laoWords(t, SEG[ttsKey(t)]) || miss++)
  }
  console.log(`${miss ? '△' : '✓'} 라오스어판 낱말 색: 문장 ${all - miss}/${all}${miss ? ` — ${miss}개는 색 없이 (node tools/lao/build-seg.mjs 로 다시 만들기)` : ''}`)
}
