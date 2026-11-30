// 통역사 분야별 단어 — 출처 기반 (단어마다 6번째 칸에 출처, node tools/lao/check-src-part.mjs 로 파일마다 검사)
//   법률 interp2/legal.mjs   라오스 형법전(관보, 2018 시행) 조 제목
//   의료 interp2/medical.mjs 고용허가제 한국어 표준교재 라오스어판(2019) · 라오스 약사법(관보, 2025 개정) 조 제목
//   노동·행정 interp2/work.mjs 고용허가제 한국어 표준교재 라오스어판(2019) 어휘 색인
//   경제 interp2/economy.mjs 라오스 관보 현행 경제 법률 15개(2019~2025) 조 제목 · 용어 풀이 (+ 한국은행 경제금융용어 700선 2020)
// 단원 id 는 key 로 정해지므로 순서를 바꿔도 진도는 그대로. 단원 안에 단어를 끼워 넣으면 문장 카드 번호가 밀리니 새 단원으로
// (2026-11-30 까지의 출처 없는 32단원 d7-01~32 는 뺌 — git 기록에 있음)
import { pathToFileURL } from 'node:url'

const FIELDS = ['legal', 'medical', 'work', 'economy'] // 화면에 보이는 순서
const units = []
for (const f of FIELDS) units.push(...(await import(pathToFileURL(new URL(`./interp2/${f}.mjs`, import.meta.url).pathname).href)).default.units)

// 여러 파일에서 같은 말이 나오면 앞 단원 것만
const seen = new Set()
const keep = (rows) =>
  rows.filter((r) => {
    if (seen.has(r[0])) return false
    seen.add(r[0])
    return true
  })

export default { title: '통역사 분야별 단어', units: units.map((u) => ({ ...u, words: keep(u.words), phrases: keep(u.phrases) })) }
