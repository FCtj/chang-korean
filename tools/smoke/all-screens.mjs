// 화면 전수 캡처 + 자동 검사 — 라오스어판 → 한국어판 → 일본어판 (영어판은 `en` 을 붙이면)
// 빌드(npm run build:single && npm run build:editions) 후 저장소 루트에서:
//   node tools/smoke/all-screens.mjs                 전부 (lo ko ja)
//   node tools/smoke/all-screens.mjs lo              판 하나
//   node tools/smoke/all-screens.mjs ko --only=first,home   묶음만 (first home units study quiz search rank settings themes small long langs login)
// 결과: tools/_work/all/<판>/NNN-이름.png · report.md(검사 표) · report.json · sheet-*.png(4장씩 묶어 훑어보기)
// 자동 검사: 가로 스크롤 · 화면 밖 요소 · 잘린 글자 · 칸 밖으로 넘친 글자 · 겹친/가려진 버튼 · 32px 미만 버튼 · 깨진 그림 ·
//   undefined/NaN/null/□ · (한국어판 다른 화면 언어) 남은 한글 · 흐린 글자(대비 2.2 미만) · 콘솔 오류 · 실패한 요청
import { rmSync, readFileSync } from 'fs'
import { pathToFileURL } from 'url'
import { chromium, open, shot, writeReport, OUT, ROOT, REPORT, KEY } from './all-lib.mjs'

const args = process.argv.slice(2)
const EDS = args.filter((a) => /^(lo|ko|ja|en)$/.test(a))
if (!EDS.length) EDS.push('lo', 'ko', 'ja')
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean)
const want = (g) => !only.length || only.includes(g)
rmSync(OUT, { recursive: true, force: true })

const b = await chromium.launch()
// 소식 창은 따로 한 번만 찍음 — 나머지는 '봤음'으로
const NEWS_SEEN = (readFileSync(`${ROOT}/src/data/news.ts`, 'utf8').match(/NEWS_ID\s*=\s*'([^']+)'/) || [])[1] ?? ''
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)

// ───────── 작은 도구 ─────────
const T = 2500
async function click(p, sel, o = {}) {
  const l = typeof sel === 'string' ? p.locator(sel).first() : sel
  try {
    await l.click({ timeout: o.timeout ?? T, force: o.force })
    await p.waitForTimeout(o.wait ?? 320)
    return true
  } catch {
    if (!o.quiet) console.log(`    · 못 누름: ${typeof sel === 'string' ? sel : '(locator)'}`)
    return false
  }
}
const has = async (p, sel) => (await p.locator(sel).count()) > 0
const back = (p) => click(p, '.topbar .bubble-btn', { quiet: true })
async function closeSheet(p) {
  if (await has(p, '.sheet-backdrop')) {
    await p.mouse.click(8, 8)
    await p.waitForTimeout(350)
  }
}
/** 탭 막대: 0 홈 · 가운데 랭킹 · 끝 설정 */
const tab = (p, which) => click(p, which === 'home' ? '.tabbar .tab >> nth=0' : which === 'settings' ? '.tabbar .tab >> nth=-1' : '.tabbar .tab >> nth=1')

function seedOf(ed, o = {}) {
  const base = { v: 5, started: true, introDone: true, placementDone: true, newsSeen: NEWS_SEEN, nickname: ed === 'ko' ? 'Noy' : '민수', theme: 'candy', gender: 'f' }
  if (ed === 'ko') return { ...base, ui: 'lo', native: 'lo', country: 'LA', course: 'topik', topikLevel: 1, profileConsent: 'yes', ...o }
  return { ...base, ui: 'ko', native: 'lo', country: 'ZZ', course: 'topik', topikLevel: 1, ...o }
}
/** 공부한 흔적이 있는 상태 (연속 공부 · 점수 · 오늘의 미션 진행) */
const busy = { streak: 12, studyDays: Array.from({ length: 12 }, (_, i) => new Date(Date.now() + 9 * 3600_000 - i * 86400_000).toISOString().slice(0, 10)), lastStudyDay: today, monthPoints: 12480, totalPoints: 58210, dayPoints: 340, dayKey: today, monthKey: today.slice(0, 7), stamps: [today] }

// ───────── 판 데이터에서 가장 긴 것 찾기 (lo · ja · en) ─────────
async function longTargets(ed) {
  const imp = (f) => import(pathToFileURL(`${ROOT}/src/data/${ed}/${f}`).href)
  const L = (await imp('index.ts')).LEVELS
  const D = (await imp('daily.ts')).DAILY
  const tracks = [...L.map((lv, i) => ({ course: 'topik', n: i + 1, id: `topik-${i + 1}`, lv })), ...D.map((lv, i) => ({ course: 'job', id: `daily-${i + 1}`, lv }))]
  const out = []
  for (const tr of tracks) {
    if (!tr.lv.UNITS?.length) continue
    let best = { term: null, mean: null, phrase: null, ex: null }
    const upd = (k, len, v) => { if (!best[k] || len > best[k].len) best[k] = { len, ...v } }
    tr.lv.UNITS.forEach((u, ui) => {
      for (const w of u.words) {
        upd('term', [...w[0]].length, { ui, term: w[0] })
        upd('mean', [...w[2]].length, { ui, term: w[0] })
        const ex = tr.lv.EX?.[w[0]]
        if (ex) upd('ex', [...ex.ex].length + [...ex.ko].length, { ui, term: w[0] })
      }
      for (const w of u.phrases ?? []) upd('phrase', [...w[0]].length + [...w[2]].length, { ui, term: w[0] })
    })
    out.push({ ...tr, lv: undefined, units: tr.lv.UNITS.length, best })
  }
  return out
}

// ───────── 장면들 ─────────

/** 처음 여는 사람: 소개 장면 → 가입 화면 → (목적) → 수준 테스트 → 결과 → 홈 */
async function first(ed, o = {}) {
  const S = await open(b, { ed, ...o })
  S.st.tag = o.tag ?? ed
  const { p } = S
  const pre = o.pre ?? 'first'
  if (await has(p, '.sp')) {
    for (let i = 1; i <= 5; i++) {
      await shot(S, `${pre}-splash-${i}`, { wait: 900, scroll: false })
      if (await has(p, '.sp-go.pulse')) break
      const box = await p.locator('.sp-stage').boundingBox()
      if (!box) break
      // 오른쪽 → 다음 장면 (아랍어는 왼쪽)
      await p.mouse.click(o.rtl ? box.x + 30 : box.x + box.width - 30, box.y + box.height / 2)
    }
    if (!(await has(p, '.sp-go.pulse'))) await click(p, '.sp-skip', { quiet: true })
    await shot(S, `${pre}-splash-last`, { wait: 900, scroll: false })
    await click(p, '.sp-go', { force: true })
  }
  if (ed === 'ko') {
    await shot(S, `${pre}-onboard`)
    // 언어 · 나라 · 이름 칸을 지나가며
    for (let i = 0; i < 6 && !(await has(p, '.tabbar')); i++) {
      const inp = p.locator('input.input').first()
      if ((await inp.count()) && !(await inp.inputValue().catch(() => 'x'))) await inp.fill('Noy').catch(() => {})
      if (!(await click(p, '.onboard .btn-pink, .intro .btn-big, .btn-pink.btn-big', { quiet: true }))) break
      await shot(S, `${pre}-step-${i + 1}`)
      if (await has(p, '.test-skip')) break
    }
  } else {
    await shot(S, `${pre}-signup`)
    if (await click(p, '.email-btn')) {
      await shot(S, `${pre}-signup-email`)
      if (await click(p, '.ea-tab >> nth=1')) await shot(S, `${pre}-login-email`)
      // 빈 칸으로 누르면 나오는 안내
      await click(p, '.ea-tab >> nth=0', { quiet: true })
      const ins = p.locator('.intro-signup input.input')
      if ((await ins.count()) >= 2) {
        await ins.nth(0).fill('not-an-email')
        await ins.nth(1).fill('123')
        await click(p, '.intro-signup .btn-pink.btn-big >> nth=1', { quiet: true })
        await shot(S, `${pre}-signup-email-error`)
      }
    }
    await closeSheet(p)
    await click(p, p.getByRole('button', { name: '로그인 없이 시작하기' }))
    if (await has(p, '.purpose-list')) {
      await shot(S, `${pre}-purpose`)
      await click(p, '.purpose-btn >> nth=1')
    }
  }
  if (await has(p, '.test-cover')) {
    await shot(S, `${pre}-test-cover`)
    await click(p, '.test-cover .btn-big')
    // 문제: 첫 문제 · 고른 뒤 · 모르겠어요
    for (let i = 0; i < 40 && (await has(p, '.test-page, .intro .options')); i++) {
      if (i === 0) await shot(S, `${pre}-test-q1`, { scroll: false })
      if (i % 3 === 2) await click(p, '.idk', { quiet: true, wait: 250 })
      else await click(p, '.options .opt >> nth=0', { quiet: true, wait: 250 })
      if (i === 0) await shot(S, `${pre}-test-q1-picked`, { scroll: false, wait: 200 })
      if (i === 4) await shot(S, `${pre}-test-q5`, { scroll: false, wait: 900 })
      await p.waitForTimeout(900)
    }
    await shot(S, `${pre}-test-result`, { wait: 1200 })
    for (let i = 0; i < 4 && !(await has(p, '.tabbar')); i++) {
      if (!(await click(p, '.intro .btn-big, .btn-pink.btn-big', { quiet: true }))) break
      if (!(await has(p, '.tabbar'))) await shot(S, `${pre}-after-test-${i + 1}`)
    }
  }
  if (await has(p, '.tabbar')) await shot(S, `${pre}-home-new`)
  await S.ctx.close()
}

/** 홈 · 코스 바꾸기 · 단원 목록 */
async function home(ed, o = {}) {
  const pre = o.pre ?? 'home'
  const S = await open(b, { ...o, ed, seed: seedOf(ed, { ...busy, ...o.seed }) })
  S.st.tag = o.tag ?? ed
  if (o.noHangul) S.st.noHangul = true
  const { p } = S
  await shot(S, `${pre}`)
  if (await click(p, '.course-change')) {
    await shot(S, `${pre}-course-sheet`)
    const n = await p.locator('.course-sheet .course-card').count()
    for (let i = 0; i < Math.min(n, o.courses ?? 9); i++) {
      if (!(await click(p, `.course-sheet .course-card >> nth=${i}`, { quiet: true }))) continue
      if (await has(p, '.topik-levels, .job-tracks')) {
        await shot(S, `${pre}-course-${i + 1}-sub`)
        await click(p, '.sheet-sub-head .btn', { quiet: true })
      } else {
        // 바로 골라짐 → 홈
        await shot(S, `${pre}-course-${i + 1}-picked`, { scroll: false })
        if (!(await click(p, '.course-change', { quiet: true }))) break
      }
    }
    await closeSheet(p)
  }
  if (await click(p, '.all-units')) {
    await shot(S, `${pre}-units`)
    await back(p)
  }
  if (ed === 'ko' && (await click(p, '.pz-entry'))) {
    await shot(S, `${pre}-photozone`)
    await back(p)
  }
  await S.ctx.close()
}

/** 단원 화면에서 가장 긴 단어 · 뜻 찾기 */
const longestInRound = (p) =>
  p.evaluate(() => {
    const rows = [...document.querySelectorAll('.mini-words li')].map((li, i) => ({ i, ko: (li.querySelector('.mw-ko')?.childNodes[0]?.textContent || '').trim(), lo: (li.querySelector('.mw-lo')?.textContent || '').trim() }))
    const by = (k) => rows.slice().sort((a, b2) => [...b2[k]].length - [...a[k]].length)[0]
    return rows.length ? { n: rows.length, term: by('ko'), mean: by('lo') } : null
  })

/** 단원 → 단어 설명 창 · 카드 앞/뒤 (target = 단어 글자, 없으면 그 단원에서 가장 긴 것) */
async function unitDeep(S, pre, targets = []) {
  const { p } = S
  await shot(S, `${pre}-round`, { maxPages: 2 })
  const lg = await longestInRound(p)
  if (!lg) return
  const idx = new Set()
  for (const t of targets) {
    const i = await p.evaluate((t) => [...document.querySelectorAll('.mini-words li')].findIndex((li) => (li.querySelector('.mw-ko')?.childNodes[0]?.textContent || '').trim() === t), t)
    if (i >= 0) idx.add(i)
  }
  if (!targets.length) idx.add(lg.term.i), idx.add(lg.mean.i)
  const terms = []
  for (const i of idx) {
    const term = await p.evaluate((i) => (document.querySelectorAll('.mini-words li')[i].querySelector('.mw-ko')?.childNodes[0]?.textContent || '').trim(), i)
    terms.push(term)
    if (await click(p, `.mini-words li >> nth=${i} >> .mw-help`)) {
      await shot(S, `${pre}-help-${i + 1}`)
      // 예문 더 보기
      if (await click(p, '.word-help .link-btn', { quiet: true })) await shot(S, `${pre}-help-${i + 1}-more`)
      await closeSheet(p)
    }
  }
  // 복습(전체 카드)으로 들어가, 그 카드가 나올 때까지 다음(→)을 눌러 감
  if (await click(p, '.round-hero .btn-block >> nth=-1')) {
    const nowTerm = () => p.evaluate(() => (document.querySelector('.wchip.now .wchip-ko')?.childNodes[0]?.textContent || '').trim())
    for (const [k, term] of terms.entries()) {
      let found = (await nowTerm()) === term
      for (let n = 0; n < 45 && !found; n++) {
        const chip = p.locator('.wchip').filter({ has: p.locator('.wchip-ko', { hasText: term }) }).first()
        if (await chip.count()) await chip.click({ timeout: 800 }).catch(() => {})
        else await p.locator('.mini-ctrl .round-btn').last().click({ timeout: 800 }).catch(() => {})
        await p.waitForTimeout(140)
        found = (await nowTerm()) === term
      }
      if (!found) { console.log(`    · 카드를 못 찾음: ${term.slice(0, 20)}`); continue }
      await p.waitForTimeout(250)
      await shot(S, `${pre}-card-${k + 1}-front`, { scroll: false })
      await click(p, '.fcard', { wait: 700 })
      await shot(S, `${pre}-card-${k + 1}-back`, { scroll: false })
    }
    await back(p)
  }
}

/** 코스마다 처음 · 가운데 · 끝 단원 + 가장 긴 단어 · 뜻 · 예문 · 문장 */
async function units(ed, o = {}) {
  const tag = o.tag ?? ed
  if (ed === 'ko') {
    // 한국어판: 코스(기초 · TOPIK 1/3/6급 · 일터 · 육아 · 시민)마다 처음 · 가운데 · 끝 단원에서 가장 긴 것
    const list = o.list ?? [
      { course: 'topik', topikLevel: 1 }, { course: 'topik', topikLevel: 3 }, { course: 'topik', topikLevel: 6 },
      { course: 'job', jobTrack: 'eps' }, { course: 'job', jobTrack: 'massage' }, { course: 'job', jobTrack: 'guide' },
      { course: 'parenting' }, { course: 'citizen' }, { course: 'basic' },
    ]
    for (const c of list) {
      const S = await open(b, { ed, seed: seedOf(ed, { ...c, ...o.seed }), w: o.w, h: o.h })
      S.st.tag = tag
      if (o.noHangul) S.st.noHangul = true
      const { p } = S
      const name = `${o.pre ?? 'units'}-${c.course}${c.topikLevel ?? ''}${c.jobTrack ?? ''}`
      await click(p, '.all-units')
      await shot(S, `${name}-list`, { maxPages: 3 })
      const cards = '.unit-card, .pack-card, .round-card:not(.locked)'
      const n = await p.locator(cards).count()
      const picks = [...new Set(o.picks ? o.picks(n) : [0, Math.floor(n / 2), n - 1])].filter((i) => i >= 0 && i < n)
      for (const i of picks) {
        if (!(await click(p, `${cards} >> nth=${i}`))) continue
        await unitDeep(S, `${name}-u${i + 1}`)
        await back(p)
      }
      await S.ctx.close()
    }
    return
  }
  let tracks = await longTargets(ed)
  // longOnly: 가장 긴 단어 · 문장이 있는 코스 몇 개에서 그 카드만 (작은 폰 점검)
  if (o.longOnly) tracks = tracks.slice().sort((a, c) => Math.max(c.best.term?.len ?? 0, (c.best.phrase?.len ?? 0) / 2) - Math.max(a.best.term?.len ?? 0, (a.best.phrase?.len ?? 0) / 2)).slice(0, o.longOnly)
  for (const tr of tracks) {
    const S = await open(b, { ed, seed: seedOf(ed, tr.course === 'topik' ? { course: 'topik', topikLevel: tr.n } : { course: 'job', jobTrack: tr.id }), w: o.w, h: o.h })
    S.st.tag = tag
    const { p } = S
    const name = `${o.pre ?? 'units'}-${tr.id}`
    if (!o.longOnly) await shot(S, `${name}-home`)
    await click(p, '.all-units')
    if (!o.longOnly) await shot(S, `${name}-list`, { maxPages: 3 })
    // 단원별 볼 것: 처음 · 가운데 · 끝(가장 긴 것 없이도) + 가장 긴 단어/뜻/예문/문장이 있는 단원
    const plan = new Map()
    if (!o.longOnly) for (const i of [0, tr.units - 1]) plan.set(i, [])
    for (const k of ['term', 'mean', 'ex', 'phrase']) if (tr.best[k]) plan.set(tr.best[k].ui, [...(plan.get(tr.best[k].ui) ?? []), tr.best[k].term])
    for (const [i, targets] of [...plan].sort((a, c) => a[0] - c[0])) {
      if (!(await click(p, `.unit-card >> nth=${i}`))) continue
      await unitDeep(S, `${name}-u${i + 1}`, [...new Set(targets)])
      await back(p)
    }
    await S.ctx.close()
  }
}

/** 공부 화면: 카드 앞/뒤 · 설명 창 · 묶음 끝 · STEP 끝 · 공부 설정 창 */
async function study(ed, o = {}) {
  const pre = o.pre ?? 'study'
  const S = await open(b, { ...o, ed, seed: seedOf(ed, o.seed) })
  S.st.tag = o.tag ?? ed
  if (o.noHangul) S.st.noHangul = true
  const { p } = S
  await click(p, '.continue')
  await shot(S, `${pre}-front`, { scroll: false })
  await click(p, '.fcard', { wait: 700 })
  await shot(S, `${pre}-back`, { scroll: false })
  if (await click(p, '.fcard-help')) {
    await shot(S, `${pre}-help`)
    if (await click(p, '.word-help .fb-link', { quiet: true })) {
      await shot(S, `${pre}-help-feedback`)
      await closeSheet(p)
    }
    await closeSheet(p)
    await closeSheet(p)
  }
  if (await click(p, '.topbar .bubble-btn >> nth=-1')) {
    await shot(S, `${pre}-sheet`)
    await closeSheet(p)
  }
  // 외웠어요 5번 → 다음 묶음 안내
  for (let i = 0; i < 5; i++) await click(p, '.btn-mint', { quiet: true, wait: 350 })
  await shot(S, `${pre}-batch-done`, { scroll: false, wait: 700 })
  // 끝까지 외워서 STEP 끝 화면
  for (let i = 0; i < 60 && !(await has(p, '.result-hero')); i++) {
    if (await has(p, '.next-batch-btn')) await click(p, '.next-batch-btn', { quiet: true, wait: 300 })
    else await click(p, '.btn-mint', { quiet: true, wait: 220, timeout: 800 })
  }
  await shot(S, `${pre}-step-done`, { wait: 900 })
  // 문장 카드: 복습으로 들어가 마지막 카드
  if (await click(p, '.btn-soft.btn-block')) {
    if (await has(p, '.wchip')) {
      await click(p, '.wchip >> nth=-1')
      await shot(S, `${pre}-phrase-front`, { scroll: false })
      await click(p, '.fcard', { wait: 700 })
      await shot(S, `${pre}-phrase-back`, { scroll: false })
      if (await click(p, '.fcard-help')) {
        await shot(S, `${pre}-phrase-help`)
        await closeSheet(p)
      }
    }
  }
  await S.ctx.close()
}

/** 지금 코스 첫 단원의 id (공부 화면에서 한 번 '외웠어요'를 누르면 저장 상태에 남음) */
const roundIds = new Map()
async function firstRoundId(ed, seed) {
  const k = JSON.stringify([ed, seed.course, seed.topikLevel, seed.jobTrack, seed.native])
  if (roundIds.has(k)) return roundIds.get(k)
  const S = await open(b, { ed, seed })
  await click(S.p, '.continue')
  await click(S.p, '.btn-mint', { wait: 700 })
  const id = await S.p.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key) || '{}')
    const one = Object.keys(s.stepKnown ?? {})[0] ?? Object.keys(s.lastChunk ?? {})[0] ?? Object.keys(s.known ?? {})[0] ?? ''
    return one.split('#')[0] || null
  }, KEY[ed])
  await S.ctx.close()
  roundIds.set(k, id)
  return id
}

/** 문제: 연습 · 듣기 · 단원 시험(통과/실패) · 결과 · 틀린 단어 설명 */
async function quiz(ed, o = {}) {
  const pre = o.pre ?? 'quiz'
  const seed0 = seedOf(ed, { ...o.seed })
  const id = await firstRoundId(ed, seed0)
  if (!id) return console.log('    · 첫 단원 id 를 못 찾음 → 문제 화면 건너뜀')
  for (const mode of o.modes ?? ['practice', 'listen', 'exam-fail', 'exam-pass']) {
    // STEP 을 다 끝낸 상태로 열어야 문제 · 단원 시험이 열림
    const S = await open(b, { ...o, ed, seed: { ...seed0, steps: { [id]: 9 } } })
    S.st.tag = o.tag ?? ed
    if (o.noHangul) S.st.noHangul = true
    const { p } = S
    await click(p, '.all-units')
    await click(p, '.unit-card, .pack-card, .round-card:not(.locked)')
    // 단어 ↔ 뜻 (맞는 답을 고르려고)
    const pairs = await p.evaluate(() => [...document.querySelectorAll('.mini-words li')].map((li) => [(li.querySelector('.mw-ko')?.childNodes[0]?.textContent || '').trim(), (li.querySelector('.mw-lo')?.textContent || '').trim()]))
    const answer = async (right) => {
      const idx = await p.evaluate(({ pairs, right }) => {
        const q = (document.querySelector('.prompt-word')?.childNodes[0]?.textContent || document.querySelector('.prompt-word')?.textContent || '').trim()
        const opts = [...document.querySelectorAll('.options .opt')].map((e) => (e.querySelector('.opt-text')?.childNodes[0]?.textContent || e.querySelector('.opt-text')?.textContent || '').trim())
        const pair = pairs.find((x) => x[0] === q || x[1] === q)
        let ok = pair ? opts.findIndex((t) => t === pair[0] || t === pair[1]) : -1
        if (ok < 0 && pair) ok = opts.findIndex((t) => t.startsWith(pair[0]) || t.startsWith(pair[1]))
        if (right) return ok < 0 ? 0 : ok
        return ok === opts.length - 1 ? 0 : opts.length - 1
      }, { pairs, right })
      await click(p, `.options .opt >> nth=${idx}`, { quiet: true, wait: 450 })
    }
    if (mode === 'practice' || mode === 'listen') {
      if (!(await click(p, `.set-actions .btn >> nth=${mode === 'practice' ? 0 : 1}`))) { await S.ctx.close(); continue }
      await shot(S, `${pre}-${mode}-q`, { scroll: false })
      await answer(false)
      await shot(S, `${pre}-${mode}-wrong`, { scroll: false })
      await click(p, '.feedback .btn-pink', { quiet: true, wait: 300 })
      if (mode === 'practice') {
        await answer(true)
        await shot(S, `${pre}-${mode}-right`, { scroll: false, wait: 150 })
      }
      for (let i = 0; i < 30 && !(await has(p, '.result')); i++) {
        if (await has(p, '.feedback .btn-pink')) await click(p, '.feedback .btn-pink', { quiet: true, wait: 250 })
        else { await answer(i % 2 === 0); await p.waitForTimeout(700) }
      }
      await shot(S, `${pre}-${mode}-result`, { wait: 900 })
      if (await click(p, '.result .mw-help', { quiet: true })) {
        await shot(S, `${pre}-${mode}-result-help`)
        await closeSheet(p)
      }
    } else if (await has(p, '.exam-card')) {
      if (mode === 'exam-fail') await shot(S, `${pre}-exam-card`)
      await click(p, '.exam-actions .btn-butter')
      if (mode === 'exam-fail') await shot(S, `${pre}-exam-q`, { scroll: false })
      const pass = mode === 'exam-pass'
      let shotWrong = mode !== 'exam-fail', shotRight = mode !== 'exam-pass'
      for (let i = 0; i < 90 && !(await has(p, '.result')); i++) {
        if (await has(p, '.feedback .btn-pink')) {
          // 시험 중 틀린 답 결과 칸 (보기 위에 떠 있음)
          if (!shotWrong) { shotWrong = true; await shot(S, `${pre}-exam-wrong`, { scroll: false, wait: 700 }) }
          await click(p, '.feedback .btn-pink', { quiet: true, wait: 200 }); continue
        }
        await answer(pass || i % 3 === 0)
        if (!shotRight && (await has(p, '.feedback.good'))) { shotRight = true; await shot(S, `${pre}-exam-right`, { scroll: false, wait: 150 }) }
        await p.waitForTimeout(pass ? 750 : 250)
      }
      await shot(S, `${pre}-${mode}-result`, { wait: 1500 })
      // 통과 → 포토존(인증서) · 통과한 단원 화면
      if (pass && (await click(p, '.result .btn-pink', { quiet: true }))) {
        await shot(S, `${pre}-exam-photozone`, { wait: 900 })
        await back(p)
      }
    } else console.log('    · 단원 시험 카드가 안 열림')
    await S.ctx.close()
  }
}

/** 단어 찾기 (판) */
async function search(ed, o = {}) {
  if (ed === 'ko') return
  const S = await open(b, { ed, seed: seedOf(ed) })
  S.st.tag = o.tag ?? ed
  const { p } = S
  if (!(await click(p, '.search-entry'))) return S.ctx.close()
  await shot(S, 'search-empty')
  const qs = ed === 'lo' ? ['밥', 'ກິນ', '싸바이', 'ㅁㄴㅇㄹ없는말'] : ed === 'ja' ? ['학교', 'たべる', '食べ', 'ㅁㄴㅇㄹ없는말'] : ['학교', 'school', 'ㅁㄴㅇㄹ없는말']
  for (const [i, q] of qs.entries()) {
    await p.locator('.search-input, input').first().fill(q)
    await shot(S, `search-${i + 1}`, { wait: 700, maxPages: 2 })
    if (i === 0 && (await click(p, '.search-row'))) {
      await shot(S, 'search-help')
      await closeSheet(p)
    }
  }
  if (await click(p, '.search-ask, .search-none .btn-pink', { quiet: true })) {
    await shot(S, 'search-ask')
    await closeSheet(p)
  }
  await S.ctx.close()
}

/** 랭킹: 로그인 안 함 · 함(시상대 · 더 보기 · 내 순위 · 축하 창) */
async function rank(ed, o = {}) {
  const pre = o.pre ?? 'rank'
  for (const [name, opt] of [['guest', {}], ['me7', { login: true, meRank: 7 }], ['me1', { login: true, meRank: 1 }], ['me57', { login: true, meRank: 57 }]]) {
    if (o.cases && !o.cases.includes(name)) continue
    const S = await open(b, { ...o, ed, seed: seedOf(ed, { ...busy, ...o.seed }), ...opt, extra: { 'ck-splash-seen': '1' } })
    S.st.tag = o.tag ?? ed
    if (o.noHangul) S.st.noHangul = true
    const { p } = S
    await tab(p, 'rank')
    await p.waitForTimeout(1800)
    if (await has(p, '.cer')) {
      await shot(S, `${pre}-${name}-ceremony`, { scroll: false })
      for (let n = 0; n < 3 && (await has(p, '.cer')); n++) {
        await p.locator('.cer-backdrop').click({ position: { x: 5, y: 5 } }).catch(() => {})
        await p.waitForTimeout(400)
      }
    }
    await shot(S, `${pre}-${name}`, { maxPages: 3 })
    if (name === 'me7') {
      // 기간 · 범위 바꾸기, 더 보기
      const segs = await p.locator('.seg button, .rank-tabs button, .board-tabs button').count()
      for (let i = 0; i < Math.min(segs, 4); i++) {
        await click(p, `.seg button, .rank-tabs button, .board-tabs button >> nth=${i}`, { quiet: true, wait: 900 })
        await shot(S, `${pre}-${name}-seg${i + 1}`, { scroll: false })
      }
      if (await click(p, '.board-more, .more-btn', { quiet: true })) await shot(S, `${pre}-${name}-more`, { maxPages: 4 })
      // 내 줄 → 포토존(랭킹 자랑)
      if (await click(p, '.board-row.me', { quiet: true })) {
        await shot(S, `${pre}-${name}-brag`)
        await back(p)
      }
    }
    await S.ctx.close()
  }
}

/** 설정과 그 아래 화면 전부 · 수정 요청 · 번역 검수 · 수준 테스트 다시 · 판 바꾸기 */
async function settings(ed, o = {}) {
  const pre = o.pre ?? 'set'
  for (const login of o.logins ?? [false, true]) {
    const S = await open(b, { ...o, ed, seed: seedOf(ed, { ...busy, ...o.seed }), login, extra: { 'ck-splash-seen': '1' } })
    S.st.tag = o.tag ?? ed
    if (o.noHangul) S.st.noHangul = true
    const { p } = S
    const sfx = login ? '-in' : ''
    await tab(p, 'settings')
    await p.waitForTimeout(600)
    await shot(S, `${pre}${sfx}-menu`)
    if (login) {
      await click(p, '.stg-account-row')
      await shot(S, `${pre}${sfx}-profile`)
      await S.ctx.close()
      continue
    }
    // (다른 언어 배우기 줄은 다른 주소로 가므로 누르지 않음)
    const rows = await p.locator('.stg-group .stg-row:not(.ed-row)').count()
    for (let i = 0; i < rows; i++) {
      const title = (await p.locator(`.stg-group .stg-row:not(.ed-row) >> nth=${i} >> .stg-row-title`).innerText().catch(() => String(i))).trim()
      if (!(await click(p, `.stg-group .stg-row:not(.ed-row) >> nth=${i}`))) continue
      await shot(S, `${pre}-${i + 1}`, { maxPages: 5 })
      if (await has(p, '.sheet-backdrop')) {
        // 수정 요청 창: 글을 써 본 모습도
        const ta = p.locator('.sheet textarea').first()
        if (await ta.count()) {
          await ta.fill('ຂອບໃຈ 뜻이 「감사합니다」인데 예문 번역이 조금 어색해요. 그리고 발음 표시가 실제 소리와 달라요. '.repeat(2))
          await shot(S, `${pre}-${i + 1}-typed`)
        }
        await closeSheet(p)
      } else if (await has(p, '.test-cover')) {
        // 판: 수준 테스트 다시 보기 = 처음의 실력 테스트 (가입 화면 없이 표지부터) → '테스트 없이'로 나와 설정으로 돌아옴
        await click(p, '.test-cover .btn-big', { quiet: true })
        await shot(S, `${pre}-${i + 1}-test`, { scroll: false })
        await click(p, '.options .opt >> nth=0', { quiet: true, wait: 1800 })
        for (let n = 0; n < 30 && (await has(p, '.test-page, .intro .options')); n++) await click(p, '.idk', { quiet: true, wait: 1700 })
        await shot(S, `${pre}-${i + 1}-test-result`)
        for (let n = 0; n < 4 && !(await has(p, '.tabbar')); n++) await click(p, '.intro .btn-big, .btn-pink.btn-big', { quiet: true })
        await tab(p, 'settings')
      } else if (await has(p, '.level-intro')) {
        await click(p, '.btn-big', { quiet: true })
        await shot(S, `${pre}-${i + 1}-test`, { scroll: false })
        await back(p)
        if (!(await has(p, '.settings-menu'))) await back(p)
      } else {
        // 고르는 칸이 있으면 하나씩 눌러 본 모습 (화면 · 공부 설정)
        await back(p)
      }
      if (!(await has(p, '.settings-menu'))) {
        await p.keyboard.press('Escape')
        await back(p)
      }
      if (!(await has(p, '.settings-menu'))) {
        console.log(`    · 설정 「${title}」에서 못 돌아옴 → 다시 엶`)
        await p.reload()
        await p.waitForTimeout(1200)
        await tab(p, 'settings')
      }
    }
    await S.ctx.close()
  }
}

/** 테마(어둡게 · 파랑) · 큰 글자 · 작은 폰에서 주요 화면 */
async function core(ed, pre, o = {}) {
  const S = await open(b, { ...o, ed, seed: seedOf(ed, { ...busy, ...o.seed }), extra: { 'ck-splash-seen': '1' } })
  S.st.tag = o.tag ?? ed
  if (o.noHangul) S.st.noHangul = true
  const { p } = S
  if (o.css) await p.addStyleTag({ content: o.css })
  await shot(S, `${pre}-home`)
  if (await click(p, '.course-change')) {
    await shot(S, `${pre}-course-sheet`)
    if (await click(p, '.course-sheet .course-card.on', { quiet: true })) await shot(S, `${pre}-course-sub`)
    await closeSheet(p)
    await closeSheet(p)
  }
  if (await click(p, '.all-units')) {
    await shot(S, `${pre}-units`, { maxPages: 2 })
    if (await click(p, '.unit-card, .pack-card, .round-card:not(.locked)')) {
      await shot(S, `${pre}-round`, { maxPages: 2 })
      if (await click(p, '.set-actions .btn >> nth=0')) {
        await shot(S, `${pre}-quiz`, { scroll: false })
        await click(p, '.options .opt >> nth=-1', { wait: 500 })
        await shot(S, `${pre}-quiz-answered`, { scroll: false })
        await back(p)
      }
      if (await click(p, '.round-hero .btn-pink.btn-big', { quiet: true })) {
        await shot(S, `${pre}-card-front`, { scroll: false })
        await click(p, '.fcard', { wait: 700 })
        await shot(S, `${pre}-card-back`, { scroll: false })
        if (await click(p, '.fcard-help')) {
          await shot(S, `${pre}-help`)
          await closeSheet(p)
        }
        if (await click(p, '.topbar .bubble-btn >> nth=-1')) {
          await shot(S, `${pre}-study-sheet`)
          await closeSheet(p)
        }
        await back(p)
      }
      await back(p)
    }
    await back(p)
  }
  await tab(p, 'rank')
  await p.waitForTimeout(1500)
  for (let n = 0; n < 3 && (await has(p, '.cer')); n++) {
    await p.locator('.cer-backdrop').click({ position: { x: 5, y: 5 } }).catch(() => {})
    await p.waitForTimeout(400)
  }
  await shot(S, `${pre}-rank`, { maxPages: 2 })
  await tab(p, 'settings')
  await shot(S, `${pre}-settings`, { maxPages: 2 })
  for (const i of [2, 4]) {
    if (await click(p, `.stg-group .stg-row:not(.ed-row) >> nth=${ed === 'ko' ? i : i - 1}`, { quiet: true })) {
      await shot(S, `${pre}-settings-${i}`, { maxPages: 2 })
      await back(p)
    }
  }
  await S.ctx.close()
}

/** 로그인 오류 · 새 버전 띠 · 소식 창 · 모의시험 · 관리자 아님 화면 등 그 밖 */
async function misc(ed) {
  // 소식 창 (한국어판) · 처음 고르는 테마 카드
  if (ed === 'ko') {
    const S = await open(b, { ed, seed: seedOf(ed, { newsSeen: '', gender: '' }) })
    const { p } = S
    await shot(S, 'misc-news')
    await closeSheet(p)
    await shot(S, 'misc-home-no-gender')
    await S.ctx.close()
    // 모의시험
    const M = await open(b, { ed, seed: seedOf(ed, { course: 'citizen' }) })
    await click(M.p, '.all-units')
    if (await click(M.p, '.mock-card')) {
      await shot(M, 'misc-mock-list')
      if (await click(M.p, '.mock-round')) {
        await shot(M, 'misc-mock-q', { scroll: false })
        await click(M.p, '.link-btn', { quiet: true })
        await click(M.p, '.mock-pick, .mock-options button', { quiet: true })
        await shot(M, 'misc-mock-picked')
        for (let i = 0; i < 60 && !(await has(M.p, '.result')); i++) {
          if (await has(M.p, '.feedback .btn-pink, .btn-pink.btn-block')) await click(M.p, '.feedback .btn-pink, .btn-pink.btn-block', { quiet: true, wait: 150 })
          await click(M.p, '.mock-options button >> nth=0', { quiet: true, wait: 150, timeout: 600 })
        }
        await shot(M, 'misc-mock-result', { wait: 900 })
      }
    }
    await M.ctx.close()
  }
  // 로그인하다 돌아온 오류 (주소에 error)
  {
    const S = await open(b, { ed, seed: seedOf(ed), hash: '#error=access_denied&error_code=bad_oauth_callback&error_description=OAuth+callback+with+invalid+state' })
    await shot(S, 'misc-login-error')
    await S.ctx.close()
  }
  // 로그인한 홈 (동의 카드 · 사진)
  {
    const S = await open(b, { ed, seed: seedOf(ed, { profileConsent: null }), login: true, extra: { 'ck-splash-seen': '1' } })
    await shot(S, 'misc-home-in')
    await S.ctx.close()
  }
  // 앞면 그림 힌트 켬 · 한글 발음 크게 끔/켬 · 한국어 → 배울 말 방향
  for (const [name, settings] of [['frontpic', { frontPic: true }], ['pron-small', { pronBig: false }], ['dir-n2ko', { direction: 'n2ko' }], ['dir-ko2n', { direction: 'ko2n' }]]) {
    if (ed === 'ko' && name === 'pron-small') continue
    const S = await open(b, { ed, seed: seedOf(ed, { settings: { direction: 'ko2n', cardSec: 3, reps: 1, autoFaster: false, quizSec: 0, order: 'seq', autoSpeak: false, frontPic: false, ...settings } }) })
    await click(S.p, '.continue')
    await shot(S, `misc-${name}-front`, { scroll: false })
    await click(S.p, '.fcard', { wait: 700 })
    await shot(S, `misc-${name}-back`, { scroll: false })
    await S.ctx.close()
  }
}

// ───────── 판별 순서 ─────────
for (const ed of EDS) {
  console.log(`\n══════ ${ed} ══════`)
  if (want('first')) {
    await first(ed)
    await first(ed, { dark: true, seed: { v: 5, theme: 'carbon' }, pre: 'first-dark' })
  }
  if (want('home')) await home(ed)
  if (want('study')) await study(ed)
  if (want('quiz')) await quiz(ed)
  if (want('search')) await search(ed)
  if (want('rank')) await rank(ed)
  if (want('settings')) await settings(ed)
  if (want('misc')) await misc(ed)
  if (want('units')) await units(ed)
  if (want('themes')) {
    await core(ed, 'dark', { seed: { theme: 'carbon' } })
    // 어두운 테마의 문제 · 시험 화면 (결과 칸이 보기 위에 뜸 — 반투명 겹침 확인)
    await quiz(ed, { pre: 'dark-quiz', seed: { theme: 'carbon' }, modes: ['practice', 'exam-fail', 'exam-pass'] })
    await core(ed, 'ocean', { seed: { theme: 'ocean' } })
    // 글자 크게 (안드로이드 '글자 크기' 를 키운 폰 흉내: 글자만 1.3배)
    await core(ed, 'bigtext', { css: 'html{font-size:130% !important} body{font-size:130% !important}' })
  }
  if (want('smalllong')) {
    // 작은 폰에서 가장 긴 단어 · 문장 카드 (카드 위 ? · 듣기 버튼과 겹치는지, 아래 버튼에 가리는지)
    for (const [w, h, t] of [[360, 640, 'small'], [320, 568, 'tiny']]) {
      if (ed === 'ko') await units(ed, { w, h, tag: `${ed}-${t}`, pre: 'long', list: [{ course: 'topik', topikLevel: 6 }, { course: 'citizen' }, { course: 'job', jobTrack: 'eps' }], picks: (n) => [n - 1] })
      else await units(ed, { w, h, tag: `${ed}-${t}`, pre: 'long', longOnly: 3 })
    }
  }
  if (want('small')) {
    await core(ed, 'small', { w: 360, h: 640, tag: `${ed}-small` })
    await core(ed, 'small-dark', { w: 320, h: 568, seed: { theme: 'carbon' }, tag: `${ed}-tiny` })
    await first(ed, { w: 360, h: 640, tag: `${ed}-small`, pre: 'small-first' })
  }
  if (ed === 'ko' && want('langs')) {
    // 화면 언어 · 내 언어마다 주요 화면 (아랍어는 오른쪽 → 왼쪽)
    const pickLangs = (args.find((a) => a.startsWith('--langs=')) || '').slice(8).split(',').filter(Boolean)
    for (const [ui, native, country] of [['th', 'th', 'TH'], ['vi', 'vi', 'VN'], ['mn', 'mn', 'MN'], ['ar', 'ar', 'LB'], ['en', 'lo', 'LA'], ['ko', 'lo', 'LA']]) {
      if (pickLangs.length && !pickLangs.includes(ui)) continue
      const o = { seed: { ui, native, country }, tag: `ko-${ui}`, noHangul: ui !== 'ko' }
      await core(ed, `ui-${ui}`, o)
      await home(ed, { ...o, pre: `ui-${ui}-home`, courses: 9 })
      await study(ed, { ...o, pre: `ui-${ui}-study` })
      await quiz(ed, { ...o, pre: `ui-${ui}-quiz`, modes: ['practice', 'exam-fail'] })
      await settings(ed, { ...o, pre: `ui-${ui}-set`, logins: [false] })
      await rank(ed, { ...o, pre: `ui-${ui}-rank`, cases: ['me7'] })
      await units(ed, { ...o, pre: `ui-${ui}-units`, list: [{ course: 'topik', topikLevel: 2 }, { course: 'job', jobTrack: 'restaurant' }, { course: 'citizen' }], picks: (n) => [Math.floor(n / 3)] })
    }
    for (const lang of ['th', 'vi', 'mn', 'ar', 'en'].filter((l) => !pickLangs.length || pickLangs.includes(l))) await first(ed, { tag: `ko-${lang}`, pre: `ui-${lang}-first`, extra: {}, seed: { v: 5, ui: lang, native: lang === 'en' ? 'lo' : lang }, rtl: lang === 'ar' })
  }
}

const sheets = await writeReport(b)
await b.close()
const bad = REPORT.filter((r) => r.hscroll || r.off?.length || r.errors?.length || r.bad?.length || r.img?.length || r.overlap?.length)
console.log(`화면 ${REPORT.length}개 · 캡처 ${REPORT.reduce((s, r) => s + r.files.length, 0)}장 · 꼭 볼 것 ${bad.length}개 · 묶음 ${sheets.length}장`)
