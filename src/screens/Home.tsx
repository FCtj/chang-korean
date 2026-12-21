import { useEffect, useState } from 'react'
import { loc } from '../i18n'
import { ED_INFO, EDITION, IS_KO } from '../edition'
import { hasVoice, openVoiceInstall } from '../audio'
import { Capacitor } from '@capacitor/core'
import { TIERS, PACKS, PROMO_QUESTIONS, type Round } from '../data/words'
import { useApp } from '../ctx'
import { courseUnits, currentCourse, currentJobTrack, unitPassed, update, currentTierNo, isPromoOpen, isQuizOpen, isRoundOpen, isStepKnown, isTierOpen, nextUnit, recommendedPacks, stepKnownCount, stepOf, stepSizesOf, rankOf, streakOf, todayKey, useStore, STAMPS_PER_TICKET } from '../store'
import { Avatar, Elephant, Icon, ProgressBar, TIER_ACC, TopBar, pastel, shuffle, useCountUp } from '../ui'
import { backendReady, useAuth } from '../backend'
import { GenderPicker } from './ProfileFields'
import { findTrack } from '../data/tracks'
import { COURSES, findCourse, jobTrack, topikTrack } from '../data/courses'
import { nextShopItem } from '../data/shop'
import DailyMissions from './DailyMissions'
import { COMMUNITY_ENABLED, POINTS_ENABLED, RANKING_ENABLED, SCORE_SHOWN, SIMPLE_MODE } from '../config'
import { unitProgress } from './UnitList'
import { CourseSheet, courseProgress } from './CoursePicker'
import { RewardTicker } from './RecentRewards'
import { MASCOT_EMOJI, RANK_ANIMALS, mascotOf, rankAnimal, rankAnimalNo, rankStars, tierName } from '../mascot'
import { RankAnimal } from '../rankAnimals'
import { HomeBackupAsk } from './GuestBackupUI'

export default function Home() {
  const s = useStore()
  const { t, tf, ui, push, home } = useApp()
  // 내 계급 1~20 = 기초 과정 단계 또는 외운 단어 수 (rankOf)
  const rank = rankOf(s)
  const cur = nextUnit(s)
  const course = currentCourse(s)
  const mascot = mascotOf(s.country)
  const [sheet, setSheet] = useState(false)
  const stampedToday = s.stamps.includes(todayKey())
  const cardStamps = s.stamps.length % STAMPS_PER_TICKET
  const auth = useAuth()
  // 교환소가 꺼져 있으면 ⭐ = 이번 달 랭킹 점수 (랭킹이 달마다 새로 시작)
  const streak = streakOf(s.studyDays)
  const [pts, bump] = useCountUp(SIMPLE_MODE && POINTS_ENABLED ? s.totalPoints : s.monthPoints)

  return (
    <div className="page">
      <header className="home-head">
        <span className="head-avatar">
          <Elephant size={68} acc={TIER_ACC[rankAnimalNo(rank) - 1]} />
          {(auth.me?.avatar || s.photo) && (
            <span className="head-photo">
              <Avatar src={auth.me?.avatar || s.photo} name={auth.me?.name ?? s.nickname} size={30} />
            </span>
          )}
        </span>
        <div className="home-head-text">
          <div className="home-hi">{tf('hi', s.nickname)}</div>
          {IS_KO && <div className="tier-tag">
            <RankAnimal tier={rankAnimalNo(rank)} size={24} className="tier-tag-animal" />
            {tf('tierN', rank)} · {loc(rankAnimal(rank).name, ui)} <span className="rank-stars">{rankStars(rank)}</span>
          </div>}
        </div>
        <div className="pills">
          {(POINTS_ENABLED || SCORE_SHOWN) &&
            (RANKING_ENABLED && !POINTS_ENABLED ? (
              <button className={bump ? 'pill pill-butter num bump pill-btn' : 'pill pill-butter num pill-btn'} title={t('monthScore')} aria-label={`${t('monthScore')} ${pts}`} onClick={() => home('ranking')}>
                ⭐ {pts.toLocaleString()}
              </button>
            ) : (
              <span className={bump ? 'pill pill-butter num bump' : 'pill pill-butter num'}>⭐ {pts.toLocaleString()}</span>
            ))}
          {streak > 0 && <span className="pill pill-peach num">🔥 {tf('streak', streak)}</span>}
        </div>
      </header>
      {/* 판: 단어 찾기 (뜻 · 발음 · 문장 · 물어보기) */}
      {!IS_KO && (
        <button className="search-entry" onClick={() => push({ name: 'search' })}>
          <span aria-hidden="true">🔍</span>
          <span className="search-entry-text">{EDITION === 'lo' ? '단어 찾기 — 라오어 · 한국어 뜻 · 한글 발음' : '단어 찾기 — 단어 · 한국어 뜻'}</span>
        </button>
      )}
      {SIMPLE_MODE && POINTS_ENABLED && <WalletCard />}

      <HomeBackupAsk t={t} />
      {IS_KO && backendReady && auth.status === 'in' && s.profileConsent === null && (
        <section className="panel consent-card">
          <h2 className="h3">🔒 {t('consentTitle')}</h2>
          <p className="note">{t('consentBody')}</p>
          <div className="consent-row">
            <button className="btn btn-pink sm" onClick={() => update((st) => ({ ...st, profileConsent: 'yes' }))}>
              {t('consentYes')}
            </button>
            <button className="btn btn-soft sm" onClick={() => update((st) => ({ ...st, profileConsent: 'no' }))}>
              {t('consentNo')}
            </button>
          </div>
        </section>
      )}
      {!SIMPLE_MODE && !s.gender && (
        <section className="panel theme-card">
          <h2 className="h3">✨ {t('themeCardTitle')}</h2>
          <p className="note">{t('themeCardSub')}</p>
          <GenderPicker />
        </section>
      )}

      <CourseHead onChange={() => setSheet(true)} />

      {course === 'basic' && !s.placementDone && (
        <button className="level-card" onClick={() => push({ name: 'placement' })}>
          <Elephant size={56} acc="grad" />
          <span className="level-card-body">
            <span className="level-card-title">✏️ {t('levelTest')}</span>
            <span className="level-card-text">{t('levelPrompt')}</span>
          </span>
          <Icon name="next" size={22} />
        </button>
      )}

      {cur && (() => {
        const sizes = stepSizesOf(cur)
        const step = Math.min(stepOf(s, cur.id), sizes.length)
        const done = stepKnownCount(s, cur, step)
        const need = cur.words.length
        // 이어하기 카드: 무엇을 공부할지(단원) → 얼마나 했는지 → 가장 크게 '공부하러 가기' (카드 어디를 눌러도 시작)
        return (
          <button className="continue" onClick={() => push({ name: 'player', roundId: cur.id, startChunk: -1 })}>
            <span className="continue-top">
              <span className="continue-label">
                {cur.track ? `${loc(findTrack(cur.track)?.title, ui) ?? ''} · ` : cur.pack ? `${t('packsTitle')} · ` : ''}
                {tf('stepName', step)} · {tf('stepSize', sizes[step - 1])}
              </span>
              {stampedToday && <span className="continue-stamp">✅ {t('todayDonePlain')}</span>}
            </span>
            <span className="continue-title">
              {cur.track ? `${cur.pack!.icon} ${tf('unitN', cur.no)} · ${loc(cur.title, ui)}` : cur.pack ? `${cur.pack.icon} ${loc(cur.title, ui)}` : `${tf('roundN', cur.no)} · ${loc(cur.title, ui)}`}
            </span>
            <span className="continue-foot">
              <ProgressBar value={done} max={need} tone="butter" />
              <span className="num">{tf('knownOf', done, need)}</span>
            </span>
            <span className="continue-go">
              <Icon name="play" size={24} />
              {t('goStudy')}
            </span>
          </button>
        )
      })()}
      {!cur && courseUnits(s, course).length > 0 && <p className="panel center-panel">{t('courseDone')}</p>}
      {/* 음성 안내는 '이어하기' 아래 — 가장 많이 누르는 이어하기 카드가 먼저 보이게 */}
      {/* 라오스어판은 원어민 소리 파일(audio-lo)이 있어서 기기 음성이 없어도 소리가 남 → 안내 안 띄움 */}
      {!IS_KO && EDITION !== 'lo' && <VoiceHint />}

      {/* 🎯 오늘의 미션: 작은 목표 3개 (카드 보기 · 외웠어요 · 공부 시간 · 문제) */}
      <DailyMissions />

      {/* 단원 목록은 따로 한 화면 — 홈은 '내 코스 → 이어서 공부 → 단원 전체 보기' 만 (일 종류·급 고르기는 '코스 바꾸기' 안) */}
      <button
        className="all-units"
        onClick={() => {
          const id = course === 'topik' ? topikTrack(s.topikLevel)?.id : course === 'job' ? jobTrack(currentJobTrack(s))?.id : course === 'basic' ? undefined : findTrack(course)?.id
          push(course === 'basic' || !id ? { name: 'basic' } : { name: 'track', trackId: id })
        }}
      >
        <span aria-hidden="true">📋</span>
        <span className="all-units-label">{t('allUnits')}</span>
        <Icon name="next" size={20} />
      </button>

      {/* 📸 포토존: 사진을 꾸며 공부 인증서 만들기 · 페이스북에 자랑 */}
      <button className="pz-entry" onClick={() => push({ name: 'photozone', kind: 'record' })}>
        <span className="pz-entry-label">{t('pzHome')}</span>
        <Icon name="next" size={20} />
      </button>

      {!SIMPLE_MODE && POINTS_ENABLED && (
        <div className="mini-stamps" aria-label={t('stampCard')}>
          <span className="mini-stamps-label">☕ {t('stampCard')}</span>
          <span className="num mini-stamps-count">
            {cardStamps}/{STAMPS_PER_TICKET}
          </span>
          <span className="mini-cups" aria-hidden="true">
            {Array.from({ length: STAMPS_PER_TICKET }, (_, i) => (
              <span key={i} className={i < cardStamps ? 'cup on' : 'cup'}>
                {i < cardStamps ? '☕' : ''}
              </span>
            ))}
          </span>
        </div>
      )}
      {SIMPLE_MODE && COMMUNITY_ENABLED && (
        <button className="community-card" onClick={() => push({ name: 'community' })}>
          <span aria-hidden="true">👥</span> {t('communityCard')} →
        </button>
      )}
      {sheet && <CourseSheet onClose={() => setSheet(false)} />}
    </div>
  )
}

/** 내 코스: 지금 공부하는 코스 + 바꾸기 */
function CourseHead({ onChange }: { onChange: () => void }) {
  const s = useStore()
  const { t, tf, ui } = useApp()
  const id = currentCourse(s)
  const c = findCourse(id)
  const lv = id === 'topik' ? topikTrack(s.topikLevel) : id === 'job' ? jobTrack(currentJobTrack(s)) : undefined
  const { done, total } = lv ? { done: lv.units.filter((u) => unitPassed(s, u.id)).length, total: lv.units.length } : courseProgress(s, id)
  // 라오스어판: 상황별은 상황 하나가 곧 코스 (💕 연애·데이트) — '상황별 라오스어' 묶음 이름은 안 보임
  const spreadJob = !IS_KO && !!ED_INFO.daily.spread && id === 'job' && !!lv
  return (
    <section className="course-head">
      <span className="course-head-icon" aria-hidden="true">
        {id === 'basic' ? MASCOT_EMOJI[mascotOf(s.country)] : spreadJob ? lv!.icon : c.icon}
      </span>
      <span className="course-head-body">
        <span className="course-head-label">{t('myCourse')}</span>
        <span className="course-head-title">{spreadJob ? loc(lv!.title, ui) : loc(c.title, ui)}</span>
        {/* 지금 고른 일 종류 · 급 (한 줄) → 진행 (한 줄) */}
        {(id === 'topik' || (id === 'job' && lv && !spreadJob)) && <span className="course-head-sub">{id === 'topik' ? `📘 ${tf('topikLevel', s.topikLevel)}` : `${lv!.icon} ${loc(lv!.title, ui)}`}</span>}
        <span className="course-head-meta num">{total ? tf('unitsDone', done, total) : t('comingSoon')}</span>
        <span className="pack-bar" aria-hidden="true">
          <span style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
        </span>
      </span>
      {(IS_KO || COURSES.length > 1) && (
        <button className="course-change" onClick={onChange}>
          <span aria-hidden="true">⇄</span> {t('changeCourse')}
        </button>
      )}
    </section>
  )
}

/** 계급 동물 사다리: 🐣 → 🐰 → 🦊 → 🐯 → 🐲 (지금 계급 강조, 앞으로 갈 계급은 회색) */
function RankLadder() {
  const s = useStore()
  const { t, tf, ui } = useApp()
  const cur = currentTierNo(s)
  return (
    <section className="rank-ladder" aria-label={t('rankLadder')}>
      <h2 className="h3">🏅 {t('rankLadder')}</h2>
      <ol className="rank-steps">
        {RANK_ANIMALS.map((a, i) => {
          const no = i + 1
          const state = s.passedTiers.includes(no) ? 'done' : no === cur ? 'now' : no < cur ? 'done' : 'next'
          return (
            <li key={no} className={`rank-step ${state}`} aria-current={state === 'now' ? 'step' : undefined}>
              <RankAnimal tier={no} size={state === 'now' ? 56 : 44} locked={state === 'next'} />
              <span className="rank-step-no">{tf('stageN', no)}</span>
              <span className="rank-step-name">{loc(a.name, ui)}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** 기초 코스 단원 화면 (홈 '단원 전체 보기'): 단어팩 + 계급 사다리 + 1~5계급 */
export function BasicScreen() {
  const s = useStore()
  const { ui } = useApp()
  const c = findCourse('basic')
  return (
    <div className="screen">
      <TopBar title={`${MASCOT_EMOJI[mascotOf(s.country)]} ${loc(c.title, ui)}`} />
      <div className="page">
        <BasicBody />
      </div>
    </div>
  )
}

/** 기초 코스: 꼭 필요한 단어팩 + 1~5계급 */
function BasicBody() {
  const s = useStore()
  const { t, tf, ui, push } = useApp()
  const recPacks = recommendedPacks(s)
  const packs = [...recPacks, ...PACKS.filter((p) => !recPacks.includes(p))]
  return (
    <>
      <section className="packs">
        <div className="packs-head">
          <h2 className="h3">⚡ {t('packsTitle')}</h2>
          <span className="note">{t('packsSub')}</span>
        </div>
        <div className="pack-grid">
          {packs.map((p, i) => (
            <PackCard key={p.id} pack={p} badge={i === 0 ? t('startFirst') : recPacks.includes(p) ? t('recommended') : undefined} />
          ))}
        </div>
      </section>

      <RankLadder />
      <div className="path">
        {TIERS.map((tr) => {
          const open = isTierOpen(s, tr.no)
          const ready = tr.rounds.length > 0
          const done = s.passedTiers.includes(tr.no)
          return (
            <section key={tr.no} className={`tier ${open ? 'open' : 'closed'}`}>
              <div className="tier-head">
                <RankAnimal tier={tr.no} size={54} locked={!open} />
                <div className="tier-head-text">
                  <div className="tier-no">{tf('stageN', tr.no)}</div>
                  <h2 className="tier-name">
                    {loc(tierName(tr, mascotOf(s.country))!, ui)} <span className="chip tiny tier-level">{loc(tr.level, ui)}</span>
                  </h2>
                </div>
                {done ? (
                  <span className="chip chip-mint">
                    <Icon name="check" size={14} /> {t('passed')}
                  </span>
                ) : !ready ? (
                  <span className="chip">{t('comingSoon')}</span>
                ) : !open ? (
                  <span className="chip">
                    <Icon name="lock" size={14} /> {t('locked')}
                  </span>
                ) : null}
              </div>

              {ready ? (
                <ol className="rounds">
                  {tr.rounds.map((r, i) => {
                    const ro = isRoundOpen(s, r)
                    const passed = s.passedRounds.includes(r.id)
                    const st = stepOf(s, r.id)
                    const vd = unitProgress(s, r)
                    const vn = 1
                    return (
                      <li key={r.id}>
                        <button className={`round-card ${ro ? '' : 'locked'} ${passed ? 'passed' : ''}`} disabled={!ro} onClick={() => push({ name: 'round', roundId: r.id })}>
                          <span className={`round-no num c-${pastel(i + tr.no)}`}>{passed ? <Icon name="check" size={20} /> : ro ? r.no : <Icon name="lock" size={18} />}</span>
                          <span className="round-body">
                            <span className="round-title">{tf('roundN', r.no)}</span>
                            <span className="round-sub">{loc(r.title, ui)}</span>
                            {s.placedRounds.includes(r.id) ? (
                              <span className="round-prog">
                                <span className="chip chip-mint tiny">✓ {t('placedBadge')}</span>
                              </span>
                            ) : ro ? (
                              <span className="round-prog">
                                <ProgressBar value={passed ? vn : vd} max={vn} tone={passed ? 'mint' : 'pink'} />
                                {isQuizOpen(s, r.id) && !passed ? (
                                  <span className="chip chip-pink tiny">{t('newBadge')}</span>
                                ) : (
                                  !passed && <span className="chip tiny num">{tf('stepName', Math.min(st, stepSizesOf(r).length))}</span>
                                )}
                              </span>
                            ) : (
                              <span className="round-hint">{t('lockedHint')}</span>
                            )}
                          </span>
                          <span className="round-emoji" aria-hidden="true">{r.words[0].emoji}</span>
                        </button>
                      </li>
                    )
                  })}
                  {isPromoOpen(s, tr.no) && (
                    <li>
                      <button
                        className={done ? 'promo-card passed' : 'promo-card'}
                        onClick={() => {
                          const pool = tr.rounds.flatMap((r) => r.words)
                          push({ name: 'quiz', kind: 'promo', tierNo: tr.no, pool, words: shuffle(pool).slice(0, PROMO_QUESTIONS), label: `${t('promo')} · ${tf('stageN', tr.no)}` })
                        }}
                      >
                        <span className="promo-icon" aria-hidden="true">🏆</span>
                        <span className="round-body">
                          <span className="round-title">{t('promo')}</span>
                          <span className="round-sub">{done ? t('promoted') : t('promoDesc')}</span>
                        </span>
                      </button>
                    </li>
                  )}
                </ol>
              ) : (
                <p className="tier-coming">
                  {loc(tr.topics, ui)} · {t('tierComing')}
                </p>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}

/** 간단 모드: 내 포인트 + 다음 교환 목표 */
function WalletCard() {
  const s = useStore()
  const { t, tf, ui, home } = useApp()
  const next = nextShopItem(s.totalPoints)
  const pct = Math.min(100, Math.round((s.totalPoints / next.points) * 100))
  return (
    <button className="wallet-card" onClick={() => home('points')}>
      <span className="wallet-top">
        <span className="wallet-label">💰 {t('myPoints')}</span>
        <span className="wallet-shop">🛍️ {t('seeShop')} →</span>
      </span>
      <span className="wallet-points num">{tf('pointsN', s.totalPoints)}</span>
      <span className="wallet-goal">
        <span aria-hidden="true">{next.icon}</span> {tf('toReward', loc(next.name, ui), Math.max(0, next.points - s.totalPoints))}
      </span>
      <span className="wallet-bar" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </span>
      <RewardTicker />
    </button>
  )
}

function PackCard({ pack, badge }: { pack: Round; badge?: string }) {
  const s = useStore()
  const { t, ui, push } = useApp()
  const done = unitPassed(s, pack.id)
  const pct = unitProgress(s, pack)
  return (
    <button className={done ? 'pack-card done' : 'pack-card'} onClick={() => push({ name: 'round', roundId: pack.id })}>
      {done ? <span className="pack-badge done">✓ {t('done')}</span> : badge && <span className="pack-badge">{badge}</span>}
      <span className="pack-icon" aria-hidden="true">{pack.pack!.icon}</span>
      <span className="pack-title">{loc(pack.title, ui)}</span>
      <span className="pack-desc">{loc(pack.pack!.desc, ui)}</span>
      <span className="pack-bar" aria-hidden="true">
        <span style={{ width: `${Math.round(pct * 100)}%` }} />
      </span>
    </button>
  )
}

/** 일본어·영어판: 이 기기에 배울 말 음성(TTS)이 없으면 설치 안내 (한 번 닫으면 다시 안 보임) */
function VoiceHint() {
  const KEY = 'chang-ed-voice-hint'
  const [missing, setMissing] = useState(false)
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    if (hidden) return
    let alive = true
    const check = () => hasVoice('ko').then((v) => alive && setMissing(!v))
    // 음성 목록이 늦게 오는 브라우저가 있어 한 번 더 확인
    const t = setTimeout(check, 1500)
    check()
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [hidden])
  if (hidden || !missing) return null
  const close = () => {
    setHidden(true)
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* 무시 */
    }
  }
  return (
    <section className="panel voice-hint" role="status">
      <p>
        🔇 이 기기에 <b>{ED_INFO.lang} 음성</b>이 없어서 발음 소리가 안 날 수 있어요.
      </p>
      <p className="note">
        안드로이드: 설정 → 일반 관리(또는 접근성) → 텍스트 음성 변환 → Google 음성 엔진 → 음성 데이터 설치에서 {ED_INFO.lang}를 받아 주세요.
        <br />
        iPhone: 설정 → 손쉬운 사용 → 읽기 및 말하기 → 음성에서 {ED_INFO.lang} 음성을 받아 주세요.
      </p>
      <div className="quick-row">
        {Capacitor.isNativePlatform() && (
          <button className="btn btn-soft sm" onClick={() => openVoiceInstall()}>
            음성 설치
          </button>
        )}
        <button className="link-btn" onClick={close}>
          닫기
        </button>
      </div>
    </section>
  )
}
