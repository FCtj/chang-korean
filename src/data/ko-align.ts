// 한국어판 상황 문장 낱말 맞춤 — tools/i18n/ko-align-build.mjs 가 만듦 (직접 고치지 말 것)
// 문장마다 w = [어절, 사전꼴('' = 어절과 같음), 품사 n 명사 · v 동사 · a 형용사 · d 부사 · m 꾸밈말 · i 인사·감탄 · x 기타]
// lo · th · vi · mn · ar = 어절마다 그 언어 번역 속 같은 뜻 부분 ('' = 없음). 초안 (앱에서 만든 맞춤 — 원어민 검수 필요)
export type KoAlign = { w: [string, string, string][]; lo?: string[]; th?: string[]; vi?: string[]; mn?: string[]; ar?: string[] }
export const KO_ALIGN: Record<string, KoAlign> = {

}
