import { useEffect, useRef, useState, type ReactNode } from 'react'
import { byItem, comma, fillYear, fullYear, man, months, num, setCell, tap, toMoney, totals, type Income, type Money, type Spend } from '../core/dues'
import { TITLES } from '../core/club'
import { yearReport } from '../core/report'
import { nowOf } from '../core/clock'
import { MY_TEAM } from '../core/sample'
import { Card, md, Panel, Tabs, useLeague, useTeam } from './bits'
import { saveFile, warmSave } from './save'
import { useStored, useTab } from './store'
import { useCan, useFlash, useMe, usePast, useRoster, type Flash, type Mate } from './team'

type Set = (f: (m: Money) => Money) => void
type P = { m: Money; set: Set; edit: boolean; flash: (say: string, back: (m: Money) => Money) => void; setup: () => void }
/** 회비를 낼 사람. 직책 있는 사람 먼저, 나간 사람도 낸 돈이 있으면 남는다. */
function usePayers(m: Money): (Mate & { title: string })[] {
  const { every, by } = useRoster(), gave = (k: string) => m.paid[k]?.some(Boolean)
  const rows: Mate[] = [...every.filter(r => r.member!.state !== '탈퇴' || gave(r.key)), ...Object.keys(m.paid).filter(k => gave(k) && !every.some(r => r.key === k)).map(k => by(k) ?? { key: k, name: k, no: '', pos: '', avg: null, rec: k })]
  const at = (r: Mate) => (r.member?.titles.length ? TITLES.indexOf(r.member.titles[0]) : !r.member || r.member.state === '탈퇴' ? 9 : 5)
  return rows.map(r => ({ ...r, title: r.member?.titles.join(', ') || (!r.member || r.member.state === '탈퇴' ? '탈퇴' : r.member.state === '휴식' ? '휴식' : '') })).sort((a, b) => at(a) - at(b))
}
const won = (n: number) => `${comma(n)}원`

/** 회비 계좌. 누르면 번호를 복사한다. */
function Account({ m }: { m: Money }) {
  const [said, setSaid] = useState('')
  const copy = () => (navigator.clipboard?.writeText(`${m.bank} ${m.account}`.trim()) ?? Promise.reject()).then(() => setSaid('복사됨'), () => setSaid('복사 안 됨'))
  return (
    <Card cls="acct"><button disabled={!m.account} onClick={copy}><span><small>회비 계좌{[m.bank, m.holder].filter(Boolean).map(x => ', ' + x)}</small><b>{m.account || '없음'}</b></span>{m.account && <em role="status">{said || '복사'}</em>}</button></Card>
  )
}

/** 한 사람의 달마다 낸 돈과 면제. 표에서 이름을 누르면 뜬다. */
function Person({ p, m, set, close }: { p: Mate; m: Money; set: Set; close: () => void }) {
  const row = months(m, p.key), ex = m.exempt.includes(p.key)
  return (
    <Panel title={p.name} close={close}>
      <div className="twelve">{row.map((v, i) => <label key={i}><span>{i + 1}월</span><Num value={v / 10000} unit="만" label={`${i + 1}월 금액`} onChange={n => set(x => setCell(x, p.key, i, n * 10000))} /></label>)}</div>
      <div className="btns"><button className={ex ? 'on' : ''} aria-pressed={ex} onClick={() => set(x => ({ ...x, exempt: ex ? x.exempt.filter(k => k !== p.key) : [...x.exempt, p.key] }))}>회비 면제</button></div>
    </Panel>
  )
}

/** 숫자 칸. 쓰는 동안은 쓴 글 그대로 두고 값만 넘긴다. */
function Num({ value, onChange, label, unit, big, minus }: { value: number; onChange: (n: number) => void; label: string; unit: string; big?: boolean; minus?: boolean }) {
  const show = (n: number) => (n ? (unit === '만' ? man(n * 10000) : comma(n)) : '')
  const [text, setText] = useState(show(value))
  const val = (t: string) => (minus && /^\s*-/.test(t) ? -num(t) : num(t))
  useEffect(() => { setText(t => (val(t) === value ? t : show(value))) // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return <span className={'num' + (big ? ' big' : '')}><input aria-label={label} inputMode={unit === '만' ? 'decimal' : 'numeric'} value={text} placeholder="0" onChange={e => { const n = val(e.target.value); setText(unit === '만' ? e.target.value.replace(/[^\d.]/g, '') : n ? comma(n) : minus && /^\s*-/.test(e.target.value) ? '-' : ''); onChange(n) }} /><i>{unit}</i></span>
}

function Dues({ m, set, edit, flash, setup }: P) {
  const l = useLeague(), all = usePayers(m), me = useMe(), [who, setWho] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null), now = nowOf(l), month = now.slice(0, 4) === String(l.season) ? +now.slice(5, 7) : 12
  // 이번 달이 보이게 밀어 둔다
  useEffect(() => { const el = box.current; if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, (month - 5) * 40) }, [month])
  // 이번에 바꾼 달만 되돌린다. 그 사이에 낸 다른 달은 건드리지 않는다.
  const keep = (key: string, at: number[]) => { const row = months(m, key); return (x: Money) => at.reduce((y, i) => setCell(y, key, i, row[i]), x) }
  // 정한 회비와 다르게 적어 둔 칸을 지울 때는 되돌릴 길을 준다
  const press = (p: Mate, i: number, v: number) => { set(x => tap(x, p.key, i)); if (v && v !== m.fee) flash(`${p.name} ${i + 1}월 ${man(v)}만 원 지움`, keep(p.key, [i])) }
  const year = (p: Mate) => { set(x => fillYear(x, p.key)); flash(`${p.name} 1년 완납`, keep(p.key, months(m, p.key).flatMap((v, i) => (v ? [] : [i])))) }
  const paid = all.filter(p => months(m, p.key)[month - 1]).length, open = all.find(p => p.key === who)
  return (
    <>
      <Account m={m} />
      <Card title={`${l.season}년 회비`} flush cls="dues" right={edit && !m.fee ? <button className="more link" onClick={setup}>월 회비 정하기</button> : <span className="cnt">{month}월 {paid}명 납부, 단위 만 원</span>}>
        <div className="scroll" ref={box}><table>
          <thead><tr><th>이름</th>{Array.from({ length: 12 }, (_, i) => <th key={i} className={i + 1 === month ? 'now' : ''}>{i + 1}월</th>)}<th className="yr">1년</th></tr></thead>
          <tbody>{all.map(p => { const ex = m.exempt.includes(p.key), full = fullYear(m, p.key); return (
            <tr key={p.key} className={ex ? 'ex' : p.key === me?.id ? 'me' : ''}>
              <th scope="row">{edit ? <button onClick={() => setWho(p.key)}><b>{p.name}</b><small>{p.title}</small></button> : <span><b>{p.name}</b><small>{p.title}</small></span>}</th>
              {months(m, p.key).map((v, i) => <td key={i}>{edit && !ex ? <button className={v ? 'on' : ''} disabled={!v && !m.fee} aria-pressed={!!v} aria-label={`${p.name} ${i + 1}월 ${v ? man(v) + '만 원' : '안 냄'}`} onClick={() => press(p, i, v)}>{v ? man(v) : ''}</button> : <span className={v ? 'on' : ''}>{v ? man(v) : ''}</span>}</td>)}
              <td className="yr">{ex ? '면제' : full ? '완납' : edit && <button className="all" disabled={!m.fee} aria-label={`${p.name} 1년 완납`} onClick={() => year(p)}>1년</button>}</td>
            </tr>) })}</tbody>
        </table></div>
      </Card>
      {edit && open && <Person p={open} m={m} set={set} close={() => setWho(null)} />}
    </>
  )
}

function Summary({ m, right }: { m: Money; right: ReactNode }) {
  const t = totals(m)
  return <Card title="남은 돈" cls="left" right={right}><strong>{won(t.left)}</strong><dl>{([['이월금', t.carry], ['입금된 회비', t.dues], ['기타 수입', t.other], ['사용금액', t.spent]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{won(v)}</dd></div>)}</dl></Card>
}

function Book({ m, set, edit, flash }: P) {
  const l = useLeague(), T = useTeam(), all = usePayers(m), today = nowOf(l).slice(0, 10)
  const [amount, setAmount] = useState(0), [date, setDate] = useState(today), [name, setName] = useState(''), [got, setGot] = useState(0)
  const [saved, setSaved] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { if (edit) warmSave() }, [edit])
  const id = () => Date.now() + Math.random()
  const spend = (item: string) => { const s: Spend = { id: id(), item, amount, date: date || today }; set(x => ({ ...x, spends: [...x.spends, s] })); setAmount(0); setDate(today); flash(`${item} ${won(amount)} 적음`, x => ({ ...x, spends: x.spends.filter(y => y.id !== s.id) })) }
  const income = () => { const s: Income = { id: id(), name: name.trim() || '기타', amount: got, date: today }; set(x => ({ ...x, incomes: [...x.incomes, s] })); setGot(0); setName(''); flash(`${s.name} ${won(s.amount)} 적음`, x => ({ ...x, incomes: x.incomes.filter(y => y.id !== s.id) })) }
  const dropSpend = (s: Spend) => { set(x => ({ ...x, spends: x.spends.filter(y => y.id !== s.id) })); flash(`${s.item} ${won(s.amount)} 지움`, x => ({ ...x, spends: [...x.spends, s] })) }
  const dropIncome = (s: Income) => { set(x => ({ ...x, incomes: x.incomes.filter(y => y.id !== s.id) })); flash(`${s.name} ${won(s.amount)} 지움`, x => ({ ...x, incomes: [...x.incomes, s] })) }
  const file = () => { if (busy) return; setBusy(true); setSaved(''); const team = T(MY_TEAM).name; saveFile(`${team} ${l.season} 총회 자료.xlsx`, yearReport(team, l.season, m, all)).then(setSaved, () => setSaved('저장 안 됨')).finally(() => setBusy(false)) }
  const newest = <X extends { date: string; id: number }>(a: X[]) => [...a].sort((x, y) => (x.date === y.date ? y.id - x.id : x.date < y.date ? 1 : -1))
  const line = (key: number, d: string, n: string, a: number, drop: () => void) => <li key={key}><small>{d ? md(d) : ''}</small><b>{n}</b><em>{won(a)}</em>{edit && <button aria-label={`${n} ${won(a)} 지우기`} onClick={drop}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" /></svg></button>}</li>
  return (
    <div className="book">
      <div>
        <Summary m={m} right={edit && <button className="more link" disabled={busy} onClick={file}>{busy ? '저장 중' : saved || '총회 자료 엑셀'}</button>} />
        {edit && <Card title="지출 적기" cls="add">
          <div className="two"><Num big value={amount} unit="원" label="지출 금액" onChange={setAmount} /><input type="date" aria-label="날짜" value={date} onChange={e => setDate(e.target.value)} /></div>
          <div className="pool">{m.items.map(i => <button key={i} disabled={!amount} onClick={() => spend(i)}><b>{i}</b></button>)}</div>
        </Card>}
        <Card title="기타 수입">
          {edit && <div className="three"><input aria-label="수입 이름" placeholder="이름" value={name} onChange={e => setName(e.target.value)} /><Num value={got} unit="원" label="수입 금액" onChange={setGot} /><button className="tog" disabled={!got} onClick={income}>적기</button></div>}
          {m.incomes.length ? <ul className="lines">{newest(m.incomes).map(s => line(s.id, s.date, s.name, s.amount, () => dropIncome(s)))}</ul> : <p className="empty">없음</p>}
        </Card>
      </div>
      <div>
        <Card title="항목별 지출"><ul className="items">{byItem(m).map(x => <li key={x.item}><span><b>{x.item}</b><small>{x.amounts.map(comma).join(', ')}</small></span><em>{x.total ? won(x.total) : '-'}</em></li>)}</ul></Card>
        <Card title="지출 내역" right={<span className="cnt">{m.spends.length}건</span>}>{m.spends.length ? <ul className="lines">{newest(m.spends).map(s => line(s.id, s.date, s.item, s.amount, () => dropSpend(s)))}</ul> : <p className="empty">없음</p>}</Card>
      </div>
    </div>
  )
}

function Setup({ m, set }: P) {
  const [item, setItem] = useState(''), t = item.trim()
  const text = (k: 'bank' | 'account' | 'holder', label: string) => <label><span>{label}</span><span className="txt"><input value={m[k]} aria-label={label} inputMode={k === 'account' ? 'numeric' : undefined} onChange={e => set(x => ({ ...x, [k]: e.target.value }))} /></span></label>
  return (
    <div className="grid">
      <Card title="회비와 계좌"><div className="fields">
        <label><span>월 회비</span><Num value={m.fee} unit="원" label="월 회비" onChange={n => set(x => ({ ...x, fee: n }))} /></label>
        <label><span>이월금</span><Num value={m.carry} unit="원" label="이월금" minus onChange={n => set(x => ({ ...x, carry: n }))} /></label>
        {text('bank', '은행')}{text('account', '계좌번호')}{text('holder', '예금주')}
      </div></Card>
      <Card title="지출 항목"><ul className="lines">{m.items.map(i => <li key={i}><b>{i}</b><button aria-label={`${i} 빼기`} onClick={() => set(x => ({ ...x, items: x.items.filter(y => y !== i) }))}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" /></svg></button></li>)}</ul>
        <div className="two item"><input aria-label="새 항목" placeholder="새 항목" value={item} onChange={e => setItem(e.target.value)} /><button className="tog" disabled={!t || m.items.includes(t)} onClick={() => { set(x => ({ ...x, items: [...x.items, t] })); setItem('') }}>넣기</button></div></Card>
    </div>
  )
}

/** 총무. 모두가 보고 총무만 고친다. */
export function Ledger() {
  const l = useLeague(), edit = useCan()('돈'), past = usePast(), steps = edit ? (['회비', '장부', '설정'] as const) : (['회비', '장부'] as const), flash: Flash = useFlash()
  const [raw, setRaw] = useStored<unknown>(`money-${l.season}`, l.money ?? null), m = toMoney(raw)
  const [at, setAt] = useTab<'회비' | '장부' | '설정'>('money', '회비'), step = steps.includes(at as never) ? at : '회비'
  const set: Set = f => setRaw((v: unknown) => f(toMoney(v)))
  const p: P = { m, edit: edit && !past, set, flash: (say, back) => flash(say, () => set(back)), setup: () => setAt('설정') }
  return <div><div className="bar"><Tabs items={steps as readonly ('회비' | '장부' | '설정')[]} value={step} onChange={setAt} /></div>{step === '회비' ? <Dues {...p} /> : step === '장부' ? <Book {...p} /> : <Setup {...p} />}</div>
}
