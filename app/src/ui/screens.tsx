import { Fragment, useEffect, useMemo, useState } from 'react'
import type { BatLine, PitLine, Side } from '../core/types'
import { batting, cmpGame, doneGames, f2, f3, gbText, ip, otherSide, pitching, playerKey, playerLog, resultOf, sideOf, standings, threats, type BatSum, type PitSum, type PlayerLog, type Standing } from '../core/stats'
import { MY_TEAM } from '../core/sample'
import { useTab } from './store'
import { Field } from './field'
import { AddGame, Plan } from './game'
import { Members } from './club'
import { useCan, useMyKey, useRoster } from './team'
import { nextStep, stepPath, useWeek, type Week } from './week'
import { Badge, Card, Pick, Shield, dayOf, Form, GameRow, Kpis, md, More, Res, Row, Scroll, StatTable, Tabs, useLeague, useTeam, type Col } from './bits'

export type Go = (hash: string) => void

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
const Nm = ({ p, sub }: { p: { name: string; no: string }; sub: string }) => <><b>{p.name}</b><small>{p.no} {sub}</small></>

export function PlayersTable({ team, kind, go }: { team: string; kind: '타자' | '투수'; go: Go }) {
  const l = useLeague()
  const games = doneGames(l)
  const n = games.filter(g => sideOf(g, team)).length
  const minPa = Math.ceil(n * 1.5), minOuts = n
  const bats = useMemo(() => batting(l.games, team), [l, team])
  const pits = useMemo(() => pitching(l.games, team), [l, team])
  const MY_KEY = useMyKey(), me = (r: { key: string }) => r.key === MY_KEY
  const onRow = (r: { key: string }) => go('player/' + encodeURIComponent(r.key) + (kind === '투수' ? '/투구' : ''))
  return kind === '타자'
    ? <><StatTable key="b" rows={bats} cols={BAT_COLS} sort="avg" rowKey={r => r.key} name={r => <Nm p={r} sub={r.pos} />} me={me} onRow={onRow} qualified={r => r.pa >= minPa} /><p className="cap">{bats.length ? `비율 순위는 ${minPa}타석부터` : '기록 없음'}</p></>
    : <><StatTable key="p" rows={pits} cols={PIT_COLS} sort="era" rowKey={r => r.key} name={r => <Nm p={r} sub={r.gs * 2 > r.g ? '선발' : '구원'} />} me={me} onRow={onRow} qualified={r => r.outs >= minOuts} /><p className="cap">{pits.length ? `비율 순위는 ${ip(minOuts)}이닝부터` : '기록 없음'}</p></>
}

export function Squad({ go }: { go: Go }) {
  const [k, setK] = useTab<'타자' | '투수' | '명단'>('squad', '타자')
  return <Card flush><Tabs items={['타자', '투수', '명단'] as const} value={k} onChange={setK} />{k === '명단' ? <Members go={go} /> : <PlayersTable team={MY_TEAM} kind={k} go={go} />}</Card>
}

export function Player({ id = '', kind, go, bare }: { id?: string; kind?: string; go: Go; bare?: boolean }) {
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
  const hero = !bare && (
    <section className="hero who" style={{ backgroundColor: T(team).color, color: team === MY_TEAM ? '#0F3A2D' : '#fff' }}>
      <Shield text={who.no || '-'} /><div><h2>{who.name}</h2><span>{b?.pos ?? '투수'}{both && b.pos !== '투수' ? ', 투수' : ''}</span><button onClick={() => go(team === MY_TEAM ? 'squad' : `scout/${team}`)}>{T(team).name} {st?.g ? `${st.rank}위` : ''}</button></div>
      {st && st.form.length > 0 && <div className="pform"><span>팀 최근 5경기</span><Form form={st.form} /></div>}
    </section>
  )
  return (
    <>{hero}
    <div className="grid prof">
      <div><Card flush>
        {both && <Tabs items={['타격', '투구'] as const} value={t} onChange={setT} />}
        {t === '타격' && b && <>
          <Kpis items={[['타율', f3(b.avg), 'bat'], ['안타', String(b.h)], ['타점', String(b.rbi)], ['출루', f3(b.obp)]]} />
          <dl className="sum">{([['경기', b.g], ['타석', b.pa], ['타수', b.ab], ['득점', b.r], ['도루', b.sb], ['2루타', b.d], ['3루타', b.t], ['홈런', b.hr], ['4사구', b.bb + b.hbp], ['삼진', b.so], ['장타', f3(b.slg)], ['OPS', f3(b.ops)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </>}
        {t === '투구' && p && <>
          <Kpis items={[['방어율', f2(p.era), 'pit'], ['이닝', ip(p.outs)], ['삼진', String(p.so)], ['WHIP', f2(p.whip)]]} />
          <dl className="sum">{([['경기', p.g], ['선발', p.gs], ['승', p.w], ['패', p.l], ['세', p.sv], ['투구수', p.np], ['피안타', p.h], ['피홈런', p.hr], ['4사구', p.bb], ['실점', p.r], ['자책', p.er], ['피안타율', f3(p.oavg)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </>}
      </Card>
      <Card title="월별" flush cls="wideonly"><table className="mon"><thead><tr><th />{(t === '타격' ? ['경기', '타수', '안타', '타점', '타율'] : ['경기', '이닝', '삼진', '자책', '방어율']).map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{months.map(x => <tr key={x.m}><td>{+x.m.slice(5)}월</td><td>{x.n}</td>{t === '타격' ? <><td>{x.b?.ab}</td><td>{x.b?.h}</td><td>{x.b?.rbi}</td><td><b>{f3(x.b?.avg ?? null)}</b></td></> : <><td>{ip(x.p?.outs ?? 0)}</td><td>{x.p?.so}</td><td>{x.p?.er}</td><td><b>{f2(x.p?.era ?? null)}</b></td></>}</tr>)}</tbody></table></Card></div>
      <Card title="경기별" cls="logs"><ul className="plog">{log.map(x => <Row key={x.game.seq} lead={<Badge team={T(x.opp)} size={36} />} title={T(x.opp).name} sub={`${md(x.game.date)} ${x.game.venue}`}
        value={t === '타격' ? batText(x.bat!) : pitText(x.pit!)} note={<>{t === '투구' && x.pit!.dec && DEC[x.pit!.dec]} {x.game.score[sideOf(x.game, team)!]}:{x.game.score[sideOf(x.game, x.opp)!]}<Res r={x.res} /></>} onClick={() => go(`game/${x.game.seq}`)} />)}</ul>
        <LogTable log={log} kind={t} team={team} go={go} /></Card>
    </div></>
  )
}
const DEC = { 승: '승리', 패: '패전', 세: '세이브' }
/** PC의 경기별 기록은 표로 모두 펼친다. */
function LogTable({ log, kind, team, go }: { log: PlayerLog[]; kind: '타격' | '투구'; team: string; go: Go }) {
  const T = useTeam()
  const cols = kind === '타격' ? ['타석', '타수', '안타', '홈런', '타점', '득점', '도루', '4사구', '삼진'] : ['결과', '이닝', '자책', '실점', '피안타', '4사구', '삼진', '투구수']
  const cells = (x: PlayerLog) => { const b = x.bat, p = x.pit; return kind === '타격' ? (b ? [b.pa, b.ab, b.h, b.hr, b.rbi, b.r, b.sb, b.bb + b.hbp, b.so] : []) : p ? [p.dec ? DEC[p.dec] : '-', ip(p.outs), p.er, p.r, p.h, p.bb, p.so, p.np] : [] }
  return (
    <div className="wideonly"><Scroll><table className="log"><thead><tr><th>날짜</th><th>상대</th><th className="xl">구장</th><th>점수</th>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{log.map(x => { const open = () => go(`game/${x.game.seq}`); return (
        <tr key={x.game.seq} className="go" onClick={open}><td>{md(x.game.date)}</td><td><button onClick={e => { e.stopPropagation(); open() }}><Badge team={T(x.opp)} size={26} /><b>{T(x.opp).name}</b></button></td><td className="xl">{x.game.venue}</td>
          <td><span>{x.game.score[sideOf(x.game, team)!]}:{x.game.score[sideOf(x.game, x.opp)!]}<Res r={x.res} /></span></td>{cells(x).map((v, i) => <td key={i}>{v}</td>)}</tr>
      ) })}</tbody></table></Scroll></div>
  )
}
const batText = (b: BatLine) => `${b.ab}타수 ${b.h}안타` + (b.hr ? ` ${b.hr}홈런` : '') + (b.rbi ? ` ${b.rbi}타점` : '')
const pitText = (p: PitLine) => `${ip(p.outs)}이닝 ${p.er}자책 ${p.so}삼진`

export function Games({ want, go }: { want?: string; go: Go }) {
  const l = useLeague()
  const [team, setTeam] = useTab('games-team', MY_TEAM)
  const [when, setWhen] = useTab<'지난 경기' | '남은 경기'>('games-when', '지난 경기')
  const [span, setSpan] = useTab('games-span', 'all')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (want === '남은 경기') setWhen(want) }, [want])
  const base = l.games.filter(g => (team === 'all' || sideOf(g, team)) && (g.status === 'done') === (when === '지난 경기')).sort(cmpGame)
  if (when === '지난 경기') base.reverse()
  const inMonths = [...new Set(base.map(g => g.date.slice(0, 7)))]
  const cut = /^\d+$/.test(span) ? base.slice(0, +span) : inMonths.includes(span) ? base.filter(g => g.date.startsWith(span)) : base
  const months = [...new Set(cut.map(g => g.date.slice(0, 7)))]
  return (
    <div>
      <div className="bar games"><Tabs items={['지난 경기', '남은 경기'] as const} value={when} onChange={w => { setWhen(w); setSpan('all') }} />
        <Pick aria-label="팀" value={team} onChange={e => setTeam(e.target.value)}><option value="all">리그 전체</option>{l.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</Pick>
        <Pick aria-label="기간" value={/^\d+$/.test(span) || inMonths.includes(span) ? span : 'all'} onChange={e => setSpan(e.target.value)}><option value="all">모든 달</option><option value="5">{when === '지난 경기' ? '최근' : '다음'} 5경기</option><option value="10">{when === '지난 경기' ? '최근' : '다음'} 10경기</option>{inMonths.map(m => <option key={m} value={m}>{+m.slice(5)}월</option>)}</Pick>{when === '남은 경기' && <AddGame go={go} />}</div>
      {months.map(m => <Card key={m} title={`${+m.slice(5)}월`}>{team === 'all'
        ? [...new Set(cut.filter(g => g.date.startsWith(m)).map(g => g.date))].map(d => <div key={d} className="day"><h3>{md(d)} ({dayOf(d)})</h3><ul className="gl">{cut.filter(g => g.date === d).map(g => <GameRow key={g.seq} g={g} go={go} />)}</ul></div>)
        : <ul className="gl">{cut.filter(g => g.date.startsWith(m)).map(g => <GameRow key={g.seq} g={g} team={team} go={go} />)}</ul>}</Card>)}
      {!cut.length && <Card><p className="empty">경기 없음</p></Card>}
    </div>
  )
}

/** 확정한 라인업. 경기 화면에서 누구나 보고, 끝난 뒤에도 남는다. */
function SavedLineup({ seq, w, go, done }: { seq: number; w: Week; go: Go; done: boolean }) {
  const { by } = useRoster(), coach = useCan()('라인업'), lu = w.final
  if (!lu) return null
  const pitcher = lu.pitcher ? by(lu.pitcher) : undefined
  return (
    <div className="grid saved"><Card title="라인업" right={coach && !done && <More onClick={() => go(`lineup/${seq}`)}>고치기</More>}>
      <ol className="mini">{lu.slots.map((s, i) => { const p = s.key ? by(s.key) : undefined; return p ? <li key={s.key}><button onClick={() => go('player/' + encodeURIComponent(p.rec))}><i>{i + 1}</i><b>{p.name}</b><small>{p.no}</small><em className="ps">{s.pos}</em></button></li> : <li key={i} className="gap"><i>{i + 1}</i><b>비어 있음</b><small /><em className="ps">{s.pos}</em></li> })}
        {pitcher && <li><button onClick={() => go('player/' + encodeURIComponent(pitcher.rec) + '/투구')}><i /><b>{pitcher.name}</b><small>{pitcher.no}</small><em className="ps">투수</em></button></li>}</ol>
    </Card><Field lu={lu} name={k => by(k)?.name ?? ''} /></div>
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
  const g = l.games.find(x => x.seq === seq), coach = useCan()('라인업'), MY_KEY = useMyKey()
  const w = useWeek(g && sideOf(g, MY_TEAM) ? g : undefined)
  if (!g) return <Card><p className="empty">없는 경기</p></Card>
  const done = g.status === 'done'
  const sides: Side[] = g.home === MY_TEAM ? ['home', 'away'] : ['away', 'home']
  const n = Math.max(5, g.innings.home.length, g.innings.away.length)
  const dim = (s: Side) => (g.score[s] < g.score[otherSide(s)] ? 'lose' : '')
  const hits = (s: Side) => g.bat[s].reduce((a, b) => a + b.h, 0)
  const isMe = (s: Side) => (r: { name: string; no: string }) => playerKey(g[s], r) === MY_KEY
  return (
    <div>
      <div className={done ? 'duet' : 'over'}><section className="hero box">
        <h2>{done ? '경기완료' : g.status === 'playing' ? '경기중' : g.status === 'off' ? '취소된 경기' : '경기전'}</h2>
        <div className="vsr">{sides.map((s, i) => <Fragment key={s}>{i === 1 && <strong>{done ? <><i className={dim(sides[0])}>{g.score[sides[0]]}</i>:<i className={dim(sides[1])}>{g.score[sides[1]]}</i></> : g.status === 'off' ? '취소' : g.time}</strong>}<div><Badge team={T(g[s])} size={60} light={g[s] === MY_TEAM} /><b title={T(g[s]).name}>{T(g[s]).name}</b><span>{s === 'home' ? '홈' : '원정'}</span></div></Fragment>)}</div>
        <p><b>{+g.date.slice(5, 7)}월 {+g.date.slice(8)}일 {dayOf(g.date)}요일{done ? ' ' + g.time : ''}</b><span>{g.status === 'off' ? g.why : g.venue}</span></p>
        {!done && g.status !== 'off' && <div className="btns">{sideOf(g, MY_TEAM) && <button className="pri" onClick={() => go(stepPath(g.seq, nextStep(w, coach)))}>{nextStep(w, coach)}</button>}<button disabled={!l.teams.some(t => t.id === g[sides[1]])} onClick={() => go(`scout/${g[sides[1]]}`)}>{sideOf(g, MY_TEAM) ? '상대' : T(g[sides[1]]).name} 보기</button></div>}
      </section>
      {done && <Card flush><Scroll><table className="inn"><thead><tr><th />{Array.from({ length: n }, (_, i) => <th key={i}>{i + 1}</th>)}<th className="tot">점수</th><th className="tot">안타</th></tr></thead>
          <tbody>{(['away', 'home'] as Side[]).map(s => <tr key={s}><td>{T(g[s]).name}</td>{Array.from({ length: n }, (_, i) => <td key={i}>{g.innings[s][i] ?? '-'}</td>)}<td className="tot">{g.score[s]}</td><td className="tot">{hits(s)}</td></tr>)}</tbody></table></Scroll></Card>}</div>
      {done && <>
        <div className="bar"><Tabs items={['타자', '투수'] as const} value={k} onChange={setK} /></div>
        <div className={'grid teams' + (k === '투수' ? ' pit' : '')}>{sides.map(s => (
          <Card key={s + k} title={T(g[s]).name} flush>
            {k === '타자'
              ? <StatTable rows={g.bat[s]} cols={BOX_BAT} rank={false} rowKey={r => r.name + r.no} name={r => <Nm p={r} sub={r.pos} />} me={isMe(s)} onRow={r => go('player/' + encodeURIComponent(playerKey(g[s], r)))} />
              : <StatTable rows={g.pit[s]} cols={BOX_PIT} rank={false} rowKey={r => r.name + r.no} name={r => <Nm p={r} sub={r.dec || r.role} />} me={isMe(s)} onRow={r => go('player/' + encodeURIComponent(playerKey(g[s], r)) + '/투구')} />}
          </Card>
        ))}</div>
      </>}
      {sideOf(g, MY_TEAM) && <Plan key={g.date + g.time + g.status} g={g} go={go} />}
      {sideOf(g, MY_TEAM) && <SavedLineup seq={g.seq} w={w} go={go} done={done} />}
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
      <table className="vs"><thead><tr><th />{order.map(t => <th key={t} aria-label={T(t).name}><Badge team={T(t)} size={24} /></th>)}</tr></thead>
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
        <tbody>{rows.map(s => (
          <tr key={s.team} className={'go' + (s.team === MY_TEAM ? ' me' : '')} onClick={() => open(s)}>
            <td className="rk"><span className={s.g && s.rank <= 3 ? 'm m' + s.rank : ''}>{s.g ? s.rank : '-'}</span></td>
            <td className="tl"><button className="tmc" onClick={e => { e.stopPropagation(); open(s) }}><Badge team={T(s.team)} size={32} /><span><b>{T(s.team).name}</b><small className="mo">{s.w}승 {s.l}패 {s.d}무</small></span></button></td>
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
      <section className="hero who" style={{ backgroundColor: T(team).color, color: team === MY_TEAM ? '#0F3A2D' : '#fff' }}><Shield text={T(team).short} /><div><h2>{T(team).name}</h2><span>{st.g ? `${st.rank}위, 승점 ${st.pts}` : '경기 전'}</span><span>{st.w}승 {st.l}패 {st.d}무</span></div>{st.form.length > 0 && <div className="pform"><span>최근 5경기</span><Form form={st.form} /></div>}</section>
      <div className="grid three">
        <Card title="조심할 타자"><ol className="thr">{t.bats.slice(0, 4).map(b => <Row key={b.key} lead={<i className="no">{b.no}</i>} title={b.name} sub={`${b.pos} ${b.h}안타 ${b.hr}홈런 ${b.sb}도루`} value={f3(b.ops)} note="OPS" onClick={() => go('player/' + encodeURIComponent(b.key))} />)}</ol></Card>
        <Card title="나올 투수"><ol className="thr">{t.pits.slice(0, 4).map(p => <Row key={p.key} lead={<i className="no">{p.no}</i>} title={p.name} sub={`${ip(p.outs)}이닝, ${p.so}삼진, 4사구 ${p.bb}`} value={f2(p.era)} note="방어율" onClick={() => go('player/' + encodeURIComponent(p.key) + '/투구')} />)}</ol></Card>
        <Card title="경기당"><table className="cmp"><thead><tr><th /><th>{T(team).name}</th><th>리그</th></tr></thead><tbody>{rows.map(([n, a, b]) => <tr key={n}><td>{n}</td><td><b>{a.toFixed(1)}</b></td><td>{b.toFixed(1)}</td></tr>)}</tbody></table></Card>
      </div>
      {team !== MY_TEAM && h2h.length > 0 && <Card title="우리와 맞대결"><ul className="gl">{h2h.map(g => <GameRow key={g.seq} g={g} team={MY_TEAM} go={go} />)}</ul></Card>}
      <Card flush><Tabs items={['타자', '투수'] as const} value={k} onChange={setK} /><PlayersTable team={team} kind={k} go={go} /></Card>
    </div>
  )
}
