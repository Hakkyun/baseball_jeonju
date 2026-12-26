import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from '../src/ui/App'
import { sampleLeague, MY_TEAM } from '../src/core/sample'
import { cmpGame, resultOf, sideOf, standings } from '../src/core/stats'

const l = sampleLeague()
const mine = l.games.filter(g => sideOf(g, MY_TEAM)).sort(cmpGame)
const next = mine.find(g => g.status !== 'done' && g.date >= l.today)!
const opp = next.home === MY_TEAM ? next.away : next.home
const name = (id: string) => l.teams.find(t => t.id === id)!.name
beforeEach(() => { localStorage.clear(); history.replaceState(null, '', '#/'); vi.stubGlobal('scrollTo', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} })) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const hero = () => document.querySelector<HTMLElement>('.phero')!
const group = (t: string) => screen.getByRole('heading', { level: 2, name: t }).closest('section') as HTMLElement
const h1 = () => screen.getByRole('heading', { level: 1 }).textContent

it('폰 홈: 다음 경기가 맨 위에 있고 두 단추가 맞는 화면을 연다', () => {
  render(<App />)
  const t = hero().textContent!, met = mine.filter(g => g.status === 'done' && sideOf(g, opp))
  expect(t).toContain(name(opp)); expect(t).toContain(next.venue); expect(t).toContain(next.time)
  const c = (r: string) => met.filter(g => resultOf(g, MY_TEAM) === r).length
  expect(t).toContain('올해 맞대결 ' + ['승', '패', '무'].filter(c).map(r => c(r) + r).join(' '))
  fireEvent.click(within(hero()).getByRole('button', { name: '상대 보기' })); expect(h1()).toBe('상대 보기'); cleanup()
  history.replaceState(null, '', '#/'); render(<App />)
  fireEvent.click(within(hero()).getByRole('button', { name: '라인업 짜기' })); expect(h1()).toBe('라인업')
})
it('폰 홈: 최근 경기 점수와 순위가 기록과 같다', () => {
  render(<App />)
  const done = mine.filter(g => g.status === 'done').reverse().slice(0, 3)
  const rows = within(group('최근 경기')).getAllByRole('listitem')
  done.forEach((g, i) => { const u = sideOf(g, MY_TEAM)!; expect(rows[i].textContent).toContain(`${g.score[u]}:${g.score[u === 'home' ? 'away' : 'home']}${resultOf(g, MY_TEAM)}`) })
  const table = standings(l), st = within(group('순위')).getAllByRole('listitem')
  expect(st).toHaveLength(5)
  st.forEach(li => { const s = table.find(x => li.textContent!.includes(name(x.team)))!; expect(li.textContent).toBe(`${s.rank}${l.teams.find(t => t.id === s.team)!.short}${name(s.team)}${s.w}승 ${s.l}패${s.d ? ` ${s.d}무` : ''}${s.pts}점`) })
  expect(document.querySelectorAll('.us')).toHaveLength(1)
})
it('폰 홈: 공지는 한 줄만 보이고 펼치면 모두 보이고 지울 수 있다', () => {
  render(<App />)
  for (const t of ['회비 이번 주까지', '일요일 1시 도착']) {
    fireEvent.click(within(group('공지')).getByRole('button', { name: '쓰기' }))
    fireEvent.change(screen.getByRole('textbox', { name: '공지' }), { target: { value: t } }); fireEvent.click(screen.getByRole('button', { name: '올리기' }))
  }
  expect(group('공지').textContent).toContain('일요일 1시 도착'); expect(group('공지').textContent).toContain('외 1건'); expect(screen.queryByText('회비 이번 주까지')).toBeNull()
  fireEvent.click(within(group('공지')).getByRole('button', { name: /일요일/ }))
  fireEvent.click(screen.getAllByRole('button', { name: '공지 삭제' })[0]); expect(screen.queryByText('일요일 1시 도착')).toBeNull(); expect(screen.getByText('회비 이번 주까지')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '공지 삭제' })); expect(screen.getByText('공지 없음')).toBeTruthy()
})
it('폰 홈: 루틴 체크가 남는다', () => {
  render(<App />); const box = screen.getAllByRole<HTMLInputElement>('checkbox')[0]; fireEvent.click(box); expect(box.checked).toBe(true); cleanup()
  render(<App />); expect(screen.getAllByRole<HTMLInputElement>('checkbox')[0].checked).toBe(true)
})
it('폰 홈: 시즌 전과 끝난 뒤에도 같은 자리에 같은 묶음이 있다', () => {
  const heads = () => screen.getAllByRole('heading', { level: 2 }).slice(1).map(h => h.textContent)
  render(<App />); const now = heads(); cleanup()
  render(<App league={{ ...l, today: '2026-12-25', games: l.games.filter(g => g.status === 'done') }} />); expect(hero().textContent).toContain('위'); expect(heads()).toEqual(now); cleanup()
  render(<App league={{ ...l, today: '2026-03-01', games: l.games.map(g => ({ ...g, status: 'before' as const })) }} />); expect(heads()).toEqual(now); expect(screen.getByText('출전 기록 없음')).toBeTruthy()
})
