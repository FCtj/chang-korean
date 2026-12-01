// 코스 고르기: 처음 체험 끝 · 홈 '코스 바꾸기' 창 · 홈 아래 '다른 코스' 줄
import { useApp } from '../ctx'
import { loc } from '../i18n'
import { COURSES, JOB_TRACKS, TOPIK_LEVELS, courseTracks, findCourse, topikTrack, type CourseId } from '../data/courses'
import { ED_INFO, IS_KO } from '../edition'
import { useState } from 'react'
import { PACKS, ROUNDS, type Round } from '../data/words'
import { currentCourse, currentJobTrack, setCourse, unitPassed, useStore, type State } from '../store'
import { sfx } from '../audio'
import { MASCOT_EMOJI, mascotOf } from '../mascot'

/** 코스 진행: 끝낸 단원 / 전체 단원 */
export function courseProgress(s: State, id: CourseId): { done: number; total: number } {
  const units: Round[] = id === 'basic' ? [...PACKS, ...ROUNDS] : courseTracks(id).flatMap((t) => t.units)
  const done = units.filter((u) => s.passedRounds.includes(u.id)).length
  return { done, total: units.length }
}

/** 라오스어판: 상황별을 한 칸으로 묶지 않고 상황마다 한 칸 (ED_INFO.daily.spread) */
const SPREAD = !IS_KO && !!ED_INFO.daily.spread

export default function CoursePicker({ current, recommend, recommendTrack, onPick }: { current: CourseId | null; recommend?: CourseId; recommendTrack?: string; onPick: (id: CourseId, sub?: string) => void }) {
  const s = useStore()
  const { t, tf, ui } = useApp()
  return (
    <div className="course-list" role="list">
      {COURSES.flatMap((c): Array<typeof c & { track?: string; first?: boolean }> => {
        if (!(SPREAD && c.id === 'job')) return [c]
        // 상황(트랙)마다 한 칸
        return JOB_TRACKS.map((tr, i) => ({ id: c.id, icon: tr.icon, title: tr.title, desc: tr.desc, track: tr.id, first: i === 0 }))
      }).map((c) => {
        const track = c.track
        if (track) {
          const tr = JOB_TRACKS.find((x) => x.id === track)!
          const done = tr.units.filter((u) => unitPassed(s, u.id)).length
          const on = current === 'job' && currentJobTrack(s) === track
          const rec = !on && recommend === 'job' && (recommendTrack ? recommendTrack === track : !!c.first)
          return (
            <button key={track} role="listitem" className={on || rec ? 'course-card on' : 'course-card'} aria-current={on || undefined} onClick={() => onPick('job', track)}>
              {on && <span className="pack-badge">{t('nowStudying')}</span>}
              {rec && <span className="pack-badge">⭐ {t('recommended')}</span>}
              <span className="course-icon" aria-hidden="true">
                {c.icon}
              </span>
              <span className="course-body">
                <span className="course-title">{loc(c.title, ui)}</span>
                <span className="course-desc">{loc(c.desc, ui)}</span>
                <span className="course-meta num">{tf('unitsDone', done, tr.units.length)}</span>
              </span>
            </button>
          )
        }
        const { done, total } = courseProgress(s, c.id)
        const on = c.id === current
        const rec = !on && c.id === recommend
        return (
          <button key={c.id} role="listitem" className={on || rec ? 'course-card on' : 'course-card'} aria-current={on || undefined} onClick={() => onPick(c.id)}>
            {on && <span className="pack-badge">{t('nowStudying')}</span>}
            {rec && <span className="pack-badge">⭐ {t('recommended')}</span>}
            <span className="course-icon" aria-hidden="true">
              {c.id === 'basic' ? MASCOT_EMOJI[mascotOf(s.country)] : c.icon}
            </span>
            <span className="course-body">
              <span className="course-title">{loc(c.title, ui)}</span>
              <span className="course-desc">{loc(c.desc, ui)}</span>
              <span className="course-meta num">{total ? tf('unitsDone', done, total) : t('comingSoon')}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** 홈: 코스 바꾸기 창 — ① 코스 고르기 → (일·알바 · TOPIK 처럼 안에 여러 개가 있으면) ② 일 종류 · 급 고르기 */
export function CourseSheet({ onClose }: { onClose: () => void }) {
  const s = useStore()
  const { t, tf, ui } = useApp()
  const [sub, setSub] = useState<CourseId | null>(null)
  const done = (id: CourseId, n?: number | string) => {
    sfx.pop()
    setCourse(id, n)
    onClose()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const pick = (id: CourseId, track?: string) => {
    if (track) return done(id, track) // 상황 한 칸을 바로 고름
    // 안에 고를 것이 여러 개인 코스는 다음 단계로
    if ((id === 'job' && JOB_TRACKS.length > 1) || (id === 'topik' && TOPIK_LEVELS.length > 1)) {
      sfx.pop()
      setSub(id)
    } else done(id)
  }
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet course-sheet" role="dialog" aria-label={t('changeCourse')} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" aria-hidden="true" />
        {!sub ? (
          <>
            <h2 className="h3">⇄ {t('changeCourse')}</h2>
            <p className="note">{t('courseHint')}</p>
            <CoursePicker current={currentCourse(s)} onPick={pick} />
          </>
        ) : (
          <>
            <div className="sheet-sub-head">
              <button className="btn btn-soft sm" onClick={() => setSub(null)}>
                ← {t('back')}
              </button>
              <h2 className="h3">
                {findCourse(sub).icon} {loc(findCourse(sub).title, ui)}
              </h2>
            </div>
            <p className="note">{t('pickOne')}</p>
            {sub === 'job' ? (
              <div className="job-tracks" role="list">
                {JOB_TRACKS.map((tr) => {
                  const on = currentCourse(s) === 'job' && tr.id === currentJobTrack(s)
                  return (
                    <button key={tr.id} role="listitem" className={`job-tr ${on ? 'on' : ''}`} onClick={() => done('job', tr.id)}>
                      <span className="job-tr-icon" aria-hidden="true">
                        {tr.icon}
                      </span>
                      <span className="job-tr-name">{loc(tr.title, ui)}</span>
                      <span className="job-tr-sub num">
                        {tr.units.filter((u) => unitPassed(s, u.id)).length}/{tr.units.length}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <>
                <div className="topik-levels" role="list">
                  {TOPIK_LEVELS.map((n) => {
                    const tr = topikTrack(n)
                    const total = tr?.units.length ?? 0
                    const on = currentCourse(s) === 'topik' && n === s.topikLevel
                    return (
                      <button key={n} role="listitem" disabled={!total} className={`topik-lv ${on ? 'on' : ''} ${total ? '' : 'soon'} ${n <= 2 ? 'lv-i' : 'lv-ii'}`} onClick={() => done('topik', n)}>
                        <span className="topik-lv-no">{tf('topikLevel', n)}</span>
                        <span className="topik-lv-sub num">{total ? `${tr!.units.filter((u) => unitPassed(s, u.id)).length}/${total}` : t('comingSoon')}</span>
                      </button>
                    )
                  })}
                </div>
                <div className="topik-legend" aria-hidden="true">
                  <span className="lv-i">{IS_KO ? 'TOPIK I · 1–2' : ED_INFO.legend[0]}</span>
                  <span className="lv-ii">{IS_KO ? 'TOPIK II · 3–6' : ED_INFO.legend[1]}</span>
                </div>
              </>
            )}
          </>
        )}
      </section>
    </div>
  )
}

/** 홈 아래: 다른 코스 (가로로 넘겨 보기) */
export function OtherCourses() {
  const s = useStore()
  const { t, ui } = useApp()
  const cur = currentCourse(s)
  return (
    <section className="other-courses">
      <h2 className="h3">🧭 {t('otherCourses')}</h2>
      <div className="other-row">
        {COURSES.filter((c) => c.id !== cur).map((c) => {
          const { done, total } = courseProgress(s, c.id)
          return (
            <button
              key={c.id}
              className="other-card"
              onClick={() => {
                sfx.pop()
                setCourse(c.id)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            >
              <span className="other-icon" aria-hidden="true">
                {c.id === 'basic' ? MASCOT_EMOJI[mascotOf(s.country)] : c.icon}
              </span>
              <span className="other-title">{loc(c.title, ui)}</span>
              <span className="pack-bar" aria-hidden="true">
                <span style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
