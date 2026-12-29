import { byItem, fullYear, months, totals, type Money } from './dues'
import { col, xlsx, type Cell, type Sheet } from './xlsx'

export interface Member { key: string; name: string; title: string }
/** 총회 자료. 회비 표, 항목별 지출, 요약 세 장. 요약은 앞의 두 장을 수식으로 셈한다. */
export function yearReport(team: string, year: number, m: Money, members: Member[]) {
  const c = (v: string | number, s: Cell['s'], f?: string): Cell => ({ v, s, ...(f ? { f } : {}) })
  const top = (t: string, unit: string) => [{ h: 33, cells: [c(`${team} ${year}년 ${t}`, 'title')] }, { h: 21, cells: [c(unit, 'plain')] }]
  const first = 4, end = first + Math.max(members.length, 1) - 1
  const dues: Sheet = {
    name: '회비', wide: true, widths: [12, 9, ...Array<number>(12).fill(7), 12],
    rows: [...top('회비', '단위 만 원'), { h: 24, cells: ['이름', '직책', ...Array.from({ length: 12 }, (_, i) => `${i + 1}월`), '비고'].map(v => c(v, 'head')) },
      ...members.map(p => {
        const ex = m.exempt.includes(p.key), s = ex ? 'mark' : 'cell'
        return { h: 22, cells: [c(p.name, ex ? 'mark' : 'name'), c(p.title, s), ...months(m, p.key).map(v => c(v ? v / 10000 : '', s)), c(ex ? '면제' : fullYear(m, p.key) ? '1년 완납' : '', s)] }
      })],
  }
  const items = byItem(m).filter(x => x.total), most = Math.max(1, ...items.map(x => x.amounts.length))
  const spent: Sheet = {
    name: '지출', wide: most > 5, widths: [Math.min(44, Math.max(18, ...items.map(x => [...x.item].length * 2 + 3))), ...Array<number>(most).fill(13)],
    rows: [...top('지출', '단위 원'), { h: 24, cells: [c('항목', 'head'), ...Array.from({ length: most }, (_, i) => c(i ? '' : '금액', 'head'))] },
      ...items.map(x => ({ h: 22, cells: [c(x.item, 'left'), ...Array.from({ length: most }, (_, i) => c(x.amounts[i] ?? '', 'num'))] }))],
    merges: most > 1 ? [`B3:${col(most)}3`] : [],
  }
  const t = totals(m), last = 3 + Math.max(items.length, 1)
  const rows: [string, number, string?][] = [['이월금', t.carry], ['입금된 회비', t.dues, `SUM(회비!C${first}:N${end})*10000`], ['기타 수입', t.other], ['사용금액', t.spent, `SUM(지출!B4:${col(most)}${last})`], ['남은 돈', t.left, 'B4+B5+B6-B7']]
  const sum: Sheet = { name: '요약', widths: [20, 20], rows: [...top('요약', '단위 원'), { h: 24, cells: [c('구분', 'head'), c('금액', 'head')] }, ...rows.map(([n, v, f], i) => ({ h: 26, cells: [c(n, i === 4 ? 'strong' : 'left'), c(v, i === 4 ? 'total' : 'num', f)] }))] }
  return xlsx(dues, spent, sum)
}
