// 로그인한 사람의 프로필 사진 올리기 점검: 로그인 · 서버(Storage · Auth)를 흉내 내고
// 설정 → 내 정보 → 사진 고르기 → 서버에 올라감(내 폴더) · user_metadata.custom_avatar · 공개 프로필 → '로그인 사진으로 되돌리기'
// 빌드 후 저장소 루트에서: node tools/smoke/avatar-upload.mjs  (스크린샷: tools/_work/shots/avatar-*.png)
import { createRequire } from 'module'
import { mkdirSync, writeFileSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const REF = 'aoonpimjvqrdfbkeomya'
const UID = 'aaaaaaaa-1111-2222-3333-444444444444'
const KAKAO = 'https://k.kakaocdn.net/dn/test/profile.png'
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const exp = Math.floor(Date.now() / 1000) + 3600
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp, aud: 'authenticated' })}.sig`
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: '', app_metadata: { provider: 'kakao' }, user_metadata: { name: 'Noy', avatar_url: KAKAO } }
const session = { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user }
// 가짜 서버 상태
const files = new Map()
const profileUpdates = []
let removed = []
// 작은 시험 사진 (얼굴 그림 PNG 96px)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAIAAABt+uBvAAACGElEQVR42u2cu00EMRCG70YUQQlQAQkxogYKoAKCowIIqIACqAEREJFQAZRASAkEK61W4h679rzs+yZandY3vz/P2Nbseteb998VttsEBAACEIAABCAAAQhAGIAABCAAZbOTcAUPp2/7b7j/uQqUtw4pdxyEkgeWN6BiNFGYnACpcAkhJe3SMf1npwhy6IB1KEkHdEx9SQd0TD1KH3Ts/Eo3dIy8S090LDRIZ3TUlUh/dHT1SJd0FFVR7rAHlDN8tLRJx3RUFJJiAAoElD+/6nV616TPr++Gi6/XJ8+2xVZeD1o6LGP3pjazqzVtRyurGTEH5QC0NQT2/K7VllUsK6BW1q96zU4RtGtCnTPR1rQlxczNbx80DHjZXqambTOA6vvmyYUUAxCAAAQgAB0voNj3Bj01E0EAamgn/Xn7MlxcPN9E/YNfBLU1DRWrJcUsAS0dljEvxkzxya+aYA+LoKWMypi2t4pNB39+n6d3uk3Pgym8J11Q6/2PZmu3Z95mupjovEiuwmhR9LkttWHHoYbezsTknFb6EbSqfhC0lVQlF5WdmuZZjVQPy7T2sZJQUyolklZZEg2SXF+4d2lCZaBfaUhriEdpTrGzL49DvabLv/UwSNPD6xCknJtPBqgSU/9fXiiAdYzf7mjIKNoDqM4OFMw23x/HQOHx7JIIIsUABCAAAQhAAMIABCAAAQhAAAIQgDAAzbA/UT7eURpcyLIAAAAASUVORK5CYII=', 'base64')
const photoFile = `${OUT}/avatar-test-input.png`
writeFileSync(photoFile, PNG)

let fail = 0
const check = (ok, m) => (console.log(`${ok ? '✓' : '✗'} ${m}`), ok || fail++)
const errors = []
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await ctx.addInitScript(({ k, v, s }) => {
  try {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem(k, v)
      localStorage.setItem('chang-korean:v2', JSON.stringify(s))
      sessionStorage.setItem('seeded', '1')
    }
  } catch {}
}, { k: `sb-${REF}-auth-token`, v: JSON.stringify(session), s: { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme: 'candy', gender: 'f', course: 'topik', topikLevel: 1, newsSeen: '2026-11-28m', introDone: true, placementDone: true } })
// 카카오 사진은 다른 그림 (바뀐 것이 보이게)
const KAKAO_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAIAAABt+uBvAAAC5UlEQVR42u3cTWgTQRgG4G/HXftDlRYsiliRIKJS9GTFQxURBKtSpCgYL0KxYlFKm4sU0VoP7aWgoFAT8CKUHLQgCqkIVoIGA4LGoJ5SaBFUEBQUG5vCehC82Sa78593boFh982z3zebZMM4C3NRwvj/YCAAEIAABCAAAQhAAMIAEIAABCDdhqs8weWLX5eeMDy6RmE8R8nPHcui6IMlFSiwi0IpGUAcXeRLMaN1JBxfYAWJji6nlJgdOuLOyL+C5NMILSVmmQ73DMwyHe5JmH06fPMwK3U4pmK26vDKxizW4ZIQP3eIBNK/fMLnZNbrhEyLFhMDZFb5hMnMqkQncHK0GIAkA5nbX8Hyo4KUAl1JTIacYBiQ6f0V4F3IeLLasLqxe3A0eXOEiI5199XWN7x6NvU8NbnshFWNTV09sZraut/F+fvxsR/fv1l4F1vhuicvDD66O/7l4+yeg51TyTvxa7G9R46XM6Hj1NlcZvr2cCyXme6I9th5m+88ff71i6eFd2+IKDWRaF7fsu/oiZq6+nImRLbtyGfTRJTPpiPbd+oOFGABcj1vbcumjZu3/n0Z7btERJnHD3zfL2eC4zjKlyGxFbRYKo0P9Tc1r9u1/xARbYhsyWfTrrfSdb1yJhTe51rb2omota195sNbJRUkfJH2fT95a6T36o3PczMvnzw8N3T902xh/tdP1/MWS6WlJ6QmEl1nBnYfOLxQLN6LjykBquDBoR33+H+jzOeL+CQNIAABCEAAAhCAVP9fWcmHIFQQgACkF5Ady1BF7wIVBCDJQKZ3WaX5UUEAkg9kbpcFSM6knclEHbSYSCCziihwWqbkrKbooMXEA+lfRCETMuUJdNbh1mJ6GnFJxbRKo5sO50VaHyOOSZi2yTTJIGpjASV/BRFxeZhBWZWcUfjmJhJKSejFYEanl3B87B+kE1B4Kct3oAqGVY17mFXRt3kAAQgDQAACEIAABCAAAQgDQJWPP91+RhX0h48PAAAAAElFTkSuQmCC', 'base64')
await ctx.route('https://k.kakaocdn.net/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: KAKAO_PNG }))
await ctx.route('**/*.supabase.co/**', async (route) => {
  const req = route.request()
  const url = new URL(req.url())
  const json = (x, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) })
  if (url.pathname === '/auth/v1/user') {
    if (req.method() === 'PUT') {
      const data = req.postDataJSON()?.data ?? {}
      for (const [k, v] of Object.entries(data)) v === null ? delete user.user_metadata[k] : (user.user_metadata[k] = v)
    }
    return json(user)
  }
  if (url.pathname.startsWith('/auth/v1/')) return json({})
  // Storage: 올리기 · 목록 · 지우기 · 공개 주소로 보기
  const up = url.pathname.match(/^\/storage\/v1\/object\/avatars\/(.+)$/)
  if (up && req.method() === 'POST') {
    files.set(decodeURIComponent(up[1]), req.postDataBuffer())
    return json({ Key: `avatars/${up[1]}`, Id: 'x' })
  }
  if (url.pathname === '/storage/v1/object/list/avatars') {
    const prefix = req.postDataJSON()?.prefix ?? ''
    return json([...files.keys()].filter((k) => k.startsWith(prefix + '/')).map((k) => ({ name: k.slice(prefix.length + 1), id: k })))
  }
  if (url.pathname === '/storage/v1/object/avatars' && req.method() === 'DELETE') {
    const list = req.postDataJSON()?.prefixes ?? []
    list.forEach((k) => files.delete(k))
    removed = removed.concat(list)
    return json(list.map((name) => ({ name })))
  }
  const pub = url.pathname.match(/^\/storage\/v1\/object\/public\/avatars\/(.+)$/)
  // (올린 내용은 FormData 로 오므로, 보기는 늘 같은 그림)
  if (pub) return route.fulfill({ status: files.has(decodeURIComponent(pub[1])) ? 200 : 404, contentType: 'image/png', body: PNG })
  if (url.pathname === '/rest/v1/profiles' && req.method() === 'PATCH') profileUpdates.push(req.postDataJSON())
  return json([])
})
const p = await ctx.newPage()
p.on('pageerror', (e) => errors.push(e.message))
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1800)
await p.locator('.tab', { hasText: /설정/ }).click()
await p.waitForTimeout(600)
await p.locator('.stg-account-row').first().click()
await p.waitForTimeout(700)
const picker = p.locator('.photo-picker')
check((await picker.count()) === 1, '로그인했을 때도 사진 칸이 보임')
const src0 = await picker.locator('img').first().getAttribute('src').catch(() => null)
check(src0 === KAKAO, `처음엔 카카오 사진 (${src0})`)
check((await picker.locator('.link-btn').count()) === 0, '카카오 사진일 때는 되돌리기 단추 없음')
await p.screenshot({ path: `${OUT}/avatar-1-kakao.png` })

// 사진 고르기 → 올림
await picker.locator('input[type=file]').setInputFiles(photoFile)
await p.waitForTimeout(1500)
const keys = [...files.keys()]
check(keys.length === 1 && keys[0].startsWith(`${UID}/`) && keys[0].endsWith('.jpg'), `내 폴더에 올라감 (${keys.join(', ')})`)
const custom = user.user_metadata.custom_avatar ?? ''
check(custom.includes('/storage/v1/object/public/avatars/' + UID), `내 계정에 '올린 사진' 표시 (${custom.slice(-60)})`)
check(profileUpdates.some((u) => (u.avatar_url ?? '').includes('/avatars/')), '공개 프로필(랭킹) 사진도 바뀜')
const src1 = await picker.locator('img').first().getAttribute('src')
check(src1 === custom, '화면 사진이 올린 사진으로')
check((await picker.locator('.link-btn').count()) === 1, '되돌리기 단추 보임')
await p.screenshot({ path: `${OUT}/avatar-2-uploaded.png` })

// 한 번 더 바꾸면 예전 파일은 지움
await picker.locator('input[type=file]').setInputFiles(photoFile)
await p.waitForTimeout(1500)
check(files.size === 1 && removed.length === 1, `새 사진만 남음 (남은 ${files.size}, 지운 ${removed.length})`)

// 로그인 사진으로 되돌리기
await picker.locator('.link-btn').click()
await p.waitForTimeout(1200)
check(!('custom_avatar' in user.user_metadata), '계정의 올린 사진 표시 지움')
check(files.size === 0, '올린 파일도 지움')
const src2 = await picker.locator('img').first().getAttribute('src')
check(src2 === KAKAO, `다시 카카오 사진 (${src2})`)
await p.screenshot({ path: `${OUT}/avatar-3-back.png` })
console.log('page errors:', errors.length ? errors : 'none')
await b.close()
process.exit(fail ? 1 : 0)
