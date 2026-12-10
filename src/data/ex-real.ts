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
  '안녕하세요': { ex: '안녕하세요, 어떻게 지내세요?', rom: 'annyeonghaseyo, eotteoke jinaeseyo?', lo: 'ສະບາຍດີ, ເຈົ້າເປັນແນວໃດແດ່?', th: 'สวัสดี สบายดีไหม', vi: 'Xin chào, dạo này bạn thế nào?', mn: 'Сайн байна уу, та сайн байна уу?', ar: 'مرحبًا، كيف حالك؟', src: 10603083 },
  '감사합니다': { ex: '정말 감사합니다.', rom: 'jeongmal gamsahamnida.', lo: 'ຂອບໃຈຫຼາຍໆ.', th: 'ขอบคุณมากจริงๆ', vi: 'Thật sự cảm ơn rất nhiều.', mn: 'Үнэхээр их баярлалаа.', ar: 'شكرًا جزيلًا حقًا.', src: 10576533 },
  '미안합니다': { ex: '늦어서 미안합니다.', rom: 'neujeoseo mianhamnida.', lo: 'ຂໍໂທດທີ່ມາຊ້າ.', th: 'ขอโทษที่มาสาย', vi: 'Xin lỗi vì tôi đến muộn.', mn: 'Хоцорсонд уучлаарай.', ar: 'آسف على التأخير.', src: 5548670 },
  '괜찮아요': { ex: '손 들고 질문해도 괜찮아요.', rom: 'son deulgo jilmunhaedo gwaenchanayo.', lo: 'ຍົກມືແລ້ວຖາມກໍໄດ້.', th: 'ยกมือถามได้เลยนะ', vi: 'Bạn có thể giơ tay để đặt câu hỏi.', mn: 'Гараа өргөөд асуулт асууж болно.', ar: 'لا بأس أن ترفع يدك وتسأل.', src: 8533617 },
  '축하해요': { ex: '축하해요!', rom: 'chukahaeyo!', lo: 'ຂໍສະແດງຄວາມຍິນດີ!', th: 'ยินดีด้วย!', vi: 'Chúc mừng!', mn: 'Баяр хүргэе!', ar: 'مبروك!', src: 9414924 },
  '엄마': { ex: '엄마, 미안해요.', rom: 'eomma, mianhaeyo.', lo: 'ແມ່, ຂໍໂທດເດີ້.', th: 'แม่ ขอโทษนะ', vi: 'Mẹ ơi, con xin lỗi.', mn: 'Ээж ээ, уучлаарай.', ar: 'أمي، أنا آسف.', src: 4708228 },
  '아빠': { ex: '아빠는 그 때 집에 없었어요.', rom: 'appaneun geu ttae jibe eopseosseoyo.', lo: 'ຕອນນັ້ນພໍ່ບໍ່ຢູ່ເຮືອນ.', th: 'ตอนนั้นพ่อไม่อยู่บ้าน', vi: 'Lúc đó bố không có ở nhà.', mn: 'Тэр үед аав гэртээ байгаагүй.', ar: 'لم يكن أبي في البيت في ذلك الوقت.', src: 10618448 },
  '할머니': { ex: '오랜만에 할머니를 뵈러 갔습니다.', rom: 'oraenmane halmeonireul boereo gatseumnida.', lo: 'ດົນແລ້ວ ຂ້ອຍຈຶ່ງໄດ້ໄປຢາມແມ່ຕູ້.', th: 'ฉันไปเยี่ยมคุณยายหลังจากไม่ได้เจอกันนาน', vi: 'Lâu lắm rồi tôi mới đi thăm bà.', mn: 'Удаан хугацааны дараа эмээ дээрээ очлоо.', ar: 'ذهبتُ لزيارة جدتي بعد غياب طويل.', src: 13250298 },
  '할아버지': { ex: '할아버지는 아침 일찍 일어나셔요.', rom: 'harabeojineun achim iljjik ireonasyeoyo.', lo: 'ພໍ່ຕູ້ຕື່ນແຕ່ເຊົ້າ.', th: 'คุณปู่ตื่นแต่เช้า', vi: 'Ông dậy sớm vào buổi sáng.', mn: 'Өвөө өглөө эрт босдог.', ar: 'يستيقظ جدي مبكرًا في الصباح.', src: 13250260 },
}
