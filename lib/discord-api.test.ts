import { describe, it, expect } from 'vitest';
import { getMemberProfile, isAcademicVerifiedMember } from '@/lib/discord-api';
import { DiscordUser } from '@/types/auth';

const USER: DiscordUser = {
  id: '111',
  username: 'tester',
  discriminator: '0',
  avatar: 'abc123',
  global_name: null,
};
const KNOWN = { nickname: '저장된 이름', avatarUrl: 'https://example.com/saved.png' };

describe('getMemberProfile', () => {
  it('서버 닉네임과 서버 아바타가 있으면 먼저 쓴다', () => {
    const profile = getMemberProfile({ user: USER, nick: '서버 이름', avatar: 'a_def456' }, KNOWN);
    expect(profile.nickname).toBe('서버 이름');
    expect(profile.avatarUrl).toMatch(/\/guilds\/\d+\/users\/111\/avatars\/a_def456\.gif$/);
  });

  it('서버 값이 없으면 계정 이름과 계정 아바타를 쓴다', () => {
    expect(getMemberProfile({ user: USER }, KNOWN)).toEqual({
      nickname: 'tester',
      avatarUrl: 'https://cdn.discordapp.com/avatars/111/abc123.png',
    });
    expect(getMemberProfile({ user: { ...USER, global_name: '표시 이름' } }, KNOWN).nickname).toBe('표시 이름');
  });

  it('응답에 user가 없으면 이미 알고 있는 값을 유지한다', () => {
    expect(getMemberProfile({ roles: [] }, KNOWN)).toEqual(KNOWN);
    expect(getMemberProfile({ nick: '서버 이름' }, KNOWN)).toEqual({ ...KNOWN, nickname: '서버 이름' });
  });
});

describe('isAcademicVerifiedMember', () => {
  it('인증 역할이 없거나 역할 정보가 없으면 거부한다', () => {
    expect(isAcademicVerifiedMember(null)).toBe(false);
    expect(isAcademicVerifiedMember({})).toBe(false);
    expect(isAcademicVerifiedMember({ roles: ['1'] })).toBe(false);
  });
});
