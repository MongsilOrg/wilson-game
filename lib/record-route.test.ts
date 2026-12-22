import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { GAME_SECONDS, GameRecord, GRID_WIDTH, Move, SaveResult } from '@/types/game';

const { session, getGuildMember } = vi.hoisted(() => ({
  session: { current: null as unknown },
  getGuildMember: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ getSession: async () => session.current }));
vi.mock('@/lib/discord-api', async (original) => ({
  ...(await original<typeof import('@/lib/discord-api')>()),
  getGuildMember,
}));

const ROLE = '1406632649686253649';
const START = Date.parse('2026-01-01T00:00:00.000Z');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wilson-'));
const file = path.join(dir, 'data', 'records.json');
const readStore = (): GameRecord[] => JSON.parse(fs.readFileSync(file, 'utf8'));

const user = (id: string) => ({ user: { discordId: id, name: `이름${id}`, isVerified: true, isAdmin: false } });

let routes: { game: typeof import('@/app/api/game/route'); record: typeof import('@/app/api/record/route') };

const submit = (body: unknown) =>
  routes.record.POST(new Request('http://localhost/api/record', { method: 'POST', body: JSON.stringify(body) }));

/** 게임판을 받아 지울 수 있는 가로 두 칸을 찾고 시각을 제한 시간 뒤로 이동 */
async function play(): Promise<{ token: string; moves: Move[] }> {
  for (;;) {
    vi.setSystemTime(START);
    const { token, board } = await (await routes.game.POST()).json();
    const moves: Move[] = [];
    for (let i = 0; i < board.length - 1; i++) {
      const [row, col] = [Math.floor(i / GRID_WIDTH), i % GRID_WIDTH];
      if (col < GRID_WIDTH - 1 && board[i] + board[i + 1] === 10) {
        moves.push([row, col, row, col + 1]);
        i++;
      }
    }
    vi.setSystemTime(START + GAME_SECONDS * 1000 + 500);
    if (moves.length >= 3) return { token, moves };
  }
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubEnv('NEXTAUTH_SECRET', 'test-secret');
  vi.spyOn(process, 'cwd').mockReturnValue(dir);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.resetModules();
  fs.rmSync(file, { force: true });
  session.current = user('111');
  getGuildMember.mockReset();
  getGuildMember.mockImplementation(async (id: string) => ({
    user: { id, username: `이름${id}`, discriminator: '0', avatar: null, global_name: null },
    roles: [ROLE],
  }));
  routes = { game: await import('@/app/api/game/route'), record: await import('@/app/api/record/route') };
});

afterAll(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true });
});

describe('POST /api/game', () => {
  it('로그인과 학적 인증을 마친 사람에게만 게임판을 준다', async () => {
    session.current = null;
    expect((await routes.game.POST()).status).toBe(401);
    session.current = { user: { discordId: '111', isVerified: false } };
    expect((await routes.game.POST()).status).toBe(403);
  });
});

describe('POST /api/record', () => {
  it('정상 게임을 저장하고 최고 기록과 순위를 돌려준다', async () => {
    const response = await submit(await play());
    expect(response.status).toBe(200);
    const { updated, best, ranking } = (await response.json()) as SaveResult;
    expect(updated).toBe(true);
    expect(ranking).toHaveLength(1);
    expect(ranking[0].score).toBe(best.score);
    expect(ranking[0]).not.toHaveProperty('gameId');
    expect(readStore()).toHaveLength(1);
  });

  it('점수만 보내는 예전 화면에는 새로고침을 안내하고 저장하지 않는다', async () => {
    const response = await submit({ score: 170 });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain('새로고침');
    expect(fs.existsSync(file)).toBe(false);
  });

  it('응답을 못 받아 다시 보낸 같은 게임은 한 번만 저장하고 같은 결과를 준다', async () => {
    const game = await play();
    const first = await (await submit(game)).json();
    const again = await submit(game);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(first);
    expect(readStore()).toHaveLength(1);
  });

  it('같은 게임판을 다른 조작으로 다시 내면 서버가 새로 떠도 거부한다', async () => {
    const { token, moves } = await play();
    await submit({ token, moves: moves.slice(0, 1) });
    expect((await submit({ token, moves })).status).toBe(409);

    vi.resetModules();
    routes.record = await import('@/app/api/record/route');
    expect((await submit({ token, moves })).status).toBe(409);
    expect(readStore()[0].score).toBe(2);
  });

  it('다른 사람이 받은 게임판은 거부한다', async () => {
    const game = await play();
    session.current = user('222');
    expect((await submit(game)).status).toBe(400);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('제한 시간을 한참 넘긴 제출은 거부한다', async () => {
    const game = await play();
    vi.setSystemTime(START + GAME_SECONDS * 1000 + 61_000);
    expect((await submit(game)).status).toBe(400);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('더 낮은 점수는 최고 기록을 바꾸지 않는다', async () => {
    const best = await play();
    await submit(best);
    const lower = await play();
    const result = (await (await submit({ ...lower, moves: lower.moves.slice(0, 1) })).json()) as SaveResult;
    expect(result.updated).toBe(false);
    expect(result.best.score).toBe(best.moves.length * 2);
    expect(readStore()[0].score).toBe(best.moves.length * 2);
  });

  it('로그인한 뒤 서버를 나갔거나 역할이 없어졌으면 저장하지 않는다', async () => {
    const game = await play();
    getGuildMember.mockResolvedValue(null);
    expect((await submit(game)).status).toBe(403);
    getGuildMember.mockResolvedValue({ roles: [] });
    expect((await submit(game)).status).toBe(403);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('Discord가 응답하지 않으면 503을 주고, 다시 보내면 저장한다', async () => {
    const game = await play();
    const { DiscordUnavailableError } = await import('@/lib/discord-api');
    getGuildMember.mockRejectedValueOnce(new DiscordUnavailableError('중단'));
    expect((await submit(game)).status).toBe(503);
    expect((await submit(game)).status).toBe(200);
  });
});
