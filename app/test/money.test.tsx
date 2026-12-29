import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from '../src/ui/App'
import { byItem, emptyMoney, fillYear, months, num, setCell, tap, toMoney, totals } from '../src/core/dues'
import { sampleLeague } from '../src/core/sample'

const l = sampleLeague(), none = { ...l, money: undefined }
const saved = () => JSON.parse(localStorage.getItem('money-2026')!)
const as = (v: string) => localStorage.setItem('view-as', JSON.stringify(v))
const btn = (n: string | RegExp) => screen.getByRole('button', { name: n }) as HTMLButtonElement
const tab = (n: string) => fireEvent.click(screen.getByRole('tab', { name: n }))
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
beforeEach(() => { localStorage.clear(); vi.stubGlobal('scrollTo', () => {}) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('칸은 월 회비로 차고 다시 누르면 비며, 완납은 빈 달만 채운다', () => {
  let m = { ...emptyMoney(), fee: 30000 }
  m = tap(m, 'a', 2); expect(months(m, 'a')[2]).toBe(30000); m = tap(m, 'a', 2); expect(months(m, 'a')[2]).toBe(0)
  m = fillYear(setCell(m, 'a', 0, 20000), 'a'); expect(months(m, 'a').reduce((x, y) => x + y)).toBe(20000 + 30000 * 11)
})
it('남은 돈은 이월금과 들어온 돈에서 쓴 돈을 뺀 것', () => {
  const m = { ...setCell({ ...emptyMoney(), carry: 100 }, 'a', 0, 50), incomes: [{ id: 1, name: 'x', amount: 30, date: '' }], spends: [{ id: 2, item: '리그비', amount: 200, date: '' }] }
  expect(totals(m)).toEqual({ carry: 100, dues: 50, other: 30, spent: 200, left: -20 })
})
it('항목을 지워도 쓴 돈은 항목별 표에 남는다', () => { expect(byItem({ ...emptyMoney(), items: [], spends: [{ id: 1, item: '옛 항목', amount: 5, date: '' }] })).toEqual([{ item: '옛 항목', amounts: [5], total: 5 }]) })
it('깨진 저장과 글자를 견딘다', () => {
  for (const v of [null, 3, [], { paid: { a: 'x', b: [1, 'y', -3] }, spends: [null, { item: 3 }], items: 'z', fee: 'a' }]) expect(toMoney(v).fee).toBe(0)
  expect(num('12,000원')).toBe(12000); expect(num('')).toBe(0); expect(num('1.2.3')).toBe(0)
  as('총무'); for (const v of ['3', '깨짐', '{"paid":3}']) { localStorage.setItem('money-2026', v); render(<App league={none} start="money" />); cleanup() }
})
it('감독과 팀원은 보기만 한다', () => {
  for (const r of ['감독', '팀원']) {
    as(r); render(<App league={l} start="money" />)
    expect(document.querySelectorAll('.dues td button, .dues th button')).toHaveLength(0); expect(screen.queryByRole('tab', { name: '설정' })).toBeNull()
    tab('장부'); expect(document.querySelectorAll('.book input, .book button')).toHaveLength(0); tab('회비'); cleanup()
  }
})
it('총무: 칸 누르기, 다른 금액 지우고 되돌리기, 1년 완납', () => {
  as('총무'); render(<App league={l} start="money" />); const k = Object.keys(l.money!.paid)[4], who = k.split('|')[1]
  fireEvent.click(btn(`${who} 8월 안 냄`)); expect(saved().paid[k][7]).toBe(30000)
  fireEvent.click(btn(`${who} 3월 2만 원`)); expect(saved().paid[k][2]).toBe(0); fireEvent.click(btn('되돌리기')); expect(saved().paid[k][2]).toBe(20000)
  fireEvent.click(btn(`${who} 1년 완납`)); expect(saved().paid[k].every((v: number) => v > 0)).toBe(true); expect(saved().paid[k][2]).toBe(20000)
  fireEvent.click(btn('되돌리기')); expect(saved().paid[k][11]).toBe(0)
})
it('총무: 이름을 눌러 덜 낸 달, 면제, 직책을 고친다', () => {
  as('총무'); render(<App league={l} start="money" />); const k = Object.keys(l.money!.paid)[4], who = k.split('|')[1]
  fireEvent.click(btn(who)); type('1월 금액', '1.5'); expect(saved().paid[k][0]).toBe(15000)
  fireEvent.click(btn('면제')); expect(saved().exempt).toContain(k); type('직책', '코치'); expect(saved().titles[k]).toBe('코치')
  fireEvent.keyDown(window, { key: 'Escape' }); expect(screen.queryByRole('dialog')).toBeNull()
})
it('총무: 금액과 항목 하나로 지출이 적히고 지웠다 되돌린다', () => {
  as('총무'); render(<App league={none} start="money" />); tab('장부')
  expect(btn('식사비').disabled).toBe(true); type('지출 금액', '45000'); expect((screen.getByLabelText('지출 금액') as HTMLInputElement).value).toBe('45,000')
  fireEvent.click(btn('식사비')); expect(saved().spends).toMatchObject([{ item: '식사비', amount: 45000, date: '2026-07-02' }]); expect((screen.getByLabelText('지출 금액') as HTMLInputElement).value).toBe('')
  fireEvent.click(btn('식사비 45,000원 지우기')); expect(saved().spends).toHaveLength(0); fireEvent.click(btn('되돌리기')); expect(saved().spends).toHaveLength(1)
  type('수입 이름', '찬조금'); type('수입 금액', '10000'); fireEvent.click(btn('적기')); expect(document.querySelector('.left strong')!.textContent).toBe('-35,000원'); tab('회비')
})
it('총무: 설정한 계좌와 회비가 바로 쓰인다', () => {
  as('총무'); render(<App league={none} start="money" />); tab('설정'); type('월 회비', '20000'); type('계좌번호', '11-22'); type('새 항목', '심판비'); fireEvent.click(btn('넣기'))
  tab('회비'); expect(screen.getByText('11-22')).toBeTruthy(); fireEvent.click(document.querySelector('.dues td button')!); expect(Object.values(saved().paid as Record<string, number[]>)[0][0]).toBe(20000)
  tab('장부'); expect(btn('심판비')).toBeTruthy(); tab('회비')
})
