import { NextResponse } from 'next/server';
import { dedupeAndSort, getRecords } from '@/lib/api-utils';
import { getSession } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { BestRecord } from '@/types/game';

/** 로그인한 본인의 최고 기록. 기록이 없으면 null */
export async function GET() {
  try {
    const session = await getSession();
    if (!session?.user?.discordId) {
      return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const { discordId } = session.user;
    const [best] = dedupeAndSort((await getRecords()).filter((r) => r.discordId === discordId));
    const result: BestRecord | null = best ? { score: best.score, date: best.date } : null;
    return NextResponse.json(result);
  } catch (error) {
    logger.error('최고기록 조회 오류:', error);
    return NextResponse.json({ error: '최고 기록을 불러오는 데 실패했습니다.' }, { status: 500 });
  }
}
