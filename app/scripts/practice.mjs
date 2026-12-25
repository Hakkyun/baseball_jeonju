// 지금 페이지(warmup.html, batting.html)의 글을 고치지 않고 그대로 옮겨 앱이 읽는 json을 만든다
import { readFileSync, writeFileSync } from 'node:fs'
import { parse } from 'node-html-parser'
const T = e => (e ? e.text.replace(/\s+/g, ' ').trim() : '')
const plain = s => s.replace(/^[^\p{L}\p{N}]+/u, '').trim()
const w = parse(readFileSync('../warmup.html', 'utf8'))
const line = id => {
  const rows = w.querySelector('#' + id).querySelectorAll('.tl-item').map(i => {
    const t = i.querySelector('.tl-title'), len = T(t.querySelector('span'))
    return {
      at: parseInt(T(i.querySelector('.tl-time'))), name: plain(T(t).replace(len, '')), len,
      note: i.querySelectorAll('.tl-sub').map(T).filter(Boolean),
      moves: i.querySelectorAll('.tl-badge').map(b => ({ name: T(b), to: (b.getAttribute('data-target') ?? '').replace('detail-', '') })),
    }
  })
  return { rows, after: w.querySelector('#' + id).querySelectorAll('.note-list li').map(T) }
}
const moves = Object.fromEntries(w.querySelectorAll('.detail-card').map(c => [c.id.replace('detail-', ''), {
  name: T(c.querySelector('.detail-name')), group: plain(T(c.parentNode.querySelector('.detail-group-title'))),
  head: T(c.querySelector('.detail-body > p:not(.tip)')),
  steps: c.querySelectorAll('.step').map(s => [T(s.querySelector('.step-num')).replace('.', ''), T(s.querySelectorAll('span')[1])]),
  tip: plain(T(c.querySelector('.tip'))),
}]))
writeFileSync('src/core/warmup.json', JSON.stringify({ full: line('tab-full'), short: line('tab-short'), moves }, null, 1))

const b = parse(readFileSync('../batting.html', 'utf8'))
const drills = b.querySelectorAll('.section').map(s => {
  const steps = []
  for (const e of s.querySelector('.section-body').childNodes.filter(n => n.nodeType === 1)) {
    const c = e.classNames
    if (c.includes('prep-box')) steps.push({ name: T(e.querySelector('.prep-title')), do: e.querySelectorAll('.prep-text').map(T), key: [] })
    else if (c.includes('step-title')) steps.push({ name: T(e), do: [], key: [] })
    else if (c.includes('step-item')) steps.at(-1).do.push(T(e.querySelector('.step-text')))
    else if (c.includes('key-box')) steps.at(-1).key.push(...e.querySelectorAll('.key-text').map(T))
    else if (!c.includes('practice-box')) throw new Error('모르는 칸 ' + c)
  }
  const p = s.querySelector('.practice-box')
  return { en: T(s.querySelector('.section-num')).replace(/^\d+ · /, ''), title: T(s.querySelector('.section-title')), tag: T(s.querySelector('.section-tag')), steps, order: p.querySelectorAll('.practice-text').map(T), note: T(p.childNodes.filter(n => n.nodeType === 1).at(-1).tagName === 'P' ? p.childNodes.filter(n => n.nodeType === 1).at(-1) : null) }
})
writeFileSync('src/core/batting.json', JSON.stringify(drills, null, 1))
console.log(Object.keys(moves).length, drills.map(d => d.steps.length))
