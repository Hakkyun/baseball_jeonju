import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../src/ui/App'
import { sampleLeague, MY_TEAM } from '../src/core/sample'
import { batting, cmpGame, sideOf } from '../src/core/stats'
import type { League } from '../src/core/types'

const l = sampleLeague()
const mine = l.games.filter(g => sideOf(g, MY_TEAM)).sort(cmpGame)
const next = mine.find(g => g.status !== 'done')!, later = mine.filter(g => g.status !== 'done')[1], last = mine.filter(g => g.status === 'done').at(-1)!
const b = batting(l.games, MY_TEAM).sort((a, c) => c.pa - a.pa)
const P = ['투수', '포수', '1루', '2루', '3루', '유격', '좌익', '중견', '우익']
const S = (k: string, v: unknown) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
const nine = (pos = P) => b.slice(0, 9).map((x, i) => ({ key: x.key, pos: pos[i] }))
const lineup = (o = {}) => ({ gameSeq: next.seq, slots: nine(), pitcher: '', bench: [], memo: '', ...o })
const allO = () => S(`attend-${next.seq}`, Object.fromEntries(b.map(x => [x.key, 'O'])))
const btn = (n: string | RegExp, i = 0) => screen.getAllByRole('button', { name: n })[i] as HTMLButtonElement
const click = (n: string | RegExp, i = 0) => fireEvent.click(btn(n, i))
const tab = (n: string) => fireEvent.click(screen.getByRole('tab', { name: n }))
const at = () => screen.getAllByRole('tab').find(t => t.getAttribute('aria-selected') === 'true')!.textContent
const as = (v: string) => fireEvent.change(screen.getByLabelText('보는 사람'), { target: { value: v } })
const text = () => document.querySelector('main')!.textContent!
const show = (start = '', league: League = l) => render(<App league={league} start={start} />)
const now = (t: string, o: Partial<League> = {}): League => ({ ...l, now: t, today: t.slice(0, 10), ...o })
beforeEach(() => { localStorage.clear(); history.replaceState(null, '', '#/'); vi.stubGlobal('scrollTo', () => {}) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('시간', () => {
  for (const [t, st] of [['2026-06-28T23:59', true], ['2026-06-29T00:00', false], ['2026-07-03T23:59', false], ['2026-07-04T00:00', true], ['2026-07-05T13:59', true], ['2026-07-05T14:00', true]] as const)
    it(`${t} 내 투표 잠김=${st}`, () => { S('view-as', '"팀원"'); show(`lineup/${next.seq}`, now(t)); tab('투표'); expect(btn('참석').disabled).toBe(st) })
  it('일찍 손으로 연 투표도 금요일 밤에 닫힌다', () => {
    show(`lineup/${next.seq}`, now('2026-06-27T10:00')); tab('투표'); click('투표 열기'); cleanup()
    S('view-as', '"팀원"'); show(`lineup/${next.seq}`, now('2026-07-04T09:00')); tab('투표'); expect(btn('참석').disabled).toBe(true)
  })
  it('수요일에 잘못 닫았다 바로 다시 연 투표도 금요일 밤에 닫힌다', () => {
    show(`lineup/${next.seq}`, now('2026-07-01T10:00')); tab('투표'); click('투표 마감'); click('다시 열기'); cleanup()
    S('view-as', '"팀원"'); show(`lineup/${next.seq}`, now('2026-07-04T09:00')); tab('투표'); expect(btn('참석').disabled).toBe(true)
  })
  it('경기가 시작한 뒤 다시 열기는 눌리지 않거나 없다', () => {
    show(`lineup/${next.seq}`, now('2026-07-05T15:00')); tab('투표')
    const r = screen.queryByRole('button', { name: '다시 열기' }) as HTMLButtonElement | null
    expect(r === null || r.disabled).toBe(true)
  })
  it('마감을 넘긴 채 켜 둔 화면에서 누른 표는 안 들어간다 (기기 시계)', () => {
    const real = { ...l, now: undefined }
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 6, 3, 23, 58))
    try { S('view-as', '"팀원"'); show(`lineup/${next.seq}`, real); tab('투표'); vi.setSystemTime(new Date(2026, 6, 4, 9, 0)); click('참석'); expect(localStorage.getItem(`attend-${next.seq}`) ?? '').not.toContain('변학균') } finally { vi.useRealTimers() }
  })
})
describe('단추가 말한 곳으로 간다', () => {
  it('팀원: 확정 뒤에도 참석 투표는 투표로', () => { S(`final-${next.seq}`, lineup()); S('view-as', '"팀원"'); show(); click('참석 투표'); expect(at()).toBe('투표') })
  it('감독: 짜던 것이 있어도 참석 투표는 투표로', () => { S(`lineup-${next.seq}`, lineup()); show(); click('참석 투표'); expect(at()).toBe('투표') })
})
describe('확정 뒤', () => {
  it('선발이 불참으로 바뀌면 감독 타순에서 알린다', () => { allO(); S(`lineup-${next.seq}`, lineup()); S(`final-${next.seq}`, lineup()); show(`lineup/${next.seq}`); tab('투표'); click(`${b[0].name} 참석`); tab('타순'); expect(screen.getByRole('status').textContent).toContain(`${b[0].name} 불참`) })
  it('선발이 불참으로 바뀌면 감독 홈에서도 할 일이 보인다', () => { allO(); S(`attend-${next.seq}`, Object.fromEntries(b.map((x, i) => [x.key, i === 0 ? 'X' : 'O']))); S(`lineup-${next.seq}`, lineup()); S(`final-${next.seq}`, lineup()); show(); expect(document.querySelector('.hero')!.textContent).not.toContain('라인업 보기') })
  it('후보가 불참으로 바뀌면 다시 확정해 팀원에게 알릴 수 있다', () => {
    allO(); S(`lineup-${next.seq}`, lineup()); show(`lineup/${next.seq}`); tab('타순'); click('확정하기'); const nm = b[9].name
    tab('투표'); click(`${nm} 참석`); tab('출력'); expect(text()).not.toContain(nm)
    as('팀원'); tab('라인업'); const stale = text().includes(nm)
    as('감독'); tab('타순'); expect({ stale, locked: btn(/확정/).disabled }).not.toEqual({ stale: true, locked: true })
  })
  it('팀원은 고치는 중인 것을 어디서도 못 본다', () => {
    allO(); S(`final-${next.seq}`, lineup()); S(`lineup-${next.seq}`, lineup({ memo: '비밀메모', slots: nine().reverse() })); S('view-as', '"팀원"')
    for (const h of ['', `lineup/${next.seq}`, `game/${next.seq}`]) { show(h); expect(text()).not.toContain('비밀메모'); cleanup() }
    show(`lineup/${next.seq}`); tab('라인업'); expect(screen.getAllByRole('row')[1].textContent).toContain(b[0].name)
  })
  it('확정 전 팀원에게 안 보인다', () => { S(`lineup-${next.seq}`, lineup()); S('view-as', '"팀원"'); show(`lineup/${next.seq}`); tab('라인업'); expect(text()).toContain('아직 확정 전'); cleanup(); show(`game/${next.seq}`); expect(document.querySelector('.mini')).toBeNull() })
  it('출력은 확정하지 않은 고침을 내보낼 때 그렇다고 알린다', () => {
    allO(); S(`final-${next.seq}`, lineup()); S(`lineup-${next.seq}`, lineup({ slots: nine().reverse() })); show(`lineup/${next.seq}`); tab('출력')
    expect(text()).toMatch(/확정/)
  })
  it('다시 켜도 남는다', () => { allO(); S(`lineup-${next.seq}`, lineup()); show(`lineup/${next.seq}`); tab('타순'); click('확정하기'); cleanup(); show(`lineup/${next.seq}`); tab('타순'); expect(btn('확정됨').disabled).toBe(true) })
})
describe('손으로 지명을 뺀 뒤 확정', () => {
  it('화면으로 해 봐도 홈에 옛 투수가 남지 않는다', () => {
    const g = { ...last, status: 'before' as const, date: '2026-07-04' }, lg = { ...l, games: l.games.map(x => x.seq === last.seq ? g : x) }
    S(`attend-${last.seq}`, Object.fromEntries(b.map(x => [x.key, 'O']))); S(`lineup-${last.seq}`, lineup({ slots: nine(['지명', ...P.slice(1)]), pitcher: b[10].key }))
    show(`lineup/${last.seq}`, lg); tab('타순'); fireEvent.change(screen.getByLabelText('1번 수비'), { target: { value: '' } }); expect(screen.getByRole('status').textContent).toBe('투수 없음'); click('확정하기'); cleanup()
    show(); expect(document.querySelector('.h-sp')!.textContent).not.toContain(b[10].name)
  })
})
describe('끝난 경기', () => {
  it('끝난 경기 화면에 확정한 라인업이 붙어 있다', () => { S(`final-${last.seq}`, lineup({ memo: '' , slots: [{ key: 'rs|옛선수|99', pos: '포수' }, ...nine().slice(1)] })); show(`game/${last.seq}`); expect(text()).toContain('옛선수') })
  it('끝난 경기의 라인업은 감독도 덮어쓰지 못한다', () => { S(`lineup-${last.seq}`, lineup()); show(`lineup/${last.seq}`); if (screen.queryByRole('tab', { name: '타순' })) { tab('타순'); expect((screen.queryByRole('button', { name: /확정/ }) as HTMLButtonElement | null)?.disabled ?? true).toBe(true) } })
})
describe('타순', () => {
  it('9명보다 적거나 겹친 자리는 알린다', () => { allO(); S(`lineup-${next.seq}`, lineup({ slots: nine(['포수', '포수', ...P.slice(2)]) })); show(`lineup/${next.seq}`); tab('타순'); expect(screen.getByRole('status').textContent).toBe('포수 겹침, 투수 없음'); click('빼기'); expect(screen.getByRole('status').textContent).toContain('1자리 비어 있음') })
  it('빈 자리를 채울 때 주 포지션이 맞는 자리로 간다', () => {
    const c = b.find(x => x.pos === '포수')!; const s = nine().filter(x => x.key !== c.key).slice(0, 7)
    allO(); S(`lineup-${next.seq}`, lineup({ slots: [{ key: '', pos: '유격' }, { key: '', pos: '포수' }, ...s.map((x, i) => ({ ...x, pos: ['투수', '1루', '2루', '3루', '좌익', '중견', '우익'][i] }))] }))
    show(`lineup/${next.seq}`); tab('타순'); fireEvent.click([...document.querySelectorAll('.pool button')].find(x => x.textContent!.startsWith(c.name))!)
    expect(document.querySelectorAll('.lu li')[1].textContent).toContain(c.name)
  })
  it('경기를 바꾸면 그 경기 것이 보인다', () => { allO(); S(`lineup-${next.seq}`, lineup()); show(`lineup/${next.seq}`); tab('타순'); fireEvent.change(screen.getByLabelText('경기'), { target: { value: String(later.seq) } }); tab('타순'); expect(document.querySelectorAll('.lu .none')).toHaveLength(9) })
  it('지난 라인업이 없으면 단추가 없다', () => { show('lineup', sampleLeague(202, 0)); tab('타순'); expect(screen.queryByRole('button', { name: '지난 라인업 가져오기' })).toBeNull() })
  it('지난 확정 라인업(지명, 명단 밖 선수)을 가져온다', () => { S(`final-${last.seq}`, lineup({ slots: [{ key: 'rs|옛선수|99', pos: '포수' }, ...nine(['', '지명', '1루', '2루', '3루', '유격', '좌익', '중견', '우익']).slice(1)], pitcher: b[9].key })); allO(); show(`lineup/${next.seq}`); tab('타순'); click('지난 라인업 가져오기'); expect(document.querySelectorAll('.lu .hole')).toHaveLength(1); expect((screen.getByLabelText('투수') as HTMLSelectElement).value).toBe(b[9].key); expect(screen.getByRole('status').textContent).toBe('타순 1자리 비어 있음') })
})
const lab = () => document.querySelector('.h-sp svg[role=img]')!.getAttribute('aria-label')!
describe('홈 최근 선발', () => {
  it('지명을 뺀 뒤 남은 옛 투수는 안 나온다', () => { S(`final-${last.seq}`, lineup({ slots: nine(['포수', '1루', '2루', '3루', '유격', '좌익', '중견', '우익', '']), pitcher: b[10].key })); show(); expect(document.querySelector('.h-sp')!.textContent).not.toContain(b[10].name) })
  it('자리를 일부만 적은 기록에서도 선발 아홉이 다 보인다', () => { const s = sideOf(last, MY_TEAM)!; const g = { ...last, bat: { ...last.bat, [s]: last.bat[s].map((x, i) => ({ ...x, pos: i < 2 ? x.pos : '' })) } }; show('', { ...l, games: l.games.map(x => x.seq === last.seq ? g : x) }); for (const x of g.bat[s]) expect(document.querySelector('.h-sp')!.textContent).toContain(x.name) })
  it('깨진 확정은 기록표로', () => { S(`final-${last.seq}`, '{"slots":"x"}'); show(); expect(lab()).toContain(last.bat[sideOf(last, MY_TEAM)!][0].name) })
})
describe('옛 주소와 옛 저장', () => {
  it('옛 주소는 홈', () => { for (const h of ['me', 'me/루틴', 'me/일지', 'warm', 'drill', 'journal', 'routine', '%E0%A4%A']) { show(h); expect(text()).toContain('다음 경기'); cleanup() } location.hash = '#me'; render(<App />); expect(text()).toContain('다음 경기') })
  it('옛 주소에서도 메뉴의 홈이 켜진다', () => { show('me/루틴'); expect(btn('홈').getAttribute('aria-current')).toBe('page') })
  it('옛 저장', () => { S('journal', [{ id: 1 }]); S('journal-draft', { a: 1 }); S('routine-2026-07-02', ['a']); S('view-as', '"총무"'); S(`attend-${next.seq}`, b.map(x => x.key)); show(); expect(text()).not.toMatch(/루틴|일지|연습/); cleanup(); show('lineup') })
  for (const v of ['null', '{}', '[null]', '[{"id":1}]', '깨짐', '3']) it(`공지 저장 ${v}`, () => { S('notice', v); vi.spyOn(console, 'error').mockImplementation(() => {}); expect(() => show()).not.toThrow() })
  it('공지 쓰던 것 저장이 깨짐', () => { S('notice-draft', '3'); vi.spyOn(console, 'error').mockImplementation(() => {}); expect(() => show()).not.toThrow() })
  it('막힌 저장', () => { vi.stubGlobal('localStorage', { getItem() { throw new Error() }, setItem() { throw new Error() }, clear() {} }); show(`lineup/${later.seq}`); tab('투표'); click('투표 열기'); click('참석'); tab('타순'); fireEvent.click(document.querySelector('.pool button')!); click('확정하기'); as('팀원'); tab('라인업'); expect(screen.getAllByRole('row')[1].textContent).toContain('변학균') })
})
