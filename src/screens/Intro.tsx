// 처음 시작: 실력 테스트 — 쉬운 단계부터, 맞히면 더 어려운 단계로 (실력에 맞게 3~16문제)
// (라오스어판: 먼저 '어디에 쓰실 거예요?' → 목적에 맞는 상황 코스를 함께 추천)
// 표지(처음이면 테스트 없이 시작) → 문제 (단계 표시 · 20초 · 몰라요) → 결과 (어느 단계에서 시작할지 · 정답 확인 · 추천 코스)
// → (한국어판) 환영 선물 → 포인트 교환소 미리보기 → 코스 고르기 / (판) 추천 코스로 바로 시작 · 다른 코스 고르기
// 포인트(맞힌 문제 × 10 + 환영 선물)는 끝까지 마쳤을 때 한 번에 들어감
import { ED_INFO, EDITION, IS_KO, LEVELS, levelLabel, levelName } from '../edition'
import { loc } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../ctx'
import { PACKS, ROUNDS, translation, type Purpose, type Word } from '../data/words'
import { SHOP } from '../data/shop'
import { JOB_TRACKS, TOPIK_TRACKS, findCourse, topikTrack, type CourseId } from '../data/courses'
import { POINTS_ENABLED, WELCOME_POINTS } from '../config'
import { addActivity, finishIntro, setCourse, update, useStore, MIN_ANSWER_MS } from '../store'
import { StudyClock } from '../activity'
import { sfx, speakWord, stopSpeaking } from '../audio'
import { burstFrom, fireworks, floatFrom, sparkleRain } from '../fx'
import { backendReady, FB_LOGIN_ON, signInPreferred, useAuth, useProviders } from '../backend'
import { Elephant, Icon, Pron, shuffle } from '../ui'
import CoursePicker from './CoursePicker'
import { LoginButtons } from './SettingsScreen'
import { SITE_URL } from '../config'
import { logoUri } from '../logos'

const PER_RIGHT = 10
const SECONDS = 20
// 단계마다 최대 4문제: 3개 맞히면 다음 단계(더 어려운 단어), 2개 틀리면 거기서 끝 ('몰라요' · 시간 초과도 틀림)
// → 찍어서 넘어갈 확률이 낮고, 처음 배우는 사람은 어려운 문제를 오래 보지 않음
const PER_STAGE = 4
const PASS = 3
const FAIL = 2

type Kind = 'meaning' | 'korean'
interface Q {
  word: Word
  kind: Kind
  options: Word[]
  stage: number
}
type Answer = Word | 'idk' | 'timeout'
const isOk = (a: Answer | undefined, q: Q | undefined) => !!q && a !== undefined && a !== 'idk' && a !== 'timeout' && a.id === q.word.id

const plain = (ws: Word[]) => ws.filter((w) => w.kind !== 'phrase' && w.ko.length <= (EDITION === 'en' ? 14 : EDITION === 'lo' ? 10 : 7) && !/[?!.。？]/.test(w.ko))
const topikWords = (...lv: number[]) => plain(lv.flatMap((n) => topikTrack(n)?.units.flatMap((u) => u.words) ?? []))

interface Stage {
  pool: Word[]
  icon: string
  label: string | null // null = '왕초보'
  levels: number[] // 판: 이 단계에 든 레벨 번호
}
/** 난이도 단계 (쉬운 것 → 어려운 것) · 단어가 8개 안 되는 단계는 뺌 */
function makeStages(): Stage[] {
  const icons = ['🌱', '📘', '📗', '📕']
  if (IS_KO) {
    const ko: Stage[] = [
      { pool: plain([...PACKS[0].words, ...ROUNDS.filter((r) => r.tier === 1).flatMap((r) => r.words)]), icon: icons[0], label: null, levels: [] },
      { pool: topikWords(1, 2), icon: icons[1], label: 'TOPIK 1–2', levels: [1, 2] },
      { pool: topikWords(3, 4), icon: icons[2], label: 'TOPIK 3–4', levels: [3, 4] },
      { pool: topikWords(5, 6), icon: icons[3], label: 'TOPIK 5–6', levels: [5, 6] },
    ]
    return ko.filter((st) => st.pool.length >= 8)
  }
  const L = LEVELS.length
  const groups = L <= 4 ? LEVELS.map((n) => [n]) : [[1], [2], [3], LEVELS.slice(3)]
  return groups
    .map((g, i) => ({ pool: topikWords(...g), icon: icons[i] ?? '📕', label: g.length > 1 ? `${levelLabel(g[0])}·${levelLabel(g[g.length - 1])}` : levelLabel(g[0]), levels: g }))
    .filter((st) => st.pool.length >= 8)
}

/** 한 단계의 문제 4개 — 홀수 번째는 '뜻 고르기', 짝수 번째는 '말 고르기' · 이미 나온 단어는 빼고 · 보기는 같은 단계 단어 */
function makeStageQs(stages: Stage[], si: number, used: Set<string>): Q[] {
  const pool = stages[si]?.pool ?? []
  const picks = shuffle(pool.filter((w) => !used.has(w.id))).slice(0, PER_STAGE)
  return picks.map((word, k) => {
    used.add(word.id)
    const kind: Kind = k % 2 === 0 ? 'meaning' : 'korean'
    const seen = new Set([translation(word), word.emoji, word.ko])
    const opts: Word[] = []
    for (const w of shuffle(pool)) {
      if (opts.length === 3) break
      if (seen.has(translation(w)) || seen.has(w.emoji) || seen.has(w.ko)) continue
      seen.add(translation(w))
      seen.add(w.emoji)
      seen.add(w.ko)
      opts.push(w)
    }
    return { word, kind, options: shuffle([word, ...opts]), stage: si }
  })
}

type LvKey = 'lvBeginner' | 'lvElementary' | 'lvIntermediate' | 'lvAdvanced'
/** 넘은 단계 수 → 수준 · 추천 코스 (처음 못 넘은 단계에서 시작) */
function levelOf(passed: number, stages: Stage[]): { key: LvKey; course: CourseId; topik?: number } {
  const n = Math.max(1, stages.length)
  // 수준 이름은 시작할 단계와 맞춤 (판: 절반까지 넘으면 초급 — 라오스어 2단계를 넘으면 '초급'에서 시작하니까 '초급')
  const key: LvKey = IS_KO
    ? (['lvBeginner', 'lvElementary', 'lvIntermediate', 'lvAdvanced', 'lvAdvanced'] as const)[Math.min(passed, 4)]
    : passed === 0
      ? 'lvBeginner'
      : passed <= n / 2
        ? 'lvElementary'
        : passed < n
          ? 'lvIntermediate'
          : 'lvAdvanced'
  if (!IS_KO) {
    const last = stages[stages.length - 1]?.levels ?? [1]
    return { key, course: 'topik', topik: passed < stages.length ? (stages[passed]?.levels[0] ?? 1) : last[last.length - 1] }
  }
  return passed === 0 ? { key, course: 'basic' } : { key, course: 'topik', topik: [1, 3, 5, 6][passed - 1] ?? 6 }
}

/** 라오스어판: 어디에 쓸지 → 맞는 상황 코스 */
const PURPOSES = (!IS_KO && ED_INFO.purposes) || []

export default function Intro() {
  const s = useStore()
  const auth = useAuth()
  const providers = useProviders()
  const { t, tf, ui } = useApp()
  const stages = useMemo(makeStages, [])
  const used = useRef(new Set<string>())
  const [qs, setQs] = useState<Q[]>(() => makeStageQs(stages, 0, used.current))
  const [passed, setPassed] = useState(0)
  const [purpose, setPurpose] = useState<(typeof PURPOSES)[number] | null>(null)
  const firstStage = PURPOSES.length ? 'purpose' : 'cover'
  const [stage, setStage] = useState<'purpose' | 'cover' | 'test' | 'result' | 'gift' | 'shop' | 'course'>(firstStage)
  // 일본어·영어판: 맨 처음 회원가입(로그인) 화면 → '로그인 없이 시작하기'를 누르면 건너뜀
  const [skipSignup, setSkipSignup] = useState(false)
  const [qi, setQi] = useState(0)
  const [picked, setPicked] = useState<Answer | null>(null)
  const [answers, setAnswers] = useState<Answer[]>([])
  // 포인트를 받은 문제 (맞혔고, 1초 넘게 생각했을 때만)
  const [paid, setPaid] = useState<boolean[]>([])
  const shownAt = useRef(Date.now())
  const optRefs = useRef<(HTMLButtonElement | null)[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const q = qs[qi]
  const asked = qs.slice(0, answers.length)
  const right = answers.filter((a, i) => isOk(a, qs[i])).length
  const earned = paid.filter(Boolean).length * PER_RIGHT
  const total = s.totalPoints + earned + WELCOME_POINTS
  const lv = levelOf(passed, stages)
  const purposeTrack = purpose?.track ? JOB_TRACKS.find((tr) => tr.id === purpose.track) : undefined

  // 문제가 바뀌면: '뜻 고르기' 는 발음을 들려주고, 20초 시계 시작
  useEffect(() => {
    if (stage !== 'test' || !q) return
    if (q.kind === 'meaning') speakWord(q.word)
    shownAt.current = Date.now()
    timer.current = setTimeout(() => answer('timeout'), SECONDS * 1000)
    return () => {
      if (timer.current) clearTimeout(timer.current)
      stopSpeaking()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, qi])

  useEffect(() => {
    if (stage !== 'gift') return
    sfx.levelUp()
    const tm = setTimeout(() => {
      fireworks(8)
      sparkleRain(36)
    }, 200)
    return () => clearTimeout(tm)
  }, [stage])

  function answer(a: Answer) {
    if (picked !== null || !q) return
    if (timer.current) clearTimeout(timer.current)
    setPicked(a)
    addActivity({ questions: 1 })
    const ok = a !== 'idk' && a !== 'timeout' && a.id === q.word.id
    const pay = ok && Date.now() - shownAt.current >= MIN_ANSWER_MS
    if (ok) {
      sfx.correct()
      const el = optRefs.current[q.options.indexOf(a as Word)]
      if (pay && POINTS_ENABLED) floatFrom(el, `+${PER_RIGHT}P`, 'points')
      burstFrom(el, { count: 12 })
    } else sfx.wrong()
    setTimeout(
      () => {
        const next = [...answers, a]
        setAnswers(next)
        setPaid((xs) => [...xs, pay])
        setPicked(null)
        // 이 단계에서 맞힌 수 · 틀린 수
        const si = q.stage
        let r = 0
        let w = 0
        next.forEach((x, i) => {
          if (qs[i]?.stage !== si) return
          if (isOk(x, qs[i])) r++
          else w++
        })
        if (r >= PASS) {
          // 다음 단계로 (이 단계의 남은 문제는 건너뜀) — 마지막 단계까지 넘으면 끝
          setPassed(si + 1)
          const more = si + 1 < stages.length ? makeStageQs(stages, si + 1, used.current) : []
          setQs([...qs.slice(0, next.length), ...more])
          if (more.length) setQi(next.length)
          else setStage('result')
        } else if (w >= FAIL || qi + 1 >= qs.length) {
          setQs(qs.slice(0, next.length))
          setStage('result')
        } else setQi(qi + 1)
      },
      ok ? 900 : 1500,
    )
  }

  /** 판 체험 끝: 추천 레벨(단어가 있는 레벨까지)을 기억하고, track 을 주면 그 상황 코스로 시작 */
  function finishEd(track?: string) {
    const lvls = TOPIK_TRACKS.map((t) => t.units.length > 0)
    const want = Math.max(1, lv.topik ?? 1)
    // 추천 레벨에 아직 단어가 없으면 그 아래에서 단어가 있는 가장 가까운 레벨, 그래도 없으면 단어가 있는 첫 레벨
    let n = want
    while (n > 1 && !lvls[n - 1]) n--
    if (!lvls[n - 1]) n = Math.max(1, lvls.indexOf(true) + 1)
    setCourse('topik', n)
    if (track) setCourse('job', track)
    finishIntro(earned + WELCOME_POINTS)
  }

  // ───────── 회원가입 (일본어·영어판, 맨 처음) — 로그인하고 돌아오면 실력 테스트, 기록이 있던 사람은 바로 홈 ─────────
  if (!IS_KO && backendReady && auth.status !== 'in' && !skipSignup && stage === firstStage) {
    return (
      <div className="app">
        <main className="intro intro-signup">
          <div className="ed-brand">
            <img className="ed-logo float" src={logoUri(EDITION, s.theme) ?? ''} alt="" width={96} height={96} />
            <div className="ed-brand-name">{ED_INFO.app}</div>
            <div className="ed-brand-sub">{EDITION === 'ja' ? 'JLPT 일본어 단어' : EDITION === 'lo' ? '라오스어 단어 · 여행·생활·일터' : 'TOEIC 영어 단어'}</div>
          </div>
          <h1 className="h1 center">회원가입</h1>
          <p className="note center signup-lead">
            카카오 계정으로 간편하게 가입하고
            <br />
            학습 기록을 안전하게 저장하세요
          </p>
          <ul className="signup-points">
            <li>☁️ 휴대폰을 바꿔도 이어서 공부해요</li>
            <li>📈 레벨·단원 진도와 외운 단어가 저장돼요</li>
            <li>🔒 닉네임과 프로필 사진만 받아요</li>
          </ul>
          <LoginButtons big />
          <button className="link-btn center" onClick={() => setSkipSignup(true)}>
            로그인 없이 시작하기
          </button>
          <p className="note center signup-legal">
            가입하면{' '}
            <a href={`${SITE_URL}privacy.html`} target="_blank" rel="noreferrer">
              개인정보처리방침
            </a>
            에 동의하게 돼요.
          </p>
        </main>
      </div>
    )
  }

  // ───────── 라오스어판: 어디에 쓰실 거예요? ─────────
  if (stage === 'purpose') {
    return (
      <div className="app">
        <main className="intro test-cover">
          <Elephant size={96} acc="grad" mood="happy" className="float" />
          <h1 className="h1 center">{ED_INFO.lang}, 어디에 쓰실 거예요?</h1>
          <p className="note center">고른 것에 맞는 코스를 추천해 드려요. 나중에 언제든 바꿀 수 있어요.</p>
          <div className="purpose-list" role="list">
            {PURPOSES.map((p) => (
              <button
                key={p.id}
                role="listitem"
                className="purpose-btn"
                onClick={() => {
                  sfx.pop()
                  setPurpose(p)
                  update((st) => ({ ...st, purposes: [p.id as Purpose] }))
                  setStage('cover')
                }}
              >
                <span className="purpose-icon" aria-hidden="true">
                  {p.icon}
                </span>
                <span className="purpose-text">
                  <b>{p.label}</b>
                  {p.desc && <small>{p.desc}</small>}
                </span>
              </button>
            ))}
          </div>
        </main>
      </div>
    )
  }

  // ───────── 표지 ─────────
  if (stage === 'cover') {
    return (
      <div className="app">
        <main className="intro test-cover">
          <Elephant size={120} acc="grad" mood="happy" className="float" />
          <span className="chip chip-butter">📝 TEST</span>
          <h1 className="h1 center">{t('testCover')}</h1>
          <p className="test-cover-sub">{t(POINTS_ENABLED ? 'testCoverSub' : 'testCoverSubPlain')}</p>
          <ol className="test-steps" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${stages.length || 1}, minmax(0, 1fr))` }}>
            {stages.map((st, i) => (
              <li key={i}>
                <span className="test-step-icon">{st.icon}</span>
                <span className="test-step-label">{st.label ?? t('lvBeginner')}</span>
              </li>
            ))}
          </ol>
          <p className="note center">{t('testCoverNote')}</p>
          <button className="btn btn-pink btn-block btn-big" onClick={() => (!IS_KO && qs.length === 0 ? finishEd(purpose?.track) : setStage('test'))}>
            ▶ {t('testStart')}
          </button>
          {/* 처음 배우는 사람: 테스트 없이 맨 처음부터 */}
          <button
            className="link-btn center test-skip"
            onClick={() => {
              sfx.pop()
              setPassed(0)
              if (!IS_KO) finishEd(purpose?.track)
              else setStage(POINTS_ENABLED ? 'gift' : 'course')
            }}
          >
            🌱 {t('testSkip')}
          </button>
        </main>
      </div>
    )
  }

  // ───────── 문제 ─────────
  if (stage === 'test' && q) {
    const isRight = (o: Word) => o.id === q.word.id
    return (
      <div className="app">
        {/* 실력 테스트도 공부 시간으로 (관리자 현황) */}
        <StudyClock />
        <main className="intro test-page">
          {/* 지금 단계 (넘은 단계는 ✓) */}
          <ol className="test-steps test-steps-live" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${stages.length || 1}, minmax(0, 1fr))` }}>
            {stages.map((st, i) => (
              <li key={i} className={i < q.stage ? 'passed' : i === q.stage ? 'now' : ''}>
                <span className="test-step-icon">{i < q.stage ? '✅' : st.icon}</span>
                <span className="test-step-label">{st.label ?? t('lvBeginner')}</span>
              </li>
            ))}
          </ol>
          <div className="test-head">
            <span className="test-qn num">{tf('qN', qs.filter((x, i) => x.stage === q.stage && i <= qi).length, PER_STAGE)}</span>
            {POINTS_ENABLED && <span className="pill pill-butter num">💰 {tf('pointsN', earned)}</span>}
          </div>
          <div className="q-dots" aria-hidden="true">
            {qs.map((x, i) => {
              if (x.stage !== q.stage) return null
              const a = answers[i]
              const done = a !== undefined
              return <span key={i} className={done ? (isOk(a, x) ? 'qd done' : 'qd miss') : i === qi ? 'qd now' : 'qd'} />
            })}
          </div>
          <div className="q-time" aria-hidden="true">
            <span key={qi} className={picked ? 'stop' : ''} style={{ animationDuration: `${SECONDS}s` }} />
          </div>
          <section className="prompt">
            <div className="prompt-ask">{q.kind === 'meaning' ? t('testQ') : t('askKorean')}</div>
            {q.kind === 'meaning' ? (
              <>
                <div className="prompt-word ko">{q.word.ko}</div>
                <Pron ko={q.word.ko} block />
                <button className="round-btn sm" onClick={() => speakWord(q.word)} aria-label={t('speak')}>
                  <Icon name="speaker" />
                </button>
              </>
            ) : (
              <>
                <div className="prompt-emoji" aria-hidden="true">
                  {q.word.emoji}
                </div>
                <div className={`prompt-word nf-${s.native}`}>{translation(q.word)}</div>
              </>
            )}
          </section>
          <div className="options">
            {q.options.map((o, k) => {
              const isPicked = picked !== null && picked !== 'idk' && picked !== 'timeout' && picked.id === o.id
              const cls = picked === null ? '' : isRight(o) ? 'good' : isPicked ? 'bad' : 'dim'
              return (
                <button
                  key={o.id}
                  ref={(el) => {
                    optRefs.current[k] = el
                  }}
                  className={`opt ${cls}`}
                  onClick={() => answer(o)}
                  disabled={picked !== null}
                >
                  {q.kind === 'meaning' ? (
                    <>
                      <span className="opt-emoji">{o.emoji}</span>
                      <span className={`opt-text nf-${s.native}`}>{translation(o)}</span>
                    </>
                  ) : (
                    <span className="opt-text ko">{o.ko}</span>
                  )}
                </button>
              )
            })}
            <button className="btn btn-soft btn-block idk" onClick={() => answer('idk')} disabled={picked !== null}>
              🤔 {t('dontKnow')}
            </button>
          </div>
          {picked === 'timeout' && <p className="test-timeup">⏰ {t('timeUp')}</p>}
        </main>
      </div>
    )
  }

  // ───────── 결과 ─────────
  if (stage === 'result') {
    const course = findCourse(lv.course)
    return (
      <div className="app">
        <main className="intro test-result">
          <div className="test-result-hero">
            <Elephant size={110} acc={right >= 6 ? 'crown' : right >= 3 ? 'star' : 'bow'} mood={right >= 3 ? 'happy' : 'wow'} className="bounce" />
            <span className="eyebrow">{t('testResult')}</span>
            <div className="test-score num">
              {right}
              <span>/{asked.length}</span>
            </div>
            <p className="test-score-line">{tf('scoreN', right, asked.length)}</p>
          </div>
          {/* 어느 단계에서 시작하는지 */}
          <ol className="test-ladder">
            {stages.map((st, i) => {
              const here = i === Math.min(passed, stages.length - 1)
              return (
                <li key={i} className={`${i < passed ? 'ok' : ''} ${here ? 'here' : ''}`}>
                  <span className="tl-icon" aria-hidden="true">
                    {i < passed ? '✅' : st.icon}
                  </span>
                  <span className="tl-label">{st.label ?? t('lvBeginner')}</span>
                  {here && <span className="tl-here">👈 {t('startHere')}</span>}
                </li>
              )
            })}
          </ol>
          <div className="test-cards">
            <div className="test-card">
              <span className="test-card-label">{t('myLevel')}</span>
              <span className="test-card-value">{t(lv.key)}</span>
            </div>
            <div className="test-card">
              <span className="test-card-label">{t('recCourse')}</span>
              <span className="test-card-value">
                {course.icon} {lv.topik ? (IS_KO ? `TOPIK ${tf('topikLevel', lv.topik)}` : levelName(lv.topik)) : loc(course.title, ui)}
              </span>
            </div>
            {purposeTrack && (
              <div className="test-card test-card-wide">
                <span className="test-card-label">🎯 {purpose!.label}에 맞는 코스</span>
                <span className="test-card-value">
                  {purposeTrack.icon} {loc(purposeTrack.title, ui)}
                </span>
              </div>
            )}
          </div>
          <section className="panel test-answers">
            <h2 className="h3">✅ {t('answersTitle')}</h2>
            <ol>
              {asked.map((tq, i) => {
                const ok = isOk(answers[i], tq)
                return (
                  <li key={i} className={ok ? 'ok' : 'no'}>
                    <span className="ta-mark" aria-hidden="true">
                      {ok ? '⭕' : '❌'}
                    </span>
                    <span className="ta-emoji" aria-hidden="true">
                      {tq.word.emoji}
                    </span>
                    <span className="ta-ko ko">{tq.word.ko}</span>
                    <span className={`ta-mean nf-${s.native}`}>{translation(tq.word)}</span>
                  </li>
                )
              })}
            </ol>
          </section>
          {POINTS_ENABLED && earned > 0 && <p className="center chip chip-butter num test-earned">⭐ {tf('plusP', earned)}</p>}
          {!IS_KO ? (
            <>
              {/* 판: 추천 코스로 바로 시작 (목적에 맞는 상황 코스가 있으면 그것 · 레벨은 기억해 둠) */}
              <button
                className="btn btn-pink btn-block btn-big"
                onClick={() => {
                  sfx.pop()
                  finishEd(purposeTrack?.id)
                }}
              >
                ▶ {purposeTrack ? `${purposeTrack.icon} ${loc(purposeTrack.title, ui)}` : levelName(lv.topik ?? 1)} 시작하기
              </button>
              {purposeTrack && (
                <button
                  className="btn btn-soft btn-block"
                  onClick={() => {
                    sfx.pop()
                    finishEd()
                  }}
                >
                  {course.icon} {levelName(lv.topik ?? 1)}부터 시작하기
                </button>
              )}
              <button className="link-btn center" onClick={() => setStage('course')}>
                다른 코스 고르기
              </button>
            </>
          ) : (
            <button className="btn btn-pink btn-block btn-big" onClick={() => setStage(POINTS_ENABLED ? 'gift' : 'course')}>
              {t('nextLabel')} →
            </button>
          )}
        </main>
      </div>
    )
  }

  if (stage === 'gift') {
    return (
      <div className="app">
        <main className="intro intro-gift">
          <Elephant size={130} acc="crown" mood="happy" className="bounce" />
          <h1 className="intro-gift-title">🎁 {t('welcomeGift')}</h1>
          <p className="note center">{t('welcomeSub')}</p>
          <div className="intro-gift-points num">+{WELCOME_POINTS}P</div>
          <div className="wallet-mini">
            <span>💰 {t('myPoints')}</span>
            <strong className="num">{tf('pointsN', total)}</strong>
          </div>
          <button className="btn btn-pink btn-block btn-big" onClick={() => setStage('shop')}>
            {t('nextLabel')} →
          </button>
        </main>
      </div>
    )
  }

  if (stage === 'course') {
    return (
      <div className="app">
        <main className="intro intro-course">
          <div className="intro-course-head">
            <Elephant size={72} acc="grad" mood="happy" className="float" />
            <h1 className="h1">{t('courseQ')}</h1>
            <p className="note">{t('courseHint')}</p>
          </div>
          <CoursePicker
            current={null}
            recommend={purposeTrack ? 'job' : lv.course}
            recommendTrack={purposeTrack?.id}
            onPick={(id, track) => {
              sfx.pop()
              if (!IS_KO && lv.topik) setCourse('topik', lv.topik) // 레벨은 기억 (상황 코스를 골라도)
              setCourse(id, id === 'topik' ? (lv.topik ?? 1) : track)
              finishIntro(earned + WELCOME_POINTS)
            }}
          />
          {!POINTS_ENABLED && backendReady && auth.status !== 'in' && (FB_LOGIN_ON || providers.kakao) && (
            <button
              className="link-btn center"
              onClick={() => {
                finishIntro(earned + WELCOME_POINTS)
                signInPreferred()
              }}
            >
              {FB_LOGIN_ON ? t('haveAccount') : `💬 ${t('kakaoLogin')}`}
            </button>
          )}
        </main>
      </div>
    )
  }

  // 포인트 교환소 미리보기
  return (
    <div className="app">
      <main className="intro">
        <h1 className="h1 center">🛍️ {t('pointsShop')}</h1>
        <p className="note center">{t('shopIntro')}</p>
        <ShopGrid points={total} />
        <p className="note center">{t('shopNote')}</p>
        <button
          className="btn btn-pink btn-block btn-big"
          onClick={() => {
            sfx.pop()
            setStage('course')
          }}
        >
          📚 {t('startStudy')}
        </button>
        {backendReady && auth.status !== 'in' && (FB_LOGIN_ON || providers.kakao) && (
          <button
            className="link-btn center"
            onClick={() => {
              finishIntro(earned + WELCOME_POINTS)
              signInPreferred()
            }}
          >
            {FB_LOGIN_ON ? t('haveAccount') : `💬 ${t('kakaoLogin')}`}
          </button>
        )}
      </main>
    </div>
  )
}

/** 포인트 교환소 카드들 (오픈 예정) */
export function ShopGrid({ points }: { points: number }) {
  const { t, tf, ui } = useApp()
  return (
    <div className="shop-grid">
      {SHOP.map((item) => {
        const pct = Math.min(100, Math.round((points / item.points) * 100))
        return (
          <div key={item.id} className="shop-item">
            <span className="shop-soon">{t('shopSoon')}</span>
            <span className="shop-icon" aria-hidden="true">
              {item.icon}
            </span>
            <span className="shop-name">{loc(item.name, ui === 'ko' ? 'ko' : ui)}</span>
            <span className="shop-price num">{tf('pointsN', item.points)}</span>
            <span className="pack-bar" aria-hidden="true">
              <span style={{ width: `${pct}%` }} />
            </span>
          </div>
        )
      })}
    </div>
  )
}
