// 🎯 오늘의 미션: 작고 쉬운 목표 3개 (홈 카드) + 끝냈을 때 화면 위에 잠깐 뜨는 알림 띠 (App 전체)
// 미션 고르기 · 세기 · 점수는 store.ts '오늘의 미션' (하나 +3 ⭐ · 셋 다 +5 ⭐ 더)
import { useEffect, useState } from 'react'
import { useApp } from '../ctx'
import { missionProgress, onMission, todayOf, useStore, MISSION_ALL_BONUS, MISSION_POINT, type Mission, type MissionEvent } from '../store'
import { SCORE_SHOWN } from '../config'
import { sfx } from '../audio'
import { fireworks } from '../fx'
import { RANK_ANIMALS } from '../mascot'
import { loc } from '../i18n'

const ICON: Record<Mission['kind'], string> = { cards: '🃏', marks: '✅', min: '⏱️', correct: '🎯' }

export function useMissionLabel() {
  const { tf } = useApp()
  return (m: Mission) =>
    m.kind === 'cards' ? tf('missionCards', m.goal) : m.kind === 'marks' ? tf('missionMarks', m.goal) : m.kind === 'min' ? tf('missionMin', m.goal) : tf('missionCorrect', m.goal)
}

export default function DailyMissions() {
  const { t, tf } = useApp()
  const s = useStore()
  const label = useMissionLabel()
  const today = todayOf(s)
  const doneAll = today.missions.every((m) => today.done.includes(m.id))
  return (
    <section className={doneAll ? 'panel dm dm-all' : 'panel dm'} aria-label={t('missionTitle')}>
      <div className="dm-head">
        <h2 className="h3">🎯 {t('missionTitle')}</h2>
        <span className="dm-count num">
          {today.done.length}/{today.missions.length}
        </span>
      </div>
      <ul className="dm-list">
        {today.missions.map((m) => {
          const have = Math.min(m.goal, missionProgress(today, m))
          const done = today.done.includes(m.id)
          return (
            <li key={m.id} className={done ? 'dm-row done' : 'dm-row'}>
              <span className="dm-icon" aria-hidden="true">
                {done ? '✔️' : ICON[m.kind]}
              </span>
              <span className="dm-body">
                <span className="dm-label">{label(m)}</span>
                <span className="dm-bar" aria-hidden="true">
                  <i style={{ width: `${(have / m.goal) * 100}%` }} />
                </span>
              </span>
              <span className="dm-num num">
                {have}/{m.goal}
              </span>
              {SCORE_SHOWN && <span className="dm-pts num">+{MISSION_POINT}⭐</span>}
            </li>
          )
        })}
      </ul>
      <p className="dm-foot">{doneAll ? `🎉 ${t('missionAllDone')}` : SCORE_SHOWN ? tf('missionBonus', MISSION_ALL_BONUS) : ''}</p>
    </section>
  )
}

/** 미션을 끝내면 화면 위에 2.6초 동안 뜨는 띠 (어느 화면에서든) */
export function MissionToast() {
  const { t, tf, ui } = useApp()
  const label = useMissionLabel()
  const [ev, setEv] = useState<(MissionEvent & { key: number }) | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const off = onMission((e) => {
      setEv({ ...e, key: Date.now() + Math.random() })
      if (e.all || e.rank) {
        sfx.fanfare()
        fireworks(5)
      } else sfx.levelUp()
      clearTimeout(timer)
      timer = setTimeout(() => setEv(null), 2600)
    })
    return () => {
      off()
      clearTimeout(timer)
    }
  }, [])
  if (!ev) return null
  // 계급이 올랐을 때 (다른 코스는 외운 단어 수로)
  if (ev.rank) {
    const a = RANK_ANIMALS[Math.min(RANK_ANIMALS.length, ev.rank) - 1]
    return (
      <div key={ev.key} className="dm-toast all" role="status" aria-live="polite">
        <span className="dm-toast-icon" aria-hidden="true">
          {a.emoji}
        </span>
        <span className="dm-toast-text">
          <b>{tf('becameAnimal', loc(a.name, ui))}</b>
          <span>{tf('tierN', ev.rank)}</span>
        </span>
      </div>
    )
  }
  return (
    <div key={ev.key} className={ev.all ? 'dm-toast all' : 'dm-toast'} role="status" aria-live="polite">
      <span className="dm-toast-icon" aria-hidden="true">
        {ev.all ? '🏆' : '🎯'}
      </span>
      <span className="dm-toast-text">
        <b>{ev.all ? t('missionAllDone') : t('missionDone')}</b>
        {ev.mission && <span>{label(ev.mission)}</span>}
      </span>
      {SCORE_SHOWN && ev.pts > 0 && <span className="dm-toast-pts num">+{ev.pts} ⭐</span>}
    </div>
  )
}
