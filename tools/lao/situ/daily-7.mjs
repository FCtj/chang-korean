// 통역사 분야별 단어 = 기본 12단원(daily-7-base.mjs) + 분야별 추가 단원(interp/*.mjs)
// 추가 파일 형식은 tools/lao/check-part.mjs 맨 위 참고 (하나씩 검사: node tools/lao/check-part.mjs <파일>)
// 단원 id 는 key 로 정해지므로 순서를 바꿔도 진도는 그대로. 단원 안에 단어를 끼워 넣으면 문장 카드 번호가 밀리니
// 이미 있는 단원에는 더하지 말고 새 단원으로 만들 것
import { readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import base from './daily-7-base.mjs'

const dir = new URL('./interp/', import.meta.url)
const parts = []
for (const f of readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort()) parts.push(...(await import(pathToFileURL(new URL(f, dir).pathname).href)).default.units)

// 화면에 보이는 단원 순서 (분야끼리 모음). 여기 없는 단원은 맨 뒤
const ORDER = [
  'd7-01', // 통역 기본
  'd7-02', 'd7-03', 'd7-13', 'd7-14', 'd7-15', 'd7-16', // 의료
  'd7-04', 'd7-05', 'd7-17', 'd7-18', 'd7-19', 'd7-20', // 법률 · 행정
  'd7-06', 'd7-07', 'd7-08', 'd7-21', 'd7-22', 'd7-23', 'd7-24', // 비즈니스 · 경제
  'd7-09', 'd7-25', 'd7-26', // 개발협력 · 교육 · 농업
  'd7-10', 'd7-27', 'd7-28', // 건설 · 산업 · IT
  'd7-11', 'd7-32', // 노동
  'd7-29', 'd7-30', 'd7-31', // 의전 · 재난 · 교통
  'd7-12', // 시사 · 외교
]
const all = [...base.units, ...parts]
const rank = (k) => (ORDER.includes(k) ? ORDER.indexOf(k) : 999)
all.sort((a, b) => rank(a.key) - rank(b.key))

// 여러 파일에서 같은 말이 나오면 앞 단원 것만 (파일을 따로 쓰다 보면 겹칠 수 있음)
const seen = new Set()
const units = all.map((u) => {
  const keep = (rows) =>
    rows.filter((r) => {
      if (seen.has(r[0])) return false
      seen.add(r[0])
      return true
    })
  return { ...u, words: keep(u.words), phrases: keep(u.phrases) }
})

export default { title: base.title, units }
