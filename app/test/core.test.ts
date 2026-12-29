import { describe, expect, it } from 'vitest'
import { batRates, batting, checkGame, doneGames, f3, ip, pitRates, pitching, playerKey, playerLog, sideOf, standings, threats } from '../src/core/stats'
import { sampleLeague, MY_TEAM, ME } from '../src/core/sample'
import { crc32 } from 'node:zlib'
import { makeOrder, orderText, TEAM_FORM } from '../src/core/order'
import { fit } from '../src/ui/field'
import { nextVote, toVotes, voteState, voteWindow } from '../src/core/vote'
import { checkLineup, emptyLineup, reuse, POSITIONS } from '../src/core/lineup'

describe('예시 리그', () => {
  it('여러 씨앗에서 모든 박스스코어가 스스로 맞는다', () => {
    for (let s = 1; s <= 60; s++) for (const g of sampleLeague(s).games) expect(checkGame(g), `seed ${s} seq ${g.seq}`).toEqual([])
  })
  const l = sampleLeague()
  it('8팀이 21경기씩, 한 팀은 하루 한 경기', () => {
    for (const t of l.teams) {
      const mine = l.games.filter(g => sideOf(g, t.id))
      expect(mine).toHaveLength(21)
      expect(new Set(mine.map(g => g.date)).size).toBe(21)
    }
  })
  it('승패 투수는 이긴 쪽과 진 쪽에 한 명씩', () => {
    for (const g of doneGames(l)) {
      if (g.score.home === g.score.away) continue
      const win = g.score.home > g.score.away ? 'home' : 'away'
      expect(g.pit[win].filter(p => p.dec === '승')).toHaveLength(1)
      expect(g.pit[win === 'home' ? 'away' : 'home'].filter(p => p.dec === '패')).toHaveLength(1)
    }
  })
  it('아웃 수는 이닝을 넘지 않고 자책은 실점을 넘지 않는다', () => {
    for (const g of doneGames(l)) for (const s of ['home', 'away'] as const) for (const p of g.pit[s]) { expect(p.er).toBeLessThanOrEqual(p.r); expect(p.h + p.bb + p.so).toBeLessThanOrEqual(p.bf) }
  })
  it('시즌 합계는 경기별 합과 같다', () => {
    const key = playerKey(MY_TEAM, ME)
    const me = batting(l.games).find(b => b.key === key)!
    const log = playerLog(l, key).filter(x => x.bat)
    expect(me.g).toBe(log.length)
    expect(me.h).toBe(log.reduce((a, x) => a + x.bat!.h, 0))
    const mp = pitching(l.games).find(b => b.key === key)!
    expect(mp.outs).toBe(playerLog(l, key).reduce((a, x) => a + (x.pit?.outs ?? 0), 0))
  })
  it('순위: 승과 패의 수가 같고 승차 1위는 0', () => {
    const s = standings(l)
    expect(s.reduce((a, r) => a + r.w, 0)).toBe(s.reduce((a, r) => a + r.l, 0))
    expect(Math.min(...s.map(r => r.gb))).toBe(0)
    for (let i = 1; i < s.length; i++) expect(s[i].pts).toBeLessThanOrEqual(s[i - 1].pts)
    for (const r of s) expect(r.pts).toBe(r.w * 3 + r.d)
  })
  it('끝내기는 결승 주자까지, 콜드로 앞선 홈은 말 공격을 하지 않는다', () => {
    let seen = 0
    for (let s = 1; s <= 60; s++) for (const g of doneGames(sampleLeague(s))) {
      const last = g.innings.home.length === g.innings.away.length ? g.innings.home[g.innings.home.length - 1] : null
      const before = g.score.home - (last ?? 0)
      const outs = g.pit.away.reduce((a, p) => a + p.outs, 0)
      if (last !== null && g.score.home > g.score.away && outs < g.innings.home.filter(x => x !== null).length * 3) {
        seen++
        expect(before).toBeLessThanOrEqual(g.score.away)
        if (g.score.home > g.score.away + 1) expect(g.bat.home.some(b => b.plays!.some(p => p.includes('홈런')))).toBe(true)
      }
      expect(new Set(g.bat.home.map(b => b.name + b.no)).size).toBe(9)
      for (const x of ['home', 'away'] as const) for (const p of g.pit[x]) expect(g.bat[x].some(b => b.name === p.name)).toBe(true)
    }
    expect(seen).toBeGreaterThan(20)
  })
  it('승차는 음수가 되지 않는다', () => { for (let s = 1; s <= 200; s++) for (const r of standings(sampleLeague(s))) expect(r.gb).toBeGreaterThanOrEqual(0) })
  it('스카우팅은 타석이 적은 선수를 빼고 OPS 순', () => {
    const t = threats(l, 'bd')
    expect(t.bats.length).toBeGreaterThan(4)
    for (const b of t.bats) expect(b.pa).toBeGreaterThanOrEqual(t.games * 1.5)
  })
})

describe('계산식', () => {
  it('타율 출루율 장타율', () => {
    const x = batRates({ pa: 12, ab: 10, h: 4, rbi: 0, r: 0, sb: 0, d: 1, t: 0, hr: 1, bb: 1, hbp: 0, so: 0, sf: 1 })
    expect(f3(x.avg)).toBe('.400'); expect(f3(x.obp)).toBe('.417'); expect(f3(x.slg)).toBe('.800')
  })
  it('방어율은 7이닝 기준', () => {
    // 옛 화면의 6경기 합: 31아웃, 자책 20
    expect(pitRates({ outs: 31, bf: 69, np: 251, h: 30, hr: 0, bb: 16, so: 11, r: 41, er: 20 }).era!.toFixed(2)).toBe('13.55')
  })
  it('이닝 표기와 0으로 나누기', () => { expect(ip(4)).toBe('1.1'); expect(ip(9)).toBe('3.0'); expect(f3(null)).toBe('-') })
})

describe('라인업', () => {
  const nine = POSITIONS.slice(0, 9).map((pos, i) => ({ key: `p${i}`, pos }))
  it('빈 라인업', () => expect(checkLineup(emptyLineup(1))[0]).toContain('9자리'))
  it('아홉 자리가 맞으면 통과', () => expect(checkLineup({ ...emptyLineup(1), slots: nine })).toEqual([]))
  it('겹침과 빠짐을 잡는다', () => {
    const r = checkLineup({ ...emptyLineup(1), slots: nine.map((s, i) => (i === 1 ? { ...s, pos: '1루' as const } : s)) })
    expect(r).toEqual(['1루 겹침', '포수 없음'])
  })
  it('지명타자를 쓰면 투수를 따로 적는다', () => {
    const slots = nine.map((s, i) => (i === 0 ? { ...s, pos: '지명' as const } : s))
    expect(checkLineup({ ...emptyLineup(1), slots })).toEqual(['투수 없음'])
    expect(checkLineup({ ...emptyLineup(1), slots, pitcher: 'x' })).toEqual([])
  })
})

describe('오더 엑셀', () => {
  const who = (k: string) => (k ? { name: k, no: k === '가' ? '07' : '10', pos: '투수' } : undefined)
  const game = { team: 'Rising Star', opponent: '만루<클럽>', home: true, date: '2026-07-05', day: '일', time: '14:00', venue: '진안야구장' }
  const lu = { gameSeq: 1, slots: [{ key: '가', pos: '지명' as const }, { key: '=나&', pos: '포수' as const }], pitcher: '다', memo: '메모\n둘째 줄' }
  it('아홉 자리와 투수를 담고 글자 복사와 내용이 같다', () => {
    const o = makeOrder(lu, game, who, [])
    expect(o.batters).toHaveLength(9)
    expect(o.pitcher).toEqual({ name: '다', no: '10', pos: '투수' })
    expect(orderText(o)).toBe('Rising Star 오더\n7월 5일 (일) 14:00 진안야구장\n상대 만루<클럽>\n\n1. 가 지명\n2. =나& 포수\n투수 다\n\n메모\n둘째 줄')
    expect('pitcher' in makeOrder({ ...lu, slots: [] }, game, who, [])).toBe(false)
  })
  it('zip 안의 글자와 검사값이 맞다', () => {
    const b = TEAM_FORM.make(makeOrder(lu, game, who, [{ name: '라', no: '3', pos: '우익' }]))
    const d = new DataView(b.buffer), files: Record<string, string> = {}
    let p = 0
    while (d.getUint32(p, true) === 0x04034b50) {
      const n = d.getUint32(p + 18, true), w = d.getUint16(p + 26, true), name = new TextDecoder().decode(b.slice(p + 30, p + 30 + w)), data = b.slice(p + 30 + w, p + 30 + w + n)
      expect(crc32(data)).toBe(d.getUint32(p + 14, true))
      files[name] = new TextDecoder().decode(data); p += 30 + w + n
    }
    expect(Object.keys(files)).toHaveLength(7)
    expect(files['xl/sharedStrings.xml']).toContain('=나&amp;')
    expect(files['xl/sharedStrings.xml']).toContain('만루&lt;클럽&gt;')
    expect(files['xl/sharedStrings.xml']).toContain('>07<')
    expect(files['xl/worksheets/sheet1.xml']).not.toContain('<f>')
  })
  it('감독이 대신 누를 때마다 참석, 불참, 미정, 안 함으로 돈다', () => {
    let v = toVotes(['a']); expect(v).toEqual({ a: 'O' })
    for (const want of [{ a: 'X' }, { a: '?' }, {}, { a: 'O' }]) { v = nextVote(v, 'a'); expect(v).toEqual(want) }
    expect(toVotes(null)).toEqual({}); expect(toVotes({ a: 'O', b: 1, c: '?' })).toEqual({ a: 'O', c: '?' })
  })
})

describe('투표 여닫기', () => {
  const g = { date: '2026-07-05', time: '14:00', status: 'before' }
  it('일요일 경기는 월요일에 열고 금요일 밤에 닫는다', () => {
    expect(voteWindow('2026-07-05')).toEqual({ open: '2026-06-29T00:00', close: '2026-07-03T23:59' })
    expect(voteState(g, '2026-06-28T23:59')).toBe('before')
    expect(voteState(g, '2026-06-29T00:00')).toBe('open')
    expect(voteState(g, '2026-07-03T23:59')).toBe('open')
    expect(voteState(g, '2026-07-04T00:00')).toBe('closed')
  })
  it('어느 요일 경기든 열린 뒤 경기 전날까지는 닫힌다', () => {
    for (let i = 0; i < 14; i++) {
      const date = new Date(Date.UTC(2026, 11, 25 + i)).toISOString().slice(0, 10), w = voteWindow(date)
      expect(w.open < w.close).toBe(true); expect(w.close.slice(0, 10) < date).toBe(true); expect(new Date(w.open + 'Z').getUTCDay()).toBe(1)
    }
  })
  it('감독이 손으로 여닫아도 경기가 시작하면 닫힌다', () => {
    expect(voteState(g, '2026-07-02T10:00', { to: 'closed', at: '2026-07-01T10:00' })).toBe('closed')
    const early = { to: 'open' as const, at: '2026-07-01T10:00' }, late = { to: 'open' as const, at: '2026-07-04T09:00' }
    expect(voteState(g, '2026-07-03T10:00', early)).toBe('open')
    expect(voteState(g, '2026-07-04T10:00', early)).toBe('closed')
    expect(voteState(g, '2026-07-04T10:00', late)).toBe('open')
    expect(voteState(g, '2026-07-05T14:00', late)).toBe('closed')
    expect(voteState({ ...g, status: 'done' }, '2026-07-02T10:00', { to: 'open', at: '2026-07-01T10:00' })).toBe('closed')
  })
})
it('지난 라인업에서 못 오는 사람의 자리는 수비만 남긴다', () => {
  const from = { gameSeq: 1, slots: [{ key: 'a', pos: '투수' as const }, { key: 'b', pos: '포수' as const }], pitcher: '', memo: '지난 메모' }
  expect(reuse(from, 2, k => k === 'a')).toEqual({ gameSeq: 2, slots: [{ key: 'a', pos: '투수' }, { key: '', pos: '포수' }], pitcher: '', memo: '' })
  expect(checkLineup(reuse(from, 2, k => k === 'a'))[0]).toBe('타순 8자리 비어 있음')
})
it('긴 이름은 칸 안에 들어오게 줄인다', () => {
  expect(fit('변학균', 58, 13)).toEqual({ text: '변학균', size: 13 })
  expect(fit('남궁민수', 58, 13).text).toBe('남궁민수')
  const long = fit('Alexander Kim', 58, 13); expect(long.size).toBeGreaterThanOrEqual(11); expect(long.text.endsWith('…')).toBe(true)
})
