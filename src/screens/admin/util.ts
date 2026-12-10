// 🛠️ 관리자 화면 공용: 숫자 · 날짜 모양, 나라 · 코스 · 목적 이름
import { NATIVE_INFO } from '../../i18n'
import { COURSES } from '../../data/courses'
import { findTrack } from '../../data/tracks'
import { ED } from '../../edition'
import { COUNTRIES } from '../../backend'

export const PROVIDER: Record<string, string> = { kakao: '💬 카카오', facebook: '📘 Facebook', email: '✉️ 이메일' }
export const APP_LABEL: Record<string, string> = { ko: '🇰🇷 한국어판', ja: '🇯🇵 일본어판', en: '💼 영어판', lo: '🇱🇦 라오스어판' }


export const fmtNum = (n: number) => Math.round(n).toLocaleString('ko')
export const fmtDur = (sec: number) => {
  const m = Math.round(sec / 60)
  if (m < 60) return `${m}분`
  const h = Math.floor(m / 60)
  return `${h}시간 ${m % 60 ? `${m % 60}분` : ''}`.trim()
}
/** 큰 숫자 타일용: 100시간부터는 분을 뺌 */
export const fmtDurBig = (sec: number) => (sec >= 360000 ? `${fmtNum(Math.round(sec / 3600))}시간` : fmtDur(sec))
export const fmtDay = (iso: string) => {
  const [, mo, d] = iso.slice(0, 10).split('-')
  return `${Number(mo)}/${Number(d)}`
}
export function ago(iso: string | null): string {
  if (!iso) return '기록 없음'
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (min < 60) return `${min}분 전`
  if (min < 60 * 24) return `${Math.round(min / 60)}시간 전`
  return `${Math.round(min / 1440)}일 전`
}
export const countryLabel = (code: string) => {
  const c = COUNTRIES.find((x) => x.code === code)
  return c ? `${c.flag} ${c.ko}` : code === 'ZZ' ? '🌏 기타' : /^[A-Z]{2}$/.test(code) ? `${flagOf(code)} ${regionKo(code)}` : code
}
export const regionKo = (code: string) => {
  try {
    return new Intl.DisplayNames(['ko'], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}
export const flagOf = (code: string | null) => (code && /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '')
/** 접속 위치: "🇱🇦 Vientiane" (IP로 추정한 대략적인 위치) */
export const placeLabel = (country: string | null, city: string | null) => [flagOf(country), city || country || ''].filter(Boolean).join(' ') || '위치 모름'
export const nativeLabel = (id: string) => {
  const n = NATIVE_INFO.find((x) => x.id === id)
  return n ? `${n.flag} ${n.name}` : '응답 없음'
}
export const courseLabel = (id: string, level?: number | null) => {
  const c = COURSES.find((x) => x.id === id)
  const name = c ? c.title.ko : id
  return id === 'topik' && level ? `TOPIK ${level}급` : name
}
/** 첫 화면 '공부 중인 코스': 판은 'ja:topik' 처럼 앱 이름이 붙어 옴 */
export const courseLabelAll = (k: string) => {
  const i = k.indexOf(':')
  if (i < 0) return courseLabel(k)
  const app = k.slice(0, i)
  const c = k.slice(i + 1)
  return `${APP_LABEL[app] ?? app} · ${c === 'topik' ? '레벨 코스' : c === 'job' ? '생활·학교 코스' : c}`
}

/** 🎯 배우는 목적 (한국어판): 목적별 · 나라별 · 조합 · 목적별로 고른 코스 — 로그인한 계정 + 로그인 안 한 기기 */
export const PURPOSE_LABEL: Record<string, string> = {
  work: '💼 한국에서 일하기',
  parttime: '🍜 식당·가게 알바',
  citizen: '🇰🇷 국적·영주 준비',
  travel: '✈️ 한국 여행',
  school: '🎓 학교·시험',
  kpop: '🎤 K-POP·드라마',
  family: '👨‍👩‍👧 가족·친구와 대화',
  life: '🏠 (라오스어판) 라오스에서 생활',
  interpret: '🗣️ (라오스어판) 통역·전문',
}
export const PURPOSE_SHORT: Record<string, string> = { work: '💼 일', parttime: '🍜 알바', citizen: '🇰🇷 국적', travel: '✈️ 여행', school: '🎓 학교', kpop: '🎤 K-POP', family: '👨‍👩‍👧 가족', life: '🏠 생활', interpret: '🗣️ 통역' }
export const purposeIcon = (k: string) => PURPOSE_SHORT[k] ?? k
export type PApp = 'ko' | 'ja' | 'en' | 'lo'
/** 판(라오스어 · 일본어 · 영어)의 목적 이름 — 그 판의 '어디에 쓰실 거예요?' 고르기 (src/edition.ts) */
export const purposeLabelOf = (app: PApp) => (k: string) => {
  if (app === 'ko') return PURPOSE_LABEL[k] ?? k
  const p = ED[app].purposes?.find((x) => x.id === k)
  return p ? `${p.icon} ${p.label}` : k
}
export const purposeIconOf = (app: PApp) => (k: string) => {
  if (app === 'ko') return purposeIcon(k)
  const p = ED[app].purposes?.find((x) => x.id === k)
  return p ? `${p.icon} ${p.label.split(/[·\s]/)[0]}` : k
}
/** 판 코스 글자(job:daily-7 · topik:2) → 그 판의 코스 이름 */
export const coursePrettyOf = (app: PApp) => (k: string) => {
  if (app === 'ko') return coursePretty(k)
  const [c, sub] = k.split(':')
  const info = ED[app]
  if (c === 'job') {
    const n = Number(/daily-(\d+)/.exec(sub ?? '')?.[1] ?? 0)
    const lv = n ? info.daily.levels[n - 1] : undefined
    return lv ? `${lv.icon} ${lv.title}` : `${info.daily.title || '코스'} (${sub ?? ''})`
  }
  if (c === 'topik') return `📘 ${info.exam} ${info.levelLabel(Number(sub) || 1)}`
  return k
}
/** 코스 글자(basic · topik:2 · job:massage · citizen) → 이름 */
export const coursePretty = (k: string) => {
  const [c, sub] = k.split(':')
  if (c === 'topik') return `📝 TOPIK ${sub ?? ''}급`
  if (c === 'job') {
    const tr = findTrack(sub ?? '')
    return tr ? `${tr.icon} ${tr.title.ko}` : `💼 일·알바 (${sub ?? ''})`
  }
  return courseLabel(c)
}
