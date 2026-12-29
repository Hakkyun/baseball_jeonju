import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { League } from '../core/types'
import { MY_TEAM, sampleLeague } from '../core/sample'
import { Badge, LeagueCtx, Pick } from './bits'
import { Home } from './home'
import { BoxScore, Games, Player, Scout, Squad, Standings } from './screens'
import { Lineup } from './lineup'
import { Ledger } from './money'
import { RoleCtx, ROLES, type Role } from './week'
import { useStored } from './store'

const MENU = [
  ['', '홈', 'M4 11 12 4l8 7v9h-5v-6H9v6H4z'],
  ['squad', '선수단', 'M8 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2 20c0-4 2.500-6.500 6-6.500s6 2.500 6 6.500zM16 11a3 3 0 1 0-1-5.800M16 13.500c3.500 0 6 2.500 6 6.500h-5'],
  ['lineup', '라인업', 'M6 4h12v17H6zM9 2.500h6V6H9zM9 11h6M9 15h6'],
  ['games', '경기', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 5.500c3 3.500 3 9.500 0 13M18 5.500c-3 3.500-3 9.500 0 13'],
  ['standings', '순위', 'M4 20v-7h4v7zM10 20V5h4v15zM16 20v-10h4v10z'],
  ['money', '총무', 'M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7a2 2 0 0 1 2-2h10v2M20 11.500h-4a2 2 0 0 0 0 4h4'],
] as const
const TITLE: Record<string, string> = { '': 'Rising Star', squad: '선수단', lineup: '라인업', games: '경기', standings: '순위', money: '총무', player: '선수', game: '경기 기록', scout: '상대 보기' }
const PARENT: Record<string, string> = { player: 'squad', game: 'games', scout: 'standings' }

export const parse = (h: string) => h.replace(/^#?\/?/, '').split('/').map(x => { try { return decodeURIComponent(x) } catch { return x } })

const norm = (h: string) => { try { return decodeURIComponent(h) } catch { return h } }
const here = () => (typeof location === 'undefined' ? '' : location.hash.startsWith('#/') ? norm(location.hash.slice(2)) : '')
const depth = () => { try { return (history.state?.depth as number) ?? 0 } catch { return 0 } }

export function Screen({ path, go }: { path: string[]; go: (h: string) => void }) {
  const [a, b, c] = path
  switch (a) {
    case 'squad': return <Squad go={go} />
    case 'player': return <Player key={b} id={b} kind={c} go={go} />
    case 'games': return <Games go={go} />
    case 'game': return <BoxScore key={b} seq={+b} go={go} />
    case 'standings': return <Standings go={go} />
    case 'scout': return <Scout key={b} team={b} go={go} />
    case 'money': return <Ledger />
    case 'lineup': return <Lineup key={b + '/' + c} seq={b ? +b : undefined} want={c} go={go} />
    default: return <Home go={go} />
  }
}

export function App({ league, start }: { league?: League; start?: string }) {
  const data = useMemo(() => league ?? sampleLeague(), [league])
  // 주소가 기준이다. 주소를 못 바꾸는 창에서는 own에 쌓아 둔 길로 돌아간다.
  const [cur, setCur] = useState(() => (start === undefined ? here() : norm(start)))
  const own = useRef<string[]>([])
  // 로그인이 없는 예시에서만 보는 사람을 골라 본다
  const [as, setAs] = useStored<Role>('view-as', '감독'), role: Role = data.sample && ROLES.includes(as) ? as : '감독'
  const go = (to: string) => {
    const h = norm(to)
    if (h === cur) return
    own.current.push(cur)
    try { history.pushState({ depth: depth() + 1 }, '', '#/' + h) } catch { /* 아래 own으로 돌아간다 */ }
    setCur(h)
  }
  const back = () => {
    if (depth() > 0 && here() === cur) return history.back()
    const prev = own.current.pop() ?? PARENT[parse(cur)[0]] ?? ''
    try { history.replaceState({ depth: 0 }, '', '#/' + prev) } catch { /* 화면만 바꾼다 */ }
    setCur(prev)
  }
  useEffect(() => {
    const pop = () => { own.current.pop(); setCur(here()) }
    addEventListener('popstate', pop)
    return () => removeEventListener('popstate', pop)
  }, [])
  useEffect(() => { try { scrollTo(0, 0) } catch { /* 시험 환경 */ } }, [cur])
  const path = parse(cur)
  const root = path[0] in PARENT ? PARENT[path[0]] : path[0] in TITLE ? path[0] : ''
  const sub = path[0] in PARENT
  const ours = data.teams.find(t => t.id === MY_TEAM)
  // 머리 그림이 있는 화면은 폰에서 머리줄도 같은 색으로 잇는다
  const has = (id: string) => data.teams.find(t => t.id === id)
  const tint = !(path[0] in TITLE) || path[0] === '' ? '#35CE9C' : path[0] === 'game' && data.games.some(g => g.seq === +path[1]) ? '#35CE9C' : path[0] === 'scout' ? has(path[1])?.color : path[0] === 'player' ? has(path[1]?.split('|')[0])?.color : undefined
  const nav = (cls: string) => <nav className={cls}>{MENU.map(([id, label, d]) => <button key={id} aria-current={root === id ? 'page' : undefined} onClick={() => go(id)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={d} /></svg>{label}</button>)}</nav>
  return (
    <LeagueCtx.Provider value={data}><RoleCtx.Provider value={role}>
      <div className="app">
        <aside><b className="brand">{ours && <Badge team={ours} size={32} light />}Rising Star</b>{nav('side')}</aside>
        <div className="main">
          <header className={'top' + (tint ? ' tint' : '') + (root === '' ? ' first' : '')} style={tint ? { '--hb': tint, '--hf': tint === '#35CE9C' ? '#0F3A2D' : '#fff' } as CSSProperties : undefined}>{sub && <button aria-label="뒤로" onClick={back}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}<h1>{path[0] === 'game' && data.games.some(g => g.seq === +path[1] && g.status !== 'done') ? '경기' : TITLE[path[0]] ?? 'Rising Star'}</h1><span className={data.sample ? 'wideonly' : ''}>{data.season} {data.name}{data.sample ? ', 예시 기록' : ''}</span>{data.sample && <Pick className="as" aria-label="보는 사람" value={role} onChange={e => setAs(e.target.value as Role)}>{ROLES.map(r => <option key={r} value={r}>예시 {r} 화면</option>)}</Pick>}</header>
          <main><Screen path={path} go={go} /></main>
        </div>
        {nav('bottom')}
      </div>
    </RoleCtx.Provider></LeagueCtx.Provider>
  )
}
