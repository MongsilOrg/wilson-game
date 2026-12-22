import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { issueGame } from '@/lib/game-session';

export async function POST() {
  const session = await getSession();

  if (!session?.user?.discordId) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }
  if (!session.user.isVerified) {
    return NextResponse.json({ error: '학적 인증이 필요합니다.' }, { status: 403 });
  }

  return NextResponse.json(issueGame(session.user.discordId));
}
