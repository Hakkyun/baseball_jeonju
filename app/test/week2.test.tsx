import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../src/ui/App'
import { sampleLeague, MY_TEAM } from '../src/core/sample'
import { batting, cmpGame, sideOf } from '../src/core/stats'
import { voteState, voteWindow } from '../src/core/vote'
import type { League } from '../src/core/types'
const l = sampleLeague()
const mine = l.games.filter(g => sideOf(g, MY_TEAM)).sort(cmpGame)
const next = mine.find(g => g.status !== 'done')!, last = mine.filter(g => g.status === 'done').at(-1)!
const b = batting(l.games, MY_TEAM).sort((a, c) => c.pa - a.pa)
const P = ['투수', '포수', '1루', '2루', '3루', '유격', '좌익', '중견', '우익'], D = ['지명', ...P.slice(1)]
const S = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v))
const L = (pos = P, o = {}) => ({ gameSeq: next.seq, slots: b.slice(0, 9).map((x, i) => ({ key: x.key, pos: pos[i] })), pitcher: '', memo: '', ...o })
const votes = (f: (i: number) => string) => S(`attend-${next.seq}`, Object.fromEntries(b.map((x, i) => [x.key, f(i)])))
const btn = (n: string | RegExp) => screen.getAllByRole('button', { name: n })[0] as HTMLButtonElement
const click = (n: string | RegExp) => fireEvent.click(btn(n))
const tab = (n: string) => fireEvent.click(screen.getByRole('tab', { name: n }))
const at = () => screen.getAllByRole('tab').find(t => t.getAttribute('aria-selected') === 'true')!.textContent
const as = (v: string) => fireEvent.change(screen.getByLabelText('보는 사람'), { target: { value: v } })
const main = () => document.querySelector('main')!.textContent!
const show = (start = '', league: League = l) => { cleanup(); return render(<App league={league} start={start} />) }
const now = (t: string): League => ({ ...l, now: t, today: t.slice(0, 10) })
const G = `lineup/${next.seq}`
beforeEach(() => { localStorage.clear(); history.replaceState(null, '', '#/'); vi.stubGlobal('scrollTo', () => {}) })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('1-2 마감', () => {
  const g = { date: next.date, time: next.time, status: 'before' }, w = voteWindow(next.date)
  it('표', () => {
    const st = (t: string, at: string) => voteState(g, t, { to: 'open', at })
    expect(w).toEqual({ open: '2026-06-29T00:00', close: '2026-07-03T23:59' })
    expect(st('2026-06-27T10:00', '2026-06-27T10:00')).toBe('open')
    expect(st('2026-07-03T23:59', '2026-06-27T10:00')).toBe('open')
    expect(st('2026-07-04T00:00', '2026-06-27T10:00')).toBe('closed')
    expect(st('2026-07-04T00:00', '2026-07-01T10:00')).toBe('closed')
    expect(st('2026-07-05T13:59', '2026-07-04T00:00')).toBe('open')
    expect(st('2026-07-05T14:00', '2026-07-04T00:00')).toBe('closed')
  })
  it('토요일에 다시 열면 경기 전까지, 경기 시작 뒤 단추 막힘', () => {
    show(G, now('2026-07-04T09:00')); tab('투표'); click('다시 열기'); expect(main()).toContain('경기 전까지'); expect(btn('참석').disabled).toBe(false)
    show(G, now('2026-07-05T13:59')); tab('투표'); expect(btn('참석').disabled).toBe(false)
    show(G, now('2026-07-05T14:00')); tab('투표'); expect(btn('참석').disabled).toBe(true); expect(btn('다시 열기').disabled).toBe(true); expect(main()).toContain('마감됨')
  })
  it('닫은 채 두면 토요일에도 닫힘, 옛 저장 "open"도 견딤', () => {
    show(G, now('2026-07-01T10:00')); tab('투표'); click('투표 마감'); show(G, now('2026-07-02T10:00')); tab('투표'); expect(btn('참석').disabled).toBe(true)
    S(`gate-${next.seq}`, 'open'); show(G, now('2026-07-04T10:00')); tab('투표'); expect(btn('참석').disabled).toBe(true)
  })
  it('켜 둔 화면: 마감 뒤 표는 안 들어가고 화면이 마감으로 바뀐다', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 6, 3, 23, 59)); show(G + '/투표', { ...l, now: undefined })
    click('불참'); expect(btn('불참').getAttribute('aria-pressed')).toBe('true')
    vi.setSystemTime(new Date(2026, 6, 4, 0, 0)); click('참석'); expect(btn('참석').getAttribute('aria-pressed')).toBe('false'); expect(main()).toContain('마감됨')
  })
})
describe('3 참석 투표', () => {
  for (const role of ['감독', '팀원']) for (const from of ['', `game/${next.seq}`]) for (const state of ['빈', '짜던', '확정']) it(`${role} ${from || '홈'} ${state}`, () => {
    if (state !== '빈') S(`lineup-${next.seq}`, L()); if (state === '확정') S(`final-${next.seq}`, L())
    S('view-as', role); show(from); click('참석 투표'); expect(at()).toBe('투표'); click('참석')
    show(from); click(/^라인업 (짜기|보기)$|^투표 보기$/); expect(at()).toBe(role === '감독' ? '타순' : state === '확정' ? '라인업' : '투표')
  })
  it('뒤로 가기와 새로고침', () => { render(<App />); click('참석 투표'); expect(decodeURIComponent(location.hash)).toBe(`#/${G}/투표`); cleanup(); render(<App />); expect(at()).toBe('투표') })
})
describe('4-5', () => {
  it('후보는 지금 투표를 따른다', () => {
    votes(i => i < 11 ? 'O' : 'X'); S(`lineup-${next.seq}`, L()); show(G); tab('타순'); click('확정하기'); as('팀원'); tab('라인업')
    const bench = () => [...document.querySelectorAll('.bn')].map(x => x.textContent).join()
    expect(bench()).toContain(b[9].name); as('감독'); tab('투표'); click(`${b[9].name} 참석`); click(`${b[12].name} 불참`); click(`${b[12].name} 미정`); click(`${b[12].name} 투표 안 함`)
    as('팀원'); tab('라인업'); expect(bench()).not.toContain(b[9].name); expect(bench()).toContain(b[12].name)
  })
  it('출력 표시', () => {
    votes(() => 'O'); S(`lineup-${next.seq}`, L()); show(G); tab('출력'); expect(screen.getByRole('status').textContent).toBe('확정 전')
    tab('타순'); click('확정하기'); expect(at()).toBe('출력'); expect(screen.getByRole('status').textContent).toBe('9명 완료')
    tab('타순'); fireEvent.change(screen.getByLabelText('메모'), { target: { value: 'x' } }); tab('출력'); expect(screen.getByRole('status').textContent).toBe('고친 것 확정 전')
  })
  it('비운 뒤 출력에도 표시', () => { votes(() => 'O'); S(`lineup-${next.seq}`, L()); S(`final-${next.seq}`, L()); show(G); tab('타순'); click('비우기'); tab('출력'); expect(screen.getByRole('status').textContent).toContain('고친 것 확정 전') })
})
describe('지명이 못 오는 지난 라인업', () => {
  const load = () => { votes(i => i === 0 ? 'X' : 'O'); S(`final-${last.seq}`, L(D, { pitcher: b[9].key })); show(G); tab('타순'); click('지난 라인업 가져오기') }
  const row = () => screen.getAllByRole('row').at(-1)!.textContent
  it('감독 출력과 팀원 라인업의 투수가 같거나, 다르다고 알린다', () => {
    load(); expect((screen.getByLabelText('투수') as HTMLSelectElement).value).toBe(b[9].key)
    click('확정하기'); const coach = row(), say = screen.getByRole('status').textContent!; as('팀원'); tab('라인업'); const bench = main()
    expect({ coach, mate: row(), told: say.includes('확정 전'), bench: bench.slice(bench.indexOf('후보')) }).toMatchObject({ mate: coach })
  })
  it('타순 화면의 그라운드에도 고른 투수가 보인다', () => { load(); expect(document.querySelector('.field svg')!.getAttribute('aria-label')).toContain(`투수 ${b[9].name}`) })
})
describe('6-7', () => {
  it('끝난 경기', () => {
    S(`final-${last.seq}`, L(D, { pitcher: b[9].key })); S(`lineup-${last.seq}`, L()); show(`game/${last.seq}`); expect(document.querySelectorAll('.mini li')).toHaveLength(10); expect(screen.queryByRole('button', { name: '고치기' })).toBeNull()
    for (const h of [`lineup/${last.seq}`, `lineup/${last.seq}/투표`]) { show(h); expect(screen.queryByRole('tab', { name: '타순' })).toBeNull(); expect(screen.queryByRole('button', { name: /확정|다시 열기|투표 마감/ })).toBeNull(); expect([...document.querySelectorAll<HTMLButtonElement>('.att button,.seg button')].every(x => x.disabled)).toBe(true) }
    show(`lineup/${last.seq}`); expect(at()).toBe('라인업')
  })
  it('지명 뺀 뒤 옛 투수', () => {
    votes(() => 'O'); S(`lineup-${next.seq}`, L(D, { pitcher: b[9].key })); show(G); tab('타순'); fireEvent.change(screen.getByLabelText('1번 수비'), { target: { value: '투수' } })
    expect(document.querySelector('.field svg')!.getAttribute('aria-label')).toContain(`투수 ${b[0].name}`); click('확정하기'); expect(JSON.parse(localStorage.getItem(`final-${next.seq}`)!).pitcher).toBe('')
    expect(screen.getAllByRole('row')).toHaveLength(10); expect(document.querySelector('.bn')!.textContent).toContain(b[9].name); tab('타순'); expect(btn('확정됨').disabled).toBe(true)
  })
  it('지명 자리 빼기', () => { votes(() => 'O'); S(`lineup-${next.seq}`, L(D, { pitcher: b[9].key })); show(G); tab('타순'); click('빼기'); click('확정하기'); as('팀원'); tab('라인업'); expect(screen.getAllByRole('row')).toHaveLength(10) })
})
describe('8 그 밖', () => {
  it('투표해도 묶음 순서와 단추 자리가 그대로', () => {
    show(G + '/투표'); const f = () => [...document.querySelectorAll('main h2, main .btns button')].map(x => x.textContent).join('|') + document.querySelectorAll('.att button').length
    const a = f(); click('참석'); expect(f()).toBe(a); document.querySelectorAll<HTMLElement>('.att button').forEach(x => { if (x.getAttribute('aria-label')!.endsWith('안 함')) fireEvent.click(x) }); expect(f()).toBe(a); expect(main()).toContain('아직 투표 안 함0명없음')
  })
  it('확정 선발 불참이면 라인업 짜기, 투수도', () => { for (const x of [0, 9]) { votes(i => i === x ? 'X' : 'O'); S(`lineup-${next.seq}`, L(D, { pitcher: b[9].key })); S(`final-${next.seq}`, L(D, { pitcher: b[9].key })); S(`attend-${next.seq}`, { ...JSON.parse(localStorage.getItem(`attend-${next.seq}`)!), 'rs|변학균|41': x ? 'O' : JSON.parse(localStorage.getItem(`attend-${next.seq}`)!)['rs|변학균|41'] ?? 'O' }); for (const h of ['', `game/${next.seq}`]) { show(h); expect(document.querySelector('.hero .pri')!.textContent).toBe('라인업 짜기') } } })
  it('일부 자리만', () => { S(`final-${last.seq}`, L(['', ...D.slice(1)], { pitcher: '' })); show(); expect(document.querySelectorAll('.h-sp .nine li')).toHaveLength(9) })
})
