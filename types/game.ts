export type GameState = 'waiting' | 'playing' | 'gameOver';

export interface GameRecord {
  nickname: string;
  score: number;
  date: string;
  avatarUrl?: string;
  discordId?: string;
  /** 이 기록을 만든 게임. 재제출 확인용이며 응답에는 넣지 않음 */
  gameId?: string;
}

export interface SelectedArea {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

/** 지운 영역 하나. [startRow, startCol, endRow, endCol] */
export type Move = [number, number, number, number];

export interface StartedGame {
  token: string;
  /** 왼쪽 위부터 가로로 늘어놓은 칸 값 */
  board: number[];
}

export interface BestRecord {
  score: number;
  date: string;
}

export interface SaveResult {
  updated: boolean;
  best: BestRecord;
  ranking: GameRecord[];
}

export const GRID_WIDTH = 17;
export const GRID_HEIGHT = 10;
export const GAME_SECONDS = 120;
