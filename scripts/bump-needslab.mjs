// 니즈랩 사이트(needslab.co.kr) 바로 다시 배포: 저장소 FCtj/needslab-site 에 '배포 요청' 한 줄을 올림 → 그 워크플로가 이 저장소 main 을 받아 만듦
// (그냥 두어도 15분마다 이 저장소가 바뀌었는지 보고 다시 배포함 — 이건 기다리지 않고 바로 할 때)
// 사용: 이 저장소 main 에 올린 뒤 node scripts/bump-needslab.mjs
import { execSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
const root = new URL('..', import.meta.url).pathname
const dir = `${process.env.CK_WORK || `${root}tools/_work`}/needslab-site`
const sh = (c, cwd = dir) => execSync(c, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim()
if (!existsSync(dir)) execSync(`git clone -q https://github.com/FCtj/needslab-site ${JSON.stringify(dir)}`, { stdio: 'inherit' })
sh('git fetch -q origin main && git reset -q --hard origin/main')
const app = sh('git rev-parse --short=12 origin/main', root)
writeFileSync(`${dir}/APP_DEPLOY.txt`, `FCtj/chang-korean ${app} · ${new Date().toISOString()}\n`)
sh('git add APP_DEPLOY.txt')
sh(`git -c user.name="${sh('git config user.name', root) || 'chang'}" -c user.email="${sh('git config user.email', root) || 'noreply@example.com'}" commit -q -m "앱 배포 요청 (chang-korean ${app})"`)
sh('git push -q origin HEAD:main')
console.log(`✓ needslab-site 배포 요청 (chang-korean ${app}) — 몇 분 뒤 needslab.co.kr 에 반영`)
