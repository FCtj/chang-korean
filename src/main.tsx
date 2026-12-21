import { createRoot } from 'react-dom/client'
import '@fontsource/fredoka/latin-500.css'
import '@fontsource/fredoka/latin-600.css'
import '@fontsource/noto-sans-lao-looped/lao-400.css'
import '@fontsource/noto-sans-lao-looped/lao-600.css'
// 몽골어(키릴)·베트남어 화면용 둥근 글꼴 (Fredoka 에 없는 글자)
import '@fontsource/nunito/latin-500.css'
import '@fontsource/nunito/latin-700.css'
import '@fontsource/nunito/cyrillic-500.css'
import '@fontsource/nunito/cyrillic-700.css'
import '@fontsource/nunito/cyrillic-ext-500.css'
import '@fontsource/nunito/cyrillic-ext-700.css'
import '@fontsource/nunito/vietnamese-500.css'
import '@fontsource/nunito/vietnamese-700.css'
// 아랍어 화면용 둥근 글꼴
import '@fontsource/baloo-bhaijaan-2/arabic-500.css'
import '@fontsource/baloo-bhaijaan-2/arabic-700.css'
import './chang-emoji.css'
import './styles.css'
import App from './App'
import { initBackend } from './backend'
import { initGuestBackup } from './guestBackup'
import { startActivityTracking } from './activity'
import { startUpdateCheck } from './update'
import { startOffline } from './offline'

// 귀여운 한글 글꼴(Jua): 앱에는 파일로 넣고, 웹 한 파일 버전은 Google Fonts에서 불러옴
if (import.meta.env.MODE !== 'single') import('@fontsource/jua/korean-400.css')
// 세련된 테마(한국어판 로즈 · 블루) 글꼴 Pretendard — 웹 한 파일 버전은 make-standalone 이 fonts/pretendard 로 넣음
if (import.meta.env.MODE !== 'single') import('pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css')

initBackend()
initGuestBackup()
startActivityTracking()
startUpdateCheck()
startOffline()
createRoot(document.getElementById('root')!).render(<App />)
