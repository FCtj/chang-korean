// 예전 주소(fctj.github.io/chang-korean) → 니즈랩 새 주소로 넘겨 주는 '다리' (2026-12-01)
// 로그인하지 않은 사람의 학습 기록은 기기(브라우저) 안에만 있어서 주소가 바뀌면 안 따라감 →
// 예전 주소를 열면 그 기기의 기록(chang… · ck… 키)을 담아 새 주소로 넘김 (#ck-import=…, 새 앱이 받아서 저장하고 주소에서 지움)
//   / · /index.html · /chang-korean.html → needslab.co.kr/ko/   ·   /ja/ /en/ /lo/ → 같은 판
//   /privacy.html · /delete-data.html → needslab.co.kr/ 같은 이름   ·   /needslab/ → needslab.co.kr/
//   로그인 돌아오는 값(?code= · #access_token=)과 #admin 도 그대로 넘김
// 예전 서비스 워커는 지우고(sw.js), version.json 이 바뀌어 열려 있던 앱도 새로 고침 → 다리로 옴
// 갤럭시 앱(예전 APK)이 받는 소리 파일(/lo/audio-lo · /audio-ko)은 배포 워크플로가 그대로 넣음
// 사용: node scripts/make-bridge.mjs → dist-bridge/
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'

const OUT = new URL('../dist-bridge/', import.meta.url)
const NEW = 'https://needslab.co.kr/'
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

const script = `(function(){
var NEW=${JSON.stringify(NEW)};
var p=location.pathname.replace(/^\\/chang-korean\\/?/,'');
var map={'':'ko/','index.html':'ko/','chang-korean.html':'ko/','ja/':'ja/','ja/index.html':'ja/','en/':'en/','en/index.html':'en/','lo/':'lo/','lo/index.html':'lo/','needslab/':'','needslab/index.html':'','privacy.html':'privacy.html','delete-data.html':'delete-data.html'};
var to=Object.prototype.hasOwnProperty.call(map,p)?map[p]:'ko/';
var app=/^(ko|ja|en|lo)\\/$/.test(to);
var pay='';
if(app){try{var d={};for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^(chang|ck)/.test(k)&&k!=='ck-upd'&&k!=='chang-login-pending')d[k]=localStorage.getItem(k)}
var json=JSON.stringify(d);if(json!=='{}'){var b=new TextEncoder().encode(json),s='';for(var j=0;j<b.length;j++)s+=String.fromCharCode(b[j]);pay=btoa(s).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'')}}catch(e){pay=''}}
var h=location.hash;
var url=NEW+to+location.search+(pay&&pay.length<1500000?(h?h+'&':'#')+'ck-import='+pay:h);
location.replace(url)})()`

const page = (to) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Chang · NeedsLab</title>
<link rel="canonical" href="${NEW}${to}" />
<meta name="robots" content="noindex" />
<noscript><meta http-equiv="refresh" content="0;url=${NEW}${to}" /></noscript>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,-apple-system,'Apple SD Gothic Neo','Noto Sans Lao Looped',sans-serif;background:#fff8fa;color:#33262d;text-align:center}a{color:#d9578b}</style>
<script>${script}</script>
</head>
<body>
<p>🐘 주소가 <b>needslab.co.kr</b> 로 바뀌었어요 · ທີ່ຢູ່ໃໝ່<br /><a href="${NEW}${to}">${NEW}${to}</a></p>
</body>
</html>
`
const write = (path, s) => {
  const u = new URL(path, OUT)
  mkdirSync(new URL('.', u), { recursive: true })
  writeFileSync(u, s)
}
for (const [path, to] of [['index.html', 'ko/'], ['chang-korean.html', 'ko/'], ['ja/index.html', 'ja/'], ['en/index.html', 'en/'], ['lo/index.html', 'lo/'], ['needslab/index.html', ''], ['privacy.html', 'privacy.html'], ['delete-data.html', 'delete-data.html'], ['404.html', 'ko/']])
  write(path, page(to))
// 예전 서비스 워커 지우기 (캐시도) — 그다음 열 때부터는 다리 페이지가 바로 뜸
const killSw = `self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.map(function(n){return caches.delete(n)}))}).then(function(){return self.registration.unregister()}).then(function(){return self.clients.matchAll({type:'window'})}).then(function(cs){cs.forEach(function(c){c.navigate(c.url)})}))});
`
for (const d of ['', 'ja/', 'en/', 'lo/']) {
  write(`${d}sw.js`, killSw)
  // 열려 있던 앱이 '새 버전'으로 알아채고 새로 고침 → 다리
  write(`${d}version.json`, JSON.stringify({ build: 'moved-to-needslab' }) + '\n')
}
write('.nojekyll', '')
console.log('✓ dist-bridge/ — 예전 주소 → needslab.co.kr (기록 담아서)')
