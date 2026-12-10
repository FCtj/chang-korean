// 검수 메모에서 나온, 근거가 뚜렷한 표기 손질 (2026-12-11) → node tools/audit/lo-manual-1.mjs && node tools/audit/core.mjs lo apply tools/_work/audit/lo/manual-1.json
//  ① '~도 · 그러면'의 ກໍ 를 ກໍ່ 로 적은 예문 · 문장 → ກໍ (정부 글: ກໍຄື 46 대 ກໍ່ຄື 1, ກໍໄດ້ 59 대 6, ກໍຕາມ 20 대 4 · 앱도 ກໍ 가 153곳). ກໍ່ສ້າງ · ກໍ່ຕັ້ງ 같은 '짓다 · 일으키다'는 그대로
//  ② 철자만 다른 같은 말이 카드로 따로 있는 것 → 뜻에 '(= 다른 철자)' 를 밝힘 (lo-spell-check.mjs 로 사전 · 정부 글 확인)
import { writeFileSync } from 'node:fs'
import { loadItems } from './app-lo.mjs'
const items = await loadItems()
const out = []
const VERB = /^(ສ້າງ|ໃຫ້ເກີດ|ການ|ເຫດ|ມົນ|ຕັ້ງ|ດິນ|ຄວາມ|ກວນ|ໄຟ)/
const fix = (s) => s.replace(/ກໍ່(?=(.{0,6}))/g, (m, nx) => (VERB.test(nx) ? m : 'ກໍ'))
for (const it of items) {
  if (it.file === 'daily-8') continue
  const f = it.kind === 'word' ? 'ex' : 'lo'
  const v = it[f]
  if (!v || !v.includes('ກໍ່') || (it.kind === 'word' && it.lo.includes('ກໍ່'))) continue
  const nv = fix(v)
  if (nv !== v && (it.kind !== 'word' || nv.includes(it.lo))) out.push({ id: it.id, group: it.kind === 'word' ? '예문' : '문장', changes: { [f]: nv }, why: "'~도 · 그러면'의 ກໍ 는 성조 부호 없이 적어요 (ກໍ່ 는 '짓다 · 일으키다'). 정부 글에서도 ກໍຄື · ກໍໄດ້ · ກໍຕາມ 로 적어요.", sev: 2 })
}
// [따로 있는 카드의 철자, 같은 말의 다른 철자]
const PAIRS = [['ສາດສະໜາ', 'ສາສະໜາ'], ['ປື້ມ', 'ປຶ້ມ'], ['ເພັງ', 'ເພງ'], ['ສະຫລຸບ', 'ສະຫຼຸບ'], ['ຕະຫລາດ', 'ຕະຫຼາດ'], ['ຊຶ່ງ', 'ເຊິ່ງ'], ['ປາດຖະໜາ', 'ປາຖະໜາ'], ['ໄມ້ທູ່', 'ໄມ້ຖູ່'], ['ອຸບປະຕິເຫດ', 'ອຸບັດຕິເຫດ'], ['ນະຄອນຫລວງ', 'ນະຄອນຫຼວງ'], ['ຕະຫລົກ', 'ຕະຫຼົກ'], ['ຝລັ່ງ', 'ຝຣັ່ງ'], ['ກໍ່ຕາມ', 'ກໍຕາມ']]
for (const [a, b] of PAIRS) for (const it of items) {
  if (it.kind !== 'word' || it.lo !== a || it.ko.includes('(=')) continue
  const ko = `${it.ko} (= ${b})`
  if (ko.length <= 60) out.push({ id: it.id, group: '뜻', changes: { ko }, why: `${a} 와 ${b} 는 철자만 다른 같은 말이에요 (둘 다 실제로 쓰여서 함께 알려 줘요).`, sev: 1 })
}
const head = items.find((x) => x.kind === 'word' && x.lo === 'ກໍ່' && x.file === 'freq-1')
if (head && !head.ko.includes('(=')) out.push({ id: head.id, group: '뜻', changes: { ko: `${head.ko} (= ກໍ)` }, why: "'~도 · 그러면'은 표준 철자로 ກໍ (성조 부호 없음)라고 적는 일이 더 많아요.", sev: 1 })
writeFileSync(`${process.cwd()}/tools/_work/audit/lo/manual-1.json`, JSON.stringify(out, null, 1))
console.log(`손질 ${out.length}건 (ກໍ ${out.filter((x) => x.group !== '뜻').length} · 철자 풀이 ${out.filter((x) => x.group === '뜻').length})`)
