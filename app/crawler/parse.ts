/**
 * jbsa 박스스코어 HTML → Game.
 * 칸의 위치가 아니라 머리글 이름으로 찾고, 조금이라도 모르겠으면 넣지 않고 멈춘다.
 * 진짜 페이지로는 아직 돌려 보지 못했다.
 */
import { parse, type HTMLElement } from 'node-html-parser'
import type { BatLine, Game, GameStatus, PitLine, Side } from '../src/core/types'

const clean = (s: string) => s.replace(/&nbsp;| /g, ' ').replace(/\s+/g, ' ').trim()
const same = (a: string, b: string) => a.replace(/\s/g, '').toLowerCase() === b.replace(/\s/g, '').toLowerCase()
/** 빈칸과 "-"는 0, 숫자가 아니면 오류 */
export function num(s: string): number {
  const t = clean(s)
  if (t === '' || t === '-') return 0
  if (!/^\d+$/.test(t)) throw new Error(`숫자가 아님: "${t}"`)
  return +t
}

interface Grid { head: string[]; rows: string[][] }
function grid(t: HTMLElement): Grid {
  const cell = (c: HTMLElement) => clean(parse(c.innerHTML.replace(/<br\s*\/?>/gi, ' / ')).text)
  const rows = t.querySelectorAll('tr').map(r => r.querySelectorAll('th,td').map(cell))
  return { head: (rows[0] ?? []).map(h => h.replace(/\s/g, '')), rows: rows.slice(1).filter(r => r.some(Boolean)) }
}
const has = (g: Grid, ...names: string[]) => g.head.some(h => names.includes(h))
function need(g: Grid, ...names: string[]): number {
  const i = g.head.findIndex(h => names.includes(h))
  if (i < 0) throw new Error(`"${names[0]}" 칸이 없음 (${g.head.join(', ')})`)
  return i
}

/** "변학균(41)" "변학균 41" "변학균". 그 밖의 꼴은 다른 선수가 될 수 있어 멈춘다. */
export function player(s: string) {
  const m = clean(s).match(/^([가-힣A-Za-z][가-힣A-Za-z .]*?)\s*(?:\(\s*(\d+)\s*\)|(\d+))?$/)
  if (!m) throw new Error(`선수 이름을 읽지 못함: "${clean(s)}"`)
  return { name: m[1].trim(), no: m[2] ?? m[3] ?? '' }
}
/** "3.1" "3 1/3" "3⅓" "2/3" → 아웃 수 */
export function outs(s: string): number {
  const t = clean(s).replace('⅓', ' 1/3').replace('⅔', ' 2/3').trim()
  const m = t.match(/^(?:(\d{1,2})(?:\.([0-2]))?|(?:(\d{1,2})\s+)?([12])\/3)$/)
  if (!m) throw new Error(`이닝을 읽지 못함: "${t}"`)
  return m[4] ? +(m[3] ?? 0) * 3 + +m[4] : +m[1] * 3 + +(m[2] ?? 0)
}
/** 진행 중이라는 말이 하나라도 있으면 끝난 것으로 보지 않는다 */
export function statusOf(s: string): GameStatus { return /경기\s*중|작성\s*중/.test(s) ? 'playing' : /경기\s*(완료|종료)/.test(s) ? 'done' : 'before' }

/** 회차 기록의 낱말. 모르는 낱말은 unknown에 모은다. */
export function readPlays(cells: string[]) {
  const o = { d: 0, t: 0, hr: 0, bb: 0, hbp: 0, so: 0, sf: 0, unknown: [] as string[] }
  for (const p of cells.flatMap(c => c.split(/[,/\n]/)).map(clean).filter(x => x && x !== '-')) {
    if (/홈런$/.test(p)) o.hr++
    else if (/3루타$/.test(p)) o.t++
    else if (/2루타$/.test(p)) o.d++
    else if (/^(볼넷|4구|고의\s?4구|고의사구)$/.test(p)) o.bb++
    else if (/^(사구|몸에 맞는 ?볼)$/.test(p)) o.hbp++
    else if (/^(삼진|낫아웃|스트라이크 ?낫아웃)$/.test(p)) o.so++
    else if (/희(생)?\s?(비|플)/.test(p)) o.sf++
    else if (!/(안|안타|땅|땅볼|플|플라이|직|직선타|실|실책|희번|희생번트|병살|병살타|야선|야수선택|파플)$/.test(p)) o.unknown.push(p)
  }
  return o
}

export interface Parsed { game: Game; unknown: string[] }
/** base의 home, away는 이닝 표에 적힌 팀 이름과 같아야 한다 (names로 id와 이름을 잇는다) */
export function parseGame(html: string, base: Pick<Game, 'seq' | 'date' | 'time' | 'venue' | 'home' | 'away'>, names: Record<string, string> = {}): Parsed {
  if (!/^\d{4}-\d\d-\d\d$/.test(base.date ?? '')) throw new Error('날짜가 없음')
  if (!base.home || !base.away || base.home === base.away) throw new Error('팀이 없음')
  const root = parse(html)
  const status = statusOf(root.text)
  const none = (): Record<Side, never[]> => ({ home: [], away: [] })
  if (status !== 'done') return { game: { ...base, status, score: { home: 0, away: 0 }, innings: none(), bat: none(), pit: none() }, unknown: [] }

  const grids = root.querySelectorAll('table').map(grid)
  const bats = grids.filter(g => has(g, '타수') && has(g, '안타'))
  const pits = grids.filter(g => has(g, '이닝') && has(g, '자책', '자책점'))
  const line = grids.find(g => has(g, '1', '1회') && has(g, 'R', '점수', '합계', '계') && !has(g, '타수'))
  if (bats.length !== 2 || pits.length !== 2 || !line || line.rows.length !== 2) throw new Error(`표를 찾지 못함: 타자 ${bats.length}, 투수 ${pits.length}, 이닝 ${line?.rows.length ?? 0}줄`)

  const label = (id: string) => names[id] ?? id
  const at = line.rows.map(r => (same(r[0], label(base.home)) ? 'home' : same(r[0], label(base.away)) ? 'away' : null))
  if (!at[0] || !at[1] || at[0] === at[1]) throw new Error(`이닝 표의 팀 "${line.rows.map(r => r[0]).join('", "')}"이 ${label(base.away)}, ${label(base.home)}와 다름`)
  // 타자 표와 투수 표는 이닝 표와 같은 순서라고 보고, checkGame이 점수와 안타로 다시 맞춰 본다
  const two = <T,>(f: (i: number) => T): Record<Side, T> => ({ home: f(at.indexOf('home')), away: f(at.indexOf('away')) })

  const unknown: string[] = []
  const batRows = (g: Grid): BatLine[] => {
    const c = { n: need(g, '선수명', '선수', '이름'), pos: need(g, '포지션', '수비', '위치'), pa: need(g, '타석'), ab: need(g, '타수'), h: need(g, '안타'), rbi: need(g, '타점'), r: need(g, '득점'), sb: need(g, '도루') }
    const inn = g.head.flatMap((h, i) => (/^\d+회?$/.test(h) ? [i] : []))
    if (!inn.length) throw new Error('타자 표에 회차 칸이 없음')
    const order = g.head.findIndex(h => ['타순', '순'].includes(h))
    return g.rows.filter(r => r[c.n] && !/^(합계|계|팀합계)$/.test(r[c.n])).map((r, i) => {
      const plays = inn.map(x => r[x] ?? '')
      const { unknown: u, ...x } = readPlays(plays)
      unknown.push(...u)
      return { order: (order >= 0 && num(r[order])) || i + 1, ...player(r[c.n]), pos: r[c.pos], pa: num(r[c.pa]), ab: num(r[c.ab]), h: num(r[c.h]), rbi: num(r[c.rbi]), r: num(r[c.r]), sb: num(r[c.sb]), ...x, plays: plays.filter(Boolean) }
    })
  }
  const pitRows = (g: Grid): PitLine[] => {
    const c = { n: need(g, '선수명', '선수', '이름', '투수'), dec: need(g, '결과', '승패'), ip: need(g, '이닝'), bf: need(g, '상대타자', '타자'), np: need(g, '투구수', '투구'), h: need(g, '피안타'), hr: need(g, '홈런', '피홈런'), bb: need(g, '4사구', '사사구'), so: need(g, '삼진', '탈삼진'), r: need(g, '실점'), er: need(g, '자책', '자책점') }
    return g.rows.filter(r => r[c.n] && !/^(합계|계|팀합계)$/.test(r[c.n])).map((r, i) => {
      const dec = clean(r[c.dec])
      if (!/^(|-|승|패|세|세이브|무)$/.test(dec)) throw new Error(`투수 결과를 읽지 못함: "${dec}"`)
      return { ...player(r[c.n]), role: i ? '구원' : '선발', dec: (/^[승패세]/.exec(dec)?.[0] ?? '') as PitLine['dec'], outs: outs(r[c.ip]), bf: num(r[c.bf]), np: num(r[c.np]), h: num(r[c.h]), hr: num(r[c.hr]), bb: num(r[c.bb]), so: num(r[c.so]), r: num(r[c.r]), er: num(r[c.er]) }
    })
  }
  const total = need(line, 'R', '점수', '합계', '계')
  const cols = line.head.flatMap((h, i) => (/^\d+회?$/.test(h) ? [i] : []))
  const innings = (i: number) => {
    const a = cols.map(c => (/^\d+$/.test(line.rows[i][c] ?? '') ? +line.rows[i][c] : null))
    while (a.length && a[a.length - 1] === null) a.pop()
    return a
  }
  return { game: { ...base, status, score: two(i => num(line.rows[i][total])), innings: two(innings), bat: two(i => batRows(bats[i])), pit: two(i => pitRows(pits[i])) }, unknown }
}

/** 일정 화면에서 경기 번호를 모은다 */
export function findSeqs(html: string): number[] {
  return [...new Set([...html.matchAll(/gameScheduleSeq=(\d+)/g)].map(m => +m[1]))]
}
