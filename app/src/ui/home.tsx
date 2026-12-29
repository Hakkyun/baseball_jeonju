import { useMemo, useState } from 'react'
import { batting, cmpGame, doneGames, f2, f3, ip, otherSide, pitching, resultOf, sideOf, standings } from '../core/stats'
import type { Game } from '../core/types'
import { nowOf } from '../core/clock'
import { MY_TEAM } from '../core/sample'
import { useStored } from './store'
import { FieldMap } from './field'
import { Badge, Card, dayOf, daysTo, GameRow, md, More, useLeague, useTeam } from './bits'
import { type Go } from './screens'
import { useCan, useMyKey, useRoster } from './team'
import { nextStep, starters, stepPath, useWeek } from './week'

interface Memo { id: number | string; text: string; date: string }
/** 팀 공지. 접었을 때는 늘 한 줄. 로그인이 생기면 팀이 같이 본다. */
function Notice() {
  const l = useLeague()
  const [raw, setRaw] = useStored<unknown>('notice', []), [rawText, setText] = useStored<unknown>('notice-draft', null)
  const ok = (v: unknown): Memo[] => (Array.isArray(v) ? v.filter(m => typeof m?.text === 'string' && typeof m?.date === 'string') : [])
  // 저절로 올라간 일정 공지는 그 경기가 남아 있는 동안만 보인다
  const today = nowOf(l).slice(0, 10), now = (m: Memo) => typeof m.id !== 'string' || l.games.some(g => `g${g.seq}` === m.id && g.status !== 'done' && (g.date >= today || m.date === today))
  const all = ok(raw).filter(now), setAll = (f: (a: Memo[]) => Memo[]) => setRaw((v: unknown) => f(ok(v))), text = typeof rawText === 'string' ? rawText : null
  const [open, setOpen] = useState(false)
  const put = () => { const t = text!.trim(); if (t) setAll(a => [{ id: Date.now(), text: t, date: nowOf(l).slice(0, 10) }, ...a]); setText(null) }
  const last = all[0], coach = useCan()('공지')
  return (
    <section className="card note">
      <header><h2>공지</h2>{last ? <button className="one" aria-expanded={open} onClick={() => setOpen(!open)}><b>{open ? '' : last.text}</b><small>{open ? '접기' : all.length > 1 ? `외 ${all.length - 1}건` : md(last.date)}</small></button> : <span className="one none">없음</span>}{coach && <button className="more" onClick={() => setText(text ?? '')}>쓰기</button>}</header>
      {coach && text !== null && <div className="nw"><textarea aria-label="공지" rows={2} value={text} onChange={e => setText(e.target.value)} /><div className="btns"><button className="pri" disabled={!text.trim()} onClick={put}>올리기</button><button onClick={() => setText(null)}>닫기</button></div></div>}
      {open && last && <ul>{all.map(m => <li key={m.id}><p>{m.text}<small>{md(m.date)}</small></p>{coach && <button aria-label="공지 삭제" onClick={() => setAll(a => a.filter(x => x.id !== m.id))}>삭제</button>}</li>)}</ul>}
    </section>
  )
}

/** 최근 경기의 선발을 수비 자리에 놓는다. 자리를 모르면 타순으로 적는다. */
function Starters({ g, go }: { g?: Game; go: Go }) {
  const T = useTeam(), { by } = useRoster()
  const lu = g && starters(g), name = (k: string) => by(k)?.name ?? ''
  const rows = lu ? [...lu.slots.map((s, i) => [String(i + 1), name(s.key)]), ...(lu.pitcher ? [['투', name(lu.pitcher)]] : [])] : []
  return (
    <Card title="최근 선발" cls="h-sp" right={g && <More onClick={() => go(`game/${g.seq}`)}>{`${md(g.date)} ${T(g[otherSide(sideOf(g, MY_TEAM)!)]).name}`}</More>}>
      {!lu ? <p className="empty">끝난 경기 없음</p> : lu.slots.every(s => !s.key || s.pos) ? <FieldMap small lu={lu} name={name} /> : <ol className="nine">{rows.map(([n, who]) => <li key={n}><i>{n}</i><b>{who}</b></li>)}</ol>}
    </Card>
  )
}

export function Home({ go }: { go: Go }) {
  const l = useLeague(), T = useTeam(), MY_KEY = useMyKey()
  const table = useMemo(() => standings(l), [l]), mine = l.games.filter(g => sideOf(g, MY_TEAM)).sort(cmpGame)
  const ahead = mine.filter(g => g.status !== 'done' && g.date >= l.today), next = ahead[0]
  const recent = mine.filter(g => g.status === 'done').reverse()
  const my = table.find(s => s.team === MY_TEAM)!
  const bats = useMemo(() => batting(l.games, MY_TEAM), [l]), pits = useMemo(() => pitching(l.games, MY_TEAM), [l])
  const b = bats.find(x => x.key === MY_KEY), p = pits.find(x => x.key === MY_KEY)
  const opp = next && next[otherSide(sideOf(next, MY_TEAM)!)], outside = !!opp && !table.some(s => s.team === opp)
  const vs = { 승: 0, 패: 0, 무: 0 }
  if (opp) recent.filter(g => sideOf(g, opp)).forEach(g => vs[resultOf(g, MY_TEAM)!]++)
  const met = (['승', '패', '무'] as const).filter(r => vs[r]).map(r => vs[r] + r).join(' ')
  const w = useWeek(next), can = useCan(), coach = can('라인업'), toMe = 'player/' + encodeURIComponent(MY_KEY)
  const left = next ? daysTo(l.today, next.date) : 0
  const from = Math.max(0, Math.min(table.indexOf(my) - 2, table.length - 5))
  const lead = useMemo(() => {
    const n = doneGames(l).filter(g => sideOf(g, MY_TEAM)).length
    const top = <R extends { key: string; name: string }>(rows: R[], val: (r: R) => number | null, show: (r: R) => string, dir = -1) =>
      rows.filter(r => val(r) !== null).sort((a, b) => (val(a)! - val(b)!) * dir).slice(0, 5).map(r => [r.key, r.name, show(r)] as const)
    return [
      ['타율', top(bats.filter(r => r.pa >= n * 1.5), r => r.avg, r => f3(r.avg))],
      ['타점', top(bats, r => r.rbi, r => String(r.rbi))],
      ['방어율', top(pits.filter(r => r.outs >= n), r => r.era, r => f2(r.era), 1)],
      ['탈삼진', top(pits, r => r.so, r => String(r.so))],
    ] as const
  }, [l, bats, pits])
  if (!my) return <Card><p className="empty">팀 기록 없음</p></Card>
  const long = (n: string) => ([...n].reduce((a, c) => a + (c > '\u1100' ? 2 : 1), 0) > 18 ? 'long' : '')
  const off = next?.status === 'off', after = ahead.find(g => g.status !== 'off')
  const side = (id: string, light?: boolean) => { const s = table.find(x => x.team === id); return <div><Badge team={T(id)} size={60} light={light} /><b className={long(T(id).name)} title={T(id).name}>{T(id).name}</b><span>{!s ? '리그 밖' : s.g ? `${s.rank}위` : '경기 전'}</span></div> }
  return (
    <div className="home">
      {next && opp ? <section className="hero next">
        <h2>{off ? '취소된 경기' : '다음 경기'}</h2>
        <div className="vsr">{side(MY_TEAM, true)}<strong className="dday">{off ? '취소' : left === 0 ? '오늘' : `D-${left}`}</strong>{side(opp)}</div>
        <p><b>{+next.date.slice(5, 7)}월 {+next.date.slice(8)}일 {dayOf(next.date)}요일 {next.time}</b><span>{off ? next.why : next.venue}{!off && met && <i>올해 맞대결 {met}</i>}</span></p>
        <div className="btns">{off ? <><button className="pri" onClick={() => go(`game/${next.seq}`)}>{can('경기') ? '새 날짜 잡기' : '경기 보기'}</button><button disabled={!after} onClick={() => after && go(`lineup/${after.seq}`)}>다음 경기</button></> : <><button className="pri" onClick={() => go(stepPath(next.seq, nextStep(w, coach)))}>{nextStep(w, coach)}</button>{outside ? <button onClick={() => go(`game/${next.seq}`)}>경기 보기</button> : <button onClick={() => go(`scout/${opp}`)}>상대 보기</button>}</>}</div>
      </section> : <section className="hero next">
        <h2>{l.season} 시즌</h2>
        <div className="fin"><Badge team={T(MY_TEAM)} size={60} light /><strong>{my.g ? `${my.rank}위` : '경기 전'}</strong></div>
        <p><b>{my.w}승 {my.l}패 {my.d}무, 승점 {my.pts}</b><span>득점 {my.rs}<i>실점 {my.ra}</i></span></p>
        <div className="btns">{can('경기') && !mine.length ? <button className="pri" onClick={() => go('games/남은 경기')}>경기 넣기</button> : <button className="pri" onClick={() => go('standings')}>순위 보기</button>}<button onClick={() => go('games')}>경기 보기</button></div>
      </section>}
      <Notice />
      <Card title="내 기록" cls="h-me" right={<More onClick={() => go(toMe)} />}>
        <div className="duo">
          <button onClick={() => go(toMe)}><small>타율</small><strong>{b ? f3(b.avg) : '-'}</strong><span>{b ? `${b.h}안타 ${b.rbi}타점` : '출전 없음'}</span><span>{b ? `OPS ${f3(b.ops)}` : ''}</span></button>
          <button onClick={() => go(toMe + '/투구')}><small>방어율</small><strong>{p ? f2(p.era) : '-'}</strong><span>{p ? `${ip(p.outs)}이닝 ${p.so}삼진` : '등판 없음'}</span><span>{p ? `${p.w}승 ${p.l}패` : ''}</span></button>
        </div>
      </Card>
      <Card title="최근 경기" cls="h-re" right={<More onClick={() => go('games')} />}>
        <ul>{recent.slice(0, 4).map(g => <GameRow key={g.seq} g={g} team={MY_TEAM} go={go} />)}</ul>{!recent.length && <p className="empty">끝난 경기 없음</p>}
      </Card>
      <Card title="순위" cls="h-st" right={<More onClick={() => go('standings')} />}>
        <table className="mt"><thead><tr><th /><th className="tl">팀</th><th>승</th><th>패</th><th>무</th><th>승점</th></tr></thead>
          <tbody>{table.slice(from, from + 5).map(s => { const open = () => go(s.team === MY_TEAM ? 'squad' : `scout/${s.team}`); return (
            <tr key={s.team} className={s.team === MY_TEAM ? 'me' : ''} onClick={open}><td>{s.g ? s.rank : ''}</td><td className="tl"><button onClick={e => { e.stopPropagation(); open() }}><Badge team={T(s.team)} size={26} /><b>{T(s.team).name}</b></button></td><td>{s.w}</td><td>{s.l}</td><td>{s.d}</td><td><b>{s.pts}</b></td></tr>
          ) })}</tbody></table>
      </Card>
      <Starters g={recent[0]} go={go} />
      <Card title="남은 경기" cls="h-la wideonly" right={<More onClick={() => go('games')} />}>
        <ul>{ahead.slice(1, 5).map(g => <GameRow key={g.seq} g={g} team={MY_TEAM} go={go} />)}</ul>{ahead.length < 2 && <p className="empty">남은 경기 없음</p>}
      </Card>
      <Card title="팀 선두" cls="h-le wideonly">
        <div className="lead">{lead.map(([label, rows]) => <div key={label}><h3>{label}</h3>{!rows.length && <p>기록 없음</p>}<ol>{rows.map(([key, name, v]) => <li key={key} className={key === MY_KEY ? 'me' : ''}><button onClick={() => go('player/' + encodeURIComponent(key) + (label === '방어율' || label === '탈삼진' ? '/투구' : ''))}><b>{name}</b><em>{v}</em></button></li>)}</ol></div>)}</div>
      </Card>
    </div>
  )
}
