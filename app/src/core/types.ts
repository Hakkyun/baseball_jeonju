import type { Money } from './dues'
import type { Votes } from './vote'

export type Side = 'home' | 'away'
export type GameStatus = 'before' | 'playing' | 'done' | 'off'

export interface Team { id: string; name: string; short: string; color: string; logo?: string }

/** 한 경기 타자 한 줄. bb 아래 항목은 회차별 플레이 기록에서 풀어낸 값이다. */
export interface BatLine {
  order: number; name: string; no: string; pos: string
  pa: number; ab: number; h: number; rbi: number; r: number; sb: number
  d: number; t: number; hr: number; bb: number; hbp: number; so: number; sf: number
  plays?: string[]
}

/** 이닝은 아웃 수로 저장한다 (1.1이닝 = 4) */
export interface PitLine {
  name: string; no: string; role: '선발' | '구원'; dec: '' | '승' | '패' | '세'
  outs: number; bf: number; np: number; h: number; hr: number; bb: number; so: number; r: number; er: number
}

export interface Game {
  seq: number; date: string; time: string; venue: string; status: GameStatus
  home: string; away: string
  score: Record<Side, number>
  innings: Record<Side, (number | null)[]>
  bat: Record<Side, BatLine[]>
  pit: Record<Side, PitLine[]>
  /** 취소한 까닭 */ why?: string
  /** 날짜를 새로 잡은 경기의 투표와 라인업 자리 */ tag?: string
  /** 앱에서 넣은 경기 */ added?: boolean
}

export interface Person { name: string; no: string; pos: string }
/** roster: 기록이 없어도 라인업에 넣을 수 있는 우리 팀 명단 */
export interface League {
  roster?: Person[]
  /** 경기마다 처음에 채워 둘 투표. 예시 기록에서만 쓴다 */ votes?: Record<number, Votes>
  /** 처음에 채워 둘 살림. 예시 기록에서만 쓴다 */ money?: Money
  /** 처음 직책 */ titles?: Record<string, readonly string[]>
  /** 로그인이 없는 예시에서 골라 볼 사람. 이름표 → 사람 열쇠 */ cast?: Record<string, string>
  /** 지금 때 YYYY-MM-DDTHH:MM. 없으면 기기의 시계 */ now?: string
  season: number; name: string; today: string; sample: boolean; teams: Team[]; games: Game[]
}
