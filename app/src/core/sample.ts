import type { BatLine, Game, League, PitLine, Side, Team } from './types'
import { emptyMoney, type Money } from './dues'
import { POSITIONS } from './lineup'
import type { Votes } from './vote'

/** 화면을 채우는 예시 리그. 우리 팀을 뺀 팀 이름과 선수, 기록은 전부 지어낸 것이다. */
export const TEAMS: Team[] = [
  { id: 'rs', name: 'Rising Star', short: 'RS', color: '#35CE9C' },
  { id: 'bd', name: '만루클럽', short: '만', color: '#8B5E3C' },
  { id: 'ng', name: '주말전사', short: '주', color: '#2C3E70' },
  { id: 'im', name: '늦잠야구단', short: '늦', color: '#2F7359' },
  { id: 'ms', name: '직구본능', short: '직', color: '#C24B4B' },
  { id: 'ss', name: '투아웃 이후', short: '투', color: '#6B4FA0' },
  { id: 'yg', name: '번트왕', short: '번', color: '#8F5C1E' },
  { id: 'sn', name: '홈스틸', short: '홈', color: '#3B6FB0' },
]
export const MY_TEAM = 'rs'
export const ME = { team: MY_TEAM, name: '변학균', no: '41' }

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface P { name: string; no: string; pos: string; eye: number; con: number; pow: number; spd: number; arm: number }
const SUR = '김이박최정강조윤장임한오서신권황안송류홍'.split('')
const G1 = '도준상민재성현우태진영동승지경'.split('')
const G2 = '현서민호진우석훈규환준혁수철'.split('')

function roster(r: () => number, team: number, level: number, names: Set<string>): P[] {
  const nos = new Set<string>(team === 0 ? ['41'] : [])
  return Array.from({ length: 14 }, (_, i) => {
    let name = '', no = ''
    do name = SUR[(r() * SUR.length) | 0] + G1[(r() * G1.length) | 0] + G2[(r() * G2.length) | 0]
    while (names.has(name) || name[1] === name[2])
    names.add(name)
    do no = String(1 + ((r() * 98) | 0)); while (nos.has(no))
    nos.add(no)
    const v = () => level + (r() - 0.5) * 0.9
    const me = team === 0 && i === 9
    return {
      name: me ? ME.name : name, no: me ? ME.no : no,
      pos: POSITIONS[i % 9], eye: v(), con: v() + (i < 9 ? 0.15 : -0.1), pow: v(), spd: v(), arm: [0, 9, 10].includes(i) ? v() + 0.25 : -1,
    }
  })
}

type Out = 'so' | 'gb' | 'fb' | 'bb' | 'hbp' | '1b' | '2b' | '3b' | 'hr' | 'e' | 'sf'
const WORD: Record<Out, string[]> = {
  so: ['삼진'], gb: ['유땅', '2땅', '3땅', '투땅', '1땅'], fb: ['중플', '좌플', '우플', '2플'], bb: ['볼넷'], hbp: ['사구'],
  '1b': ['좌안', '중안', '우안', '유안'], '2b': ['좌2루타', '중2루타', '우2루타'], '3b': ['중3루타', '우3루타'], hr: ['좌홈런', '중홈런'], e: ['유실', '3실', '2실'], sf: ['중희비', '좌희비'],
}

function play(r: () => number, seq: number, date: string, time: string, venue: string, ht: P[], at: P[], home: string, away: string): Game {
  const mk = (ps: P[]) => {
    const starters = ps.slice(0, 9)
    // 투수를 맡는 백업(9, 10번)이 자주 선발로 나온다
    const sp = [ps[0], ps[9], ps[10]][(r() * 3) | 0]
    const field = sp === ps[0] ? starters : [sp, ...starters.slice(1)]
    if (r() < 0.45) field[8] = ps[11 + ((r() * 3) | 0)]
    if (sp !== ps[9] && r() < 0.7) field[6] = ps[9]
    if (sp !== ps[0] && r() < 0.7) field[5] = ps[0]
    const order = [...field].sort((a, b) => b.con + b.spd * 0.3 - (a.con + a.spd * 0.3))
    const posOf = new Map(field.map((p, i) => [p, POSITIONS[i] as string]))
    // 구원은 그날 수비에 나온 선수끼리 자리를 바꿔 맡는다
    const pen = [ps[9], ps[10], ps[0]].filter(p => p !== sp && field.includes(p))
    const lines = new Map<P, BatLine>(order.map((p, i) => [p, { order: i + 1, name: p.name, no: p.no, pos: posOf.get(p)!, pa: 0, ab: 0, h: 0, rbi: 0, r: 0, sb: 0, d: 0, t: 0, hr: 0, bb: 0, hbp: 0, so: 0, sf: 0, plays: [] }]))
    const line = (p: P, role: PitLine['role']): PitLine => ({ name: p.name, no: p.no, role, dec: '', outs: 0, bf: 0, np: 0, h: 0, hr: 0, bb: 0, so: 0, r: 0, er: 0 })
    return { order, lines, pen, next: 0, cur: sp, pits: [line(sp, '선발')], line, inn: [] as (number | null)[], score: 0 }
  }
  const T = { home: mk(ht), away: mk(at) }
  let lead: Side | null = null
  let wp: PitLine | null = null, lp: PitLine | null = null
  const last = r() < 0.75 ? 5 : 6
  const half = (bs: Side, inning: number) => {
    const b = T[bs], fs: Side = bs === 'home' ? 'away' : 'home', f = T[fs]
    let outs = 0, runs = 0
    const bases: ({ p: P; by: PitLine; earned: boolean } | null)[] = [null, null, null]
    let ghost = 0 // 실책으로 늘어난 아웃: 이 뒤 점수는 비자책
    let o: Out = 'gb'
    const score = (x: { p: P; by: PitLine; earned: boolean }, rbi: BatLine | null) => {
      // 끝내기는 결승 주자까지만, 홈런이면 모두 들어온다
      if (bs === 'home' && inning >= last && b.score > f.score && o !== 'hr') return
      runs++; b.score++
      b.lines.get(x.p)!.r++
      x.by.r++
      if (x.earned && outs + ghost < 3) x.by.er++
      if (rbi) rbi.rbi++
      if (b.score > f.score && lead !== bs) { lead = bs; wp = b.pits[b.pits.length - 1]; lp = x.by }
      if (b.score === f.score) lead = null
    }
    while (outs < 3) {
      const cp = f.pits[f.pits.length - 1]
      if (f.pen.length && (cp.r >= 7 || cp.np > 85) && r() < 0.5) { f.cur = f.pen.shift()!; f.pits.push(f.line(f.cur, '구원')) }
      const pit = f.pits[f.pits.length - 1]
      const p = b.order[b.next % 9]; b.next++
      const L = b.lines.get(p)!
      const q = f.cur.arm
      // 도루
      if (bases[0] && !bases[1] && r() < 0.18 + bases[0].p.spd * 0.18) { b.lines.get(bases[0].p)!.sb++; bases[1] = bases[0]; bases[0] = null }
      const w: [Out, number][] = [
        ['bb', 0.13 + p.eye * 0.06 - q * 0.07], ['hbp', 0.03], ['so', 0.19 - p.con * 0.09 + q * 0.09],
        ['1b', 0.2 + p.con * 0.09 - q * 0.05], ['2b', 0.04 + p.pow * 0.035], ['3b', 0.008 + p.spd * 0.012], ['hr', 0.004 + Math.max(0, p.pow) * 0.02],
        ['e', 0.05], ['gb', 0.17], ['fb', 0.15],
      ]
      let x = r() * w.reduce((a, [, n]) => a + Math.max(0.003, n), 0)
      o = 'gb'
      for (const [k, n] of w) { x -= Math.max(0.003, n); if (x <= 0) { o = k; break } }
      if (o === 'fb' && bases[2] && outs < 2 && r() < 0.45) o = 'sf'
      pit.bf++; pit.np += 2 + ((r() * 4) | 0) + (o === 'bb' ? 2 : 0)
      L.pa++
      L.plays!.push(`${inning}회 ${WORD[o][(r() * WORD[o].length) | 0]}`)
      if (!['bb', 'hbp', 'sf'].includes(o)) L.ab++
      const me = { p, by: pit, earned: o !== 'e' }
      const force = () => {
        if (bases[0]) { if (bases[1]) { if (bases[2]) score(bases[2], L); bases[2] = bases[1] } bases[1] = bases[0] }
        bases[0] = me
      }
      const adv = (n: number, extra: number) => {
        for (let i = 2; i >= 0; i--) {
          const on = bases[i]
          if (!on) continue
          bases[i] = null
          let to = i + n + (r() < extra ? 1 : 0)
          while (to < 3 && bases[to]) to++
          if (to >= 3) score(on, o === 'e' ? null : L); else bases[to] = on
        }
      }
      switch (o) {
        case 'bb': L.bb++; pit.bb++; force(); break
        case 'hbp': L.hbp++; pit.bb++; force(); break
        case 'so': L.so++; pit.so++; outs++; pit.outs++; break
        case 'gb': case 'fb': outs++; pit.outs++; break
        case 'sf': L.sf++; outs++; pit.outs++; { const on = bases[2]!; bases[2] = null; score(on, L) } break
        case '1b': L.h++; pit.h++; adv(1, 0.45); bases[0] = me; break
        case '2b': L.h++; L.d++; pit.h++; adv(2, 0.5); bases[1] = me; break
        case '3b': L.h++; L.t++; pit.h++; adv(3, 0); bases[2] = me; break
        case 'hr': L.h++; L.hr++; pit.h++; pit.hr++; adv(3, 0); score(me, L); break
        case 'e': ghost++; adv(1, 0.2); bases[0] = me; break
      }
      if (bs === 'home' && inning >= last && b.score > f.score) break
    }
    b.inn.push(runs)
  }
  for (let i = 1; i <= last; i++) {
    half('away', i)
    if (i === last && T.home.score > T.away.score) { T.home.inn.push(null); break }
    if (i >= 4 && T.home.score - T.away.score >= 10) { T.home.inn.push(null); break }
    half('home', i)
    if (i >= 4 && i < last && Math.abs(T.home.score - T.away.score) >= 10) break
  }
  if (T.home.score !== T.away.score) {
    if (wp) (wp as PitLine).dec = '승'
    if (lp) (lp as PitLine).dec = '패'
    const win = T.home.score > T.away.score ? T.home : T.away
    const end = win.pits[win.pits.length - 1]
    if (win.pits.length > 1 && !end.dec && end.outs >= 3 && Math.abs(T.home.score - T.away.score) <= 3) end.dec = '세'
  }
  const bat = (t: typeof T.home) => t.order.map(p => t.lines.get(p)!)
  return {
    seq, date, time, venue, status: 'done', home, away,
    score: { home: T.home.score, away: T.away.score },
    innings: { home: T.home.inn, away: T.away.inn },
    bat: { home: bat(T.home), away: bat(T.away) }, pit: { home: T.home.pits, away: T.away.pits },
  }
}

const DATES = ['2026-03-22', '2026-03-29', '2026-04-05', '2026-04-12', '2026-04-19', '2026-04-26', '2026-05-03', '2026-05-10', '2026-05-17', '2026-05-24', '2026-05-31', '2026-06-07', '2026-06-14', '2026-06-21', '2026-06-28', '2026-07-05', '2026-07-12', '2026-07-19', '2026-07-26', '2026-08-23', '2026-09-06']
const VENUES = ['효자야구장', '솔내야구장', '필연야구장', '진안야구장']
const TIMES = ['08:00', '10:00', '12:00', '14:00']

/** 지어낸 살림. 금액, 계좌, 직책 모두 진짜가 아니다. */
function sampleMoney(keys: string[]): Money {
  const fee: number = 30000, till = (n: number, from = 0): number[] => Array.from({ length: 12 }, (_, i) => (i >= from && i < n ? fee : 0))
  const how = [till(7), till(0), till(7), till(6), till(7), till(7), till(12), till(5), till(7), till(7), till(7, 4), till(6), till(7), till(12)]
  how[4][2] = 20000; how[8][5] = 10000
  const spend = (id: number, date: string, item: string, amount: number) => ({ id, date, item, amount })
  return {
    ...emptyMoney(), fee, carry: 412000, bank: '예시은행', account: '000-0000-0000-00', holder: '예시 총무',
    paid: Object.fromEntries(keys.map((k, i) => [k, how[i] ?? till(7)])), exempt: keys.slice(1, 2),
    spends: [spend(1, '2026-02-14', '리그 참가비', 900000), spend(2, '2026-03-02', '유니폼', 260000), spend(3, '2026-03-22', '물·음료', 18500), spend(4, '2026-04-05', '구장 대여', 80000), spend(5, '2026-04-19', '물·음료', 21000), spend(6, '2026-05-03', '식사비', 154000), spend(7, '2026-05-17', '구장 대여', 80000), spend(8, '2026-06-07', '물·음료', 16800), spend(9, '2026-06-28', '식사비', 132000), spend(10, '2026-06-28', '리그비', 300000)],
    incomes: [{ id: 11, date: '2026-05-10', name: '찬조금', amount: 100000 }],
  }
}

export function sampleLeague(seed = 202, played = 15): League {
  const r = rng(seed)
  const names = new Set<string>([ME.name])
  const level = [0.35, 0.75, 0.65, 0.55, 0.5, 0.35, 0.2, -0.05]
  const ros = Object.fromEntries(TEAMS.map((t, i) => [t.id, roster(r, i, level[i], names)]))
  const games: Game[] = []
  const tids = TEAMS.map(t => t.id)
  DATES.forEach((date, week) => {
    // 원탁 방식: 8팀이 7주마다 한 번씩 만난다
    const k = week % 7
    const rot = [tids[0], ...tids.slice(1).map((_, i) => tids[1 + ((i + k) % 7)])]
    for (let i = 0; i < 4; i++) {
      const [a, b] = [rot[i], rot[7 - i]]
      const flip = (week + i) % 2 === 0
      const [home, away] = flip ? [a, b] : [b, a]
      const seq = 9000 + week * 4 + i
      const venue = VENUES[(i + week) % 4], time = TIMES[(i * 3 + week) % 4]
      if (week < played) games.push(play(r, seq, date, time, venue, ros[home], ros[away], home, away))
      else games.push({ seq, date, time, venue, status: 'before', home, away, score: { home: 0, away: 0 }, innings: { home: [], away: [] }, bat: { home: [], away: [] }, pit: { home: [], away: [] } })
    }
  })
  // 다음 경기 투표는 하던 중으로 채워 둔다. 나와 한 명은 아직 안 했다.
  const next = games.find(g => g.status === 'before' && (g.home === MY_TEAM || g.away === MY_TEAM))
  const others = ros[MY_TEAM].filter(p => p.name !== ME.name)
  const votes: Votes = Object.fromEntries(others.slice(0, -1).map((p, i, a) => [`${MY_TEAM}|${p.name}|${p.no}`, i === a.length - 1 ? 'X' : i === a.length - 2 ? '?' : 'O']))
  const ids = ros[MY_TEAM].map(p => `${MY_TEAM}|${p.name}|${p.no}`), money = sampleMoney(ids)
  const titles = { [ids[1]]: ['단장'], [ids[9]]: ['감독'], [ids[5]]: ['코치'], [ids[8]]: ['총무'] }, cast = { 감독: ids[9], 단장: ids[1], 총무: ids[8], 팀원: ids[13] }
  return { money, titles, cast, votes: next ? { [next.seq]: votes } : {}, season: 2026, name: '일요 5부', today: '2026-07-02', now: '2026-07-02T19:00', sample: true, teams: TEAMS, games, roster: ros[MY_TEAM].map(p => ({ name: p.name, no: p.no, pos: p.pos })) }
}
