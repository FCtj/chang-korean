// 처음 온 사람(로그인 안 함)에게 보여 주는 소개 장면 — 인스타 스토리처럼 5장면이 저절로 넘어감 (모든 판)
// ① 인사 말풍선 ② 카드 뒤집기 + 외웠어요 +1⭐ ③ 랭킹 시상대 ④ 인증서 도장 쾅 ⑤ 시작하기
// 오른쪽을 누르면 다음 · 왼쪽은 이전 · 건너뛰기. 한 번 보면 이 기기에서는 다시 안 나옴 (seenSplash)
// 글자는 아직 언어를 고르기 전이라 폰 언어로 (한국어판), 판은 한국어. 움직임 줄이기 설정이면 움직임 없이
import { useEffect, useMemo, useState } from 'react'
import { EDITION, ED_INFO, IS_KO } from '../edition'
import { makeT, type UiLang } from '../i18n'
import { backendReady, FB_LOGIN_ON, signInPreferred, useProviders } from '../backend'
import { Elephant } from '../ui'

const KEY = 'ck-splash-seen'
export function seenSplash(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
function markSeen() {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    /* 사생활 보호 창 등 — 다음에 또 보여도 괜찮음 */
  }
}

/** 한국어판: 언어를 고르기 전이라 폰 언어로 (모르는 말이면 라오어 — 처음 화면과 같음) */
function guessLang(): UiLang {
  if (!IS_KO) return 'ko'
  try {
    const langs = (navigator.languages?.length ? navigator.languages : [navigator.language || '']).map((l) => l.toLowerCase())
    for (const l of langs) for (const c of ['lo', 'th', 'vi', 'mn', 'ar', 'ko', 'en'] as const) if (l.startsWith(c)) return c
  } catch {
    /* 무시 */
  }
  return 'lo'
}

// 판마다: 인사 말풍선 · 카드(앞 = 배울 말, 뒤 = 뜻) · 도장 글자
const HELLO: Record<string, string[]> = {
  ko: ['안녕하세요', 'ສະບາຍດີ', 'สวัสดี', 'Xin chào', 'Сайн уу', 'مرحبا'],
  ja: ['こんにちは', '안녕하세요', 'ありがとう', 'すごい!', 'がんばって'],
  en: ['Hello!', '안녕하세요', 'Thank you', 'Nice!', 'Good job'],
  lo: ['ສະບາຍດີ', '안녕하세요', 'ຂອບໃຈ', 'ແຊບຫຼາຍ!', 'ສູ້ໆ'],
}
const THANKS: Record<string, string> = { lo: 'ຂອບໃຈ', th: 'ขอบคุณ', vi: 'Cảm ơn', mn: 'Баярлалаа', ar: 'شكرًا', en: 'Thank you', ko: 'Thank you' }
function cardOf(lang: UiLang): { front: string; read?: string; back: string; emoji: string } {
  if (EDITION === 'ja') return { front: 'ありがとう', read: '아리가토-', back: '고마워요', emoji: '🙏' }
  if (EDITION === 'en') return { front: 'Thank you', read: '땡큐', back: '고마워요', emoji: '🙏' }
  if (EDITION === 'lo') return { front: 'ຂອບໃຈ', read: '컵짜이', back: '고마워요', emoji: '🙏' }
  return { front: '고마워요', back: THANKS[lang] ?? 'Thank you', emoji: '🙏' }
}
const STAMP = EDITION === 'ja' ? 'よくできました' : EDITION === 'en' ? 'WELL DONE' : '참 잘했어요'
const PODIUM = IS_KO
  ? [
      { who: '🇹🇭', h: 62 },
      { who: '🇱🇦', h: 92, top: true },
      { who: '🇻🇳', h: 46 },
    ]
  : [
      { who: '🦊', h: 62 },
      { who: '🐘', h: 92, top: true },
      { who: '🐰', h: 46 },
    ]

const SCENE_MS = 3200
const SCENES = 5

export default function Splash({ onDone }: { onDone: () => void }) {
  const lang = useMemo(guessLang, [])
  const { t } = useMemo(() => makeT(lang), [lang])
  const providers = useProviders()
  const [i, setI] = useState(0)
  const card = cardOf(lang)
  const last = i === SCENES - 1

  useEffect(() => {
    if (last) return
    const id = setTimeout(() => setI((n) => Math.min(SCENES - 1, n + 1)), SCENE_MS)
    return () => clearTimeout(id)
  }, [i, last])

  const done = () => {
    markSeen()
    onDone()
  }
  const tap = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const left = e.clientX - r.left < r.width / 3
    setI((n) => (lang === 'ar' ? !left : left) ? Math.max(0, n - 1) : Math.min(SCENES - 1, n + 1))
  }
  const titles = [t('sp1'), t('sp2'), t('sp3'), t('sp4'), t('sp5')]
  const canLogin = backendReady && (FB_LOGIN_ON || providers.kakao)

  return (
    <div className="sp" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
      <div className="sp-top">
        <div className="sp-bars" aria-hidden="true">
          {Array.from({ length: SCENES }, (_, n) => (
            <span key={n} className="sp-bar">
              <i key={n === i ? `run-${i}` : n} className={n < i ? 'done' : n === i ? 'run' : ''} style={{ animationDuration: `${n === SCENES - 1 ? 600 : SCENE_MS}ms` }} />
            </span>
          ))}
        </div>
        {!last && (
          <button className="sp-skip" onClick={() => setI(SCENES - 1)}>
            {t('spSkip')}
          </button>
        )}
      </div>

      <div className="sp-stage" onClick={tap} role="presentation">
        <div key={i} className={`sp-scene sp-s${i + 1}`}>
          {i === 0 && (
            <>
              <Elephant size={150} acc="bow" mood="happy" className="sp-hello-mascot" />
              {HELLO[EDITION].map((h, n) => (
                <span key={h} className={`sp-bubble b${n + 1}`} style={{ animationDelay: `${0.25 + n * 0.28}s` }}>
                  {h}
                </span>
              ))}
            </>
          )}
          {i === 1 && (
            <>
              <div className="sp-card">
                <div className="sp-card-in">
                  <div className="sp-face sp-front">
                    <span className="sp-sound" aria-hidden="true">
                      🔊<i />
                      <i />
                    </span>
                    <b>{card.front}</b>
                    {card.read && <small>{card.read}</small>}
                  </div>
                  <div className="sp-face sp-back">
                    <span className="sp-card-emoji">{card.emoji}</span>
                    <b>{card.back}</b>
                  </div>
                </div>
              </div>
              <span className="sp-got">✓ {t('memorized')}</span>
              <span className="sp-plus">+1 ⭐</span>
            </>
          )}
          {i === 2 && (
            <>
              <Counter to={128} />
              <div className="sp-podium">
                {PODIUM.map((p, n) => (
                  <div key={n} className={p.top ? 'sp-col top' : 'sp-col'} style={{ ['--h' as string]: `${p.h}%`, animationDelay: `${0.15 + n * 0.2}s` }}>
                    {p.top && <span className="sp-crown">👑</span>}
                    <span className="sp-who">{p.who}</span>
                    <span className="sp-place">{p.top ? 1 : n === 0 ? 2 : 3}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          {i === 3 && (
            <>
              <div className="sp-cert">
                <span className="sp-cert-head">🏅 CERTIFICATE</span>
                <span className="sp-line w80" />
                <span className="sp-line w60" />
                <span className="sp-cert-name">⭐ 128 · 🔥 6</span>
                <span className="sp-line w70" />
                <span className="sp-stamp">{STAMP}</span>
              </div>
              {['🎉', '✨', '⭐', '🎊', '💖', '✨'].map((c, n) => (
                <span key={n} className={`sp-conf c${n + 1}`}>
                  {c}
                </span>
              ))}
            </>
          )}
          {i === 4 && (
            <>
              <span className="sp-ring" aria-hidden="true" />
              <Elephant size={170} acc="grad" mood="happy" className="sp-end-mascot" />
              <span className="sp-app">{ED_INFO.app}</span>
              <span className="sp-tag">{IS_KO && lang !== 'ko' ? '' : ED_INFO.tagline}</span>
            </>
          )}
        </div>
      </div>

      <h1 key={`t${i}`} className="sp-title">
        {titles[i]}
      </h1>

      <div className="sp-cta">
        <button className={last ? 'btn btn-pink btn-block btn-big sp-go pulse' : 'btn btn-pink btn-block btn-big sp-go'} onClick={done}>
          ▶ {t('spStart')}
        </button>
        {canLogin && (
          <button
            className="link-btn center sp-login"
            onClick={() => {
              markSeen()
              signInPreferred()
            }}
          >
            {FB_LOGIN_ON ? t('haveAccount') : `💬 ${t('kakaoLogin')}`}
          </button>
        )}
      </div>
    </div>
  )
}

/** ⭐ 점수가 0 → to 로 올라감 */
function Counter({ to }: { to: number }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    const t0 = performance.now()
    let raf = 0
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 1600)
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return <span className="sp-score num">⭐ {n.toLocaleString()}</span>
}
