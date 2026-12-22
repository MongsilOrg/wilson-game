import { NextResponse } from 'next/server';
import { dedupeAndSort, getRecords, mutateRecords, RecordStoreError } from '@/lib/api-utils';
import { requireAdmin } from '@/lib/admin';
import { logger } from '@/lib/logger';
import { getGuildMember, getMemberProfile } from '@/lib/discord-api';
import { getRankingView } from '@/lib/ranking-view';

/** 저장된 닉네임과 아바타를 Discord의 현재 값으로 교체 */
export async function POST() {
  try {
    const denied = await requireAdmin();
    if (denied) return denied;

    // 저장 충돌로 재시도할 때 Discord를 다시 조회하지 않도록 mutateRecords 바깥에서 조회
    const members = new Map<string, Awaited<ReturnType<typeof getGuildMember>>>();
    let failed = 0;

    for (const { discordId } of await getRecords()) {
      if (!discordId || members.has(discordId)) continue;
      try {
        members.set(discordId, await getGuildMember(discordId));
      } catch (error) {
        failed += 1;
        logger.error(`기록 업데이트 실패 (discordId: ${discordId}):`, error);
      }
    }

    await mutateRecords((current) => {
      let changed = false;
      const next = current.map((record) => {
        const member = record.discordId ? members.get(record.discordId) : null;
        if (!member) return record;
        const { nickname, avatarUrl } = getMemberProfile(member, record);
        if (nickname === record.nickname && avatarUrl === record.avatarUrl) return record;
        changed = true;
        return { ...record, nickname, avatarUrl };
      });
      return { records: changed ? next : current, result: undefined };
    });

    return NextResponse.json({
      failed,
      ranking: await getRankingView(dedupeAndSort(await getRecords(), 10)),
    });
  } catch (error) {
    logger.error('랭킹 새로고침 오류:', error);

    if (error instanceof RecordStoreError) {
      return NextResponse.json({ error: '기록 저장소를 사용할 수 없습니다.' }, { status: 503 });
    }
    return NextResponse.json({ error: '랭킹을 새로고침하지 못했습니다.' }, { status: 500 });
  }
}
