import { useMemo, useState } from 'react'
import type { BatLine, PitLine, Side } from '../core/types'
import { batting, cmpGame, doneGames, f2, f3, gbText, ip, otherSide, pitching, playerKey, playerLog, resultOf, sideOf, standings, threats, type BatSum, type PitSum, type Standing } from '../core/stats'
import { ME, MY_TEAM } from '../core/sample'
import type { Lineup as Saved } from '../core/lineup'
import { read, useStored, useTab } from './store'
import { dayRoutine, todayName, useRoutineDone } from './practice'
import { Badge, Card, Pick, Shield, dayOf, daysTo, Form, GameRow, Kpis, md, Res, Scroll, StatTable, Tabs, useLeague, useTeam, type Col } from './bits'
import { PhoneHome, useNarrow } from './phone'

export type Go = (hash: string) => void
export const MY_KEY = playerKey(MY_TEAM, ME)

export const BAT_COLS: Col<BatSum>[] = [
  { id: 'g', label: '경기', fixed: true, w: 48, val: r => r.g, show: r => r.g },
  { id: 'h', label: '안타', fixed: true, w: 50, val: r => r.h, show: r => r.h },
  { id: 'avg', label: '타율', fixed: true, w: 54, rate: true, val: r => r.avg, show: r => f3(r.avg) },
  { id: 'rbi', label: '타점', val: r => r.rbi, show: r => r.rbi },
  { id: 'r', label: '득점', val: r => r.r, show: r => r.r },
  { id: 'sb', label: '도루', val: r => r.sb, show: r => r.sb },
  { id: 'obp', label: '출루', rate: true, val: r => r.obp, show: r => f3(r.obp) },
  { id: 'slg', label: '장타', rate: true, val: r => r.slg, show: r => f3(r.slg) },
  { id: 'ops', label: 'OPS', rate: true, val: r => r.ops, show: r => f3(r.ops) },
  { id: 'pa', label: '타석', val: r => r.pa, show: r => r.pa },
  { id: 'ab', label: '타수', val: r => r.ab, show: r => r.ab },
  { id: 'd', label: '2루타', val: r => r.d, show: r => r.d },
  { id: 't', label: '3루타', val: r => r.t, show: r => r.t },
  { id: 'hr', label: '홈런', val: r => r.hr, show: r => r.hr },
  { id: 'bb', label: '4사구', val: r => r.bb + r.hbp, show: r => r.bb + r.hbp },
  { id: 'so', label: '삼진', val: r => r.so, show: r => r.so },
]
export const PIT_COLS: Col<PitSum>[] = [
  { id: 'g', label: '경기', fixed: true, w: 48, val: r => r.g, show: r => r.g },
  { id: 'ip', label: '이닝', fixed: true, w: 50, val: r => r.outs, show: r => ip(r.outs) },
  { id: 'era', label: '방어율', fixed: true, w: 60, low: true, rate: true, val: r => r.era, show: r => f2(r.era) },
  { id: 'w', label: '승', val: r => r.w, show: r => r.w },
  { id: 'l', label: '패', val: r => r.l, show: r => r.l },
  { id: 'sv', label: '세', val: r => r.sv, show: r => r.sv },
  { id: 'so', label: '삼진', val: r => r.so, show: r => r.so },
  { id: 'bb', label: '4사구', plain: true, val: r => r.bb, show: r => r.bb },
  { id: 'whip', label: 'WHIP', low: true, rate: true, val: r => r.whip, show: r => f2(r.whip) },
  { id: 'oavg', label: '피안타율', low: true, rate: true, val: r => r.oavg, show: r => f3(r.oavg) },
  { id: 'k7', label: '7이닝 삼진', rate: true, val: r => r.k7, show: r => f2(r.k7) },
  { id: 'h', label: '피안타', plain: true, val: r => r.h, show: r => r.h },
  { id: 'hr', label: '피홈런', plain: true, val: r => r.hr, show: r => r.hr },
  { id: 'r', label: '실점', plain: true, val: r => r.r, show: r => r.r },
  { id: 'er', label: '자책', plain: true, val: r => r.er, show: r => r.er },
  { id: 'np', label: '투구수', val: r => r.np, show: r => r.np },
]
const Nm = ({ p, sub }: { p: { name: string; no: string }; sub: string }) => <><b>{p.name}</b><small>{p.no} · {sub}</small></>

export function PlayersTable({ team, kind, go }: { team: string; kind: '타자' | '투수'; go: Go }) {
  const l = useLeague()
  const games = doneGames(l)
  const n = games.filter(g => sideOf(g, team)).length
  const minPa = Math.ceil(n * 1.5), minOuts = n
  const bats = useMemo(() => batting(l.games, team), [l, team])
  const pits = useMemo(() => pitching(l.games, team), [l, team])
  const me = (r: { key: string }) => r.key === MY_KEY
  const onRow = (r: { key: string }) => go('player/' + encodeURIComponent(r.key) + (kind === '투수' ? '/투구' : ''))
  return kind === '타자'
    ? <><StatTable key="b" rows={bats} cols={BAT_COLS} sort="avg" rowKey={r => r.key} name={r => <Nm p={r} sub={r.pos} />} me={me} onRow={onRow} qualified={r => r.pa >= minPa} /><p className="cap">비율 순위는 {minPa}타석부터</p></>
    : <><StatTable key="p" rows={pits} cols={PIT_COLS} sort="era" rowKey={r => r.key} name={r => <Nm p={r} sub={r.gs * 2 > r.g ? '선발' : '구원'} />} me={me} onRow={onRow} qualified={r => r.outs >= minOuts} /><p className="cap">비율 순위는 {ip(minOuts)}이닝부터</p></>
}

export interface Memo { id: number; text: string; date: string }
/** 팀 공지. 로그인이 생기면 팀이 같이 본다. */
function Notice() {
  const [all, setAll] = useStored<Memo[]>('notice', [])
  const [text, setText] = useStored<string | null>('notice-draft', null)
  const put = () => { const t = text!.trim(); if (t) setAll(a => [{ id: Date.now(), text: t, date: new Date().toISOString().slice(0, 10) }, ...a]); setText(null) }
  return (
    <Card title="공지" flush cls="notice" right={text === null ? <button className="more" onClick={() => setText('')}>쓰기</button> : undefined}>
      {text !== null && <div className="nw"><textarea aria-label="공지" rows={2} value={text} onChange={e => setText(e.target.value)} /><div className="btns"><button className="pri" disabled={!text.trim()} onClick={put}>올리기</button><button onClick={() => setText(null)}>닫기</button></div></div>}
      {all.length ? <ul>{all.slice(0, 3).map(m => <li key={m.id}><p>{m.text}</p><small>{md(m.date)}</small><button aria-label="공지 삭제" onClick={() => setAll(a => a.filter(x => x.id !== m.id))}>×</button></li>)}</ul> : text === null && <p className="empty">없음</p>}
    </Card>
  )
}

function Today({ go }: { go: Go }) {
  const d = todayName(), r = dayRoutine(d)
  const [done, flip] = useRoutineDone()
  return (
    <Card title={`${d}요일 루틴`} flush cls="todayc" right={<button className="more" onClick={() => go('me/루틴')}>전체</button>}>
      <ul className="today">{r.items.map(i => <li key={i.name}><label><input type="checkbox" checked={done.includes(i.name)} onChange={() => flip(i.name)} /><b>{i.name}</b><span>{i.sets}</span></label></li>)}</ul>
    </Card>
  )
}

export const Home = ({ go }: { go: Go }) => (useNarrow() ? <PhoneHome go={go} /> : <WideHome go={go} />)
function WideHome({ go }: { go: Go }) {
  const l = useLeague(), T = useTeam()
  const table = useMemo(() => standings(l), [l])
  const mine = l.games.filter(g => sideOf(g, MY_TEAM)).sort(cmpGame)
  const next = mine.find(g => g.status !== 'done' && g.date >= l.today)
  const recent = mine.filter(g => g.status === 'done').reverse()
  const my = table.find(s => s.team === MY_TEAM)!
  const b = batting(l.games, MY_TEAM).find(x => x.key === MY_KEY), p = pitching(l.games, MY_TEAM).find(x => x.key === MY_KEY)
  const opp = next && next[otherSide(sideOf(next, MY_TEAM)!)]
  const os = opp && table.find(s => s.team === opp)
  const h2h = opp ? recent.filter(g => sideOf(g, opp)) : []
  const later = mine.filter(g => g.status !== 'done' && g.date >= l.today && g !== next).slice(0, 3)
  const lead = useMemo(() => {
    const n = doneGames(l).filter(g => sideOf(g, MY_TEAM)).length
    const bs = batting(l.games, MY_TEAM), ps = pitching(l.games, MY_TEAM)
    const top = <R extends { key: string; name: string }>(rows: R[], val: (r: R) => number | null, show: (r: R) => string, dir = -1) =>
      rows.filter(r => val(r) !== null).sort((a, b) => (val(a)! - val(b)!) * dir).slice(0, 3).map(r => [r.key, r.name, show(r)] as const)
    return [
      ['타율', top(bs.filter(r => r.pa >= n * 1.5), r => r.avg, r => f3(r.avg))],
      ['타점', top(bs, r => r.rbi, r => String(r.rbi))],
      ['방어율', top(ps.filter(r => r.outs >= n), r => r.era, r => f2(r.era), 1)],
      ['탈삼진', top(ps, r => r.so, r => String(r.so))],
    ] as const
  }, [l])
  const i = table.indexOf(my), from = Math.max(0, Math.min(i - 2, table.length - 5))
  return (
    <div className="grid home">
      {next && opp && os && (
        <Card title="다음 경기" cls="nx" right={<span className="dday">{daysTo(l.today, next.date) === 0 ? '오늘' : `D-${daysTo(l.today, next.date)}`}</span>}>
          <div className="next">
            <Badge team={T(opp)} size={52} />
            <div><b>{T(opp).name}</b><span>{md(next.date)} ({dayOf(next.date)}) {next.time} · {next.venue}</span><span>{os.rank}위 · {os.w}승 {os.l}패 {os.d}무</span></div>
          </div>
          <div className="h2h"><span>올해 맞대결</span>{h2h.length ? h2h.map(g => <span key={g.seq}><Res r={resultOf(g, MY_TEAM)!} /> {g.score[sideOf(g, MY_TEAM)!]}:{g.score[sideOf(g, opp)!]}</span>) : <span>없음</span>}</div>
          <div className="btns"><button className="pri" onClick={() => go(`lineup/${next.seq}`)}>라인업 짜기</button><button onClick={() => go(`scout/${opp}`)}>상대 보기</button></div>
        </Card>
      )}
      {!next && my.g > 0 && <Card title={`${l.season} 시즌`} cls="nx" right={<button className="more" onClick={() => go('standings')}>순위</button>}>
        <div className="next"><Badge team={T(MY_TEAM)} size={52} /><div><b>{my.rank}위 · 승점 {my.pts}</b><span>{my.g}경기 {my.w}승 {my.l}패 {my.d}무</span><span>득점 {my.rs} · 실점 {my.ra}</span></div></div>
      </Card>}
      <Notice />
      <Card title="내 기록" cls="mine" right={<button className="more" onClick={() => go('me')}>전체</button>}>
        {b && <Kpis items={[['타율', f3(b.avg), 'pink'], ['안타', String(b.h)], ['타점', String(b.rbi)], ['OPS', f3(b.ops)]]} />}
        {!b && !p && <p className="empty">출전 기록 없음</p>}
        {p && <Kpis items={[['방어율', f2(p.era), 'mint'], ['이닝', ip(p.outs)], ['삼진', String(p.so)], ['승-패', `${p.w}-${p.l}`]]} />}
      </Card>
      <Card title="최근 경기" flush right={<button className="more" onClick={() => go('games')}>전체</button>}>
        {!recent.length && <p className="empty">끝난 경기 없음</p>}
        {recent.slice(0, 3).map(g => <GameRow key={g.seq} g={g} team={MY_TEAM} go={go} />)}
      </Card>
      <Card title="순위" flush right={<button className="more" onClick={() => go('standings')}>전체</button>}>
        <ol className="mini">{table.slice(from, from + 5).map(s => (
          <li key={s.team} className={s.team === MY_TEAM ? 'me' : ''}><button onClick={() => go(s.team === MY_TEAM ? 'squad' : `scout/${s.team}`)}><i>{s.rank}</i><Badge team={T(s.team)} size={24} /><b>{T(s.team).name}</b><Form form={s.form} /><em>{s.pts}</em></button></li>
        ))}</ol>
      </Card>
      <Today go={go} />
      {recent.length > 0 && <Card title="팀 선두" flush cls="wideonly">
        <div className="lead">{lead.map(([label, rows]) => <div key={label}><h3>{label}</h3><ol>{rows.map(([key, name, v], n) => <li key={key} className={key === MY_KEY ? 'me' : ''}><button onClick={() => go('player/' + encodeURIComponent(key) + (label === '방어율' || label === '탈삼진' ? '/투구' : ''))}><i>{n + 1}</i><b>{name}</b><em>{v}</em></button></li>)}</ol></div>)}</div>
      </Card>}
      {later.length > 0 && <Card title="남은 경기" flush cls="wideonly" right={<button className="more" onClick={() => go('games')}>전체</button>}>
        <ol className="mini">{later.map(g => { const o = g[otherSide(sideOf(g, MY_TEAM)!)]; return <li key={g.seq}><button onClick={() => go(`game/${g.seq}`)}><Badge team={T(o)} size={24} /><b>{T(o).name}</b><small>{md(g.date)} ({dayOf(g.date)}) {g.time} · {g.venue}</small></button></li> })}</ol>
      </Card>}
    </div>
  )
}

export function Squad({ go }: { go: Go }) {
  const [k, setK] = useTab<'타자' | '투수'>('squad', '타자')
  return <Card flush><Tabs items={['타자', '투수'] as const} value={k} onChange={setK} /><PlayersTable team={MY_TEAM} kind={k} go={go} /></Card>
}

export function Player({ id, kind, go, bare }: { id: string; kind?: string; go: Go; bare?: boolean }) {
  const l = useLeague(), T = useTeam()
  const team = id.split('|')[0]
  const b = batting(l.games, team).find(x => x.key === id), p = pitching(l.games, team).find(x => x.key === id)
  const both = b && p
  const [t, setT] = useState<'타격' | '투구'>((kind === '투구' && p) || !b ? '투구' : '타격')
  const log = playerLog(l, id).filter(x => (t === '타격' ? x.bat : x.pit))
  const st = standings(l).find(s => s.team === team)
  const months = [...new Set(log.map(x => x.game.date.slice(0, 7)))].map(m => {
    const games = log.filter(x => x.game.date.startsWith(m)).map(x => x.game)
    return { m, n: games.length, b: batting(games, team).find(x => x.key === id), p: pitching(games, team).find(x => x.key === id) }
  })
  const who = b ?? p
  if (!who) return <Card><p className="empty">기록 없음</p></Card>
  return (
    <div className={bare ? '' : 'grid prof'}>
      <div><Card flush>
        {!bare && <div className="phead" style={{ background: T(team).color, color: team === MY_TEAM ? '#0F3A2D' : '#fff' }}><Shield text={who.no || '-'} /><div><b>{who.name}</b><span>{b?.pos ?? '투수'}{both && b.pos !== '투수' ? ' · 투수' : ''}</span><button onClick={() => go(team === MY_TEAM ? 'squad' : `scout/${team}`)}>{T(team).name} · {st?.rank}위</button></div>{st && st.form.length > 0 && <div className="pform"><span>최근 5경기</span><Form form={st.form} /></div>}</div>}
        {both && <Tabs items={['타격', '투구'] as const} value={t} onChange={setT} />}
        {t === '타격' && b && <>
          <Kpis items={[['타율', f3(b.avg), 'pink'], ['안타', String(b.h)], ['타점', String(b.rbi)], ['출루', f3(b.obp)]]} />
          <dl className="sum">{([['경기', b.g], ['타석', b.pa], ['타수', b.ab], ['득점', b.r], ['도루', b.sb], ['2루타', b.d], ['3루타', b.t], ['홈런', b.hr], ['4사구', b.bb + b.hbp], ['삼진', b.so], ['장타', f3(b.slg)], ['OPS', f3(b.ops)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </>}
        {t === '투구' && p && <>
          <Kpis items={[['방어율', f2(p.era), 'mint'], ['이닝', ip(p.outs)], ['삼진', String(p.so)], ['WHIP', f2(p.whip)]]} />
          <dl className="sum">{([['경기', p.g], ['선발', p.gs], ['승', p.w], ['패', p.l], ['세', p.sv], ['투구수', p.np], ['피안타', p.h], ['피홈런', p.hr], ['4사구', p.bb], ['실점', p.r], ['자책', p.er], ['피안타율', f3(p.oavg)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </>}
      </Card>
      {!bare && <Card title="월별" flush cls="wideonly"><table className="mon"><thead><tr><th />{(t === '타격' ? ['경기', '타수', '안타', '타점', '타율'] : ['경기', '이닝', '삼진', '자책', '방어율']).map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{months.map(x => <tr key={x.m}><td>{+x.m.slice(5)}월</td><td>{x.n}</td>{t === '타격' ? <><td>{x.b?.ab}</td><td>{x.b?.h}</td><td>{x.b?.rbi}</td><td><b>{f3(x.b?.avg ?? null)}</b></td></> : <><td>{ip(x.p?.outs ?? 0)}</td><td>{x.p?.so}</td><td>{x.p?.er}</td><td><b>{f2(x.p?.era ?? null)}</b></td></>}</tr>)}</tbody></table></Card>}</div>
      <Card title="경기별" flush>
        <ul className="plog">{log.map(x => (
          <li key={x.game.seq}><button onClick={() => go(`game/${x.game.seq}`)}>
            <Badge team={T(x.opp)} size={30} />
            <span className="o"><b>{T(x.opp).name}</b><small>{md(x.game.date)} · {x.game.venue}</small></span>
            <span className="v"><b>{t === '타격' ? batText(x.bat!) : pitText(x.pit!)}</b><small><Res r={x.res} /> {x.game.score[sideOf(x.game, team)!]}:{x.game.score[sideOf(x.game, x.opp)!]}</small></span>
          </button></li>
        ))}</ul>
      </Card>
    </div>
  )
}
const batText = (b: BatLine) => `${b.ab}타수 ${b.h}안타` + (b.hr ? ` ${b.hr}홈런` : '') + (b.rbi ? ` ${b.rbi}타점` : '')
const pitText = (p: PitLine) => `${ip(p.outs)}이닝 ${p.er}자책 ${p.so}삼진` + (p.dec ? ` ${p.dec}` : '')

export function Games({ go }: { go: Go }) {
  const l = useLeague()
  const [team, setTeam] = useTab('games-team', MY_TEAM)
  const [when, setWhen] = useTab<'지난 경기' | '남은 경기'>('games-when', '지난 경기')
  const [span, setSpan] = useTab('games-span', 'all')
  const base = l.games.filter(g => (team === 'all' || sideOf(g, team)) && (g.status === 'done') === (when === '지난 경기')).sort(cmpGame)
  if (when === '지난 경기') base.reverse()
  const inMonths = [...new Set(base.map(g => g.date.slice(0, 7)))]
  const cut = /^\d+$/.test(span) ? base.slice(0, +span) : inMonths.includes(span) ? base.filter(g => g.date.startsWith(span)) : base
  const months = [...new Set(cut.map(g => g.date.slice(0, 7)))]
  return (
    <div>
      <div className="bar games"><Tabs items={['지난 경기', '남은 경기'] as const} value={when} onChange={w => { setWhen(w); setSpan('all') }} />
        <Pick aria-label="팀" value={team} onChange={e => setTeam(e.target.value)}><option value="all">리그 전체</option>{l.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</Pick>
        <Pick aria-label="기간" value={/^\d+$/.test(span) || inMonths.includes(span) ? span : 'all'} onChange={e => setSpan(e.target.value)}><option value="all">모든 달</option><option value="5">{when === '지난 경기' ? '최근' : '다음'} 5경기</option><option value="10">{when === '지난 경기' ? '최근' : '다음'} 10경기</option>{inMonths.map(m => <option key={m} value={m}>{+m.slice(5)}월</option>)}</Pick></div>
      {months.map(m => <Card key={m} title={`${+m.slice(5)}월`} flush><div className="gl">{cut.filter(g => g.date.startsWith(m)).map(g => <GameRow key={g.seq} g={g} team={team === 'all' ? undefined : team} go={go} />)}</div></Card>)}
      {!cut.length && <Card><p className="empty">경기 없음</p></Card>}
    </div>
  )
}

/** 저장해 둔 라인업. 남은 경기 화면에서 본다. */
function SavedLineup({ seq, go }: { seq: number; go: Go }) {
  const lu = read<Saved | null>(`lineup-${seq}`, null)
  const person = (k: string) => { const [, name, no] = k.split('|'); return { name, no } }
  if (!lu?.slots.length) return null
  return (
    <Card title="라인업" flush right={<button className="more" onClick={() => go(`lineup/${seq}`)}>고치기</button>}>
      <ol className="mini">{lu.slots.map((s, i) => <li key={s.key}><button onClick={() => go('player/' + encodeURIComponent(s.key))}><i>{i + 1}</i><b>{person(s.key).name}</b><small>{person(s.key).no}</small><em className="ps">{s.pos}</em></button></li>)}
        {lu.pitcher && <li><button onClick={() => go('player/' + encodeURIComponent(lu.pitcher) + '/투구')}><i /><b>{person(lu.pitcher).name}</b><small>{person(lu.pitcher).no}</small><em className="ps">투수</em></button></li>}</ol>
    </Card>
  )
}

const BOX_BAT: Col<BatLine>[] = [
  { id: 'ab', label: '타수', fixed: true, w: 50, val: r => r.ab, show: r => r.ab }, { id: 'h', label: '안타', fixed: true, w: 50, val: r => r.h, show: r => r.h },
  { id: 'rbi', label: '타점', val: r => r.rbi, show: r => r.rbi }, { id: 'r', label: '득점', val: r => r.r, show: r => r.r }, { id: 'sb', label: '도루', val: r => r.sb, show: r => r.sb },
  { id: 'pa', label: '타석', val: r => r.pa, show: r => r.pa }, { id: 'bb', label: '4사구', val: r => r.bb + r.hbp, show: r => r.bb + r.hbp }, { id: 'so', label: '삼진', val: r => r.so, show: r => r.so },
]
const BOX_PIT: Col<PitLine>[] = [
  { id: 'ip', label: '이닝', fixed: true, w: 50, val: r => r.outs, show: r => ip(r.outs) }, { id: 'er', label: '자책', fixed: true, w: 50, val: r => r.er, show: r => r.er },
  { id: 'r', label: '실점', val: r => r.r, show: r => r.r }, { id: 'h', label: '피안타', val: r => r.h, show: r => r.h }, { id: 'hr', label: '피홈런', val: r => r.hr, show: r => r.hr },
  { id: 'bb', label: '4사구', val: r => r.bb, show: r => r.bb }, { id: 'so', label: '삼진', val: r => r.so, show: r => r.so }, { id: 'bf', label: '타자', val: r => r.bf, show: r => r.bf }, { id: 'np', label: '투구수', val: r => r.np, show: r => r.np },
]
export function BoxScore({ seq, go }: { seq: number; go: Go }) {
  const l = useLeague(), T = useTeam()
  const [k, setK] = useTab<'타자' | '투수'>('box', '타자')
  const g = l.games.find(x => x.seq === seq)
  if (!g) return <Card><p className="empty">없는 경기</p></Card>
  const done = g.status === 'done'
  const sides: Side[] = g.home === MY_TEAM ? ['home', 'away'] : ['away', 'home']
  const n = Math.max(5, g.innings.home.length, g.innings.away.length)
  const hits = (s: Side) => g.bat[s].reduce((a, b) => a + b.h, 0)
  const isMe = (s: Side) => (r: { name: string; no: string }) => playerKey(g[s], r) === MY_KEY
  return (
    <div>
      <Card>
        <p className="gmeta">{g.date.slice(0, 4)}년 {+g.date.slice(5, 7)}월 {+g.date.slice(8)}일 ({dayOf(g.date)}) {g.time} · {g.venue}<span className={'st-' + g.status}>{done ? '경기완료' : g.status === 'playing' ? '경기중' : '경기전'}</span></p>
        <div className="sb">{sides.map((s, i) => <div key={s} className={'sbt' + (i ? ' b' : '')}><span><Badge team={T(g[s])} size={44} />{done && <i className={g.score[s] < g.score[otherSide(s)] ? 'lose' : ''}>{g.score[s]}</i>}</span><b>{T(g[s]).name}</b></div>)}</div>
        {!done && <div className="btns">{sideOf(g, MY_TEAM) && <button className="pri" onClick={() => go(`lineup/${g.seq}`)}>라인업 짜기</button>}<button onClick={() => go(`scout/${g[sides[1]]}`)}>{T(g[sides[1]]).name} 보기</button></div>}
      </Card>
      {!done && sideOf(g, MY_TEAM) && <SavedLineup seq={g.seq} go={go} />}
      {done && <>
        <Card flush><Scroll><table className="inn"><thead><tr><th />{Array.from({ length: n }, (_, i) => <th key={i}>{i + 1}</th>)}<th className="tot">점수</th><th className="tot">안타</th></tr></thead>
          <tbody>{(['away', 'home'] as Side[]).map(s => <tr key={s}><td>{T(g[s]).name}</td>{Array.from({ length: n }, (_, i) => <td key={i}>{g.innings[s][i] ?? '-'}</td>)}<td className="tot">{g.score[s]}</td><td className="tot">{hits(s)}</td></tr>)}</tbody></table></Scroll></Card>
        <div className="bar"><Tabs items={['타자', '투수'] as const} value={k} onChange={setK} /></div>
        <div className={'grid' + (k === '투수' ? ' pit' : '')}>{sides.map(s => (
          <Card key={s + k} title={T(g[s]).name} flush>
            {k === '타자'
              ? <StatTable rows={g.bat[s]} cols={BOX_BAT} rank={false} rowKey={r => r.name + r.no} name={r => <Nm p={r} sub={r.pos} />} me={isMe(s)} onRow={r => go('player/' + encodeURIComponent(playerKey(g[s], r)))} />
              : <StatTable rows={g.pit[s]} cols={BOX_PIT} rank={false} rowKey={r => r.name + r.no} name={r => <Nm p={r} sub={r.dec || r.role} />} me={isMe(s)} onRow={r => go('player/' + encodeURIComponent(playerKey(g[s], r)) + '/투구')} />}
          </Card>
        ))}</div>
      </>}
    </div>
  )
}

/** 줄에 있는 팀이 열에 있는 팀에게 거둔 승-패(-무) */
function Versus({ order }: { order: string[] }) {
  const l = useLeague(), T = useTeam()
  const vs = useMemo(() => {
    const m = new Map<string, number[]>()
    for (const g of doneGames(l)) for (const s of ['home', 'away'] as Side[]) {
      const k = g[s] + '|' + g[otherSide(s)], c = m.get(k) ?? [0, 0, 0]
      c[['승', '패', '무'].indexOf(resultOf(g, g[s])!)]++
      m.set(k, c)
    }
    return m
  }, [l])
  return (
    <Card title="맞대결" flush cls="wideonly" right={<span className="cnt">승-패-무</span>}>
      <table className="vs"><thead><tr><th />{order.map(t => <th key={t}><Badge team={T(t)} size={22} /></th>)}</tr></thead>
        <tbody>{order.map(a => <tr key={a} className={a === MY_TEAM ? 'me' : ''}><td>{T(a).name}</td>{order.map(b => { const c = vs.get(a + '|' + b); return <td key={b} className={c && c[0] > c[1] ? 'up' : ''}>{a === b ? '' : c ? c.join('-') : '-'}</td> })}</tr>)}</tbody></table>
    </Card>
  )
}

export function Standings({ go }: { go: Go }) {
  const l = useLeague(), T = useTeam()
  const rows = useMemo(() => standings(l), [l])
  const open = (s: Standing) => go(s.team === MY_TEAM ? 'squad' : `scout/${s.team}`)
  return (
    <><Card flush>
      <table className="rank"><thead><tr><th className="rk" /><th className="tl">팀</th><th>승점</th><th className="pc">경기</th><th className="pc">승</th><th className="pc">패</th><th className="pc">무</th><th>승차</th><th className="pc">승률</th><th className="pc">득점</th><th className="pc">실점</th><th>최근 5경기</th></tr></thead>
        <tbody>{rows.map((s, i) => (
          <tr key={s.team} className={'go' + (s.g && i === 2 ? ' cut' : '') + (s.team === MY_TEAM ? ' me' : '')} onClick={() => open(s)}>
            <td className="rk"><span className={s.g && s.rank <= 3 ? 'm m' + s.rank : ''}>{s.g ? s.rank : '-'}</span></td>
            <td className="tl"><button className="tmc" onClick={e => { e.stopPropagation(); open(s) }}><Badge team={T(s.team)} size={28} /><span><b>{T(s.team).name}</b><small className="mo">{s.g}경기 {s.w}승 {s.l}패 {s.d}무</small></span></button></td>
            <td className="big">{s.pts}</td><td className="pc">{s.g}</td><td className="pc">{s.w}</td><td className="pc">{s.l}</td><td className="pc">{s.d}</td><td>{gbText(s.gb)}</td><td className="pc">{f3(s.pct)}</td><td className="pc">{s.rs}</td><td className="pc">{s.ra}</td><td><Form form={s.form} /></td>
          </tr>
        ))}</tbody></table>
    </Card>
    {doneGames(l).length > 0 && <Versus order={rows.map(r => r.team)} />}</>
  )
}

export function Scout({ team, go }: { team: string; go: Go }) {
  const l = useLeague(), T = useTeam()
  const [k, setK] = useTab<'타자' | '투수'>('scout', '타자')
  const t = useMemo(() => threats(l, team), [l, team])
  const st = standings(l).find(s => s.team === team)
  if (!st) return <Card><p className="empty">없는 팀</p></Card>
  const h2h = doneGames(l).filter(g => sideOf(g, team) && sideOf(g, MY_TEAM)).reverse()
  const lg = l.teams.map(x => threats(l, x.id).perGame)
  const avg = (key: keyof typeof t.perGame) => lg.reduce((a, x) => a + x[key], 0) / lg.length
  const rows = ([['득점', 'r'], ['도루', 'sb'], ['홈런', 'hr'], ['4사구', 'bb'], ['삼진', 'so']] as const).map(([n, key]) => [n, t.perGame[key], avg(key)] as const)
  return (
    <div>
      <Card flush><div className="phead" style={{ background: T(team).color, color: team === MY_TEAM ? '#0F3A2D' : '#fff' }}><Shield text={T(team).short} /><div><b>{T(team).name}</b><span>{st.g}경기 {st.w}승 {st.l}패 {st.d}무</span><span>{st.rank}위 · 승점 {st.pts}</span></div>{st.form.length > 0 && <div className="pform"><span>최근 5경기</span><Form form={st.form} /></div>}</div></Card>
      <div className="grid three">
        <Card title="조심할 타자" flush><ol className="thr">{t.bats.slice(0, 4).map(b => <li key={b.key}><button onClick={() => go('player/' + encodeURIComponent(b.key))}><i>{b.no}</i><span><b>{b.name}</b><small>{b.pos} · {b.h}안타 {b.hr}홈런 {b.sb}도루</small></span><em>{f3(b.ops)}<small>OPS</small></em></button></li>)}</ol></Card>
        <Card title="나올 투수" flush><ol className="thr">{t.pits.slice(0, 4).map(p => <li key={p.key}><button onClick={() => go('player/' + encodeURIComponent(p.key) + '/투구')}><i>{p.no}</i><span><b>{p.name}</b><small>{ip(p.outs)}이닝 · 삼진 {p.so} · 4사구 {p.bb}</small></span><em>{f2(p.era)}<small>방어율</small></em></button></li>)}</ol></Card>
        <Card title="경기당"><table className="cmp"><thead><tr><th /><th>{T(team).name}</th><th>리그</th></tr></thead><tbody>{rows.map(([n, a, b]) => <tr key={n}><td>{n}</td><td><b>{a.toFixed(1)}</b></td><td>{b.toFixed(1)}</td></tr>)}</tbody></table></Card>
      </div>
      {team !== MY_TEAM && h2h.length > 0 && <Card title="우리와 맞대결" flush><div className="gl">{h2h.map(g => <GameRow key={g.seq} g={g} team={MY_TEAM} go={go} />)}</div></Card>}
      <Card flush><Tabs items={['타자', '투수'] as const} value={k} onChange={setK} /><PlayersTable team={team} kind={k} go={go} /></Card>
    </div>
  )
}
