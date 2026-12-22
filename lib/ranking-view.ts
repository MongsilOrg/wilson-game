import { GameRecord } from '@/types/game';
import { DiscordGuildMember } from '@/types/auth';
import { getGuildMember, getMemberProfile } from '@/lib/discord-api';
import { logger } from '@/lib/logger';

const MEMBER_TTL_MS = 5 * 60 * 1000;
// 실패도 잠시 캐시한다. 실패를 캐시하지 않으면 429를 받는 동안 요청마다
// 표시 인원 전원을 재조회하고, 그 재조회가 다시 429를 받는 상태가 이어진다.
const FAILURE_TTL_MS = 60 * 1000;
// 길드 멤버 조회는 버킷이 좁아(초당 5회 수준) 10명을 동시에 요청하면 절반이 429를 받는다.
const FETCH_CONCURRENCY = 3;
// Discord 응답이 이보다 늦으면 기록에 저장된 이름과 아바타로 표시
const FETCH_WAIT_MS = 3 * 1000;

type CachedMember = { value: DiscordGuildMember | null; expiresAt: number };

// 랭킹 조회는 인증이 없어 누구나 반복 호출할 수 있다. 캐시가 없으면 요청마다
// 표시 인원 수만큼 Discord를 호출해 봇 토큰의 레이트리밋을 소진하고,
// 그러면 같은 토큰을 쓰는 로그인 요청까지 429를 받는다.
const memberCache = new Map<string, CachedMember>();

/** Discord에서 새로 받아 순위 화면의 캐시도 함께 교체 */
export async function fetchMember(discordId: string): Promise<DiscordGuildMember | null> {
  const value = await getGuildMember(discordId);
  memberCache.set(discordId, { value, expiresAt: Date.now() + MEMBER_TTL_MS });
  return value;
}

async function getCachedMember(discordId: string): Promise<DiscordGuildMember | null> {
  const cached = memberCache.get(discordId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    return await fetchMember(discordId);
  } catch (error) {
    logger.error(`멤버 정보 조회 실패 (discordId: ${discordId}):`, error);
    // 만료된 값이라도 다시 캐시에 넣는다. 표시 정보라 잠깐 낡아도 무방하다.
    memberCache.set(discordId, {
      value: cached?.value ?? null,
      expiresAt: Date.now() + FAILURE_TTL_MS,
    });
    return cached?.value ?? null;
  }
}

/** ID 목록을 제한된 동시성으로 조회. 제한 시간 안에 끝난 것만 결과에 포함 */
async function fetchMembers(discordIds: string[]): Promise<Map<string, DiscordGuildMember | null>> {
  const members = new Map<string, DiscordGuildMember | null>();
  const queue = [...discordIds];

  const worker = async () => {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      members.set(id, await getCachedMember(id));
    }
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, FETCH_WAIT_MS);
  });
  await Promise.race([Promise.all(Array.from({ length: FETCH_CONCURRENCY }, worker)), timeout]);
  clearTimeout(timer);
  return members;
}

/**
 * 표시할 기록에만 최신 닉네임과 아바타를 채우고 게임 ID는 제외
 */
export async function getRankingView(records: GameRecord[]): Promise<GameRecord[]> {
  const discordIds = [
    ...new Set(records.map((record) => record.discordId).filter((id): id is string => Boolean(id))),
  ];
  const members = await fetchMembers(discordIds);

  return records.map(({ gameId: _gameId, ...record }) => {
    const member = record.discordId ? members.get(record.discordId) : null;
    return member ? { ...record, ...getMemberProfile(member, record) } : record;
  });
}
