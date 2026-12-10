// 영어판 예문 ① — 실제 문장 (Tatoeba 원어민 문장, CC BY 2.0 FR · https://tatoeba.org) · tools/exreal/ 가 매일 조금씩 더함
// src = Tatoeba 문장 번호 (https://tatoeba.org/sentences/show/번호). 한국어 번역은 초안 (검수 전)
// 레벨 파일의 EX 위에 덮어씀 (src/data/en/index.ts · daily.ts) — 고칠 때는 이 파일을 직접 고침 (npm test 가 검사)
import type { EdRealMap } from '../edition-types'

export const REAL: EdRealMap = {
  'guy': { ex: 'The pizza delivery guy hasn\'t come by yet.', rom: '', ko: '피자 배달하는 남자가 아직 안 왔어요.', src: 542375 },
  'mister': { ex: 'I like your suit, Mister Poppins. Where did you buy it?', rom: '', ko: '포핀스 씨, 정장이 멋지네요. 어디서 사셨어요?', src: 11677502 },
  'function': { ex: 'We made it cheaper by eliminating unnecessary functions.', rom: '', ko: '필요 없는 기능을 없애서 더 싸게 만들었어요.', src: 12455153 },
  'vacation': { ex: 'I still have some vacation days left.', rom: '', ko: '아직 휴가가 며칠 남았어요.', src: 9488841 },
  'yesterday': { ex: 'This is the camera I bought yesterday.', rom: '', ko: '이게 제가 어제 산 카메라예요.', src: 1397834 },
  'image': { ex: 'The company is trying to improve its image.', rom: '', ko: '그 회사는 이미지를 좋게 만들려고 애쓰고 있어요.', src: 49107 },
  'client': { ex: 'Our engineers create tailor-made solutions for our clients.', rom: '', ko: '저희 엔지니어들은 고객에게 딱 맞는 해결책을 만들어 드려요.', src: 6289563 },
  'size': { ex: 'Do you have these shoes in my size?', rom: '', ko: '이 신발 제 사이즈로 있나요?', src: 59594 },
  'behavior': { ex: 'Driving after drinking alcohol is not acceptable behavior.', rom: '', ko: '술을 마시고 운전하는 것은 용납할 수 없는 행동이에요.', src: 27101 },
  'e-book': { ex: 'Do you think e-books will replace paper ones?', rom: '', ko: '전자책이 종이책을 대신할 거라고 생각하세요?', src: 12319591 },
}
