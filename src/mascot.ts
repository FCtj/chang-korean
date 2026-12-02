// 나라별 마스코트: 라오스·태국(·기타) = 코끼리 · 베트남 = 물소 · 몽골 = 말 · 레바논 = 백향목(국기·나라 상징)
// 그림(ui.tsx 의 Elephant)·코스 아이콘이 이 값을 따라감. 계급 이름·그림은 나라와 상관없이 계급 동물(RANK_ANIMALS)
import type { L10n, Tier } from './data/words'
import { EDITION, IS_KO } from './edition'

// 일본어판 = 시바견 · 영어판 = 흰머리수리 (미국 국조, 토익은 미국식 영어 기준) · 라오스어판 = 코끼리 (백만 코끼리의 나라)
export type MascotKind = 'elephant' | 'buffalo' | 'horse' | 'cedar' | 'shiba' | 'eagle'

export const mascotOf = (country: string): MascotKind =>
  !IS_KO ? (EDITION === 'ja' ? 'shiba' : EDITION === 'lo' ? 'elephant' : 'eagle') : country === 'VN' ? 'buffalo' : country === 'MN' ? 'horse' : country === 'LB' ? 'cedar' : 'elephant'

// 백향목 이모지는 없어서 상록수
export const MASCOT_EMOJI: Record<MascotKind, string> = { elephant: '🐘', buffalo: '🐃', horse: '🐎', cedar: '🌲', shiba: '🐕', eagle: '🦅' }

/** 계급 동물 (모든 나라 같음): 올라갈수록 귀여움 → 멋짐. 그림은 rankAnimals.tsx */
export const RANK_ANIMALS: { emoji: string; name: L10n }[] = [
  { emoji: '🐣', name: { ko: '아기 병아리', lo: 'ລູກໄກ່ນ້ອຍ', th: 'ลูกเจี๊ยบ', vi: 'Gà con', mn: 'Ангаахай', ar: 'كتكوت صغير' } },
  { emoji: '🐰', name: { ko: '깡총 토끼', lo: 'ກະຕ່າຍນ້ອຍໂດດໆ', th: 'กระต่ายน้อยกระโดด', vi: 'Thỏ con tinh nghịch', mn: 'Үсэрхий туулай', ar: 'أرنب قافز' } },
  { emoji: '🦊', name: { ko: '꾀돌이 여우', lo: 'ໝາຈິ້ງຈອກຫົວໄວ', th: 'จิ้งจอกเจ้าปัญญา', vi: 'Cáo tinh khôn', mn: 'Ухаалаг үнэг', ar: 'ثعلب ذكي' } },
  { emoji: '🐯', name: { ko: '용감한 호랑이', lo: 'ເສືອໃຈກ້າ', th: 'เสือผู้กล้า', vi: 'Hổ dũng mãnh', mn: 'Зоригт бар', ar: 'نمر شجاع' } },
  { emoji: '🐲', name: { ko: '전설의 용', lo: 'ມັງກອນໃນຕຳນານ', th: 'มังกรในตำนาน', vi: 'Rồng huyền thoại', mn: 'Домогт луу', ar: 'تنين أسطوري' } },
]
export const rankEmoji = (no: number) => RANK_ANIMALS[Math.min(5, Math.max(1, no)) - 1].emoji

/** 내 계급 100단계 (2026-12-02): 동물 5마리가 20계급씩 — 1~20 🐣 · 21~40 🐰 · 41~60 🦊 · 61~80 🐯 · 81~100 🐲
 *  같은 동물 안에서는 5계급마다 별 하나 (★ ~ ★★★★). 기초 과정 안의 5단계는 '단계' (그 단계 동물이 이 동물들) */
export const RANK_MAX = 100
const PER_ANIMAL = RANK_MAX / 5
/** 계급 → 동물 번호 1~5 */
export const rankAnimalNo = (rank: number) => Math.min(5, Math.floor((Math.max(1, rank) - 1) / PER_ANIMAL) + 1)
export const rankAnimal = (rank: number) => RANK_ANIMALS[rankAnimalNo(rank) - 1]
/** 같은 동물 안에서 어디쯤인지 별로 (5계급마다 ★ 하나, ★ ~ ★★★★) */
export const rankStars = (rank: number) => '★'.repeat(Math.floor(((Math.max(1, rank) - 1) % PER_ANIMAL) / (PER_ANIMAL / 4)) + 1)

/** 계급 이름 = 그 계급의 동물 (나라와 상관없이 같음) */
export function tierName(tier: Pick<Tier, 'no' | 'name'> | undefined, _kind?: MascotKind): L10n | undefined {
  if (!tier) return undefined
  return RANK_ANIMALS[tier.no - 1]?.name ?? tier.name
}
