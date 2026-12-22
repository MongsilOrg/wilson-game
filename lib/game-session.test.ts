import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { claimGame, issueGame, verifyGame } from '@/lib/game-session';
import { GAME_SECONDS, GRID_HEIGHT, GRID_WIDTH, Move } from '@/types/game';

const USER = '111';
const START = 1_800_000_000_000;
const END = START + GAME_SECONDS * 1000;

/** 게임판에서 서로 겹치지 않는, 합이 10인 가로 두 칸 목록 */
function findMoves(board: number[]): Move[] {
  const moves: Move[] = [];
  for (let row = 0; row < GRID_HEIGHT; row++) {
    for (let col = 0; col < GRID_WIDTH - 1; col++) {
      if (board[row * GRID_WIDTH + col] + board[row * GRID_WIDTH + col + 1] !== 10) continue;
      moves.push([row, col, row, col + 1]);
      col++;
    }
  }
  return moves;
}

/** 조작이 두 개 이상 나오는 게임판이 나올 때까지 발급 */
function play() {
  for (;;) {
    const game = issueGame(USER, START);
    const moves = findMoves(game.board);
    if (moves.length >= 2) return { ...game, moves };
  }
}

beforeAll(() => vi.stubEnv('NEXTAUTH_SECRET', 'test-secret'));
afterAll(() => vi.unstubAllEnvs());

describe('issueGame', () => {
  it('1부터 9까지로 채운 게임판을 준다', () => {
    const { board } = issueGame(USER, START);
    expect(board).toHaveLength(GRID_WIDTH * GRID_HEIGHT);
    expect(board.every((value) => Number.isInteger(value) && value >= 1 && value <= 9)).toBe(true);
  });
});

describe('verifyGame', () => {
  it('제한 시간을 채운 게임은 조작을 다시 실행한 점수를 준다', () => {
    const { token, moves } = play();
    expect(verifyGame(token, moves, USER, END + 300)).toMatchObject({ ok: true, score: moves.length * 2 });
  });

  it('느린 네트워크에서 늦게 도착해도 받는다', () => {
    const { token, moves } = play();
    expect(verifyGame(token, moves, USER, END + 45_000).ok).toBe(true);
  });

  it('제한 시간이 지나기 전이나 한참 뒤에 낸 게임은 거부한다', () => {
    const { token, moves } = play();
    expect(verifyGame(token, moves, USER, START + 10_000)).toEqual({ ok: false, reason: 'invalid' });
    expect(verifyGame(token, moves, USER, END + 61_000)).toEqual({ ok: false, reason: 'expired' });
  });

  it('다른 사람이 받은 게임판은 거부한다', () => {
    const { token, moves } = play();
    expect(verifyGame(token, moves, '222', END)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('게임판을 바꾸거나 서명을 지어내면 거부한다', () => {
    const { token, moves } = play();
    const [body, signature] = token.split('.');
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    const forged = Buffer.from(JSON.stringify({ ...payload, board: payload.board.map(() => 5) })).toString('base64url');

    for (const bad of [`${forged}.${signature}`, body, `${body}.`, `${body}.AAAA`, `${token}.x`, '', null, 170]) {
      expect(verifyGame(bad, moves, USER, END)).toEqual({ ok: false, reason: 'invalid' });
    }
  });

  it('합이 10이 아니거나 이미 지운 영역이 섞이면 거부한다', () => {
    const { token, board, moves } = play();
    const wrong = board.findIndex((value, i) => i % GRID_WIDTH < GRID_WIDTH - 1 && value + board[i + 1] !== 10);
    const [row, col] = [Math.floor(wrong / GRID_WIDTH), wrong % GRID_WIDTH];

    expect(verifyGame(token, [[row, col, row, col + 1]], USER, END).ok).toBe(false);
    expect(verifyGame(token, [moves[0], moves[0]], USER, END).ok).toBe(false);
  });

  it('형식이 틀린 조작은 거부한다', () => {
    const { token, moves } = play();
    for (const bad of [
      undefined,
      [],
      170,
      { length: 1 },
      [[0, 0, 0]],
      [[0, 0, 0, GRID_WIDTH]],
      [[-1, 0, 0, 0]],
      [[1, 1, 0, 0]],
      [['0', 0, 0, 1]],
      [[0, 0, 0.5, 1]],
      Array.from({ length: 86 }, () => moves[0]),
    ]) {
      expect(verifyGame(token, bad, USER, END)).toEqual({ ok: false, reason: 'invalid' });
    }
  });
});

describe('claimGame', () => {
  it('같은 점수로 다시 보낸 것은 받고 다른 점수는 거부한다', () => {
    expect(claimGame('a', 10, START)).toBe(true);
    expect(claimGame('a', 10, START + 1_000)).toBe(true);
    expect(claimGame('a', 12, START + 2_000)).toBe(false);
    expect(claimGame('b', 12, START + 2_000)).toBe(true);
  });
});
