import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'crypto';
import { Grid } from '@/lib/grid';
import { GAME_SECONDS, GRID_HEIGHT, GRID_WIDTH, StartedGame } from '@/types/game';

const CELL_COUNT = GRID_WIDTH * GRID_HEIGHT;
// 두 칸 이상 지워야 10이 되므로 가능한 최대 조작 수
const MAX_MOVES = CELL_COUNT / 2;

// 게임판을 받은 뒤에 화면의 시계가 시작되므로 정상 제출은 항상 제한 시간보다 늦음
const EARLY_TOLERANCE_MS = 2_000;
// 느린 네트워크에서 게임판을 받고 결과를 두 번 보내는 시간까지 넣은 여유
const SUBMIT_GRACE_MS = 60_000;

interface GamePayload {
  id: string;
  user: string;
  issuedAt: number;
  board: number[];
}

type Verified = { ok: true; gameId: string; score: number } | { ok: false; reason: 'invalid' | 'expired' };

function sign(body: string): Buffer {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('NEXTAUTH_SECRET이 설정되지 않았습니다.');
  // 세션과 같은 비밀값을 쓰므로 용도를 앞에 붙여 서명을 구분
  return createHmac('sha256', secret).update(`wilson-game:${body}`).digest();
}

/** 게임판을 만들고 받은 사람과 발급 시각을 서명. 서버에는 저장하지 않음 */
export function issueGame(discordId: string, now = Date.now()): StartedGame {
  const board = Array.from({ length: CELL_COUNT }, () => randomInt(1, 10));
  const payload: GamePayload = { id: randomUUID(), user: discordId, issuedAt: now, board };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return { token: `${body}.${sign(body).toString('base64url')}`, board };
}

function readToken(token: unknown): GamePayload | null {
  if (typeof token !== 'string') return null;
  const [body, signature, ...rest] = token.split('.');
  if (!body || !signature || rest.length > 0) return null;

  const expected = sign(body);
  const actual = Buffer.from(signature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as GamePayload;
}

function isMove(move: unknown): move is [number, number, number, number] {
  if (!Array.isArray(move) || move.length !== 4 || !move.every(Number.isInteger)) return false;
  const [startRow, startCol, endRow, endCol] = move as number[];
  return startRow >= 0 && startCol >= 0 && startRow <= endRow && startCol <= endCol && endRow < GRID_HEIGHT && endCol < GRID_WIDTH;
}

/**
 * 제출한 조작을 서버가 발급한 게임판에서 다시 실행해 점수를 계산
 * 클라이언트가 보낸 점수는 받지 않음
 */
export function verifyGame(token: unknown, moves: unknown, discordId: string, now = Date.now()): Verified {
  const game = readToken(token);
  if (!game || game.user !== discordId) return { ok: false, reason: 'invalid' };

  const elapsed = now - game.issuedAt;
  if (elapsed < GAME_SECONDS * 1000 - EARLY_TOLERANCE_MS) return { ok: false, reason: 'invalid' };
  if (elapsed > GAME_SECONDS * 1000 + SUBMIT_GRACE_MS) return { ok: false, reason: 'expired' };

  if (!Array.isArray(moves) || moves.length === 0 || moves.length > MAX_MOVES) return { ok: false, reason: 'invalid' };

  const grid = new Grid(game.board);
  let score = 0;
  for (const move of moves) {
    if (!isMove(move)) return { ok: false, reason: 'invalid' };
    const [startRow, startCol, endRow, endCol] = move;
    const cleared = grid.clearArea({ startRow, startCol, endRow, endCol });
    if (cleared === 0) return { ok: false, reason: 'invalid' };
    score += cleared;
  }

  return { ok: true, gameId: game.id, score };
}

// 최고 기록이 아닌 게임은 저장되지 않으므로 같은 서버 인스턴스 안에서만 따로 기억
const submitted = new Map<string, { score: number; at: number }>();

/** 이미 다른 점수로 제출한 게임이면 false. 같은 점수는 응답을 못 받아 다시 보낸 경우로 처리 */
export function claimGame(gameId: string, score: number, now = Date.now()): boolean {
  for (const [id, entry] of submitted) {
    if (now - entry.at > GAME_SECONDS * 1000 + SUBMIT_GRACE_MS) submitted.delete(id);
  }
  const previous = submitted.get(gameId);
  if (previous) return previous.score === score;
  submitted.set(gameId, { score, at: now });
  return true;
}
