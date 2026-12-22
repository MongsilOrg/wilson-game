import { NextResponse } from 'next/server';
import { dedupeAndSort, getRecords, mutateRecords, RecordStoreError } from '@/lib/api-utils';
import { getSession } from '@/lib/auth';
import { claimGame, verifyGame } from '@/lib/game-session';
import { logger } from '@/lib/logger';
import { getGuildMember, getMemberProfile, isAcademicVerifiedMember, DiscordUnavailableError } from '@/lib/discord-api';
import { getRankingView } from '@/lib/ranking-view';
import { GameRecord, SaveResult } from '@/types/game';

const REJECTED = {
  invalid: '게임 기록을 확인할 수 없어 저장하지 못했습니다.',
  expired: '게임이 끝난 지 오래되어 저장하지 못했습니다.',
} as const;

// KST 시각을 UTC 표기로 저장, 화면은 UTC getter로 읽음
const kstNow = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString();

const isSameGame = (record: GameRecord, gameId: string) => record.gameId === gameId;

export async function POST(request: Request) {
  try {
    const session = await getSession();

    if (!session?.user?.discordId) {
      return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const { discordId, name, image } = session.user;
    const body = await request.json().catch(() => null);

    // 게임판을 발급하기 전 화면은 확인할 수 없는 점수만 전송
    if (typeof body?.token !== 'string') {
      return NextResponse.json(
        { error: '게임이 업데이트되어 저장하지 못했습니다. 새로고침하면 다시 플레이할 수 있습니다.' },
        { status: 400 }
      );
    }

    const game = verifyGame(body.token, body.moves, discordId);
    if (!game.ok) {
      return NextResponse.json({ error: REJECTED[game.reason] }, { status: 400 });
    }
    const { gameId, score } = game;

    // 세션 플래그는 로그인 시점 값이라 강퇴나 역할 회수를 반영하지 못한다. 여기서 다시 확인한다.
    const member = await getGuildMember(discordId);

    if (!member) {
      return NextResponse.json({ error: '서버 멤버만 기록을 저장할 수 있습니다.' }, { status: 403 });
    }

    if (!isAcademicVerifiedMember(member)) {
      return NextResponse.json({ error: '학적 인증이 필요합니다.' }, { status: 403 });
    }

    const duplicate = () =>
      NextResponse.json({ error: '이미 저장한 게임입니다.' }, { status: 409 });

    if (!claimGame(gameId, score)) return duplicate();

    const profile = getMemberProfile(member, { nickname: name ?? discordId, avatarUrl: image ?? undefined });

    const saved = await mutateRecords<{ updated: boolean; best: GameRecord } | null>((records) => {
      const [best] = dedupeAndSort(records.filter((r) => r.discordId === discordId));

      if (best && isSameGame(best, gameId)) {
        // 저장은 됐지만 응답을 받지 못해 다시 보낸 경우
        return { records, result: best.score === score ? { updated: true, best } : null };
      }

      if (best && score <= best.score) {
        return { records, result: { updated: false, best } };
      }

      const next: GameRecord = { ...profile, score, date: kstNow(), discordId, gameId };
      return {
        // 닉네임이 바뀌어도 계정당 하나만 유지
        records: [...records.filter((r) => r.discordId !== discordId), next],
        result: { updated: true, best: next },
      };
    });

    if (!saved) return duplicate();

    const result: SaveResult = {
      updated: saved.updated,
      best: { score: saved.best.score, date: saved.best.date },
      ranking: await getRankingView(dedupeAndSort(await getRecords(), 10)),
    };
    return NextResponse.json(result);
  } catch (error) {
    logger.error('기록 저장 오류:', error);

    if (error instanceof RecordStoreError) {
      return NextResponse.json({ error: '기록 저장소를 사용할 수 없습니다.' }, { status: 503 });
    }
    if (error instanceof DiscordUnavailableError) {
      return NextResponse.json({ error: 'Discord에서 멤버 정보를 확인하지 못했습니다.' }, { status: 503 });
    }
    return NextResponse.json({ error: '기록을 저장하지 못했습니다.' }, { status: 500 });
  }
}
