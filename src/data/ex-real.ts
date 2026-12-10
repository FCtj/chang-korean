// 한국어판 예문 ① — 실제 문장 (Tatoeba 원어민 문장, CC BY 2.0 FR · https://tatoeba.org) · tools/exreal/ 가 매일 조금씩 더함
// src = Tatoeba 문장 번호 (https://tatoeba.org/sentences/show/번호). 라오 · 태국 · 베트남 · 몽골 · 아랍어 번역은 초안 (원어민 검수 전)
// 앱(src/examples.ts)이 원래 예문 ① 위에 덮어씀 — 예문 ②③ · 팁은 그대로. 고칠 때는 이 파일을 직접 고침 (npm test 가 검사)
import type { ExampleEntry } from './example-types'

export const REAL: Record<string, Omit<ExampleEntry, 'tip' | 'more'> & { src: number }> = {
  '하나': { ex: '그중 하나를 고르세요.', rom: 'geujung hanareul goreuseyo.', lo: 'ເລືອກເອົາອັນໜຶ່ງໃນນັ້ນແດ່.', th: 'เลือกมาหนึ่งอย่างจากในนั้นนะ', vi: 'Hãy chọn một trong số đó.', mn: 'Тэдгээрээс нэгийг нь сонгоно уу.', ar: 'اختر واحدًا منها.', src: 10163045 },
  '둘': { ex: '고기랑 생선 둘 중에 어떤 게 좋아요?', rom: 'gogirang saengseon dul junge eotteon ge joayo?', lo: 'ລະຫວ່າງຊີ້ນກັບປາ ສອງຢ່າງນີ້ ເຈົ້າມັກອັນໃດ?', th: 'ระหว่างเนื้อกับปลา สองอย่างนี้ชอบอันไหน?', vi: 'Giữa thịt và cá, bạn thích món nào hơn?', mn: 'Мах, загас хоёроос аль нь танд илүү таалагддаг вэ?', ar: 'أيّهما تفضّل، اللحم أم السمك؟', src: 8406208 },
  '셋': { ex: '저에겐 딸이 셋입니다.', rom: 'jeoegen ttari sesimnida.', lo: 'ຂ້ອຍມີລູກສາວສາມຄົນ.', th: 'ฉันมีลูกสาวสามคน', vi: 'Tôi có ba cô con gái.', mn: 'Би гурван охинтой.', ar: 'لديّ ثلاث بنات.', src: 11105879 },
  '다섯': { ex: '저는 다섯 개의 언어를 합니다.', rom: 'jeoneun daseot gaeui eoneoreul hamnida.', lo: 'ຂ້ອຍເວົ້າໄດ້ຫ້າພາສາ.', th: 'ฉันพูดได้ห้าภาษา', vi: 'Tôi nói được năm thứ tiếng.', mn: 'Би таван хэлээр ярьдаг.', ar: 'أتحدّث خمس لغات.', src: 6305022 },
  '여섯': { ex: '우리 아버지는 보통 여섯 시에 집에 오십니다.', rom: 'uri abeojineun botong yeoseot sie jibe osimnida.', lo: 'ພໍ່ຂອງຂ້ອຍປົກກະຕິກັບບ້ານຕອນຫົກໂມງ.', th: 'พ่อของฉันปกติกลับบ้านตอนหกโมง', vi: 'Bố tôi thường về nhà lúc sáu giờ.', mn: 'Манай аав ихэвчлэн зургаан цагт гэртээ ирдэг.', ar: 'يعود أبي إلى البيت عادةً في الساعة السادسة.', src: 11083890 },
}
