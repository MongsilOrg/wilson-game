import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';

/**
 * 게임판을 서버가 발급하기 전(2026-12-22)에 연 화면만 부르는 주소
 * 저장 실패를 표시하지 않는 화면이라 「내 최고 기록」 자리에 새로고침 안내를 전달
 */
export async function GET() {
  const session = await getSession();
  if (!session?.user) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }

  return NextResponse.json({
    score: '새로고침해야 기록이 저장됩니다.',
    date: new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString(),
  });
}
