// 🛠️ 관리자 · 사용 현황 — 📮 요청 · 📚 단어 검토 · 📊 통계 · 👥 사람
// 들어오는 길: 설정의 '관리자' 버튼(관리자 계정만 보임) 또는 주소 끝에 #admin
// 서버 함수(admin_*)가 관리자만 허용하므로, 화면을 열어도 관리자가 아니면 숫자는 하나도 안 보임
// 운영자 화면이라 한국어만. 이름·사진은 기본으로 가림(화면 공유용) — 사용자가 직접 가린 이름은 원래 가려져 있음
// 📊 통계는 src/screens/admin/Stats.tsx (안쪽 탭) · 그래프 · 숫자 타일은 admin/charts.tsx · 이름 · 숫자 모양은 admin/util.ts
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Avatar, Icon, Segmented, Toggle } from '../ui'
import { maskName } from '../privacy'
import AdminReview from './AdminReview'
import StatsTab from './admin/Stats'
import { DayChart, Kpi } from './admin/charts'
import { APP_LABEL, PROVIDER, ago, countryLabel, courseLabel, courseLabelAll, fmtDay, fmtDur, fmtNum, placeLabel } from './admin/util'
import { type Edition } from '../edition'
import {
  adminModerate,
  adminReports,
  adminFeedback,
  adminFeedbackCounts,
  adminFeedbackSet,
  type AdminFeedback,
  type FeedbackCounts,
  type FeedbackStatus,
  adminUserDetail,
  adminUsers,
  isAppFilterMissing,
  checkAdmin,
  signInWithEmail,
  FB_LOGIN_ON,
  signInWithFacebook,
  signInWithKakao,
  signOut,
  useAuth,
  type AdminOrder,
  type AdminReport,
  type AdminUser,
  type AdminUserDetail,
} from '../backend'

// 기본은 다 보임(관리자만 보는 화면) — 화면 공유할 때만 '가리기'를 켬 (예전 키는 기본이 가림이라 새 키)
const MASK_KEY = 'chang-korean:admin-mask-v2'
// 탭: 📮 요청(매일 먼저) · 📚 단어 검토 · 📊 통계(안쪽 탭: 한눈에 · 가입 · 공부 · 나라 · 목적 · 기기 · 로그인) · 👥 사람
type AdmTab = 'requests' | 'words' | 'stats' | 'users'
const ADM_TABS: [AdmTab, string, string][] = [
  ['requests', '📮', '요청'],
  ['words', '📚', '단어 검토'],
  ['stats', '📊', '통계'],
  ['users', '👥', '사람'],
]
const TAB_KEY = 'chang-korean:admin-tab'
const readTab = (): AdmTab => {
  try {
    const t = localStorage.getItem(TAB_KEY)
    // 예전 탭 이름(📊 현황 · 📱 앱·로그인)은 통계로
    if (t === 'overview' || t === 'apps') return 'stats'
    return t && ADM_TABS.some(([id]) => id === t) ? (t as AdmTab) : 'requests'
  } catch {
    return 'requests'
  }
}
// 앱별 보기: 전체 · 한국어판 · 일본어판 · 영어판 · 라오스어판 — 📊 통계 · 👥 사람 · 📮 요청 탭에서 (탭처럼 이 기기에 기억)
type AppFilter = 'all' | Edition
const APP_FILTERS: { id: AppFilter; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'ko', label: '🇰🇷 한국어' },
  { id: 'ja', label: '🇯🇵 일본어' },
  { id: 'en', label: '💼 영어' },
  { id: 'lo', label: '🇱🇦 라오스어' },
]
const APP_FILTER_TABS: AdmTab[] = ['users', 'requests']
const APP_KEY = 'chang-korean:admin-app'
const readApp = (): AppFilter => {
  try {
    const a = localStorage.getItem(APP_KEY) as AppFilter | null
    return a && APP_FILTERS.some((x) => x.id === a) ? a : 'all'
  } catch {
    return 'all'
  }
}
/** 앱을 골랐는데 서버에 앱별 함수가 아직 없을 때 (SQL 실행 전) */
const APP_SQL_NOTE = '앱별 보기는 Supabase SQL 편집기에서 20261130000000_admin_app_filter.sql 을 실행해야 보여요'
const readMask = () => {
  try {
    return localStorage.getItem(MASK_KEY) === 'on'
  } catch {
    return false
  }
}

/** 의심 신호: 1시간 상한에 닿은 횟수 · 1초 안에 누른 정답 비율(정답 20개 이상일 때만) */
function suspect(u: AdminUser): string | null {
  const parts: string[] = []
  if (u.hour_caps > 0) parts.push(`1시간 상한 ${u.hour_caps}회`)
  if (u.correct >= 20 && u.fast / u.correct >= 0.4) parts.push(`빠른 답 ${Math.round((u.fast * 100) / u.correct)}%`)
  return parts.length ? parts.join(' · ') : null
}

function UserSheet({ user, mask, onClose }: { user: AdminUser; mask: boolean; onClose: () => void }) {
  const [d, setD] = useState<AdminUserDetail | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    adminUserDetail(user.user_id).then(setD, (e) => setErr(String(e.message ?? e)))
  }, [user.user_id])
  // 최근 60일을 빈 날까지 채워서
  const days = useMemo(() => {
    const byDay = new Map((d?.activity ?? []).map((a) => [a.day.slice(0, 10), a.seconds]))
    const out: { day: string; v: number }[] = []
    const now = new Date()
    for (let i = 59; i >= 0; i--) {
      const t = new Date(now.getTime() - i * 86400000)
      const key = new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
      out.push({ day: key, v: Math.round((byDay.get(key) ?? 0) / 60) })
    }
    return out
  }, [d])
  const real = user.login_name || user.display_name || user.email || '—'
  const name = mask ? maskName(real) : real
  const kindLabel: Record<string, string> = { study: '공부', exam: '졸업시험', promo: '승급시험' }
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet adm-sheet" role="dialog" aria-label={name} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" aria-hidden="true" />
        <div className="adm-user-head">
          <Avatar src={mask ? null : user.avatar_url} name={name} size={48} />
          <div>
            <div className="adm-user-name">{name}</div>
            <div className="note">
              {countryLabel(user.country)} · 가입 {fmtDay(user.created_at)} · {courseLabel(user.course, user.topik_level)}
            </div>
          </div>
        </div>
        {err && <p className="note bad">불러오지 못했어요: {err}</p>}
        <div className="adm-kpis">
          <Kpi label="활동한 날" value={`${user.active_days}일`} sub={d ? `공부한 날(기기 기록) ${d.study_days}일` : undefined} />
          <Kpi label="공부 시간" value={fmtDur(user.study_seconds)} sub={`단어 ${fmtNum(user.words)} · 문제 ${fmtNum(user.questions)}`} />
          <Kpi label="포인트" value={fmtNum(user.points)} sub={`최근 7일 ${fmtNum(user.points_7d)}`} />
          <Kpi label="그룹" value={d ? `${d.groups}개` : '…'} sub={d?.streak ? `연속 ${d.streak}일` : undefined} />
        </div>
        {suspect(user) && <p className="adm-flag">⚠️ {suspect(user)}</p>}
        {d && d.activity.some((a) => a.country || a.city) && (
          <>
            <h3 className="adm-h">📍 접속 위치 (IP로 추정)</h3>
            <ul className="adm-events">
              {d.activity
                .filter((a) => a.country || a.city)
                .slice(-10)
                .reverse()
                .map((a) => (
                  <li key={a.day} className="adm-place">
                    <span>{fmtDay(a.day)}</span>
                    <span>{placeLabel(a.country, a.city)}</span>
                  </li>
                ))}
            </ul>
          </>
        )}
        <DayChart title="최근 60일 공부 시간" data={days} unit="분" />
        <h3 className="adm-h">최근 포인트 기록</h3>
        <ul className="adm-events">
          {(d?.points ?? []).map((p, i) => (
            <li key={i}>
              <span>{kindLabel[p.kind] ?? p.kind}</span>
              <span className="note">{[p.app && p.app !== 'ko' ? APP_LABEL[p.app] ?? p.app : '', p.ref ?? ''].filter(Boolean).join(' · ')}</span>
              <span className="num">+{p.points}</span>
              <span className="note">{ago(p.created_at)}</span>
            </li>
          ))}
          {d && d.points.length === 0 && <li className="note">기록 없음</li>}
        </ul>
        <button className="btn btn-soft btn-block" onClick={onClose}>
          닫기
        </button>
      </section>
    </div>
  )
}


const REASON_KO: Record<string, string> = { spam: '광고·스팸', abuse: '욕설·괴롭힘', sexual: '성적인 내용', privacy: '개인정보', other: '기타' }

/** 🚩 신고된 글·댓글: 3명 이상이면 자동으로 숨겨져 있음 → 숨김 유지 · 되살리기 · 삭제 */
function Reports({ mask }: { mask: boolean }) {
  const [rows, setRows] = useState<AdminReport[] | null>(null)
  const [err, setErr] = useState('')
  const load = useCallback(() => {
    adminReports().then(setRows, (e) => {
      setErr(String((e as Error).message ?? e))
      setRows([])
    })
  }, [])
  useEffect(() => {
    load()
  }, [load])
  const act = async (r: AdminReport, a: 'hide' | 'dismiss' | 'delete') => {
    if (a === 'delete' && !confirm('정말 삭제할까요? 되돌릴 수 없어요')) return
    try {
      await adminModerate(r, a)
      load()
    } catch (e) {
      setErr(String((e as Error).message ?? e))
    }
  }
  if (err.includes('admin_reports') || err.includes('function')) return null // 서버에 커뮤니티 SQL 실행 전
  return (
    <section className="panel adm-reports">
      <h3 className="adm-h">
        🚩 신고된 글·댓글 {rows && rows.length > 0 && <small className="note">· {rows.length}건</small>}
      </h3>
      {rows === null && <p className="note">…</p>}
      {rows && rows.length === 0 && <p className="note">신고된 것이 없어요 👍</p>}
      {err && <p className="adm-flag">{err}</p>}
      <ul className="adm-list">
        {rows?.map((r) => (
          <li key={r.type + r.id} className="adm-report">
            <div className="adm-report-top">
              <span className={r.visibility === 'public' ? 'vis-badge vis-public' : 'vis-badge vis-group'}>{r.visibility === 'public' ? '🌏 공개' : '🔒 그룹'}</span>
              <span className="note">{r.type === 'post' ? '글' : '댓글'}</span>
              {r.hidden && <span className="vis-badge vis-hidden">숨겨짐</span>}
              <span className="adm-report-n">🚩 {r.n}명 · {r.reasons.map((x) => REASON_KO[x] ?? x).join(', ')}</span>
            </div>
            <p className="adm-report-body" dir="auto">
              <b>{mask ? maskName(r.name || '—') : r.name || '—'}</b> {r.body}
            </p>
            <div className="adm-report-actions">
              {!r.hidden && (
                <button className="btn btn-soft sm" onClick={() => act(r, 'hide')}>
                  숨기기
                </button>
              )}
              <button className="btn btn-soft sm" onClick={() => act(r, 'dismiss')}>
                {r.hidden ? '되살리기' : '문제없음'}
              </button>
              <button className="btn btn-soft sm danger" onClick={() => act(r, 'delete')}>
                삭제
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="note">서로 다른 3명이 신고하면 자동으로 숨겨져요. 「문제없음/되살리기」는 신고 기록을 지우고 다시 보이게 해요.</p>
    </section>
  )
}

const FB_CAT: Record<string, string> = { pron: '🔊 발음', meaning: '📖 뜻', example: '💬 예문', picture: '🖼️ 그림', bug: '🐞 오류', idea: '💡 제안', other: '✏️ 기타' }
const FB_APP: Record<string, string> = { ko: '🇰🇷 한국어판', ja: '🇯🇵 일본어판', en: '🇺🇸 영어판', lo: '🇱🇦 라오스어판' }

/** 📮 수정 요청 · 제안 — 새 요청 → (지시를 붙여) Claude 에게 맡김 → 고침 / 넘김. 처리 방법: docs/FEEDBACK.md */
type FbTab = 'new' | 'todo' | 'closed'
const FB_TAB_LABEL: Record<FbTab, string> = { new: '새 요청', todo: '🤖 맡김', closed: '처리함' }

/** Claude 에게 붙여 넣을 글 (개인 이름은 넣지 않음) */
function feedbackBrief(rows: AdminFeedback[]): string {
  const day = new Date().toLocaleDateString('sv-SE')
  const head = `[Chang 수정 요청] 저장소 docs/FEEDBACK.md 대로 처리해 줘 · ${day} · ${rows.length}건`
  const items = rows.map((r) => {
    const top = [`#${r.id}`, `${FB_APP[r.app] ?? r.app}(${r.app})`, FB_CAT[r.category] ?? r.category]
    if (r.target) top.push(`단어: ${r.target}`)
    if (r.context) top.push(`지금: ${r.context}`)
    if (!r.target) top.push(`화면 언어 ${r.ui ?? '—'}`)
    return [top.join(' | '), `  보낸 말: ${r.message.replace(/\s+/g, ' ').trim()}`, `  지시: ${r.admin_note?.trim() || '(없음 — 알아서 판단)'}`].join('\n')
  })
  return [head, '', ...items, '', '끝나면 맨 아래에 CHANG-DONE 블록을 붙여 줘 (관리자 화면 📮 에 붙여 넣어 처리함 표시).'].join('\n')
}

/** Claude 의 CHANG-DONE 블록 읽기: "#12 | done | 무엇을 고쳤는지" · "#13 | skip | 이유" (상태를 빼면 done) */
function parseDone(text: string): { id: number; status: 'done' | 'skip'; note: string }[] {
  const out: { id: number; status: 'done' | 'skip'; note: string }[] = []
  for (const line of text.split('\n')) {
    const m = line.trim().match(/^#?(\d+)\s*[|:·-]\s*(?:(done|skip|고침|넘김)\s*[|:·-]\s*)?(.*)$/i)
    if (!m) continue
    const st = (m[2] ?? 'done').toLowerCase()
    out.push({ id: Number(m[1]), status: st === 'skip' || st === '넘김' ? 'skip' : 'done', note: m[3].trim() })
  }
  return out
}

function FeedbackPanel({ mask, app }: { mask: boolean; app: Edition | null }) {
  const [tab, setTab] = useState<FbTab>('new')
  const [rows, setRows] = useState<AdminFeedback[] | null>(null)
  const [counts, setCounts] = useState<FeedbackCounts | null>(null)
  const [err, setErr] = useState('')
  const [noteFor, setNoteFor] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [brief, setBrief] = useState('')
  const [paste, setPaste] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => {
    const fail = (e: unknown) => {
      setErr(String((e as Error).message ?? e))
      setRows([])
    }
    if (!app) {
      adminFeedback(tab, 200).then(setRows, fail)
      adminFeedbackCounts().then(setCounts, () => setCounts(null))
      return
    }
    // 앱별 보기: 모든 상태를 한 번에 받아 그 앱 요청만 골라 세고 보여 줌 (서버 순서 = 새 요청 → 맡김 → 나머지, 최신 순)
    adminFeedback(null, 500).then((all) => {
      const mine = all.filter((r) => r.app === app)
      const c: FeedbackCounts = { new: 0, todo: 0, done: 0, skip: 0 }
      for (const r of mine) c[r.status] = (c[r.status] ?? 0) + 1
      setCounts(c)
      setRows(mine.filter((r) => (tab === 'closed' ? r.status === 'done' || r.status === 'skip' : r.status === tab)))
    }, fail)
  }, [tab, app])
  useEffect(() => {
    setRows(null)
    setBrief('')
    setInfo('')
    load()
  }, [load])
  const act = async (id: number, a: FeedbackStatus | 'delete', n?: string) => {
    if (a === 'delete' && !confirm('삭제할까요?')) return
    try {
      await adminFeedbackSet(id, a, n)
      setNoteFor(null)
      setNote('')
      load()
    } catch (e) {
      setErr(String((e as Error).message ?? e))
    }
  }
  const allToTodo = async () => {
    if (!rows?.length || !confirm(`새 요청 ${rows.length}건을 지시 없이 모두 Claude 에게 맡길까요?`)) return
    setBusy(true)
    for (const r of rows) await adminFeedbackSet(r.id, 'todo').catch(() => {})
    setBusy(false)
    setTab('todo')
  }
  const copyBrief = async () => {
    const text = feedbackBrief(rows ?? [])
    setBrief(text)
    try {
      await navigator.clipboard.writeText(text)
      setInfo('복사했어요 — Claude 채팅에 붙여 넣으세요')
    } catch {
      setInfo('아래 글을 길게 눌러 전체 복사해 주세요')
    }
  }
  const applyDone = async () => {
    const list = parseDone(paste)
    if (!list.length) {
      setInfo('읽을 줄이 없어요 — "#번호 | done | 내용" 모양인지 봐 주세요')
      return
    }
    setBusy(true)
    let ok = 0
    for (const x of list) {
      try {
        await adminFeedbackSet(x.id, x.status, x.note)
        ok++
      } catch {
        /* 없는 번호 등은 건너뜀 */
      }
    }
    setBusy(false)
    setPaste('')
    setInfo(`${ok}건을 처리함으로 바꿨어요${ok < list.length ? ` (${list.length - ok}건 실패)` : ''}`)
    load()
  }
  const missing = err.includes('admin_feedback') || err.includes('function')
  const n = (k: FeedbackStatus) => counts?.[k] ?? 0
  return (
    <section className="panel adm-feedback" id="adm-feedback">
      <h3 className="adm-h">
        📮 수정 요청 · 제안{' '}
        {counts && (
          <small className="note">
            {app ? `· ${FB_APP[app] ?? app} ` : ''}· 새 {n('new')} · 맡김 {n('todo')} · 처리 {n('done') + n('skip')}
          </small>
        )}
      </h3>
      {missing ? (
        <p className="adm-flag">서버에 수정 요청 SQL 을 아직 실행하지 않았어요 ({err.includes('admin_feedback_counts') || err.includes('p_note') ? '20261124010000_feedback_workflow.sql' : '20261122080000_feedback.sql'})</p>
      ) : (
        <>
          <p className="note fb-how">
            ① 새 요청을 읽고 <b>🤖 Claude 에게 맡기기</b> (지시를 적어도 되고 비워도 돼요) → ② <b>맡김</b> 탭에서 <b>📋 Claude 에게 보낼 글 복사</b> → Claude 채팅에 붙여 넣기 → ③ Claude 가 고치고 배포한 뒤 준 <b>CHANG-DONE</b> 줄을 아래 칸에 붙여 넣기
          </p>
          <Segmented<FbTab>
            name="수정 요청"
            value={tab}
            onChange={setTab}
            options={(['new', 'todo', 'closed'] as FbTab[]).map((k) => ({
              id: k,
              label: `${FB_TAB_LABEL[k]}${counts ? ` ${k === 'closed' ? n('done') + n('skip') : n(k)}` : ''}`,
            }))}
          />
          {err && !missing && <p className="adm-flag">{err}</p>}
          {info && <p className="note fb-info">{info}</p>}
          {tab === 'new' && rows && rows.length > 1 && (
            <button className="btn btn-soft btn-block" disabled={busy} onClick={allToTodo}>
              🤖 새 요청 {rows.length}건 모두 맡기기 (지시 없이)
            </button>
          )}
          {tab === 'todo' && rows && rows.length > 0 && (
            <div className="fb-claude">
              <button className="btn btn-pink btn-block" onClick={copyBrief}>
                📋 Claude 에게 보낼 글 복사 ({rows.length}건)
              </button>
              {brief && <textarea className="input fb-brief" readOnly rows={8} value={brief} onFocus={(e) => e.currentTarget.select()} />}
              <label className="note" htmlFor="fb-paste">
                ✅ Claude 결과 붙여넣기 (CHANG-DONE 블록)
              </label>
              <textarea id="fb-paste" className="input fb-brief" rows={4} placeholder={'#12 | done | 歯 예문을 바꿈\n#13 | skip | 이미 맞는 뜻'} value={paste} onChange={(e) => setPaste(e.target.value)} />
              <button className="btn btn-mint btn-block" disabled={busy || !paste.trim()} onClick={applyDone}>
                처리함으로 표시
              </button>
            </div>
          )}
          {rows === null && <p className="note">…</p>}
          {rows && rows.length === 0 && (
            <p className="note">
              {app ? `${FB_APP[app] ?? app} — ` : ''}
              {tab === 'new' ? '새 요청이 없어요 👍' : tab === 'todo' ? '맡긴 요청이 없어요' : '아직 처리한 요청이 없어요'}
            </p>
          )}
          <ul className="adm-list">
            {rows?.map((r) => (
              <li key={r.id} className={`adm-report fb-row fb-st-${r.status}`}>
                <div className="adm-report-top">
                  <span className="chip num">#{r.id}</span>
                  <span className="chip">{FB_APP[r.app] ?? r.app}</span>
                  <span className="chip chip-pink">{FB_CAT[r.category] ?? r.category}</span>
                  {r.status === 'done' && <span className="chip chip-mint">✅ 고침</span>}
                  {r.status === 'skip' && <span className="chip">넘김</span>}
                  <span className="note">{new Date(r.created_at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                {r.target && (
                  <p className="fb-target">
                    <b>{r.target}</b> {r.context && <span className="note">· {r.context}</span>}
                  </p>
                )}
                <p className="adm-report-body" dir="auto">
                  {r.message}
                </p>
                <p className="note">
                  {r.user_id ? (mask ? maskName(r.display_name || '—') : r.display_name || '(이름 없음)') : '로그인 안 함'} · 화면 언어 {r.ui ?? '—'}
                </p>
                {r.admin_note && <p className="fb-note">📝 지시: {r.admin_note}</p>}
                {r.resolved_note && <p className="fb-note done">🔧 처리: {r.resolved_note}</p>}
                {noteFor === r.id ? (
                  <div className="fb-note-edit">
                    <textarea
                      className="input"
                      rows={2}
                      maxLength={1000}
                      autoFocus
                      placeholder="지시 (비워도 돼요) 예) 뜻을 '치아'로 · 예문만 고쳐 · 그대로 둬"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                    <div className="adm-report-actions">
                      <button className="btn btn-pink sm" onClick={() => act(r.id, 'todo', note)}>
                        🤖 맡기기
                      </button>
                      <button className="btn btn-soft sm" onClick={() => setNoteFor(null)}>
                        취소
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="adm-report-actions">
                    {r.status === 'new' && (
                      <>
                        <button
                          className="btn btn-pink sm"
                          onClick={() => {
                            setNoteFor(r.id)
                            setNote(r.admin_note ?? '')
                          }}
                        >
                          🤖 Claude 에게 맡기기
                        </button>
                        <button className="btn btn-soft sm" onClick={() => act(r.id, 'skip')}>
                          넘김
                        </button>
                        <button className="btn btn-soft sm" onClick={() => act(r.id, 'done')}>
                          ✅ 이미 고침
                        </button>
                      </>
                    )}
                    {r.status === 'todo' && (
                      <>
                        <button
                          className="btn btn-soft sm"
                          onClick={() => {
                            setNoteFor(r.id)
                            setNote(r.admin_note ?? '')
                          }}
                        >
                          📝 지시 고치기
                        </button>
                        <button className="btn btn-soft sm" onClick={() => act(r.id, 'new')}>
                          맡기기 취소
                        </button>
                      </>
                    )}
                    {(r.status === 'done' || r.status === 'skip') && (
                      <button className="btn btn-soft sm" onClick={() => act(r.id, 'new')}>
                        다시 열기
                      </button>
                    )}
                    <button className="btn btn-soft sm danger" onClick={() => act(r.id, 'delete')}>
                      삭제
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function Dashboard({ onClose }: { onClose?: () => void }) {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [order, setOrder] = useState<AdminOrder>('recent')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)
  const [mask, setMask] = useState(readMask)
  const [open, setOpen] = useState<AdminUser | null>(null)
  const [tab, setTabState] = useState<AdmTab>(readTab)
  const [fbNew, setFbNew] = useState<number | null>(null)
  const [app, setAppState] = useState<AppFilter>(readApp)
  /** 통계 기준일 (라오스 시간) — 통계 탭이 알려 줌 */
  const [today, setToday] = useState('')
  /** 새로 고침 누른 횟수 (통계 탭이 다시 불러옴) */
  const [tick, setTick] = useState(0)
  /** 고른 앱 (전체면 null) — 서버 함수에는 앱을 골랐을 때만 p_app 을 보냄 */
  const appSel: Edition | null = app === 'all' ? null : app
  /** 앱을 골랐는데 서버에 앱별 함수가 없음 (20261130000000_admin_app_filter.sql 실행 전) */
  const [needSql, setNeedSql] = useState(false)
  const reqId = useRef(0)
  const setTab = (t: AdmTab) => {
    setTabState(t)
    window.scrollTo(0, 0)
    try {
      localStorage.setItem(TAB_KEY, t)
    } catch {
      /* 기억 못 해도 괜찮음 */
    }
  }
  const setApp = (a: AppFilter) => {
    setAppState(a)
    try {
      localStorage.setItem(APP_KEY, a)
    } catch {
      /* 기억 못 해도 괜찮음 */
    }
  }
  const onUsers = tab === 'users'

  // 탭 배지: 새 수정 요청 + 맡김 (모든 앱)
  useEffect(() => {
    let alive = true
    adminFeedbackCounts().then((c) => alive && setFbNew((c.new ?? 0) + (c.todo ?? 0)), () => alive && setFbNew(null))
    return () => {
      alive = false
    }
  }, [tick])
  // 👥 사람 탭을 열었을 때만 사용자 목록을 받음
  const load = useCallback(async () => {
    if (!onUsers) return
    // 앱·정렬을 빨리 바꿔도 마지막에 고른 것만 화면에 (먼저 보낸 요청이 늦게 와도 덮어쓰지 않게)
    const id = ++reqId.current
    const live = () => id === reqId.current
    setLoading(true)
    setErr('')
    setNeedSql(false)
    try {
      const u = await adminUsers(q, order, 50, 0, appSel)
      if (live()) setUsers(u)
    } catch (e) {
      if (!live()) return
      setUsers([])
      if (appSel && isAppFilterMissing(e)) setNeedSql(true)
      else setErr(String((e as Error).message ?? e))
    }
    if (live()) setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, order, appSel, onUsers, tick])
  useEffect(() => {
    load()
  }, [load])

  const more = async () => {
    try {
      const next = await adminUsers(q, order, 50, users.length, appSel)
      setUsers((u) => [...u, ...next])
    } catch (e) {
      setErr(String((e as Error).message ?? e))
    }
  }
  const setMaskSaved = (on: boolean) => {
    setMask(on)
    try {
      localStorage.setItem(MASK_KEY, on ? 'on' : 'off')
    } catch {
      /* 이 기기에서만 기억 못 함 */
    }
  }
  const total = users[0]?.total ?? 0
  const appChips = (
    <div className="adm-chips adm-appchips" role="radiogroup" aria-label="앱" data-scroll-x>
      {APP_FILTERS.map((x) => (
        <button key={x.id} role="radio" aria-checked={app === x.id} className={app === x.id ? 'cchip on' : 'cchip'} onClick={() => setApp(x.id)}>
          {x.label}
        </button>
      ))}
    </div>
  )

  return (
    <div className="screen adm">
      <header className="topbar">
        {onClose && (
          <button className="bubble-btn" onClick={onClose} aria-label="닫기">
            <Icon name="back" />
          </button>
        )}
        <div className="topbar-title">
          <div className="topbar-main">🛠️ 관리자 · 사용 현황</div>
          <div className="topbar-sub">
            {appSel && tab !== 'words' ? `${APP_LABEL[appSel]} · ` : ''}
            {tab === 'stats' && today ? `기준일 ${today} (라오스 시간)` : loading ? '불러오는 중…' : ''}
          </div>
        </div>
        <button className="bubble-btn" onClick={() => setTick((t) => t + 1)} aria-label="새로 고침" disabled={loading}>
          <Icon name="repeat" />
        </button>
      </header>

      <div className={tab === 'stats' ? 'adm-body wide' : 'adm-body'}>
        {/* 큰 탭 4개 — 통계는 그 안에서 다시 주제별 탭 */}
        <nav className="adm-tabs" role="tablist" aria-label="관리자 화면">
          {ADM_TABS.map(([id, icon, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'adm-tab on' : 'adm-tab'} onClick={() => setTab(id)}>
              <span className="adm-tab-icon" aria-hidden>
                {icon}
              </span>
              <span className="adm-tab-label">{label}</span>
              {id === 'requests' && !!fbNew && <span className="adm-tab-badge">{fbNew}</span>}
            </button>
          ))}
        </nav>
        {APP_FILTER_TABS.includes(tab) && appChips}
        {(tab === 'requests' || tab === 'users') && (
          <div className="adm-controls">
            <Toggle id="adm-mask" label="이름·사진 가리기 (화면 공유용)" on={mask} onChange={setMaskSaved} />
          </div>
        )}
        {err && tab === 'users' && <p className="adm-flag">불러오지 못했어요: {err}</p>}
        {needSql && tab === 'users' && <p className="adm-flag">{APP_SQL_NOTE}</p>}

        {tab === 'requests' && (
          <>
            {/* 📮 수정 요청 · 신고 */}
            <FeedbackPanel mask={mask} app={appSel} />
            <Reports mask={mask} />
          </>
        )}

        {/* 📚 코스 단어·문장 검토: 괜찮음 · 제외 · 고칠 곳 */}
        {tab === 'words' && <AdminReview />}

        {/* 📊 통계: 한눈에 · 가입 · 공부 · 나라 · 목적 · 기기 · 로그인 */}
        {tab === 'stats' && <StatsTab app={appSel} tick={tick} onToday={setToday} filters={appChips} />}

        {tab === 'users' && (
          <section className="panel adm-users">
            <h3 className="adm-h">
              사용자별 사용 현황 {total ? <small className="note">· {fmtNum(total)}명</small> : null}
              {appSel && <small className="note"> · {APP_LABEL[appSel]}을 쓰는 사람</small>}
            </h3>
            <form
              className="adm-search"
              onSubmit={(e) => {
                e.preventDefault()
                setQ(search.trim())
              }}
            >
              <input className="input" placeholder="이름 · 카카오 닉네임 · 이메일로 찾기" value={search} onChange={(e) => setSearch(e.target.value)} />
              <button className="btn btn-soft sm" type="submit">
                찾기
              </button>
            </form>
            <div className="adm-chips" role="radiogroup" aria-label="정렬">
              {(
                [
                  ['recent', '최근 활동'],
                  ['new', '신규 가입'],
                  ['points', '포인트'],
                  ['time', '공부 시간'],
                  ['suspect', '⚠️ 의심 신호'],
                ] as [AdminOrder, string][]
              ).map(([id, label]) => (
                <button key={id} role="radio" aria-checked={order === id} className={order === id ? 'cchip on' : 'cchip'} onClick={() => setOrder(id)}>
                  {label}
                </button>
              ))}
            </div>
            <ul className="adm-list">
              {users.map((u) => {
                const real = u.login_name || u.display_name || u.email || '—'
                const name = mask ? maskName(real) : real
                const flag = suspect(u)
                return (
                  <li key={u.user_id}>
                    <button className="adm-row" onClick={() => setOpen(u)}>
                      <Avatar src={mask ? null : u.avatar_url} name={name} size={40} />
                      <span className="adm-row-body">
                        <span className="adm-row-top">
                          <b className="adm-row-name">{name}</b>
                          <span className="note">{countryLabel(u.country)}</span>
                        </span>
                        <span className="adm-row-sub">
                          {PROVIDER[u.provider ?? ''] ?? u.provider ?? '—'}
                          {!mask && <> · {u.email || `ID ${u.user_id}`}</>}
                          {(u.apps ?? '').split(',').filter(Boolean).map((a) => (
                            <span key={a} className="chip tiny adm-app">{APP_LABEL[a] ?? a}</span>
                          ))}
                        </span>
                        <span className="adm-row-sub">
                          가입 {fmtDay(u.created_at)} · 로그인 {ago(u.last_sign_in)} · 공부 {ago(u.last_seen)}
                          {appSel && appSel !== 'ko' ? <> · {courseLabelAll(`${appSel}:${u.course}`)}</> : (u.apps ?? '').includes('ko') && <> · {courseLabel(u.course, u.topik_level)}</>}
                        </span>
                        <span className="adm-row-sub">📍 {placeLabel(u.geo_country, u.geo_city)}
                        </span>
                        <span className="adm-row-sub">
                          활동 {u.active_days}일 · {fmtDur(u.study_seconds)} · 단어 {fmtNum(u.words)} · ⭐ {fmtNum(u.points)} <small>(7일 {fmtNum(u.points_7d)})</small>
                        </span>
                        {flag && <span className="adm-row-flag">⚠️ {flag}</span>}
                      </span>
                    </button>
                  </li>
                )
              })}
              {!loading && !needSql && users.length === 0 && <li className="note">{appSel ? `${APP_LABEL[appSel]}을 쓰는 로그인 사용자가 없어요` : '아직 로그인한 사용자가 없어요'}</li>}
            </ul>
            {users.length < total && (
              <button className="btn btn-soft btn-block" onClick={more}>
                더 보기 ({users.length}/{total})
              </button>
            )}
            <p className="note">
              로그인(카카오·Facebook)한 사람의 원래 이름·로그인 방법이에요 (관리자만 봄). {appSel ? `활동·점수·코스는 ${APP_LABEL[appSel]} 기록만이에요 (앱 표시는 그 사람이 쓰는 모든 앱).` : '활동·점수는 네 앱을 합친 값이에요.'} 로그인 없이 쓰는 사람은 📱 앱·로그인 탭에 기기 기준으로 나와요.
            </p>
          </section>
        )}
      </div>
      {open && <UserSheet user={open} mask={mask} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** 로그인 → 관리자 확인 → 대시보드 */
export default function AdminScreen({ onClose }: { onClose?: () => void }) {
  const auth = useAuth()
  const [state, setState] = useState<'checking' | 'yes' | 'no'>('checking')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    let alive = true
    if (auth.status !== 'in') {
      setState('no')
      return
    }
    setState('checking')
    checkAdmin().then((ok) => alive && setState(ok ? 'yes' : 'no'))
    return () => {
      alive = false
    }
  }, [auth.status, auth.me?.id])

  if (auth.status === 'in' && state === 'yes') return <Dashboard onClose={onClose} />

  const sql = auth.me ? `insert into public.admins (user_id) values ('${auth.me.id}');` : ''
  return (
    <div className="screen adm">
      <header className="topbar">
        {onClose && (
          <button className="bubble-btn" onClick={onClose} aria-label="닫기">
            <Icon name="back" />
          </button>
        )}
        <div className="topbar-title">
          <div className="topbar-main">🛠️ 관리자</div>
        </div>
      </header>
      <div className="adm-body">
        {((auth.status === 'in' && state === 'checking') || auth.status === 'loading') && <p className="note center">확인 중…</p>}
        {auth.status === 'in' && state === 'no' && (
          <section className="panel form">
            <h3 className="adm-h">이 계정은 아직 관리자가 아니에요</h3>
            <p className="note">Supabase → SQL Editor 에서 아래 한 줄을 실행하면 이 계정이 관리자가 돼요.</p>
            <pre className="adm-sql">{sql}</pre>
            <button
              className="btn btn-soft btn-block"
              onClick={() => {
                navigator.clipboard?.writeText(sql).then(() => setCopied(true), () => {})
              }}
            >
              {copied ? '✓ 복사했어요' : 'SQL 복사'}
            </button>
            <button className="btn btn-soft btn-block" onClick={() => signOut()}>
              다른 계정으로 로그인
            </button>
          </section>
        )}
        {(auth.status === 'out' || auth.status === 'off') && (
          <section className="panel form">
            <h3 className="adm-h">관리자 로그인</h3>
            <form
              className="form"
              onSubmit={async (e) => {
                e.preventDefault()
                setMsg('')
                const err = await signInWithEmail(email, pw)
                if (err) setMsg(err === 'Invalid login credentials' ? '이메일 또는 비밀번호가 맞지 않아요' : err)
              }}
            >
              <label className="label" htmlFor="adm-email">
                이메일
              </label>
              <input id="adm-email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
              <label className="label" htmlFor="adm-pw">
                비밀번호
              </label>
              <input id="adm-pw" className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
              {msg && <p className="adm-flag">{msg}</p>}
              <button className="btn btn-pink btn-block" type="submit" disabled={!email || !pw}>
                로그인
              </button>
            </form>
            {/* Facebook 로그인은 Meta 앱 심사 끝날 때까지 끔 (config FACEBOOK_LOGIN) */}
            {FB_LOGIN_ON ? (
              <button className="fb-btn" onClick={() => signInWithFacebook()}>
                <span className="fb-logo" aria-hidden="true">
                  f
                </span>{' '}
                Facebook으로 로그인
              </button>
            ) : (
              <button className="btn btn-soft btn-block" onClick={() => signInWithKakao()}>
                💬 카카오로 로그인
              </button>
            )}
            <p className="note">관리자 계정은 Supabase → Authentication → Users → Add user 로 만들고, SQL 한 줄로 관리자로 지정해요.</p>
          </section>
        )}
      </div>
    </div>
  )
}
