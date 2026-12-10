// 🛠️ 관리자 통계용 그림: 큰 숫자 타일 · 날짜별 막대 그래프 · 순위 막대 · 접는 칸
// 차트 라이브러리 없이 SVG/CSS 로 (앱 용량 · 오프라인 한 파일 빌드). 색은 styles.css 의 --adm-s1 · --adm-s2 (밝은/어두운 테마 따로 고른 값)
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { fmtDay, fmtNum } from './util'

/** 지난 기간 대비 증감. prev 가 없거나 0 이면 % 대신 말로 */
export type Delta = { dir: 'up' | 'down' | 'flat'; text: string }
export function deltaOf(cur: number, prev: number | null | undefined): Delta | undefined {
  if (prev == null) return undefined
  if (prev === 0) return cur === 0 ? { dir: 'flat', text: '변화 없음' } : { dir: 'up', text: '새로 생김' }
  const pct = Math.round(((cur - prev) * 100) / prev)
  if (pct === 0) return { dir: 'flat', text: '변화 없음' }
  return { dir: pct > 0 ? 'up' : 'down', text: `${Math.abs(pct)}%` }
}
function DeltaChip({ d, vs }: { d: Delta; vs?: string }) {
  return (
    <span className={`adm-delta ${d.dir}`}>
      <span aria-hidden>{d.dir === 'up' ? '▲' : d.dir === 'down' ? '▼' : '–'}</span>
      <span className="sr-only">{d.dir === 'up' ? '늘어남' : d.dir === 'down' ? '줄어듦' : ''}</span> {d.text}
      {vs && <span className="adm-delta-vs"> {vs}</span>}
    </span>
  )
}

/** 큰 숫자 타일: 이름 · 값(+단위) · 증감 · 한 줄 보탬말 */
export function Kpi({ label, value, unit, delta, vs, sub }: { label: string; value: string; unit?: string; delta?: Delta; vs?: string; sub?: ReactNode }) {
  return (
    <div className="adm-kpi">
      <span className="adm-kpi-label">{label}</span>
      <span className="adm-kpi-value">
        {value}
        {unit && <small>{unit}</small>}
      </span>
      {delta && <DeltaChip d={delta} vs={vs} />}
      {sub && <span className="adm-kpi-sub">{sub}</span>}
    </div>
  )
}

/** 접어 두는 칸 (자세한 표 · 풀이) */
export function Fold({ title, children, count }: { title: ReactNode; children: ReactNode; count?: number }) {
  return (
    <details className="adm-fold">
      <summary>
        <span>{title}</span>
        {count != null && <span className="adm-fold-n">{fmtNum(count)}</span>}
      </summary>
      <div className="adm-fold-body">{children}</div>
    </details>
  )
}

/** 카드: 제목 + ⓘ(누르면 풀이) + 오른쪽 칸 */
export function Card({ title, hint, right, children, className = '' }: { title: ReactNode; hint?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <section className={`adm-card ${className}`}>
      <div className="adm-card-head">
        <h3 className="adm-card-title">
          {title}
          {hint && (
            <button type="button" className={open ? 'adm-info on' : 'adm-info'} aria-expanded={open} aria-controls={id} aria-label="설명 보기" onClick={() => setOpen(!open)}>
              ⓘ
            </button>
          )}
        </h3>
        {right && <div className="adm-card-right">{right}</div>}
      </div>
      {hint && open && (
        <p id={id} className="adm-hint">
          {hint}
        </p>
      )}
      {children}
    </section>
  )
}

/** 눈금 꼭대기: 보기 좋은 수로 올림 (가운데 눈금이 정수가 되게) */
export function niceMax(max: number): number {
  if (max <= 4) return 4
  const p = 10 ** Math.floor(Math.log10(max))
  for (const m of p === 1 ? [6, 8, 10] : [1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10]) if (max <= m * p) return m * p
  return 10 * p
}

export type DayPoint = { day: string; v: number; v2?: number }

/**
 * 날짜별 막대 그래프 한 개. 0인 날도 자리를 지킴.
 * - 막대에 올리거나(PC) 누르면(폰) 그날 값 · 키보드 ← → 로도
 * - legend 가 있으면 두 가지를 쌓음 (v 아래 · v2 위) — 색 + 범례 글 + 표로 구분
 * - '표로 보기' 로 모든 값을 숫자로
 */
export function DayChart({
  title,
  data,
  unit,
  fmt = fmtNum,
  legend,
  prev,
  vs,
  hint,
  right,
}: {
  title: string
  data: DayPoint[]
  unit: string
  fmt?: (n: number) => string
  /** [v 이름, v2 이름] */
  legend?: [string, string]
  /** 지난 같은 기간의 합계 (있으면 증감 표시) */
  prev?: number | null
  vs?: string
  hint?: ReactNode
  right?: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(326)
  const [hover, setHover] = useState<number | null>(null)
  const [pin, setPin] = useState<number | null>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setW(Math.max(240, Math.floor(el.clientWidth)))
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    setPin(null)
    setHover(null)
  }, [data.length])

  const sum = (d: DayPoint) => d.v + (d.v2 ?? 0)
  const n = data.length
  const total = data.reduce((s, d) => s + sum(d), 0)
  const total1 = data.reduce((s, d) => s + d.v, 0)
  const top = niceMax(Math.max(1, ...data.map(sum)))
  const ticks = [0, top / 2, top]
  const H = W >= 560 ? 200 : 150
  const padT = 10
  const padB = 22
  const gutter = Math.max(...ticks.map((t) => fmt(t).length)) * 6.5 + 10
  const plotW = W - gutter - 2
  const slot = n ? plotW / n : plotW
  const bw = Math.max(2, Math.min(24, slot - 2))
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / top)
  const base = y(0)
  const labelEvery = Math.max(1, Math.ceil(52 / slot))
  const cur = hover ?? pin
  const sel = cur != null ? data[cur] : null
  const cx = (i: number) => gutter + i * slot + slot / 2
  const delta = prev != null ? deltaOfTotal(total, prev) : undefined

  const onKey = (e: KeyboardEvent) => {
    if (!n) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const from = pin ?? (e.key === 'ArrowLeft' ? n : -1)
      setPin(Math.max(0, Math.min(n - 1, from + (e.key === 'ArrowLeft' ? -1 : 1))))
    } else if (e.key === 'Escape') setPin(null)
  }
  // 풍선은 고른 막대 위에 — 양 끝에서는 안쪽으로
  const tipSide = cur != null && cx(cur) > W / 2 ? 'end' : 'start'

  return (
    <Card
      className="adm-chartcard"
      title={title}
      hint={hint}
      right={right}
    >
      <div className="adm-chart-sum">
        <span className="adm-chart-total">
          {fmt(total)}
          <small>{unit}</small>
        </span>
        <span className="adm-chart-meta">
          최근 {n}일 합계{n > 1 ? ` · 하루 평균 ${fmt(total / n)}${unit}` : ''}
        </span>
        {delta && <DeltaChip d={delta} vs={vs} />}
      </div>
      {legend && (
        <div className="adm-legend">
          <span className="adm-legend-item">
            <i className="adm-key" /> {legend[0]} <b>{fmt(total1)}</b>
          </span>
          <span className="adm-legend-item">
            <i className="adm-key k2" /> {legend[1]} <b>{fmt(total - total1)}</b>
          </span>
        </div>
      )}
      <div
        ref={box}
        className="adm-plot"
        tabIndex={0}
        role="group"
        aria-label={`${title}: 최근 ${n}일, 합계 ${fmt(total)}${unit}. 왼쪽 · 오른쪽 화살표로 날짜를 고를 수 있어요`}
        onKeyDown={onKey}
        onPointerLeave={() => setHover(null)}
      >
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-hidden="true">
          {ticks.map((t, i) => (
            <g key={i}>
              <line className={i === 0 ? 'adm-base' : 'adm-grid'} x1={gutter} x2={W} y1={Math.round(y(t)) + 0.5} y2={Math.round(y(t)) + 0.5} />
              <text className="adm-tick" x={gutter - 6} y={y(t) + 3.5} textAnchor="end">
                {fmt(t)}
              </text>
            </g>
          ))}
          {sel && cur != null && <line className="adm-cross" x1={cx(cur)} x2={cx(cur)} y1={padT} y2={base} />}
          {data.map((d, i) => {
            const t = sum(d)
            const x = cx(i) - bw / 2
            const hAll = t > 0 ? Math.max(2, base - y(t)) : 0
            const h1 = t > 0 ? (d.v > 0 ? Math.max(d.v2 ? 1 : 2, (hAll * d.v) / t) : 0) : 0
            const h2 = hAll - h1
            const gap = h1 > 3 && h2 > 3 ? 2 : 0
            const r = Math.min(4, bw / 2)
            const cap = (yTop: number, h: number) => {
              const rr = Math.min(r, h)
              return `M${x},${yTop + h} v${-(h - rr)} q0,${-rr} ${rr},${-rr} h${bw - 2 * rr} q${rr},0 ${rr},${rr} v${h - rr} z`
            }
            const on = cur === i ? ' on' : cur != null ? ' dim' : ''
            return (
              <g key={d.day}>
                {h1 > 0 && (h2 > 0 ? <rect className={`adm-bar${on}`} x={x} y={base - h1} width={bw} height={h1} /> : <path className={`adm-bar${on}`} d={cap(base - h1, h1)} />)}
                {h2 - gap > 0 && <path className={`adm-bar k2${on}`} d={cap(base - hAll, h2 - gap)} />}
                <rect
                  className="adm-hit"
                  x={gutter + i * slot}
                  y={0}
                  width={slot}
                  height={H}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
                  onClick={() => setPin(pin === i ? null : i)}
                />
              </g>
            )
          })}
          {data.map((d, i) =>
            (n - 1 - i) % labelEvery === 0 ? (
              <text key={d.day} className="adm-tick" x={cx(i)} y={H - 6} textAnchor={i === n - 1 && slot < 30 ? 'end' : i === 0 && slot < 30 ? 'start' : 'middle'}>
                {fmtDay(d.day)}
              </text>
            ) : null,
          )}
        </svg>
        {sel && cur != null && (
          <div className={`adm-tip ${tipSide}`} style={{ left: cx(cur) }} role="status">
            <span className="adm-tip-day">{fmtDay(sel.day)}</span>
            <span className="adm-tip-val">
              {fmt(sum(sel))}
              {unit}
            </span>
            {legend && (
              <span className="adm-tip-rows">
                <span>
                  <i className="adm-key" /> {legend[0]} <b>{fmt(sel.v)}</b>
                </span>
                <span>
                  <i className="adm-key k2" /> {legend[1]} <b>{fmt(sel.v2 ?? 0)}</b>
                </span>
              </span>
            )}
          </div>
        )}
      </div>
      <Fold title="표로 보기">
        <div className="adm-table-wrap" data-scroll-x>
          <table className="adm-table">
            <thead>
              <tr>
                <th>날짜</th>
                {legend ? (
                  <>
                    <th>{legend[0]}</th>
                    <th>{legend[1]}</th>
                    <th>합계</th>
                  </>
                ) : (
                  <th>{unit ? `값 (${unit})` : '값'}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.day}>
                  <td>{fmtDay(d.day)}</td>
                  {legend ? (
                    <>
                      <td>{fmt(d.v)}</td>
                      <td>{fmt(d.v2 ?? 0)}</td>
                      <td>{fmt(sum(d))}</td>
                    </>
                  ) : (
                    <td>{fmt(d.v)}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Fold>
    </Card>
  )
}
const deltaOfTotal = (cur: number, prev: number) => deltaOf(cur, prev)

/** 항목별 수 (가로 막대, 큰 순서 · 한 색). 많으면 위 limit 개만 보이고 '더 보기' */
export function RankBars({ counts, label, unit = '명', limit = 6, empty = '아직 없음' }: { counts: Record<string, number>; label: (k: string) => string; unit?: string; limit?: number; empty?: string }) {
  const [all, setAll] = useState(false)
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1])
  const max = Math.max(1, ...rows.map((r) => r[1]))
  const sum = rows.reduce((s, r) => s + r[1], 0)
  const shown = all ? rows : rows.slice(0, limit)
  if (!rows.length) return <p className="note">{empty}</p>
  return (
    <div className="adm-rank">
      {shown.map(([k, v]) => (
        <div key={k} className="adm-rank-row">
          <span className="adm-rank-label">{label(k)}</span>
          <span className="adm-rank-n">
            <b>{fmtNum(v)}</b>
            {unit} <small>{sum ? Math.round((v * 100) / sum) : 0}%</small>
          </span>
          <span className="adm-rank-track" aria-hidden>
            <span className="adm-rank-bar" style={{ width: `${(v / max) * 100}%` }} />
          </span>
        </div>
      ))}
      {rows.length > limit && (
        <button type="button" className="adm-more" onClick={() => setAll(!all)}>
          {all ? '접기' : `더 보기 (${rows.length - limit})`}
        </button>
      )}
    </div>
  )
}

/** 빈 날을 0으로 채운 최근 n일 (서버가 기록 있는 날만 줄 때) */
export function fillDays<T extends { day: string }>(rows: T[], n: number, today: string, zero: (day: string) => T): T[] {
  const by = new Map(rows.map((r) => [r.day.slice(0, 10), r]))
  const [y, m, d] = today.slice(0, 10).split('-').map(Number)
  const out: T[] = []
  for (let i = n - 1; i >= 0; i--) {
    const key = new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10)
    out.push(by.get(key) ?? zero(key))
  }
  return out
}
