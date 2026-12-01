// 🌏 다른 언어 배우기: Chang 앱 4개(한국어 · 일본어 · 영어 · 라오스어판) 사이를 바로 오감 — 설정 화면 맨 위 묶음
// 웹은 needslab.co.kr/<판>/ 로 바로 이동 (같은 주소라 로그인이 그대로 이어짐) · 휴대폰 앱은 브라우저로 그 판을 엶
import { Capacitor } from '@capacitor/core'
import { appUrlOf } from '../config'
import { useApp } from '../ctx'
import { EDITION, IS_KO } from '../edition'

const APPS = [
  { ed: 'ko', flag: '🇰🇷', name: 'Chang Korean', desc: 'edKo' },
  { ed: 'ja', flag: '🇯🇵', name: 'Chang Japanese', desc: 'edJa' },
  { ed: 'en', flag: '🇺🇸', name: 'Chang English', desc: 'edEn' },
  { ed: 'lo', flag: '🇱🇦', name: 'Chang Lao', desc: 'edLo' },
] as const

export async function openEdition(ed: string) {
  const url = appUrlOf(ed)
  if (Capacitor.isNativePlatform()) {
    const { Browser } = await import('@capacitor/browser')
    await Browser.open({ url })
  } else location.href = url
}

export default function EditionSwitch() {
  const { t } = useApp()
  const now = IS_KO ? 'ko' : EDITION
  return (
    <section className="stg-group">
      <h2 className="stg-group-title">{t('edSwitch')}</h2>
      <div className="stg-group-box">
        {APPS.map((a) => (
          <button key={a.ed} className={a.ed === now ? 'stg-row ed-row on' : 'stg-row ed-row'} disabled={a.ed === now} aria-current={a.ed === now} onClick={() => openEdition(a.ed)}>
            <span className="stg-row-icon" aria-hidden="true">
              {a.flag}
            </span>
            <span className="stg-row-body">
              <span className="stg-row-title">{a.name}</span>
              <span className="stg-row-value">{t(a.desc)}</span>
            </span>
            {a.ed === now ? <span className="ed-now">{t('edNow')}</span> : <span className="ed-go" aria-hidden="true">↗</span>}
          </button>
        ))}
      </div>
    </section>
  )
}
