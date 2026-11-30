// 안드로이드 APK 를 판(edition)마다 따로 — 앱 이름 · 앱 ID 를 판에 맞게 바꿈 (CI 에서만, .github/workflows/android-apk.yml)
// 사용: node scripts/android-edition.mjs <ko|ja|en|lo> [versionCode]
//   ko = com.changkorean.app (예전 그대로) · lo = com.changkorean.lo … — ID 가 달라서 한 폰에 여러 판을 같이 깔 수 있음
//   로그인 돌아오기 주소(com.changkorean.app://auth-callback)는 그대로 (Supabase 허용 목록과 같아야 해서)
import { readFileSync, writeFileSync } from 'node:fs'

const ED = process.argv[2] || 'ko'
const CODE = Number(process.argv[3]) || 0
const APPS = {
  ko: { id: 'com.changkorean.app', name: 'Chang Korean' },
  ja: { id: 'com.changkorean.ja', name: 'Chang Japanese' },
  en: { id: 'com.changkorean.en', name: 'Chang English' },
  lo: { id: 'com.changkorean.lo', name: 'Chang Lao' },
}
const app = APPS[ED]
if (!app) {
  console.error(`판 이름이 이상함: ${ED} (ko · ja · en · lo)`)
  process.exit(1)
}
const edit = (file, fn) => writeFileSync(file, fn(readFileSync(file, 'utf8')))
edit('capacitor.config.json', (s) => JSON.stringify({ ...JSON.parse(s), appId: app.id, appName: app.name }, null, 2) + '\n')
edit('android/app/build.gradle', (s) => {
  let t = s.replace(/applicationId "[^"]+"/, `applicationId "${app.id}"`)
  // 빌드마다 번호를 올려야 폰에서 '업데이트'로 깔림
  if (CODE) t = t.replace(/versionCode \d+/, `versionCode ${1000 + CODE}`).replace(/versionName "([\d.]+)"/, `versionName "$1.${CODE}"`)
  return t
})
edit('android/app/src/main/res/values/strings.xml', (s) =>
  s.replace(/(<string name="app_name">)[^<]*/, `$1${app.name}`).replace(/(<string name="title_activity_main">)[^<]*/, `$1${app.name}`),
)
console.log(`안드로이드 앱: ${app.name} (${app.id})${CODE ? ` · versionCode ${1000 + CODE}` : ''}`)
