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
  for (const h of ['', 'squad', 'games', 'standings', 'lineup', 'me', 'me/일정', 'me/일지', 'me/루틴', 'me/연습', 'nope', 'player/x', 'game/1', 'scout/zz', ...l.games.map(g => `game/${g.seq}`), ...l.teams.map(t => `scout/${t.id}`), ...keys, ...keys.map(k => k + '/투구')]) { render(<App start={h} />); cleanup() }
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
/** 라인업을 열고, 투표 전이면 모두 참석으로 두고 타순으로 간다 */
const openLineup = (start = 'lineup', league = l) => { render(<App league={league} start={start} />); toOrder() }
const toOrder = () => { if (screen.getByRole('tab', { name: '투표' }).getAttribute('aria-selected') === 'true') { if (screen.queryByRole('button', { name: /^(모두|나머지) 참석$/ })) click(/^(모두|나머지) 참석$/); click('타순 짜기') } }
it('시즌 시작 전에도 열리고 첫 경기 라인업을 짤 수 있다', () => {
  const z = sampleLeague(202, 0)
  for (const h of ['', 'squad', 'games', 'standings', 'me', 'scout/bd']) { render(<App league={z} start={h} />); expect(document.querySelector('.m')).toBeNull(); cleanup() }
  openLineup('lineup', z)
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
  openLineup()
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
  openLineup()
  const pool = () => [...document.querySelectorAll<HTMLButtonElement>('.pool button')]
  for (let i = 0; i < 9; i++) fireEvent.click(pool()[0])
  expect(document.querySelectorAll('.lu li:not(.none)')).toHaveLength(9)
  expect(pool().every(b => b.disabled)).toBe(true)
  const pos = ['포수', '1루', '2루', '3루', '유격', '좌익', '중견', '우익', '지명']
  pos.forEach((p, i) => fireEvent.change(screen.getByLabelText(`${i + 1}번 수비`), { target: { value: p } }))
  expect(screen.getByRole('status').textContent).toBe('투수 없음')
  const sel = screen.getByLabelText('투수') as HTMLSelectElement
  fireEvent.change(sel, { target: { value: sel.options[1].value } })
  expect(screen.getByRole('status').textContent).toBe('9명 완료')
  const first = document.querySelector('.lu b')!.textContent
  click('아래로')
  expect(document.querySelectorAll('.lu b')[1].textContent).toBe(first)
  cleanup()
  openLineup()
  expect(document.querySelectorAll('.lu b')[1].textContent).toBe(first)
  click('저장하고 출력')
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
  openLineup(`lineup/${next[0].seq}`)
  fireEvent.click(document.querySelector('.pool button')!)
  fireEvent.change(screen.getByLabelText('경기'), { target: { value: String(next[1].seq) } })
  expect(document.querySelectorAll('.att .on')).toHaveLength(0)
  toOrder()
  expect(document.querySelectorAll('.lu li:not(.none)')).toHaveLength(0)
  fireEvent.change(screen.getByLabelText('경기'), { target: { value: String(next[0].seq) } })
  expect(document.querySelectorAll('.lu li:not(.none)')).toHaveLength(1)
})
it('일지: 지난 목표를 이어받아 저장하고 다시 열어도 남는다', () => {
  render(<App start="me/일지" />)
  expect(screen.getAllByText('승승장구 락').length).toBe(1)
  click('일지 쓰기')
  const sel = screen.getByLabelText('경기') as HTMLSelectElement
  fireEvent.change(sel, { target: { value: '' } })
  expect(document.querySelectorAll('.hw').length).toBeGreaterThan(0)
  click('됨')
  fireEvent.change(screen.getByLabelText('상대'), { target: { value: '시험 상대' } })
  fireEvent.change(screen.getByLabelText('점수'), { target: { value: '7:5' } })
  fireEvent.change(screen.getByLabelText('다음 경기 목표'), { target: { value: '초구 스트라이크\n\n퀵모션\n' } })
  click('저장')
  cleanup()
  render(<App start="me/일지" />)
  expect(screen.getByText('시험 상대')).toBeTruthy()
  expect(screen.getByText('7:5')).toBeTruthy()
  click('일지 쓰기')
  fireEvent.change(screen.getByLabelText('경기'), { target: { value: '' } })
  expect([...document.querySelectorAll('.hw > span')].map(x => x.textContent)).toEqual(['초구 스트라이크', '퀵모션'])
  click('닫기')
  if (!screen.queryByRole('button', { name: '삭제' })) fireEvent.click(screen.getByText('시험 상대'))
  click('삭제')
  expect(screen.getByText('시험 상대')).toBeTruthy()
  click('삭제 확인')
  expect(screen.queryByText('시험 상대')).toBeNull()
})
it('일지: 리그 경기를 고르면 내 기록이 채워지고 사구를 적으면 볼넷에서 빠진다', () => {
  render(<App start="me/일지" />)
  click('일지 쓰기')
  const sel = screen.getByLabelText('경기') as HTMLSelectElement
  const mine = (g: typeof l.games[number]) => { const s = sideOf(g, MY_TEAM); return s && g.pit[s].find(p => p.name === '변학균') }
  const g = doneGames(l).reverse().find(x => (mine(x)?.bb ?? 0) > 1 && [...sel.options].some(o => o.value === String(x.seq)))!
  fireEvent.change(sel, { target: { value: String(g.seq) } })
  const p = mine(g)!, v = (n: string) => (screen.getByLabelText(n) as HTMLInputElement).value
  expect([v('투구수'), v('삼진'), v('자책'), v('볼넷'), v('사구')]).toEqual([p.np, p.so, p.er, p.bb, 0].map(String))
  fireEvent.change(screen.getByLabelText('사구'), { target: { value: '1' } })
  expect([v('볼넷'), v('사구')]).toEqual([String(p.bb - 1), '1'])
  click('저장')
  click('일지 쓰기')
  expect([...(screen.getByLabelText('경기') as HTMLSelectElement).options].map(o => o.value)).not.toContain(String(g.seq))
  click('닫기')
})
it('일지: 투수 합계가 지금 페이지와 같다', () => {
  render(<App start="me/일지" />)
  const c = Object.fromEntries([...document.querySelectorAll('.jrn .cells')[0].querySelectorAll('div')].map(d => [d.querySelector('dt')!.textContent, d.querySelector('dd')!.textContent]))
  // games.json 다섯 경기: 아웃 31, 자책 20
  expect(c['이닝']).toBe('10.1')
  expect(c['방어율']).toBe((20 / (31 / 3) * 7).toFixed(2))
  expect(c['승-패-세']).toBe('0-2-0')
  expect(c['실점(자책)']).toBe('41(20)')
})
it('일정: 뛴 경기, 빠진 경기, 남은 경기를 나눈다', () => {
  render(<App start="me/일정" />)
  const n = (c: string) => document.querySelectorAll('.sch li' + c).length
  const text = document.querySelector('.legend')!.textContent
  expect(n('')).toBe(21)
  expect(text).toBe(`출전 ${n('.in')}불참 ${n('.out')}남음 ${21 - n('.in') - n('.out')}`)
  expect(n('.in') + n('.out')).toBe(15)
})
it('투표에서 참석한 사람만 타순 후보가 되고 불참으로 바뀌면 알려 준다', () => {
  localStorage.clear()
  render(<App start="lineup" />)
  const chips = () => [...document.querySelectorAll<HTMLButtonElement>('.att button')]
  const total = chips().length
  expect((screen.getByRole('button', { name: '타순 짜기' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('tab', { name: '타순' }))
  expect(document.querySelectorAll('.pool button')).toHaveLength(0)
  expect(screen.getByText('참석한 선수 없음')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '투표' }))
  for (let i = 0; i < 11; i++) fireEvent.click(chips()[i])
  fireEvent.click(chips()[10])
  expect(screen.getByText('참석 10, 불참 1')).toBeTruthy()
  click('타순 짜기')
  expect(document.querySelectorAll('.pool button')).toHaveLength(10)
  fireEvent.click(document.querySelector('.pool button')!)
  const nm = document.querySelector('.lu b')!.textContent!
  fireEvent.click(screen.getByRole('tab', { name: '투표' }))
  click(`${nm} 참석`)
  fireEvent.click(screen.getByRole('tab', { name: '타순' }))
  expect(screen.getByRole('status').textContent).toContain(`${nm} 불참`)
  fireEvent.click(screen.getByRole('tab', { name: '투표' }))
  click(`${nm} 불참`)
  fireEvent.click(screen.getByRole('tab', { name: '타순' }))
  expect(screen.getByRole('status').textContent).toContain(`${nm} 투표 안 함`)
  fireEvent.click(screen.getByRole('tab', { name: '투표' }))
  click('나머지 참석')
  expect(document.querySelectorAll('.att .on')).toHaveLength(total - 1)
  expect(document.querySelectorAll('.att .no-go')).toHaveLength(1)
  click('모두 지우기')
  expect(document.querySelectorAll('.att .on, .att .no-go')).toHaveLength(0)
  localStorage.clear()
})
it('투수가 불참으로 바뀌어도 이름이 남고 알려 준다', () => {
  const g = l.games.filter(g => sideOf(g, MY_TEAM) && g.status !== 'done').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0]
  const b = batting(l.games, MY_TEAM)
  localStorage.setItem(`lineup-${g.seq}`, JSON.stringify({ gameSeq: g.seq, slots: b.slice(0, 9).map((x, i) => ({ key: x.key, pos: ['유격', '중견', '1루', '3루', '포수', '좌익', '2루', '우익', '지명'][i] })), pitcher: b[9].key, bench: [], memo: '' }))
  // 예전에 배열로 적어 둔 참석도 읽는다
  localStorage.setItem(`attend-${g.seq}`, JSON.stringify(b.slice(0, 10).map(x => x.key)))
  render(<App start="lineup" />)
  expect(screen.getByRole('status').textContent).toBe('9명 완료')
  fireEvent.click(screen.getByRole('tab', { name: '투표' }))
  click(`${b[9].name} 참석`)
  fireEvent.click(screen.getByRole('tab', { name: '타순' }))
  expect((screen.getByLabelText('투수') as HTMLSelectElement).value).toBe(b[9].key)
  expect(screen.getByRole('status').textContent).toBe(`${b[9].name} 불참`)
  localStorage.clear()
})
it('명단에서 빠진 선수는 이름이 남고 알려 준다. 깨진 저장도 열린다', () => {
  const seq = l.games.filter(g => sideOf(g, MY_TEAM) && g.status !== 'done').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0].seq
  localStorage.setItem(`lineup-${seq}`, JSON.stringify({ gameSeq: seq, slots: [{ key: 'rs|옛선수|99', pos: '포수' }], pitcher: '' }))
  render(<App start="lineup" />)
  expect(screen.getByRole('status').textContent).toMatch(/^옛선수 명단에 없음, /)
  click('저장하고 출력')
  expect(screen.getAllByRole('row')[1].textContent).toBe('199옛선수포수')
  cleanup()
  for (const v of ['null', '{}', '[]', '{"slots":[null,1]}', '깨짐']) { localStorage.setItem(`lineup-${seq}`, v); localStorage.setItem(`attend-${seq}`, v); render(<App start="lineup" />); expect(h1()).toBe('라인업'); cleanup(); render(<App start={`game/${seq}`} />); expect(h1()).toBe('경기'); cleanup() }
  localStorage.clear()
})
it('출력: 팀 공유용은 엑셀로 저장하고 제출용은 양식을 기다린다', async () => {
  openLineup()
  for (let i = 0; i < 9; i++) fireEvent.click(document.querySelector('.pool button')!)
  click('저장하고 출력')
  expect(screen.getByText('리그 양식 준비 중')).toBeTruthy()
  const save = vi.fn((_: { filename: string; data: Blob }) => Promise.resolve({ status: 'saved' }))
  vi.stubGlobal('claude', { use: () => Promise.resolve({ save }) })
  click('엑셀 저장')
  expect(await screen.findByText('저장됨')).toBeTruthy()
  const { filename, data } = save.mock.calls[0][0]
  expect(filename).toMatch(/^Rising Star 오더 \d{4}-\d\d-\d\d .+\.xlsx$/)
  expect(data.size).toBeGreaterThan(2000)
  // 저장하는 동안 다시 눌러도 한 번만 묻는다
  let done = (_: unknown) => {}
  save.mockImplementationOnce(() => new Promise(r => { done = r as typeof done }))
  click('엑셀 저장')
  expect(screen.queryByText('저장됨')).toBeNull()
  click('저장 중')
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
  done({ status: 'saved' })
  expect(await screen.findByText('저장됨')).toBeTruthy()
  save.mockImplementationOnce(() => Promise.reject({ code: 'unavailable' }))
  click('엑셀 저장')
  expect(await screen.findByText('여기서는 파일을 저장할 수 없음')).toBeTruthy()
  vi.unstubAllGlobals()
  localStorage.clear()
})
it('저장한 라인업이 남은 경기 화면에 보인다', () => {
  openLineup()
  fireEvent.click(document.querySelector('.pool button')!)
  const nm = document.querySelector('.lu b')!.textContent!
  const seq = (screen.getByLabelText('경기') as HTMLSelectElement).value
  cleanup()
  render(<App start={`game/${seq}`} />)
  expect(document.querySelector('.mini b')!.textContent).toBe(nm)
})
it('워밍업: 동작을 누르면 그 자리에서 설명이 열린다', () => {
  render(<App start="me/루틴" />)
  fireEvent.click(screen.getByRole('tab', { name: '정규 50분' }))
  click('피전포즈')
  expect(document.querySelector('.mv h3')!.textContent).toContain('피전포즈')
  fireEvent.click(screen.getByRole('tab', { name: '주간' }))
})
it('공지를 올리고 지운다', () => {
  render(<App />)
  click('쓰기')
  fireEvent.change(screen.getByLabelText('공지'), { target: { value: '9시 집합' } })
  click('올리기')
  expect(screen.getByText('9시 집합')).toBeTruthy()
  fireEvent.click(document.querySelector('.one')!)
  click('공지 삭제')
  expect(screen.queryByText('9시 집합')).toBeNull()
})
it('경기: 달과 최근 경기로 좁힌다', () => {
  render(<App start="games" />)
  fireEvent.click(screen.getByRole('tab', { name: '지난 경기' }))
  fireEvent.change(screen.getByLabelText('팀'), { target: { value: MY_TEAM } })
  fireEvent.change(screen.getByLabelText('기간'), { target: { value: '5' } })
  expect(document.querySelectorAll('.grow')).toHaveLength(5)
  fireEvent.change(screen.getByLabelText('기간'), { target: { value: '2026-04' } })
  expect(document.querySelectorAll('.grow')).toHaveLength(4)
})
it('시즌이 끝나면 홈에 최종 순위가 나온다', () => {
  render(<App league={{ ...l, today: '2026-12-25', games: l.games.filter(g => g.status === 'done') }} />)
  expect(screen.getByText('2026 시즌')).toBeTruthy()
  expect(screen.queryByText('다음 경기')).toBeNull()
})
it('저장이 막힌 창에서도 라인업을 짤 수 있다', () => {
  vi.stubGlobal('localStorage', { getItem() { throw new Error('막힘') }, setItem() { throw new Error('막힘') }, clear() {} })
  openLineup()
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
  openLineup()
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
  expect(document.querySelector('.who h2')!.textContent).toBe(name)
})

it('월별 기록을 더하면 시즌 기록이 된다', () => {
  render(<App start={'player/' + encodeURIComponent('rs|변학균|41')} />)
  const rows = [...document.querySelectorAll('.mon tbody tr')].map(r => [...r.querySelectorAll('td')].slice(1, 5).map(c => +c.textContent!))
  const sum = (i: number) => rows.reduce((a, r) => a + r[i], 0)
  expect([sum(0), sum(1), sum(2)]).toEqual([14, 32, 11])
})

it('PC의 경기별 표는 폰의 경기별 줄과 같은 경기를 보인다', () => {
  render(<App start={'player/' + encodeURIComponent('rs|변학균|41') + '/투구'} />)
  const rows = [...document.querySelectorAll('.log tbody tr')]
  expect(rows).toHaveLength(document.querySelectorAll('.plog li').length)
  // 아웃 128개, 자책 25점
  expect(rows.reduce((a, r) => a + +r.children[6].textContent!, 0)).toBe(25)
})

it('안 끝난 경기의 제목은 경기이고 저장한 라인업이 수비 배치에도 나온다', () => {
  openLineup()
  fireEvent.click(document.querySelector('.pool button')!)
  const nm = document.querySelector('.lu b')!.textContent!, seq = (screen.getByLabelText('경기') as HTMLSelectElement).value
  cleanup()
  render(<App start={`game/${seq}`} />)
  expect(h1()).toBe('경기')
  expect(document.querySelector('.saved .field')!.textContent).toContain(nm)
})
it('우리 팀이 없거나 주소가 덜 적혀도 멈추지 않는다', () => {
  for (const h of ['player', 'game', 'scout']) { render(<App start={h} />); cleanup() }
  render(<App league={{ ...l, teams: l.teams.filter(t => t.id !== MY_TEAM) }} start="squad" />)
  expect(h1()).toBe('선수단')
})
