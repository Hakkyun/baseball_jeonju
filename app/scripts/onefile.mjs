// dist를 파일 하나로 묶는다 (눌러 보기용)
import { readFileSync, writeFileSync } from 'node:fs'
let h = readFileSync('dist/index.html', 'utf8')
h = h.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_, f) => `<style>${readFileSync('dist/' + f, 'utf8').replace(/url\(\.\/([\w-]+\.woff2)\)/g, (_, w) => `url(data:font/woff2;base64,${readFileSync('dist/assets/' + w, 'base64')})`)}</style>`)
const js = []
h = h.replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g, (_, f) => { js.push(readFileSync('dist/' + f, 'utf8').replace(/<\/script/g, '<\\/script')); return '' })
h = h.replace(/<link rel="(manifest|icon)"[^>]*>/g, '')
h = h.replace('</body>', () => js.map(c => `<script type="module">${c}</script>`).join('') + '</body>')
h = h.replace('</title>', '</title><meta name="claude:search" content="사회인야구 팀 Rising Star 앱을 눌러 보는 화면. 선수단 기록표, 경기 박스스코어, 순위표, 상대 분석, 라인업 짜기와 오더지, 내 일정, 경기일지, 주간 루틴과 워밍업, 타격 연습을 본다. 리그 기록은 지어낸 예시. 민트색 야구 팀 관리 앱, Football Manager 느낌.">')
writeFileSync('dist/rising-star.html', h)
console.log('dist/rising-star.html', h.length)
