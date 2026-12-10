// 📊 관리자 통계 — 안쪽 탭으로 한 번에 한 주제만: 한눈에 · 가입 · 공부 · 나라·목적 · 기기 · 로그인
// 탭마다: 큰 숫자 타일 → 그래프 하나 → 자세한 표 · 풀이는 접어 둠. 앱 · 기간 고르기는 맨 위 한 곳.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Segmented } from '../../ui'
import { type Edition } from '../../edition'
import {
  adminAccessPlaces,
  adminDeviceOverview,
  adminEditionOverview,
  adminLoginOverview,
  adminOverview,
  adminPurposeOverview,
  checkActivityLogging,
  isAppFilterMissing,
  lastActivityReport,
  useAuth,
  COUNTRIES,
  type AdminOverview,
  type DeviceStats,
  type EditionStats,
} from '../../backend'
import { Card, DayChart, Fold, Kpi, RankBars, deltaOf, fillDays } from './charts'
import {
  APP_LABEL,
  PROVIDER,
  ago,
  countryLabel,
  courseLabelAll,
  coursePrettyOf,
  flagOf,
  fmtDay,
  fmtDur,
  fmtDurBig,
  fmtNum,
  nativeLabel,
  placeLabel,
  purposeIconOf,
  purposeLabelOf,
  regionKo,
  type PApp,
} from './util'

export type StatSub = 'home' | 'signup' | 'study' | 'people' | 'devices' | 'login'
const SUBS: [StatSub, string][] = [
  ['home', '한눈에'],
  ['signup', '가입'],
  ['study', '공부'],
  ['people', '나라·목적'],
  ['devices', '기기'],
  ['login', '로그인'],
]
const SUB_KEY = 'chang-korean:admin-stat-tab'
const readSub = (): StatSub => {
  try {
    const t = localStorage.getItem(SUB_KEY) as StatSub | null
    return t && SUBS.some(([id]) => id === t) ? t : 'home'
  } catch {
    return 'home'
  }
}
type Days = '7' | '30' | '90'
type LoginDays = '1' | '7' | '30'
const APPS4 = ['ko', 'ja', 'en', 'lo'] as const
/** 앱을 골랐는데 서버에 앱별 함수가 아직 없을 때 (SQL 실행 전) */
const APP_SQL_NOTE = '앱별 보기는 Supabase SQL 편집기에서 20261130000000_admin_app_filter.sql 을 실행해야 보여요'

/** 서버 값 불러오기 — 다시 부르는 동안에는 앞의 값을 그대로 둠 (화면이 깜박이지 않게) */
function useLoad<T>(fn: () => Promise<T>, deps: unknown[], on = true) {
  const [s, setS] = useState<{ data: T | null; err: string; busy: boolean }>({ data: null, err: '', busy: false })
  useEffect(() => {
    if (!on) return
    let alive = true
    setS((p) => ({ ...p, err: '', busy: true }))
    fn().then(
      (data) => alive && setS({ data, err: '', busy: false }),
      (e) => alive && setS({ data: null, err: String((e as Error)?.message ?? e), busy: false }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, on])
  return s
}
const minutes = (sec: number) => Math.round(sec / 60)
const countryName = (k: string) => (k === 'ZZ' ? '🌐 모름' : `${flagOf(k)} ${COUNTRIES.find((c) => c.code === k)?.ko ?? regionKo(k)}`)

// ───────── 한눈에 · 가입 · 공부 (admin_overview) ─────────
function useOverviewParts(ov: AdminOverview, n: number) {
  return useMemo(() => {
    const all = ov.series
    const cur = all.slice(-n)
    const prev = all.length >= 2 * n ? all.slice(-2 * n, -n) : null
    const sum = (rows: typeof all | null, f: (d: (typeof all)[number]) => number) => (rows ? rows.reduce((s, d) => s + f(d), 0) : null)
    const people = (d: (typeof all)[number]) => d.active + (d.anon_active ?? 0)
    const secs = (d: (typeof all)[number]) => d.seconds + (d.anon_seconds ?? 0)
    return {
      cur,
      signups: sum(cur, (d) => d.signups) ?? 0,
      signupsPrev: sum(prev, (d) => d.signups),
      people: sum(cur, people) ?? 0,
      peoplePrev: sum(prev, people),
      secs: sum(cur, secs) ?? 0,
      secsPrev: sum(prev, secs),
    }
  }, [ov, n])
}

function Home({ ov, n, app, devs }: { ov: AdminOverview; n: number; app: Edition | null; devs: Partial<Record<(typeof APPS4)[number], DeviceStats>> | null }) {
  const p = useOverviewParts(ov, n)
  const vs = `지난 ${n}일 대비`
  const byApp = devs ? Object.fromEntries(APPS4.filter((k) => devs[k]?.devices_7d).map((k) => [k, devs[k]!.devices_7d])) : null
  return (
    <>
      <div className="adm-kpis">
        <Kpi label={app ? '이 앱 가입자' : '전체 가입자'} value={fmtNum(ov.users)} unit="명" sub={`오늘 +${fmtNum(ov.new_today)}`} />
        <Kpi label="오늘 공부한 사람" value={fmtNum(ov.active_today + (ov.anon_today ?? 0))} unit="명" sub={`로그인 ${fmtNum(ov.active_today)} · 기기 ${fmtNum(ov.anon_today ?? 0)}`} />
        <Kpi label={`신규 가입 · ${n}일`} value={fmtNum(p.signups)} unit="명" delta={deltaOf(p.signups, p.signupsPrev)} vs={vs} />
        <Kpi label={`공부 시간 · ${n}일`} value={fmtDurBig(p.secs)} delta={deltaOf(p.secs, p.secsPrev)} vs={vs} />
        <Kpi label="다시 온 비율" value={`${ov.users ? Math.round((ov.active_7d * 100) / ov.users) : 0}`} unit="%" sub="가입자 중 7일 안에 공부" />
        <Kpi label="7일 포인트" value={fmtNum(ov.points_7d)} sub="서버에 기록된 것만" />
      </div>
      <DayChart
        title="날짜별 공부한 사람"
        data={p.cur.map((d) => ({ day: d.day, v: d.active, v2: d.anon_active ?? 0 }))}
        unit="명"
        legend={['로그인', '로그인 안 한 기기']}
        prev={p.peoplePrev}
        vs={vs}
        hint="하루에 실제로 공부한 사람 수예요. 합계는 날마다 센 수를 더한 값이라 같은 사람이 여러 날 들어가요."
      />
      {!app && byApp && Object.keys(byApp).length > 0 && (
        <Card title="앱별 · 7일 동안 쓴 기기" hint="앱을 연 기기 수예요 (로그인 여부와 상관없이). 자세한 것은 '기기' 탭에서.">
          <RankBars counts={byApp} label={(k) => APP_LABEL[k] ?? k} unit="대" />
        </Card>
      )}
    </>
  )
}

function Signup({ ov, n, app }: { ov: AdminOverview; n: number; app: Edition | null }) {
  const p = useOverviewParts(ov, n)
  const vs = `지난 ${n}일 대비`
  return (
    <>
      <div className="adm-kpis">
        <Kpi label={app ? '이 앱 가입자' : '전체 가입자'} value={fmtNum(ov.users)} unit="명" sub={`30일 신규 ${fmtNum(ov.new_30d)}`} />
        <Kpi label="오늘 신규" value={fmtNum(ov.new_today)} unit="명" sub={`7일 ${fmtNum(ov.new_7d)}`} />
        <Kpi label={`최근 ${n}일 신규`} value={fmtNum(p.signups)} unit="명" delta={deltaOf(p.signups, p.signupsPrev)} vs={vs} />
        <Kpi label="하루 평균 신규" value={(p.signups / Math.max(1, n)).toFixed(1)} unit="명" sub={`최근 ${n}일`} />
      </div>
      <DayChart
        title="날짜별 신규 가입"
        data={p.cur.map((d) => ({ day: d.day, v: d.signups }))}
        unit="명"
        prev={p.signupsPrev}
        vs={vs}
        hint={app ? `${APP_LABEL[app]}에 기록이 있는 계정만 세요 (여러 앱을 쓰면 앱마다 셈).` : 'Chang 앱에 로그인해서 프로필이 생긴 계정만 세요.'}
      />
      <Card title="나라별 가입자" hint="가입할 때 고른 나라예요.">
        <RankBars counts={ov.countries} label={countryLabel} />
      </Card>
    </>
  )
}

function EditionTable({ eds, app }: { eds: Partial<Record<'ja' | 'en' | 'lo', EditionStats>>; app: Edition | null }) {
  const rows = (['ja', 'en', 'lo'] as const).filter((k) => (!app || k === app) && eds[k])
  if (!rows.length) return <p className="note">아직 기록 없음</p>
  return (
    <div className="adm-table-wrap" data-scroll-x>
      <table className="adm-table">
        <thead>
          <tr>
            <th>앱</th>
            <th>가입</th>
            <th>오늘</th>
            <th>7일</th>
            <th>30일</th>
            <th>7일 공부</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((k) => {
            const e = eds[k]!
            return (
              <tr key={k}>
                <td>{APP_LABEL[k]}</td>
                <td>{fmtNum(e.users)}</td>
                <td>{fmtNum(e.active_today)}</td>
                <td>{fmtNum(e.active_7d)}</td>
                <td>{fmtNum(e.active_30d)}</td>
                <td>{fmtNum(minutes(e.seconds_7d))}분</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Study({ ov, n, app, eds }: { ov: AdminOverview; n: number; app: Edition | null; eds: Partial<Record<'ja' | 'en' | 'lo', EditionStats>> | null }) {
  const p = useOverviewParts(ov, n)
  const vs = `지난 ${n}일 대비`
  const [metric, setMetric] = useState<'people' | 'time'>('people')
  const [edApp, setEdApp] = useState<'ja' | 'en' | 'lo'>('ja')
  const ed = app && app !== 'ko' ? app : edApp
  const edDays = useMemo(() => {
    const e = eds?.[ed]
    if (!e) return null
    const filled = fillDays(e.days, Math.min(2 * n, 90), ov.today, (day) => ({ day, users: 0, seconds: 0 }))
    return { cur: filled.slice(-n), prev: filled.length >= 2 * n ? filled.slice(0, n) : null }
  }, [eds, ed, n, ov.today])
  const metricPick = (
    <Segmented<'people' | 'time'>
      name="무엇을 볼까"
      value={metric}
      onChange={setMetric}
      options={[
        { id: 'people', label: '사람' },
        { id: 'time', label: '시간' },
      ]}
    />
  )
  return (
    <>
      <div className="adm-kpis">
        <Kpi label="오늘 공부한 사람" value={fmtNum(ov.active_today + (ov.anon_today ?? 0))} unit="명" sub={`로그인 ${fmtNum(ov.active_today)} · 기기 ${fmtNum(ov.anon_today ?? 0)}`} />
        <Kpi label="7일 공부 시간" value={fmtDurBig(ov.seconds_7d + (ov.anon_seconds_7d ?? 0))} sub={`로그인 ${fmtDur(ov.seconds_7d)} · 기기 ${fmtDur(ov.anon_seconds_7d ?? 0)}`} />
        <Kpi label="7일 동안 공부한 사람" value={fmtNum(ov.active_7d + (ov.anon_7d ?? 0))} unit="명" sub={`로그인 ${fmtNum(ov.active_7d)} · 기기 ${fmtNum(ov.anon_7d ?? 0)}`} />
        <Kpi label="30일 동안 공부한 계정" value={fmtNum(ov.active_30d)} unit="명" sub="로그인한 사람만" />
        <Kpi label="다시 온 비율" value={`${ov.users ? Math.round((ov.active_7d * 100) / ov.users) : 0}`} unit="%" sub="가입자 중 7일 안에 공부" />
        <Kpi label="7일 포인트" value={fmtNum(ov.points_7d)} sub="서버에 기록된 것만" />
      </div>
      {metric === 'people' ? (
        <DayChart title="날짜별 공부한 사람" data={p.cur.map((d) => ({ day: d.day, v: d.active, v2: d.anon_active ?? 0 }))} unit="명" legend={['로그인', '로그인 안 한 기기']} prev={p.peoplePrev} vs={vs} right={metricPick} />
      ) : (
        <DayChart
          title="날짜별 공부 시간"
          data={p.cur.map((d) => ({ day: d.day, v: minutes(d.seconds), v2: minutes(d.anon_seconds ?? 0) }))}
          unit="분"
          legend={['로그인', '로그인 안 한 기기']}
          prev={p.secsPrev != null ? minutes(p.secsPrev) : null}
          vs={vs}
          right={metricPick}
        />
      )}
      <Card title="공부 중인 코스" hint="가입자가 지금 고른 코스예요.">
        <RankBars counts={ov.courses} label={courseLabelAll} />
      </Card>
      {eds && app !== 'ko' && (
        <>
          <Card title="일본어 · 영어 · 라오스어판" hint="한국인 학습자용 세 앱이에요. 로그인한 사람만 세요 — 로그인 안 한 사용은 '기기' 탭에서.">
            <EditionTable eds={eds} app={app} />
          </Card>
          {edDays && (
            <DayChart
              title={`${APP_LABEL[ed]} · 날짜별 공부한 사람`}
              data={edDays.cur.map((d) => ({ day: d.day, v: d.users }))}
              unit="명"
              prev={edDays.prev ? edDays.prev.reduce((s, d) => s + d.users, 0) : null}
              vs={vs}
              right={
                !app ? (
                  <Segmented<'ja' | 'en' | 'lo'>
                    name="앱"
                    value={edApp}
                    onChange={setEdApp}
                    options={[
                      { id: 'ja', label: '일본어' },
                      { id: 'en', label: '영어' },
                      { id: 'lo', label: '라오스어' },
                    ]}
                  />
                ) : undefined
              }
            />
          )}
        </>
      )}
    </>
  )
}

// ───────── 나라 · 목적 ─────────
function Purpose({ days, app }: { days: string; app: PApp }) {
  const { data: o, err } = useLoad(() => adminPurposeOverview(Number(days), app), [days, app])
  const label = purposeLabelOf(app)
  const icon = purposeIconOf(app)
  const course = coursePrettyOf(app)
  if (err)
    return (
      <p className="adm-flag">
        {/admin_purpose_overview|function|schema cache|p_app/i.test(err)
          ? app === 'ko'
            ? '서버에 목적 분석 SQL 을 아직 실행하지 않았어요 (20261129010000_purpose_stats.sql)'
            : '판별 목적은 Supabase SQL 편집기에서 20261130010000_purpose_all_apps.sql 을 실행해야 보여요'
          : err}
      </p>
    )
  if (!o) return <p className="note">불러오는 중…</p>
  const countries = Object.entries(o.by_country)
    .map(([c, m]) => [c, m, Object.values(m).reduce((a, b) => a + b, 0)] as const)
    .sort((a, b) => b[2] - a[2])
    .slice(0, 6)
  return (
    <>
      <p className="adm-lead">
        <b>{fmtNum(o.with_purpose)}명</b>이 목적을 골랐어요 <span className="note">· 최근 {days}일에 쓴 {fmtNum(o.people)}명 중 {o.people ? Math.round((o.with_purpose * 100) / o.people) : 0}%</span>
      </p>
      <div className="adm-cols">
        <div>
          <h4 className="adm-subh">목적별</h4>
          <RankBars counts={o.purposes} label={label} />
        </div>
        <div>
          <h4 className="adm-subh">지금 공부하는 코스</h4>
          <RankBars counts={o.courses} label={course} />
        </div>
      </div>
      <Fold title="나라별 목적" count={countries.length}>
        {countries.length === 0 && <p className="note">아직 없음</p>}
        {countries.map(([c, m, total]) => (
          <div key={c} className="adm-kv">
            <span className="adm-kv-k">
              {countryName(c)} <small>{total}</small>
            </span>
            <span className="adm-kv-v">
              {Object.entries(m)
                .sort((a, b) => b[1] - a[1])
                .map(([p, n]) => `${icon(p)} ${n}`)
                .join('  ')}
            </span>
          </div>
        ))}
      </Fold>
      <Fold title="함께 고른 목적" count={o.combos.length}>
        {o.combos.length === 0 && <p className="note">아직 없음</p>}
        {o.combos.slice(0, 6).map((c) => (
          <div key={c.set} className="adm-kv">
            <span className="adm-kv-k">{c.set.split(',').map(icon).join(' + ')}</span>
            <span className="adm-kv-v">{c.n}명</span>
          </div>
        ))}
      </Fold>
      <Fold title="목적별로 고른 코스" count={Object.keys(o.course_by_purpose).length}>
        {Object.keys(o.course_by_purpose).length === 0 && <p className="note">아직 없음</p>}
        {Object.entries(o.course_by_purpose)
          .sort((a, b) => (o.purposes[b[0]] ?? 0) - (o.purposes[a[0]] ?? 0))
          .map(([p, m]) => (
            <div key={p} className="adm-kv">
              <span className="adm-kv-k">{label(p)}</span>
              <span className="adm-kv-v">
                {Object.entries(m)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 3)
                  .map(([k, n]) => `${course(k)} ${n}`)
                  .join(' · ')}
              </span>
            </div>
          ))}
      </Fold>
    </>
  )
}

function People({ ov, days, app, tick }: { ov: AdminOverview; days: Days; app: Edition | null; tick: number }) {
  const { data: places } = useLoad(() => adminAccessPlaces(Number(days), app), [days, app, tick])
  const [pApp, setPApp] = useState<'ko' | 'lo'>('ko')
  const purposeApp: PApp = app ?? pApp
  return (
    <>
      {places && (
        <div className="adm-kpis">
          <Kpi label={`접속한 사람 · ${days}일`} value={fmtNum(places.people ?? Object.values(places.countries).reduce((a, b) => a + b, 0))} unit="명" sub={places.people != null ? `로그인 안 한 기기 ${fmtNum(places.anon_devices ?? 0)}대 포함` : '로그인한 사람만'} />
          <Kpi label="접속한 나라" value={fmtNum(Object.keys(places.countries).length)} unit="곳" />
        </div>
      )}
      <div className="adm-grid2">
        {places && (
          <Card
            title="접속한 나라"
            hint={places.people != null ? 'IP로 추정한 위치예요. 로그인 안 한 기기도 들어 있어요.' : '로그인한 사람만 셈 — 20261129000000_device_geo.sql 을 실행하면 로그인 안 한 기기도 들어가요'}
          >
            <RankBars counts={places.countries} label={countryName} />
            {Object.keys(places.by_app ?? {}).length > 0 && (
              <Fold title="앱별로 보기">
                {Object.entries(places.by_app ?? {}).map(([a, c]) => (
                  <div key={a} className="adm-kv">
                    <span className="adm-kv-k">{APP_LABEL[a] ?? a}</span>
                    <span className="adm-kv-v">
                      {Object.entries(c)
                        .sort((x, y) => y[1] - x[1])
                        .slice(0, 5)
                        .map(([k, n]) => `${flagOf(k) || k} ${n}`)
                        .join('  ')}
                    </span>
                  </div>
                ))}
              </Fold>
            )}
          </Card>
        )}
        {places && (
          <Card title="접속한 도시" hint="IP로 추정한 대략적인 위치예요. 통신사 · VPN에 따라 다른 도시로 나올 수 있어요.">
            <RankBars counts={Object.fromEntries(places.cities.map((c) => [placeLabel(c.country, c.city), c.n]))} label={(k) => k} />
          </Card>
        )}
        {(!app || app === 'ko') && (
          <Card title="내 언어" hint="성별 · 언어는 설정에서 동의한 사람만 서버에 있어요.">
            <RankBars counts={ov.natives} label={nativeLabel} />
          </Card>
        )}
      </div>
      <Card
        title={`🎯 배우는 목적 · ${APP_LABEL[purposeApp]}`}
        hint="처음 시작할 때 · 설정 → 내 정보에서 고른 것이에요 (여러 개 고를 수 있음). 로그인 안 한 기기는 공부 기록을 보낼 때 함께 남아요 (이름 · 연락처 없음)."
        right={
          !app ? (
            <Segmented<'ko' | 'lo'>
              name="앱"
              value={pApp}
              onChange={setPApp}
              options={[
                { id: 'ko', label: '한국어판' },
                { id: 'lo', label: '라오스어판' },
              ]}
            />
          ) : undefined
        }
      >
        <Purpose days={days} app={purposeApp} />
      </Card>
    </>
  )
}

// ───────── 기기 (로그인 안 하고 쓰는 사람) ─────────
function LoggingCheck() {
  const auth = useAuth()
  const [res, setRes] = useState<Awaited<ReturnType<typeof checkActivityLogging>> | null>(null)
  const [busy, setBusy] = useState(false)
  const last = lastActivityReport
  return (
    <div className="adm-check">
      <p className="note">로그인: {auth.status === 'in' ? `✓ ${auth.me?.id.slice(0, 8)}…` : '✗ 로그인 안 됨 — 로그인해야 서버에 기록돼요'}</p>
      <p className="note">
        마지막 자동 기록: {last ? `${last.ok ? '✓ 성공' : `✗ 실패 (${last.error})`} · ${ago(new Date(last.at).toISOString())} · ${last.sec}초` : '아직 없음 (공부 화면에서 1분마다 보내요)'}
      </p>
      <button
        className="btn btn-soft btn-block"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setRes(await checkActivityLogging())
          setBusy(false)
        }}
      >
        {busy ? '확인 중…' : '지금 기록 보내고 서버에서 읽어 보기'}
      </button>
      {res && (
        <div className="adm-check-res">
          <p className={res.send ? 'adm-flag' : 'note'}>{res.send ? `✗ 보내기 실패: ${res.send}` : '✓ 보내기 성공'}</p>
          {res.readError && <p className="adm-flag">✗ 읽기 실패: {res.readError}</p>}
          <ul className="adm-events">
            {res.rows.map((r) => (
              <li key={r.day} className="adm-place">
                <span>{fmtDay(r.day)}</span>
                <span>
                  {fmtDur(r.study_seconds)} · 앱 연 횟수 {r.sessions} · {ago(r.last_seen)}
                </span>
              </li>
            ))}
            {!res.readError && res.rows.length === 0 && <li className="note">서버에 내 기록이 없어요</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

function Devices({ devs, n, app, today }: { devs: Partial<Record<(typeof APPS4)[number], DeviceStats>>; n: number; app: Edition | null; today: string }) {
  const keys = APPS4.filter((k) => (!app || k === app) && devs[k]?.devices_30d)
  const tot = (f: (e: DeviceStats) => number) => keys.reduce((s, k) => s + f(devs[k]!), 0)
  const days = useMemo(() => {
    const by = new Map<string, { day: string; devices: number; anon: number }>()
    for (const k of keys)
      for (const d of devs[k]!.days) {
        const key = d.day.slice(0, 10)
        const p = by.get(key) ?? { day: key, devices: 0, anon: 0 }
        p.devices += d.devices
        p.anon += d.anon
        by.set(key, p)
      }
    const filled = fillDays([...by.values()], Math.min(2 * n, 90), today, (day) => ({ day, devices: 0, anon: 0 }))
    return { cur: filled.slice(-n), prev: filled.length >= 2 * n ? filled.slice(0, n) : null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devs, n, app, today])
  if (!keys.length) return <p className="note">{app ? `${APP_LABEL[app]} — 최근 30일 기기 기록 없음` : '최근 30일 기기 기록 없음'}</p>
  const countries: Record<string, number> = {}
  for (const k of keys) for (const [c, v] of Object.entries(devs[k]!.countries_7d ?? {})) countries[c] = (countries[c] ?? 0) + v
  const off = (a: number) => `로그인 안 함 ${fmtNum(a)}`
  return (
    <>
      <div className="adm-kpis">
        <Kpi label="오늘 쓴 기기" value={fmtNum(tot((e) => e.devices_today))} unit="대" sub={off(tot((e) => e.anon_today))} />
        <Kpi label="7일 동안 쓴 기기" value={fmtNum(tot((e) => e.devices_7d))} unit="대" sub={off(tot((e) => e.anon_7d))} />
        <Kpi label="30일 동안 쓴 기기" value={fmtNum(tot((e) => e.devices_30d))} unit="대" sub={off(tot((e) => e.anon_30d))} />
        <Kpi label="나중에 로그인한 기기" value={fmtNum(tot((e) => e.converted))} unit="대" />
        <Kpi label="로그인 안 한 7일 공부" value={fmtDurBig(tot((e) => e.anon_seconds_7d))} />
        <Kpi label="로그인 안 한 7일 단어" value={fmtNum(tot((e) => e.anon_words_7d))} unit="개" />
      </div>
      <DayChart
        title="날짜별 쓴 기기"
        data={days.cur.map((d) => ({ day: d.day, v: Math.max(0, d.devices - d.anon), v2: d.anon }))}
        unit="대"
        legend={['로그인함', '로그인 안 함']}
        prev={days.prev ? days.prev.reduce((s, d) => s + d.devices, 0) : null}
        vs={`지난 ${n}일 대비`}
        hint={`기기마다 임의 번호로 센 숫자예요 (앱을 열기만 해도 셈${!app ? ' · 네 앱을 더한 값' : ''}). 한 번이라도 그 기기에서 로그인했으면 그 뒤로 로그아웃해도 '로그인함'으로 세요. 실제 공부 시간은 '공부' 탭에서.`}
      />
      {keys.length > 1 && (
        <Card title="앱별 기기" hint="괄호 안은 로그인 안 한 기기예요.">
          <div className="adm-table-wrap" data-scroll-x>
            <table className="adm-table">
              <thead>
                <tr>
                  <th>앱</th>
                  <th>오늘</th>
                  <th>7일</th>
                  <th>30일</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => {
                  const e = devs[k]!
                  const cell = (a: number, b: number) => (
                    <td>
                      {fmtNum(a)} <small>({fmtNum(b)})</small>
                    </td>
                  )
                  return (
                    <tr key={k}>
                      <td>{APP_LABEL[k]}</td>
                      {cell(e.devices_today, e.anon_today)}
                      {cell(e.devices_7d, e.anon_7d)}
                      {cell(e.devices_30d, e.anon_30d)}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Fold title="앱별 자세히 (7일 · 로그인 안 한 기기)">
            {keys.map((k) => {
              const e = devs[k]!
              return (
                <div key={k} className="adm-kv">
                  <span className="adm-kv-k">{APP_LABEL[k]}</span>
                  <span className="adm-kv-v">
                    공부 {fmtNum(minutes(e.anon_seconds_7d))}분 · 단어 {fmtNum(e.anon_words_7d)}개 · 나중에 로그인 {fmtNum(e.converted)}대
                  </span>
                </div>
              )
            })}
          </Fold>
        </Card>
      )}
      {Object.keys(countries).length > 0 && (
        <Card title="나라 · 7일" hint="로그인 안 한 기기까지 넣은, IP로 추정한 나라예요.">
          <RankBars counts={countries} label={countryName} unit="대" />
        </Card>
      )}
    </>
  )
}

// ───────── 로그인 시도 ─────────
const STAGE: Record<string, string> = { start: '▶️ 시작', success: '✅ 성공', error: '❌ 오류', abandoned: '↩️ 그만둠' }
function Login({ days, app, tick }: { days: LoginDays; app: Edition | null; tick: number }) {
  const { data: d, err } = useLoad(() => adminLoginOverview(Number(days)), [days, tick])
  if (err.includes('admin_login_overview') || err.includes('function')) return <p className="adm-flag">서버에 로그인 시도 SQL(20261123020000_login_attempts.sql)을 아직 실행하지 않았어요</p>
  if (err) return <p className="adm-flag">{err}</p>
  if (!d) return <p className="note">불러오는 중…</p>
  const fmtAt = (t: string) => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  // 앱별 보기: 시도 · 최근 기록은 그 앱만 (생긴 계정 · 끝나지 않은 로그인은 서버에 앱 구분이 없어 모든 앱)
  const by = d.by.filter((r) => !app || r.app === app)
  const recent = d.recent.filter((r) => !app || r.app === app)
  const t = by.reduce((s, r) => ({ start: s.start + r.start, success: s.success + r.success, error: s.error + r.error, abandoned: s.abandoned + r.abandoned }), { start: 0, success: 0, error: 0, abandoned: 0 })
  return (
    <>
      <div className="adm-kpis">
        <Kpi label="로그인 시도" value={fmtNum(t.start)} unit="번" />
        <Kpi label="✅ 성공" value={fmtNum(t.success)} unit="번" sub={t.start ? `시도의 ${Math.round((t.success * 100) / t.start)}%` : undefined} />
        <Kpi label="❌ 오류" value={fmtNum(t.error)} unit="번" />
        <Kpi label="↩️ 그만둠" value={fmtNum(t.abandoned)} unit="번" />
      </div>
      <Card
        title="앱 · 방법별"
        hint="막대는 성공 · 오류 · 그만둠의 비율이에요. 📘 Facebook 이 시작만 있고 성공이 없으면 → Meta 앱이 '개발 모드'인지 확인 (개발 모드면 앱 역할이 있는 사람만 로그인됨). 오류에 KOE 로 시작하는 코드가 있으면 카카오 설정 문제. '카카오톡 앱 안' · '페이스북·인스타 앱 안' 브라우저에서 그만둠이 많으면 → 크롬 · 사파리로 열도록 안내."
      >
        {by.length === 0 ? (
          <p className="note">{app ? `${APP_LABEL[app]}에서 로그인 버튼을 누른 기록이 없어요` : '아직 로그인 버튼을 누른 기록이 없어요'}</p>
        ) : (
          <>
            <div className="adm-legend">
              <span className="adm-legend-item">
                <i className="adm-key ok" /> ✅ 성공
              </span>
              <span className="adm-legend-item">
                <i className="adm-key bad" /> ❌ 오류
              </span>
              <span className="adm-legend-item">
                <i className="adm-key off" /> ↩️ 그만둠
              </span>
            </div>
            <ul className="adm-login-rows">
              {by.map((r) => {
                const sum = Math.max(1, r.success + r.error + r.abandoned)
                return (
                  <li key={r.app + r.provider} className="adm-login-row">
                    <span className="adm-login-name">
                      {APP_LABEL[r.app] ?? r.app} · {PROVIDER[r.provider] ?? r.provider}
                    </span>
                    <span className="adm-login-rate">
                      <b>{r.start ? Math.round((r.success * 100) / r.start) : 0}%</b> 성공
                    </span>
                    <span className="adm-seg3" role="img" aria-label={`성공 ${r.success} · 오류 ${r.error} · 그만둠 ${r.abandoned}`}>
                      {r.success > 0 && <i className="ok" style={{ flexGrow: r.success / sum }} />}
                      {r.error > 0 && <i className="bad" style={{ flexGrow: r.error / sum }} />}
                      {r.abandoned > 0 && <i className="off" style={{ flexGrow: r.abandoned / sum }} />}
                    </span>
                    <span className="adm-login-nums">
                      시도 {fmtNum(r.start)} · 성공 {fmtNum(r.success)} · 오류 {fmtNum(r.error)} · 그만둠 {fmtNum(r.abandoned)} · 기기 {fmtNum(r.devices)}대
                    </span>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Card>
      <Card title={`실제로 생긴 계정${app ? ' (모든 앱)' : ''}`} hint="서버에 실제로 만들어진 계정 수예요. 끝나지 않은 로그인은 로그인 화면까지 갔다가 돌아오지 않은 것.">
        {d.signups.length ? <RankBars counts={Object.fromEntries(d.signups.map((x) => [x.provider, x.n]))} label={(k) => PROVIDER[k] ?? k} unit="개" /> : <p className="note">없음</p>}
        {d.server_pending.length > 0 && (
          <p className="note">
            끝나지 않은 로그인: {d.server_pending.map((x) => `${PROVIDER[x.provider] ?? x.provider} ${x.n} (마지막 ${fmtAt(x.last_at)})`).join(' · ')}
          </p>
        )}
      </Card>
      {recent.length > 0 && (
        <Card title="최근 기록">
          <Fold title="펼쳐 보기" count={recent.length}>
            <ul className="adm-list adm-login-recent">
              {recent.map((r, i) => (
                <li key={i} className={`adm-login-item st-${r.stage}`}>
                  <span className="note">{fmtAt(r.at)}</span> {STAGE[r.stage] ?? r.stage} · {APP_LABEL[r.app] ?? r.app} · {PROVIDER[r.provider] ?? r.provider}
                  {r.browser && <span className="note"> · {r.browser}</span>}
                  {r.device_id && <span className="note"> · 기기 {r.device_id.slice(0, 4)}</span>}
                  {r.error && <div className="adm-flag">{r.error}</div>}
                </li>
              ))}
            </ul>
          </Fold>
        </Card>
      )}
    </>
  )
}

// ───────── 통계 탭 ─────────
export default function StatsTab({ app, tick, onToday, filters }: { app: Edition | null; tick: number; onToday: (day: string) => void; filters: ReactNode }) {
  const [sub, setSubState] = useState<StatSub>(readSub)
  const [days, setDays] = useState<Days>('30')
  const [loginDays, setLoginDays] = useState<LoginDays>('7')
  const n = Number(days)
  const setSub = (s: StatSub) => {
    setSubState(s)
    try {
      localStorage.setItem(SUB_KEY, s)
    } catch {
      /* 기억 못 해도 괜찮음 */
    }
  }
  const needOv = sub !== 'login'
  // 지난 기간과 견주려고 두 배 기간을 받음 (서버 상한 180일 · 판/기기는 90일)
  const ov = useLoad(() => adminOverview(Math.min(2 * n, 180), app), [n, app, tick], needOv)
  const eds = useLoad(() => adminEditionOverview(Math.min(2 * n, 90)), [n, tick], sub === 'study')
  const devs = useLoad(() => adminDeviceOverview(Math.min(2 * n, 90)), [n, tick], sub === 'devices' || sub === 'home')
  useEffect(() => {
    if (ov.data?.today) onToday(ov.data.today)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ov.data?.today])
  const needSql = !!app && !!ov.err && isAppFilterMissing(ov.err)
  const busy = (needOv && ov.busy) || (sub === 'study' && eds.busy) || (sub === 'devices' && devs.busy)

  return (
    <div className="adm-stats">
      <div className="adm-subtabs" role="tablist" aria-label="통계 주제" data-scroll-x>
        {SUBS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={sub === id} className={sub === id ? 'adm-subtab on' : 'adm-subtab'} onClick={() => setSub(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="adm-filters">
        {filters}
        {sub === 'login' ? (
          <Segmented<LoginDays>
            name="기간"
            value={loginDays}
            onChange={setLoginDays}
            options={[
              { id: '1', label: '오늘·어제' },
              { id: '7', label: '7일' },
              { id: '30', label: '30일' },
            ]}
          />
        ) : (
          <Segmented<Days>
            name="기간"
            value={days}
            onChange={setDays}
            options={[
              { id: '7', label: '7일' },
              { id: '30', label: '30일' },
              { id: '90', label: '90일' },
            ]}
          />
        )}
      </div>
      {needOv && ov.err && !needSql && <p className="adm-flag">불러오지 못했어요: {ov.err}</p>}
      {needSql && <p className="adm-flag">{APP_SQL_NOTE}</p>}
      <div className={busy ? 'adm-pane busy' : 'adm-pane'} role="tabpanel">
        {needOv && !ov.data && ov.busy && <p className="note">불러오는 중…</p>}
        {sub === 'home' && ov.data && <Home ov={ov.data} n={n} app={app} devs={devs.data} />}
        {sub === 'signup' && ov.data && <Signup ov={ov.data} n={n} app={app} />}
        {sub === 'study' && ov.data && <Study ov={ov.data} n={n} app={app} eds={eds.data} />}
        {sub === 'people' && ov.data && <People ov={ov.data} days={days} app={app} tick={tick} />}
        {sub === 'devices' && (
          <>
            {devs.data ? <Devices devs={devs.data} n={n} app={app} today={ov.data?.today ?? new Date().toISOString().slice(0, 10)} /> : !devs.busy && <p className="note">기기 기록을 불러오지 못했어요 (서버 SQL 실행 전일 수 있어요)</p>}
            <Card title="🩺 기록 점검 (이 기기)">
              <Fold title="이 기기의 공부 기록이 서버로 가는지 확인">
                <LoggingCheck />
              </Fold>
            </Card>
          </>
        )}
        {sub === 'login' && <Login days={loginDays} app={app} tick={tick} />}
      </div>
    </div>
  )
}
