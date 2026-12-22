'use client';

import { useEffect, useRef } from 'react';
import { useGameContext } from '@/contexts/GameContext';
import { GameHeader } from '@/components/game/GameHeader';
import { GameCanvas } from '@/components/game/GameCanvas';

export function GameSection() {
  const { gameState, round } = useGameContext();
  const sectionRef = useRef<HTMLDivElement>(null);

  // 게임판 아래쪽이 화면 밖이면 시작하자마자 스크롤해야 하므로 미리 이동
  useEffect(() => {
    const section = sectionRef.current;
    if (gameState !== 'playing' || !section) return;
    const { top, bottom } = section.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) section.scrollIntoView({ block: 'start' });
  }, [gameState, round]);

  return (
    <div
      ref={sectionRef}
      className="flex scroll-mt-4 flex-col items-center gap-4 short:flex-row-reverse short:items-start short:justify-center short:gap-3"
    >
      {gameState !== 'waiting' && <GameHeader />}
      <GameCanvas />
    </div>
  );
}
