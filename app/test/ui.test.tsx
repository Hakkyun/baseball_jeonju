import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from '../src/ui/App'
import { sampleLeague, MY_TEAM } from '../src/core/sample'
import { batting, doneGames, sideOf, standings } from '../src/core/stats'

beforeEach(() => { localStorage.clear(); history.replaceState(null, '', '#/'); vi.stubGlobal('scrollTo', () => {}) })
afterEach(cleanup)
const l = sampleLeague()
const click = (name: string | RegExp, i = 0) => fireEvent.click(screen.getAllByRole('button', { name })[i])
const names = () => screen.getAllByRole('row').slice(1).map(r => r.querySelector('.nm b')?.textContent)

it('모든 화면이 오류 없이 열린다', { timeout: 60000 }, () => {
  const err = vi.spyOn(console, 'error')
  const keys = batting(l.games).map(b => 'player/' + encodeURIComponent(b.key))
  for (const h of ['', 'squad', 'games', 'standings', 'lineup', 'me', 'me/일지', 'me/루틴', 'nope', 'player/x', 'game/1', 'scout/zz', ...l.games.map(g => `game/${g.seq}`), ...l.teams.map(t => `scout/${t.id}`), ...keys, ...keys.map(k => k + '/투구')]) { render(<App start={h} />); cleanup() }
  expect(err).not.toHaveBeenCalled()
})
const h1 = () => screen.getByRole('heading', { level: 1 }).textContent
it('순위에서 상대, 뒤로', async () => {
  render(<App />)
  click('순위')
  const top = standings(l)[0]
  fireEvent.click(screen.getAllByRole('row')[1])
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('상대 보기')
  expect(screen.getAllByText(l.teams.find(t => t.id === top.team)!.name).length).toBeGreaterThan(0)
  click('뒤로')
  await waitFor(() => expect(h1()).toBe('순위'))
  expect(location.hash).toBe('#/standings')
  history.back()
  await waitFor(() => expect(h1()).toBe('Rising Star'))
})
it('화면의 뒤로와 폰의 뒤로를 섞어도 온 길을 거꾸로 간다', async () => {
  render(<App />)
  click('순위'); fireEvent.click(screen.getAllByRole('row')[1])
  fireEvent.click(document.querySelectorAll('.thr')[1].querySelector('button')!)
  expect(h1()).toBe('선수')
  fireEvent.click(document.querySelector('.plog button')!)
  expect(h1()).toBe('경기 기록')
  history.back()
  await waitFor(() => expect(h1()).toBe('선수'))
  click('뒤로')
  await waitFor(() => expect(h1()).toBe('상대 보기'))
  click('뒤로')
  await waitFor(() => expect(h1()).toBe('순위'))
})
it('주소로 바로 들어온 화면에서 뒤로는 위 화면으로', () => {
  render(<App start={`game/${l.games[0].seq}`} />)
  click('뒤로')
  expect(h1()).toBe('경기')
})
it('주소를 못 바꾸는 창에서도 오가고 돌아온다', () => {
  const p = vi.spyOn(history, 'pushState').mockImplementation(() => { throw new Error('막힘') })
  render(<App />)
  click('순위'); fireEvent.click(screen.getAllByRole('row')[1])
  expect(h1()).toBe('상대 보기')
  click('뒤로')
  expect(h1()).toBe('순위')
  p.mockRestore()
})
it('시즌 시작 전에도 열리고 첫 경기 라인업을 짤 수 있다', () => {
  const z = sampleLeague(202, 0)
  for (const h of ['', 'squad', 'games', 'standings', 'me', 'scout/bd']) { render(<App league={z} start={h} />); expect(document.querySelector('.m')).toBeNull(); cleanup() }
  render(<App league={z} start="lineup" />)
  expect(document.querySelectorAll('.pool button')).toHaveLength(14)
})
it('지난 날짜의 안 끝난 경기는 다음 경기로 보지 않는다', () => {
  render(<App league={{ ...l, today: '2026-07-08' }} />)
  expect(document.querySelector('.dday')!.textContent).toBe('D-4')
})
it('표는 이름 버튼으로도 열린다', () => { render(<App start="squad" />); fireEvent.click(document.querySelector('.st .nm button')!); expect(h1()).toBe('선수') })
it('합계 열에는 메달을 붙이지 않고 같은 값은 같은 등수', () => {
  render(<App start="squad" />)
  click(/^홈런/)
  const v = [...document.querySelectorAll('.st tbody tr')].map(r => [r.querySelector('.rk')!.textContent, r.querySelector('td.sorted')!.textContent])
  for (let i = 1; i < v.length; i++) if (v[i][1] === v[i - 1][1]) expect(v[i][0]).toBe(v[i - 1][0])
  fireEvent.click(screen.getByRole('tab', { name: '투수' }))
  click(/^자책/)
  expect(document.querySelector('.st .m')).toBeNull()
  expect(document.querySelector('[aria-sort]')!.getAttribute('aria-sort')).toBe('descending')
  fireEvent.click(screen.getByRole('tab', { name: '타자' }))
})
it('지명타자를 껐다 켜도 투수가 두 번 적히지 않는다', () => {
  render(<App start="lineup" />)
  const pool = () => document.querySelectorAll<HTMLButtonElement>('.pool button')
  fireEvent.click(pool()[0])
  const pos = (v: string) => fireEvent.change(screen.getByLabelText('1번 수비'), { target: { value: v } })
  pos('지명')
  const sel = screen.getByLabelText('투수') as HTMLSelectElement
  const key = sel.options[1].value, nm = sel.options[1].textContent!.split(' (')[0]
  fireEvent.change(sel, { target: { value: key } })
  pos('포수')
  fireEvent.click([...pool()].find(b => b.textContent!.startsWith(nm))!)
  pos('지명')
  expect((screen.getByLabelText('투수') as HTMLSelectElement).value).toBe('')
  expect(screen.getByRole('status').textContent).not.toContain('투수가 타순에도')
})
it('선수단 정렬: 내림차순, 오름차순, 해제', () => {
  render(<App start="squad" />)
  click(/^안타/)
  const b = batting(l.games, MY_TEAM)
  const max = Math.max(...b.map(x => x.h))
  expect(b.filter(x => x.h === max).map(x => x.name)).toContain(names()[0])
  click(/^안타/)
  const min = Math.min(...b.map(x => x.h))
  expect(b.filter(x => x.h === min).map(x => x.name)).toContain(names()[0])
  click(/^안타/)
  expect(document.querySelector('[aria-sort]')).toBeNull()
})
it('타율 순위는 타석이 모자란 선수를 아래로 보낸다', () => {
  render(<App start="squad" />)
  const min = Math.ceil(15 * 1.5)
  const b = batting(l.games, MY_TEAM)
  const q = names().map(n => b.find(x => x.name === n)!.pa >= min)
  expect(q.lastIndexOf(true)).toBeLessThan(q.indexOf(false) === -1 ? 99 : q.indexOf(false))
})
it('경기: 팀과 남은 경기로 좁힌다', () => {
  render(<App start="games" />)
  expect(document.querySelectorAll('.grow')).toHaveLength(15)
  fireEvent.change(screen.getByLabelText('팀'), { target: { value: 'all' } })
  expect(document.querySelectorAll('.grow')).toHaveLength(doneGames(l).length)
  fireEvent.click(screen.getByRole('tab', { name: '남은 경기' }))
  expect(document.querySelectorAll('.grow')).toHaveLength(24)
})
it('라인업: 채우고, 지명타자, 저장, 오더지', () => {
  render(<App start="lineup" />)
  const pool = () => [...document.querySelectorAll<HTMLButtonElement>('.pool button')]
  for (let i = 0; i < 9; i++) fireEvent.click(pool()[0])
  expect(document.querySelectorAll('.lu li:not(.none)')).toHaveLength(9)
  expect(pool().every(b => b.disabled)).toBe(true)
  const pos = ['포수', '1루', '2루', '3루', '유격', '좌익', '중견', '우익', '지명']
  pos.forEach((p, i) => fireEvent.change(screen.getByLabelText(`${i + 1}번 수비`), { target: { value: p } }))
  expect(screen.getByRole('status').textContent).toBe('투수 없음')
  const sel = screen.getByLabelText('투수') as HTMLSelectElement
  fireEvent.change(sel, { target: { value: sel.options[1].value } })
  expect(screen.getByRole('status').textContent).toBe('아홉 자리가 다 맞아요')
  const first = document.querySelector('.lu b')!.textContent
  click('아래로')
  expect(document.querySelectorAll('.lu b')[1].textContent).toBe(first)
  cleanup()
  render(<App start="lineup" />)
  expect(document.querySelectorAll('.lu b')[1].textContent).toBe(first)
  click('오더지')
  const t = within(screen.getByRole('table'))
  expect(t.getAllByRole('row')).toHaveLength(11)
  const put = vi.fn(() => Promise.resolve())
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: put }, configurable: true })
  click('글자로 복사')
  const sent = (put.mock.calls as unknown as string[][])[0][0]
  expect(sent.split('\n').filter(x => /^\d\. /.test(x))).toHaveLength(9)
  expect(sent).toContain(`2. ${first} `)
  expect(sent).toMatch(/투수 \S+/)
})
it('다른 경기의 라인업과 섞이지 않는다', () => {
  const next = l.games.filter(g => sideOf(g, MY_TEAM) && g.status !== 'done')
  render(<App start={`lineup/${next[0].seq}`} />)
  fireEvent.click(document.querySelector('.pool button')!)
  fireEvent.change(screen.getByLabelText('경기'), { target: { value: String(next[1].seq) } })
  expect(document.querySelectorAll('.lu li:not(.none)')).toHaveLength(0)
  fireEvent.change(screen.getByLabelText('경기'), { target: { value: String(next[0].seq) } })
  expect(document.querySelectorAll('.lu li:not(.none)')).toHaveLength(1)
})
it('일지: 지난 숙제를 이어받아 저장하고 다시 열어도 남는다', () => {
  render(<App start="me/일지" />)
  expect(screen.getAllByText('승승장구 락').length).toBe(1)
  click('경기 돌아보기')
  expect(document.querySelectorAll('.hw').length).toBeGreaterThan(0)
  click('됨')
  fireEvent.change(screen.getByLabelText('상대'), { target: { value: '시험 상대' } })
  fireEvent.change(screen.getByLabelText('다음 숙제'), { target: { value: '초구 스트라이크\n\n퀵모션\n' } })
  click('저장')
  cleanup()
  render(<App start="me/일지" />)
  expect(screen.getByText('시험 상대')).toBeTruthy()
  click('경기 돌아보기')
  expect([...document.querySelectorAll('.hw > span')].map(x => x.textContent)).toEqual(['초구 스트라이크', '퀵모션'])
  click('닫기')
  if (!screen.queryByRole('button', { name: '지우기' })) fireEvent.click(screen.getByText('시험 상대'))
  click('지우기')
  expect(screen.getByText('시험 상대')).toBeTruthy()
  click('정말 지우기')
  expect(screen.queryByText('시험 상대')).toBeNull()
})
it('저장이 막힌 창에서도 라인업을 짤 수 있다', () => {
  vi.stubGlobal('localStorage', { getItem() { throw new Error('막힘') }, setItem() { throw new Error('막힘') }, clear() {} })
  render(<App start="lineup" />)
  fireEvent.click(document.querySelector('.pool button')!)
  expect(document.querySelectorAll('.lu li:not(.none)')).toHaveLength(1)
  click('순위'); click('라인업')
  expect(document.querySelectorAll('.lu li:not(.none)')).toHaveLength(1)
  vi.unstubAllGlobals()
})

it('순위의 맞대결 표는 양쪽에서 보아도 맞는다', () => {
  render(<App start="standings" />)
  const t = document.querySelector('.vs')!
  const rows = [...t.querySelectorAll('tbody tr')].map(r => [...r.querySelectorAll('td')].slice(1).map(c => c.textContent!))
  rows.forEach((r, i) => r.forEach((c, j) => {
    if (i === j) return expect(c).toBe('')
    if (c === '-') return expect(rows[j][i]).toBe('-')
    const [w, l, d] = c.split('-'); expect(rows[j][i]).toBe(`${l}-${w}-${d}`)
  }))
})

it('라인업에서 자리를 정하면 수비 배치에 이름이 뜬다', () => {
  render(<App start="lineup" />)
  const clear = screen.getByRole('button', { name: '비우기' }) as HTMLButtonElement
  if (!clear.disabled) fireEvent.click(clear)
  const field = document.querySelector('.field')!
  expect(field.textContent).not.toContain('변학균')
  fireEvent.click(screen.getByRole('button', { name: /변학균/ }))
  fireEvent.change(screen.getByLabelText('1번 수비'), { target: { value: '중견' } })
  expect(field.textContent).toContain('중견변학균')
})

it('홈의 팀 선두를 누르면 그 선수로 간다', () => {
  render(<App start="" />)
  const first = document.querySelector('.lead button')!
  const name = first.querySelector('b')!.textContent!
  fireEvent.click(first)
  expect(document.querySelector('.phead b')!.textContent).toBe(name)
})

it('월별 기록을 더하면 시즌 기록이 된다', () => {
  render(<App start={'player/' + encodeURIComponent('rs|변학균|41')} />)
  const rows = [...document.querySelectorAll('.mon tbody tr')].map(r => [...r.querySelectorAll('td')].slice(1, 5).map(c => +c.textContent!))
  const sum = (i: number) => rows.reduce((a, r) => a + r[i], 0)
  expect([sum(0), sum(1), sum(2)]).toEqual([14, 32, 11])
})
