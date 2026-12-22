'use client';

import { useSyncExternalStore } from 'react';
import { GameSection } from '@/components/game/GameSection';
import { GameHeader } from '@/components/game/GameHeader';
import { GameIntro } from '@/components/game/GameIntro';
import { GameOver } from '@/components/game/GameOver';
import { RankingList } from '@/components/ranking/RankingList';
import { useGameContext } from '@/contexts/GameContext';
import { GameRecord } from '@/types/game';
import { Smartphone } from 'lucide-react';

interface ClientGameWrapperProps {
  initialRankings: GameRecord[];
}

// 가로로 돌린 휴대폰은 폭이 767px보다 좁아도 플레이 가능
const BLOCKED_QUERY = '(max-width: 767px) and (orientation: portrait), (max-aspect-ratio: 10/13)';

function subscribeViewport(onChange: () => void) {
  const mediaQuery = window.matchMedia(BLOCKED_QUERY);
  mediaQuery.addEventListener('change', onChange);
  return () => mediaQuery.removeEventListener('change', onChange);
}

function useIsBlocked(): boolean {
  return useSyncExternalStore(
    subscribeViewport,
    () => window.matchMedia(BLOCKED_QUERY).matches,
    () => false
  );
}

export function ClientGameWrapper({ initialRankings }: ClientGameWrapperProps) {
  const isBlocked = useIsBlocked();
  const { gameState } = useGameContext();

  return (
    <div className="space-y-5 lg:space-y-6">
      {isBlocked ? (
        <>
          <div className="flex items-start gap-3 rounded-2xl border border-border/60 bg-card px-4 py-4">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">세로 화면에서는 플레이할 수 없습니다</p>
              <p className="text-sm text-muted-foreground">
                휴대폰을 가로로 돌리거나
                <br />
                PC에서 창을 넓히면 플레이할 수 있습니다.
              </p>
            </div>
          </div>
          {/* 플레이 중에 세로로 돌려도 시간은 계속 흐르므로 남은 시간 표시 */}
          {gameState === 'playing' && <GameHeader />}
        </>
      ) : (
        <section className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6 lg:p-7 short:p-3">
          <GameSection />
        </section>
      )}

      <GameOver canRestart={!isBlocked} />

      <div className={isBlocked ? undefined : 'grid items-start gap-4 lg:gap-5 lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)]'}>
        {!isBlocked && (
          <section className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6">
            <GameIntro />
          </section>
        )}

        <section className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6">
          <RankingList initialRecords={initialRankings} />
        </section>
      </div>
    </div>
  );
}
