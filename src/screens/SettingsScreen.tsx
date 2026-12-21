import { useEffect, useState, type ReactNode } from 'react'
import { loc } from '../i18n'
import { ED_INFO, EDITION, IS_KO } from '../edition'
import { MASCOT_EMOJI, mascotOf } from '../mascot'
import { Capacitor } from '@capacitor/core'
import type { Lang, Purpose } from '../data/words'
import { NATIVE_INFO, makeT, nativeInfo } from '../i18n'
import { useApp } from '../ctx'
import type { UiLang } from '../i18n'
import { resetAll, retakeIntro, setLanguage, setSettings, update, useStore, type Direction, type Order } from '../store'
import NativePicker from './NativePicker'
import { ALWAYS_MASK, PUBLIC_PROFILE, SITE_URL } from '../config'
import FeedbackSheet from './Feedback'
import EditionSwitch from './EditionSwitch'
import { GenderPicker, PhotoPicker } from './ProfileFields'
import type { Theme } from '../store'
import { hasVoice, openVoiceInstall, speakText } from '../audio'
import { Avatar, Icon, Segmented, Stepper, Toggle, TopBar } from '../ui'
import { EmailEntry } from './EmailAuth'
import { backendReady, checkAdmin, COUNTRIES, FB_LOGIN_ON, setCountry, signInWithFacebook, signInWithKakao, signOut, useProviders, syncPublicProfile, useAuth, useMyPublic } from '../backend'
import { BackupPanel, DeleteMine } from './GuestBackupUI'


/** 설정 칸 — 설정 탭(메뉴)에서 누르면 그 칸만 있는 화면이 열림 (라우트 'settings') */
export type SettingsSection = 'profile' | 'lang' | 'study' | 'voice' | 'screen' | 'privacy' | 'sources' | 'reset'

/** 설정 탭: 맨 위 내 계정 → 내 설정 · 도움 · 기타 메뉴 (할아버지도 한눈에) */
export default function SettingsScreen() {
  const s = useStore()
  const { t, push, home } = useApp()
  const me = nativeInfo(s.native)
  const [fbOpen, setFbOpen] = useState(false)
  const auth = useAuth()
  const [isAdmin, setIsAdmin] = useState(false)
  useEffect(() => {
    let alive = true
    if (auth.status === 'in') checkAdmin().then((ok) => alive && setIsAdmin(ok))
    else setIsAdmin(false)
    return () => {
      alive = false
    }
  }, [auth.status])
  const go = (section: SettingsSection) => push({ name: 'settings', section })
  const uiInfo = NATIVE_INFO.find((n) => n.id === s.ui)
  const themeLabel = s.themeAuto ? `📱 ${t('themeAuto')}` : s.theme === 'carbon' ? `🌙 ${t('themeCarbon')}` : s.theme === 'ocean' ? `💙 ${t('themeOcean')}` : `🌸 ${t('themeCandy')}`
  const dirLabel = s.settings.direction === 'mix' ? t('dirMix') : s.settings.direction === 'ko2n' ? `${t('korean')} → ${IS_KO ? me.name : '한국어'}` : `${IS_KO ? me.name : '한국어'} → ${t('korean')}`

  return (
    <div className="page settings-menu">
      <h1 className="h1">{t('tabSettings')}</h1>

      {/* 내 계정: 로그인했으면 이름 · 저장 중, 아니면 로그인 버튼 */}
      <section className="panel stg-account">
        {backendReady && auth.status === 'in' && auth.me ? (
          <button className="stg-account-row" onClick={() => go('profile')}>
            <Avatar src={auth.me.avatar} name={auth.me.name} size={52} />
            <span className="stg-account-body">
              <span className="account-name">{auth.me.name}</span>
              <span className="note">☁️ {t('syncOn')}</span>
            </span>
            <Icon name="next" size={20} />
          </button>
        ) : (
          <>
            <button className="stg-account-row" onClick={() => go('profile')}>
              <Avatar src={s.photo} name={s.nickname} size={52} />
              <span className="stg-account-body">
                <span className="account-name">{s.nickname || t('account')}</span>
                <span className="note">{MASCOT_EMOJI[mascotOf(s.country)]} {t('account')}</span>
              </span>
              <Icon name="next" size={20} />
            </button>
            {backendReady && (
              <>
                <LoginButtons />
                <p className="note">{t(PUBLIC_PROFILE ? 'fbLoginHint' : 'fbLoginPlain')}</p>
              </>
            )}
          </>
        )}
      </section>

      {isAdmin && (
        <button className="stg-row stg-admin" onClick={() => push({ name: 'admin' })}>
          <span className="stg-row-icon" aria-hidden="true">🛠️</span>
          <span className="stg-row-body">
            <span className="stg-row-title">관리자 · 사용 현황</span>
          </span>
          <Icon name="next" size={20} />
        </button>
      )}

      <EditionSwitch />

      <SetGroup title={t('groupMine')}>
        <SetRow icon="👤" title={t('account')} value={IS_KO ? `${COUNTRIES.find((c) => c.code === s.country)?.flag ?? ''} ${s.nickname}`.trim() : s.nickname} onClick={() => go('profile')} />
        {IS_KO && <SetRow icon="🌏" title={t('langs')} value={`${me.flag} ${me.name}${uiInfo && s.ui !== s.native ? ` · ${t('uiLang')} ${uiInfo.flag}` : s.ui === 'ko' ? ` · ${t('uiLang')} 🇰🇷` : s.ui === 'en' ? ` · ${t('uiLang')} 🇬🇧` : ''}`} onClick={() => go('lang')} />}
        <SetRow icon="📖" title={t('study')} value={`${t('cardSec')} ${s.settings.cardSec}${t('sec')} · ${dirLabel}`} onClick={() => go('study')} />
        <SetRow icon="🔊" title={t('voice')} onClick={() => go('voice')} />
        <SetRow icon="🎨" title={t('screenLook')} value={themeLabel} onClick={() => go('screen')} />
      </SetGroup>

      <SetGroup title={t('groupHelp')}>
        <SetRow icon="✉️" title={t('fbTitle')} onClick={() => setFbOpen(true)} />
        {/* 번역 검수(원어민이 라오 · 태국 · 베트남 · 몽골 · 아랍어 뜻 확인)는 한국어판 것 — 다른 판에는 그 번역이 없음 */}
        {IS_KO && <SetRow icon="🔍" title={t('reviewTitle')} onClick={() => push({ name: 'review' })} />}
        {!IS_KO && <SetRow icon="📚" title={t('wordSources')} onClick={() => go('sources')} />}
        <SetRow icon="🔒" title={t('privacyMore')} onClick={() => go('privacy')} />
      </SetGroup>
      {fbOpen && <FeedbackSheet onClose={() => setFbOpen(false)} />}

      <SetGroup title={t('groupEtc')}>
        {/* 한국어판 = 기초 코스 수준 테스트 · 다른 판 = 처음에 본 실력 테스트를 다시 (예전에는 한국어판 테스트가 떴음) */}
        <SetRow
          icon="✏️"
          title={t('retakeTest')}
          onClick={() => {
            if (IS_KO) return push({ name: 'placement' })
            home('learn')
            retakeIntro()
          }}
        />
        <SetRow icon="🗑️" title={t('reset')} danger onClick={() => go('reset')} />
      </SetGroup>

      <DeleteMine t={t} onDone={() => home('learn')} />
      <p className="foot-note">
        {ED_INFO.app} v{__APP_VERSION__} (MVP) · {IS_KO ? t('contentDraft') : '뜻 · 예문은 검수 전 초안이에요'}
      </p>
    </div>
  )
}

function SetGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="stg-group">
      <h2 className="stg-group-title">{title}</h2>
      <div className="stg-group-box">{children}</div>
    </section>
  )
}

function SetRow({ icon, title, value, danger, onClick }: { icon: string; title: string; value?: string; danger?: boolean; onClick: () => void }) {
  return (
    <button className={danger ? 'stg-row danger' : 'stg-row'} onClick={onClick}>
      <span className="stg-row-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="stg-row-body">
        <span className="stg-row-title">{title}</span>
        {value && <span className="stg-row-value">{value}</span>}
      </span>
      <Icon name="next" size={20} />
    </button>
  )
}

/** 설정 칸 화면 (메뉴에서 누르면 열림 · 위 ← 로 돌아감) */
export function SettingsSub({ section }: { section: SettingsSection }) {
  const { t } = useApp()
  const title: Record<SettingsSection, string> = {
    profile: `👤 ${t('account')}`,
    lang: `🌏 ${t('langs')}`,
    study: `📖 ${t('study')}`,
    voice: `🔊 ${t('voice')}`,
    screen: `🎨 ${t('screenLook')}`,
    privacy: `🔒 ${t('privacyMore')}`,
    sources: `📚 ${t('wordSources')}`,
    reset: `🗑️ ${t('reset')}`,
  }
  return (
    <div className="screen">
      <TopBar title={title[section]} />
      <div className="page">
        {section === 'profile' && <ProfileSection />}
        {section === 'lang' && <LangSection />}
        {section === 'study' && <StudySection />}
        {section === 'voice' && <VoiceSection />}
        {section === 'screen' && <ScreenSection />}
        {section === 'privacy' && <PrivacySection />}
        {section === 'sources' && <SourcesSection />}
        {section === 'reset' && <ResetSection />}
      </div>
    </div>
  )
}

/** 👤 내 정보: 로그인 · 이름 · 사진 · 성별 · 나라 · 배우는 목적 */
function ProfileSection() {
  const s = useStore()
  const { t } = useApp()
  const auth = useAuth()
  const [name, setName] = useState(s.nickname)
  // 로그인·로그아웃으로 이름이 바뀌면 입력 칸도 따라감
  useEffect(() => setName(s.nickname), [s.nickname])
  return (
    <>
      <section className="panel form">
        {backendReady &&
          (auth.status === 'in' && auth.me ? (
            <div className="account-row">
              <Avatar src={auth.me.avatar} name={auth.me.name} size={48} />
              <div className="account-body">
                <div className="account-name">{auth.me.name}</div>
                <div className="note">☁️ {t('syncOn')}</div>
              </div>
              <button className="btn btn-soft sm" onClick={() => signOut()}>
                {t('logout')}
              </button>
            </div>
          ) : (
            <>
              <LoginButtons />
              <p className="note">{t(PUBLIC_PROFILE ? 'fbLoginHint' : 'fbLoginPlain')}</p>
            </>
          ))}
        {auth.status !== 'in' && (
          <div className="field">
            <label htmlFor="nick-edit">{t('nickname')}</label>
            <input
              id="nick-edit"
              className="input"
              maxLength={16}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => name.trim() && update((st) => ({ ...st, nickname: name.trim() }))}
            />
          </div>
        )}
        <div className="field">
          <span className="label">{t('photo')}</span>
          <PhotoPicker name={auth.me?.name ?? s.nickname} />
        </div>
        <div className="field">
          <span className="label">{t('gender')}</span>
          <GenderPicker />
        </div>
        {IS_KO && (
          <div className="field">
            <span className="label">{t('country')}</span>
            <div className="country-chips" role="radiogroup" aria-label={t('country')}>
              {COUNTRIES.map((c) => (
                <button key={c.code} role="radio" aria-checked={s.country === c.code} className={s.country === c.code ? 'cchip on' : 'cchip'} onClick={() => setCountry(c.code)}>
                  <span className="flag">{c.flag}</span> {loc(c, s.ui)}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
      {IS_KO && (
        <section className="panel form">
          <h2 className="h3">🎯 {t('myPurpose')}</h2>
          <PurposePicker ui={s.ui} value={s.purposes} onChange={(purposes) => update((st) => ({ ...st, purposes }))} />
        </section>
      )}
    </>
  )
}

/** 🌏 언어: 뜻 언어(내 언어) · 화면 언어 */
function LangSection() {
  const s = useStore()
  const { t } = useApp()
  return (
    <>
      <section className="panel form">
        <h2 className="h3">🌏 {t('myLang')}</h2>
        <NativePicker value={s.native} onChange={(n) => setLanguage(n)} />
        <p className="note">{t('myLangHint')}</p>
        {(s.native === 'vi' || (s.native === 'mn' && s.ui === 'mn')) && <p className="note beta-note">🧪 {t('viBetaNote')}</p>}
      </section>
      <section className="panel form">
        <h2 className="h3">📱 {t('uiLang')}</h2>
        <Segmented<UiLang>
          name={t('uiLang')}
          value={s.ui}
          onChange={(l) => update((st) => ({ ...st, ui: l }))}
          options={[
            // 화면 언어만 바뀜 (단어 뜻 언어는 위의 '내 언어')
            ...NATIVE_INFO.map((n) => ({ id: n.id as UiLang, label: `${n.flag} ${n.name}` })),
            { id: 'en', label: '🇬🇧 English' },
            { id: 'ko', label: '🇰🇷 한국어' },
          ]}
        />
      </section>
    </>
  )
}

/** 📖 공부 방법: 카드 넘김 · 방향 · 순서 · 자동 발음 · 문제 시간 */
function StudySection() {
  const s = useStore()
  const { t } = useApp()
  const me = nativeInfo(s.native)
  return (
    <section className="panel form">
      <div className="quick-row">
        <span className="quick-label">{t('cardSec')}</span>
        <Stepper value={s.settings.cardSec} min={1} max={10} onChange={(cardSec) => setSettings({ cardSec })} format={(v) => `${v}${t('sec')}`} />
      </div>
      <Toggle id="set-faster" label={t('autoFaster')} on={s.settings.autoFaster} onChange={(autoFaster) => setSettings({ autoFaster })} />
      <div className="field">
        <span className="label">{t('direction')}</span>
        <Segmented<Direction>
          name={t('direction')}
          value={s.settings.direction}
          onChange={(direction) => setSettings({ direction })}
          options={[
            { id: 'ko2n', label: `${t('korean')} → ${IS_KO ? t(me.key) : '한국어'}` },
            { id: 'n2ko', label: `${IS_KO ? t(me.key) : '한국어'} → ${t('korean')}` },
            { id: 'mix', label: t('dirMix') },
          ]}
        />
      </div>
      <div className="field">
        <span className="label">{t('order')}</span>
        <Segmented<Order>
          name={t('order')}
          value={s.settings.order}
          onChange={(order) => setSettings({ order })}
          options={[
            { id: 'seq', label: t('orderSeq') },
            { id: 'random', label: t('orderRandom') },
          ]}
        />
      </div>
      <Toggle id="set-speak" label={t('autoSpeak')} on={s.settings.autoSpeak} onChange={(autoSpeak) => setSettings({ autoSpeak })} />
      {EDITION !== 'en' && <Toggle id="set-bigpron" label={IS_KO ? t('bigPron') : '한글 발음 크게 보기'} on={!!s.settings.pronBig} onChange={(pronBig) => setSettings({ pronBig })} />}
      <div className="quick-row">
        <span className="quick-label">{t('quizSec')}</span>
        <Stepper value={s.settings.quizSec} min={0} max={20} onChange={(quizSec) => setSettings({ quizSec })} format={(v) => (v === 0 ? t('noLimit') : `${v}${t('sec')}`)} />
      </div>
    </section>
  )
}

/** 🔊 소리: 이 폰에 한국어 · 내 언어 음성이 있는지 + 들어 보기 */
function VoiceSection() {
  const s = useStore()
  const { t } = useApp()
  const me = nativeInfo(s.native)
  const [voices, setVoices] = useState<Partial<Record<Lang, boolean | null>>>({})
  const voiceLangs: { lang: Lang; name: string; sample: string }[] = IS_KO
    ? [
        { lang: 'ko', name: '한국어', sample: '안녕하세요' },
        { lang: s.native, name: me.name, sample: me.hello },
      ]
    : [{ lang: 'ko', name: ED_INFO.lang, sample: EDITION === 'ja' ? 'こんにちは' : EDITION === 'lo' ? 'ສະບາຍດີ' : 'Hello! Nice to meet you.' }]
  useEffect(() => {
    let alive = true
    ;(['ko', s.native] as const).forEach((l) => hasVoice(l).then((ok) => alive && setVoices((v) => ({ ...v, [l]: ok }))))
    return () => {
      alive = false
    }
  }, [s.native])
  return (
    <section className="panel form">
      {voiceLangs.map(({ lang: l, name, sample }) => (
        <div key={l} className="voice-row">
          <span className="voice-name">{name}</span>
          {EDITION === 'lo' && l === 'ko' ? (
            // 라오스어판: 기기 음성이 없어도 미리 만든 원어민 소리(Azure)로 나옴
            <span className="chip chip-mint">원어민 소리</span>
          ) : (
            <span className={voices[l] ? 'chip chip-mint' : 'chip'}>{voices[l] == null ? '…' : voices[l] ? t('voiceOk') : t('voiceMissing')}</span>
          )}
          <button className="btn btn-soft sm" onClick={() => speakText(sample, l)}>
            <Icon name="speaker" size={16} /> {t('test')}
          </button>
        </div>
      ))}
      {Capacitor.isNativePlatform() && EDITION !== 'lo' && voices.ko === false && (
        <button className="btn btn-soft btn-block" onClick={openVoiceInstall}>
          {t('installVoice')}
        </button>
      )}
    </section>
  )
}

/** 🎨 화면: 밝게 · 어둡게 · 폰 설정 따라 */
function ScreenSection() {
  const s = useStore()
  const { t } = useApp()
  return (
    <section className="panel form">
      <Segmented<Theme | 'auto'>
        name={t('theme')}
        value={s.themeAuto ? 'auto' : s.theme}
        onChange={(v) => update((st) => (v === 'auto' ? { ...st, themeAuto: true } : { ...st, theme: v, themeAuto: false }))}
        options={[
          { id: 'candy', label: `🌸 ${t('themeCandy')}` },
          // 💙 블루: 한국어판부터 (다른 판은 디자인을 다듬은 뒤)
          ...(IS_KO ? [{ id: 'ocean' as const, label: `💙 ${t('themeOcean')}` }] : []),
          { id: 'carbon', label: `🌙 ${t('themeCarbon')}` },
          { id: 'auto', label: `📱 ${t('themeAuto')}` },
        ]}
      />
    </section>
  )
}

/** 🔒 개인정보: 남에게 보이는 이름·사진 + 개인정보처리방침 · 데이터 삭제 안내 */
function PrivacySection() {
  const s = useStore()
  const { t } = useApp()
  const pub = useMyPublic()
  return (
    <>
      {PUBLIC_PROFILE && (
        <section className="panel form">
          <div className="field">
            <span className="label">👀 {t('publicLook')}</span>
            <div className="public-preview">
              <Avatar pub src={pub.avatar} name={pub.name} size={40} />
              <span className="public-name">{pub.name}</span>
            </div>
            {ALWAYS_MASK ? (
              <p className="note mask-note">🧪 {t('maskAlways')}</p>
            ) : (
              <Toggle
                id="set-hide-name"
                label={t('hideName')}
                on={s.hideName}
                onChange={(on) => {
                  update((st) => ({ ...st, hideName: on }))
                  syncPublicProfile()
                }}
              />
            )}
            <Toggle
              id="set-hide-photo"
              label={t('hidePhoto')}
              on={s.hidePhoto}
              onChange={(on) => {
                update((st) => ({ ...st, hidePhoto: on }))
                syncPublicProfile()
              }}
            />
            <p className="note">{t('hideHint')}</p>
          </div>
        </section>
      )}
      <BackupPanel t={t} />
      <section className="panel form">
        <a className="btn btn-soft btn-block" href={`${SITE_URL}privacy.html`} target="_blank" rel="noopener noreferrer">
          📄 {t('privacyPolicy')}
        </a>
        <a className="btn btn-soft btn-block" href={`${SITE_URL}delete-data.html`} target="_blank" rel="noopener noreferrer">
          🗑️ {t('dataDeletion')}
        </a>
      </section>
    </>
  )
}

/** 📚 단어 출처 (일본어·영어·라오스어판) */
function SourcesSection() {
  return (
    <section className="panel form ed-sources">
      <ul className="note">
        {ED_INFO.sources.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </section>
  )
}

/** 🗑️ 학습 기록 지우기: 한 번 더 눌러야 지워짐 */
function ResetSection() {
  const { t, home } = useApp()
  const [confirm, setConfirm] = useState(false)
  return (
    <section className="panel form">
      <button
        className={confirm ? 'btn btn-danger btn-block' : 'btn btn-soft btn-block'}
        onClick={() => {
          if (confirm) {
            resetAll()
            setConfirm(false)
            home('learn')
          } else setConfirm(true)
        }}
      >
        {confirm ? t('resetConfirm') : t('reset')}
      </button>
    </section>
  )
}

const PURPOSES: { id: Purpose; icon: string; key: 'pWork' | 'pParttime' | 'pCitizen' | 'pTravel' | 'pSchool' | 'pKpop' | 'pFamily' }[] = [
  { id: 'work', icon: '💼', key: 'pWork' },
  { id: 'parttime', icon: '🍜', key: 'pParttime' },
  { id: 'citizen', icon: '🇰🇷', key: 'pCitizen' },
  { id: 'travel', icon: '✈️', key: 'pTravel' },
  { id: 'school', icon: '🎓', key: 'pSchool' },
  { id: 'kpop', icon: '🎤', key: 'pKpop' },
  { id: 'family', icon: '👨‍👩‍👧', key: 'pFamily' },
]

/** 배우는 목적 고르기 (여러 개) */
export function PurposePicker({ ui, value, onChange, big = false }: { ui: UiLang; value: Purpose[]; onChange: (v: Purpose[]) => void; big?: boolean }) {
  const { t } = makeT(ui)
  return (
    <div className={big ? 'purpose-grid big' : 'purpose-grid'} role="group" aria-label={t('myPurpose')}>
      {PURPOSES.map((p) => {
        const on = value.includes(p.id)
        return (
          <button key={p.id} className={on ? 'purpose on' : 'purpose'} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])}>
            <span className="purpose-icon" aria-hidden="true">{p.icon}</span>
            <span className="purpose-label">{t(p.key)}</span>
            {on && <span className="purpose-check" aria-hidden="true">✓</span>}
          </button>
        )
      })}
    </div>
  )
}

/** 로그인 버튼: 서버에 켜져 있는 방법만 (카카오는 Supabase 대시보드에서 켜면 나타남). 일본어·영어판은 카카오 먼저 */
export function LoginButtons({ big = false, before }: { big?: boolean; before?: () => void }) {
  const { t } = useApp()
  const p = useProviders()
  const kakao = p.kakao ? (
    <button key="kakao" className="kakao-btn kakao-sub" onClick={() => {
        before?.()
        signInWithKakao()
      }}>
      <svg className="kakao-logo" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path d="M12 3.5C6.75 3.5 2.5 6.86 2.5 11c0 2.65 1.75 4.98 4.38 6.31l-.9 3.33c-.08.3.26.54.52.37l3.97-2.63c.5.06 1.01.1 1.53.1 5.25 0 9.5-3.36 9.5-7.48S17.25 3.5 12 3.5Z" fill="#191919" />
      </svg>
      {t('kakaoLogin')}
    </button>
  ) : null
  const fb =
    FB_LOGIN_ON && p.facebook !== false ? (
      <button key="fb" className="fb-btn fb-sub" onClick={() => {
          before?.()
          signInWithFacebook()
        }}>
        <span className="fb-logo" aria-hidden="true">f</span> {t('fbLogin')}
      </button>
    ) : null
  // ✉️ 메일 가입 · 로그인이 대표 단추 (2026-12-01) — 카카오 · Facebook 은 아래 작은 글자 (예전에 그걸로 가입한 사람)
  const email = <EmailEntry key="email" className={big ? 'btn btn-pink btn-block btn-big email-btn' : 'btn btn-pink btn-block email-btn'} before={before} onDone={before} />
  const others = [kakao, fb].filter(Boolean)
  return (
    <div className="login-buttons">
      {email}
      {others.length > 0 && <div className="login-others">{IS_KO ? [fb, kakao] : [kakao, fb]}</div>}
    </div>
  )
}
