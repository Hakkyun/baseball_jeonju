import { useState } from 'react'
import { cmpGame, f2, f3, ip, otherSide, resultOf, sideOf } from '../core/stats'
import { batLine, batTotal, fromGame, OLD, pitLine, pitTotal, played, tone, type BatRec, type Mark, type Note, type PitRec, type Tone } from '../core/journal'
import { ME, MY_TEAM } from '../core/sample'
import { Badge, Card, Pick, Res, Tabs, dayOf, daysTo, md, useLeague, useTeam } from './bits'
import { MY_KEY, Player } from './screens'
import { Drills, Routine } from './practice'
import { useStored } from './store'

const SIGN: Record<Mark, string> = { O: '○', T: '△', X: '×' }
const SAY: Record<Mark, string> = { O: '됨', T: '하는 중', X: '안 됨' }
export const ME_TABS = ['기록', '일정', '일지', '루틴', '연습'] as const

export function Me({ tab, go }: { tab?: string; go: (h: string) => void }) {
  const t = ME_TABS.find(x => x === tab) ?? '기록'
  return <div><div className="bar"><Tabs items={ME_TABS} value={t} onChange={v => go('me/' + v)} /></div>
    {t === '기록' ? <Player id={MY_KEY} go={go} bare /> : t === '일정' ? <Schedule go={go} /> : t === '일지' ? <Journal /> : t === '루틴' ? <Routine /> : <Drills />}</div>
}

/** 끝난 경기는 점수 아래에 출전과 불참을 적는다. */
function Schedule({ go }: { go: (h: string) => void }) {
  const l = useLeague(), T = useTeam()
  const mine = l.games.filter(g => sideOf(g, MY_TEAM)).sort(cmpGame)
  const next = mine.find(g => g.status !== 'done' && g.date >= l.today)
  const months = [...new Set(mine.map(g => g.date.slice(0, 7)))]
  const n = mine.filter(g => played(g, MY_TEAM, ME)).length, d = mine.filter(g => g.status === 'done').length
  return (
    <div>
      <p className="legend"><span className="in">출전 {n}</span><span className="out">불참 {d - n}</span><span>남음 {mine.length - d}</span></p>
      <div className="months">{months.map(m => <Card key={m} title={`${+m.slice(5)}월`}><ul className="sch">{mine.filter(g => g.date.startsWith(m)).map(g => {
        const s = sideOf(g, MY_TEAM)!, o = g[otherSide(s)], done = g.status === 'done'
        return <li key={g.seq} className={!done ? '' : played(g, MY_TEAM, ME) ? 'in' : 'out'}><button onClick={() => go(`game/${g.seq}`)}>
          <span className="sd"><b>{md(g.date)}</b><small>{dayOf(g.date)} {g.time}</small></span><Badge team={T(o)} size={32} />
          <span className="so"><b>{T(o).name}</b><small>{g.venue} {s === 'home' ? '홈' : '원정'}</small></span>
          <span className="sr">{done ? <><b>{g.score[s]}:{g.score[otherSide(s)]}<Res r={resultOf(g, MY_TEAM)!} /></b><small>{played(g, MY_TEAM, ME) ? '출전' : '불참'}</small></>  : g === next ? <b className="dday">{daysTo(l.today, g.date) ? `D-${daysTo(l.today, g.date)}` : '오늘'}</b> : <span className="soon">예정</span>}</span>
        </button></li>
      })}</ul></Card>)}</div>
    </div>
  )
}

const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const tidy = (n: Note): Note => ({ ...n, opponent: n.opponent.trim(), good: n.good.map(x => x.trim()).filter(Boolean), next: n.next.map(x => x.trim()).filter(Boolean) })
type Cell = readonly [label: string, value: string | number, tone?: Tone]
const Cells = ({ items }: { items: Cell[] }) => <dl className="sum cells">{items.map(([k, v, t]) => <div key={k}><dt>{k}</dt><dd className={t}>{v}</dd></div>)}</dl>
const walks = (x: { bb: number; hbp: number }) => `${x.bb + x.hbp}(${x.hbp})`
const pitCells = (p: PitRec): Cell[] => [['결과', p.dec ? { 승: '승리', 패: '패전', 세: '세이브' }[p.dec] : 'ND'], ['이닝', ip(p.outs)], ['투구수', p.np], ['상대타자', p.bf], ['피안타', p.h, tone.h(p.h)], ['볼넷', p.bb, tone.walk(p.bb)], ['사구', p.hbp, tone.walk(p.hbp)], ['삼진', p.so, tone.so(p.so)], ['실점', p.r], ['자책', p.er, tone.er(p.er)]]
const batCells = (b: BatRec): Cell[] => [['타석', b.pa], ['타수', b.ab], ['안타', b.h], ['타점', b.rbi], ['득점', b.r], ['도루', b.sb], ['볼넷', b.bb], ['사구', b.hbp], ['삼진', b.so], ['장타', b.d + b.t + b.hr]]

function Journal() {
  const l = useLeague(), T = useTeam()
  const [mine, setMine] = useStored<Note[]>('journal', [])
  const all = [...mine, ...OLD].sort((a, b) => b.date.localeCompare(a.date))
  const [open, setOpen] = useState<string | null>(all[0]?.id ?? null)
  const [draft, setDraft] = useStored<Note | null>('journal-draft', null)
  const [sure, setSure] = useState<string | null>(null)
  const [k, setK] = useState<'투수' | '타자'>('투수')
  const p = pitTotal(all), b = batTotal(all)
  const left = l.games.filter(g => g.status === 'done' && played(g, MY_TEAM, ME) && !all.some(n => n.seq === g.seq || (!n.seq && n.date === g.date))).sort(cmpGame).reverse()
  const blank = (): Note => ({ id: 'n' + Date.now(), date: localDay(), opponent: '', score: '', res: '', good: [], bad: '', review: [], next: [] })
  const start = (seq?: number) => {
    const g = left.find(x => x.seq === seq), base = g ? fromGame(g, MY_TEAM, ME, id => T(id).name) : blank()
    const last = all.find(n => n.next.length && n.date <= base.date) ?? all.find(n => n.next.length)
    setDraft({ ...base, review: (last?.next ?? []).map(topic => ({ topic, status: '', eval: '' })) })
  }
  if (draft) return <NoteForm d={draft} set={setDraft} games={mine.some(n => n.id === draft.id) ? null : left.map(g => [g.seq, `${md(g.date)} ${T(g[otherSide(sideOf(g, MY_TEAM)!)]).name}`])} pick={start}
    save={() => { setMine(m => [tidy(draft), ...m.filter(x => x.id !== draft.id)]); setOpen(draft.id); setDraft(null) }} close={() => setDraft(null)} />
  return (
    <div className="grid jrn">
      <div><Card flush><Tabs items={['투수', '타자'] as const} value={k} onChange={setK} />
        <Cells items={k === '투수'
          ? [['승-패-세', `${p.w}-${p.l}-${p.sv}`], ['이닝', ip(p.outs)], ['방어율', f2(p.era), tone.era(p.era)], ['삼진', p.so], ['4사구(사구)', walks(p)], ['경기', p.g], ['피안타', p.h], ['상대타자', p.bf], ['투구수', p.np], ['실점(자책)', `${p.r}(${p.er})`]]
          : [['타율', f3(b.avg)], ['안타', b.h], ['타점', b.rbi], ['출루', f3(b.obp)], ['장타', f3(b.slg)], ['경기', b.g], ['타석', b.pa], ['4사구(사구)', walks(b)], ['삼진', b.so], ['도루', b.sb]]} /></Card>
        <div className="btns"><button className="pri" onClick={() => start(left[0]?.seq)}>일지 쓰기</button></div></div>
      <Card title="경기일지" right={<span className="cnt">{all.length}경기</span>}><ul className="jr">{all.map(n => (
        <li key={n.id}><button aria-expanded={open === n.id} onClick={() => setOpen(open === n.id ? null : n.id)}>
          <span className="jm"><b>{n.opponent || '상대'}</b><small>{md(n.date)} ({dayOf(n.date)}) {n.pit ? pitLine(n.pit) : n.bat ? batLine(n.bat) : n.line}</small></span><em>{n.score}{n.res && <Res r={n.res} />}</em></button>
          {open === n.id && <div className="jd">
            {n.pit && <Cells items={pitCells(n.pit)} />}
            {n.bat && <><h3>{n.pit ? '타격' : n.bat.pos}</h3><Cells items={batCells(n.bat)} /></>}
            {n.good.length > 0 && <><h3>잘된 점</h3><ul>{n.good.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
            {n.bad && <><h3>피드백</h3><p>{n.bad}</p></>}
            {n.batBad && <><h3>타격 피드백</h3><p>{n.batBad}</p></>}
            {n.review.length > 0 && <><h3>지난 피드백 확인</h3><ul className="rv">{n.review.map((r, i) => <li key={i}><span className={'mk ' + r.status} aria-label={r.status ? SAY[r.status] : undefined}>{r.status ? SIGN[r.status] : '-'}</span><div>{r.topic}{r.eval && <small>{r.eval}</small>}</div></li>)}</ul></>}
            {n.next.length > 0 && <><h3>다음 경기 목표</h3><ol className="ord">{n.next.map((x, i) => <li key={i}><i>{i + 1}</i><span>{x}</span></li>)}</ol></>}
            {n.id.startsWith('n') && <div className="btns"><button onClick={() => setDraft(n)}>고치기</button>{sure === n.id ? <button className="del" onClick={() => setMine(m => m.filter(x => x.id !== n.id))}>삭제 확인</button> : <button onClick={() => setSure(n.id)}>삭제</button>}</div>}
          </div>}</li>
      ))}</ul></Card>
    </div>
  )
}

const NUM: [keyof PitRec, string][] = [['np', '투구수'], ['bf', '상대타자'], ['h', '피안타'], ['bb', '볼넷'], ['hbp', '사구'], ['so', '삼진'], ['r', '실점'], ['er', '자책']]
const ZERO: PitRec = { role: '선발', dec: '', outs: 0, np: 0, bf: 0, h: 0, bb: 0, hbp: 0, so: 0, r: 0, er: 0 }
function NoteForm({ d, set, games, pick, save, close }: { d: Note; set: (n: Note) => void; games: (readonly [number, string])[] | null; pick: (seq?: number) => void; save: () => void; close: () => void }) {
  const lines = (s: string) => s.split('\n')
  const p = d.pit
  const setP = (x: Partial<PitRec>) => set({ ...d, pit: { ...(p ?? ZERO), ...x } })
  // 리그 기록은 볼넷과 사구를 합친 수라서, 사구를 적으면 그만큼 볼넷에서 뺀다
  const num = (k: keyof PitRec, v: string) => {
    const n = Math.max(0, parseInt(v) || 0)
    if (k === 'hbp' && d.seq && p) { const all = p.bb + p.hbp, h = Math.min(n, all); return setP({ hbp: h, bb: all - h }) }
    setP({ [k]: n })
  }
  return (
    <Card title="일지 쓰기" right={games && <Pick aria-label="경기" value={d.seq ?? ''} onChange={e => pick(e.target.value ? +e.target.value : undefined)}>{games.map(([s, n]) => <option key={s} value={s}>{n}</option>)}<option value="">직접 적기</option></Pick>}>
      {d.seq
        ? <p className="gline"><b>{d.opponent}</b><b>{d.score}</b>{d.res && <Res r={d.res} />}<span>{md(d.date)} ({dayOf(d.date)}){d.bat ? ' ' + batLine(d.bat) : ''}</span></p>
        : <div className="fm">
          <label>날짜<input type="date" value={d.date} onChange={e => set({ ...d, date: e.target.value })} /></label>
          <label>상대<input value={d.opponent} onChange={e => set({ ...d, opponent: e.target.value })} /></label>
          <label>점수<input value={d.score} inputMode="numeric" placeholder="7:5" onChange={e => { const m = e.target.value.match(/^(\d+)\s*[:-]\s*(\d+)$/); set({ ...d, score: e.target.value, res: m ? (+m[1] > +m[2] ? '승' : +m[1] < +m[2] ? '패' : '무') : '' }) }} /></label>
          <label>등판<select value={p ? p.role : ''} onChange={e => set({ ...d, pit: e.target.value ? { ...(p ?? ZERO), role: e.target.value } : undefined })}><option value="">안 함</option><option>선발</option><option>구원</option></select></label>
        </div>}
      {p && <div className="fm nums">
        <label>결과<select value={p.dec} onChange={e => setP({ dec: e.target.value as PitRec['dec'] })}><option value="">ND</option><option value="승">승리</option><option value="패">패전</option><option value="세">세이브</option></select></label>
        <label>이닝<select value={p.outs} onChange={e => setP({ outs: +e.target.value })}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i}>{ip(i)}</option>)}</select></label>
        {NUM.map(([k, n]) => <label key={k}>{n}<input inputMode="numeric" value={String(p[k])} onFocus={e => e.target.select()} onChange={e => num(k, e.target.value)} /></label>)}
      </div>}
      {d.review.length > 0 && <fieldset><legend>지난 피드백 확인</legend>{d.review.map((r, i) => {
        const put = (x: Partial<typeof r>) => set({ ...d, review: d.review.map((y, n) => (n === i ? { ...y, ...x } : y)) })
        return <div className="hw" key={i}><span>{r.topic}</span><div className="seg">{(['O', 'T', 'X'] as Mark[]).map(m => <button key={m} aria-label={SAY[m]} aria-pressed={r.status === m} className={r.status === m ? 'on ' + m : ''} onClick={() => put({ status: r.status === m ? '' : m })}>{SIGN[m]}</button>)}</div><input aria-label="내용" placeholder="내용" value={r.eval} onChange={e => put({ eval: e.target.value })} /></div>
      })}</fieldset>}
      <div className="fm one">
        <label>잘된 점<textarea rows={3} value={d.good.join('\n')} onChange={e => set({ ...d, good: lines(e.target.value) })} /></label>
        <label>피드백<textarea rows={3} value={d.bad} onChange={e => set({ ...d, bad: e.target.value })} /></label>
        <label>다음 경기 목표<textarea rows={3} value={d.next.join('\n')} onChange={e => set({ ...d, next: lines(e.target.value) })} /></label>
      </div>
      <div className="btns"><button className="pri" disabled={!d.date || !d.opponent.trim()} onClick={save}>저장</button><button onClick={close}>닫기</button></div>
    </Card>
  )
}
