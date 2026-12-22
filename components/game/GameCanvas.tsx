'use client';

import { useGameContext } from '@/contexts/GameContext';
import { BoardIntro } from '@/components/game/BoardIntro';

export function GameCanvas() {
  const { canvasRef, gameState } = useGameContext();

  // 로그인 여부와 무관하게 게임판 자리를 유지하고 로그인 안내는 그 안에 표시
  if (gameState === 'waiting') {
    return (
      <div className="flex w-full max-w-[960px] items-center justify-center rounded-2xl border-2 border-dashed border-border/60 bg-secondary/30 aspect-[17/10]">
        <BoardIntro />
      </div>
    );
  }

  return (
    <div className="w-full max-w-board overflow-hidden rounded-2xl border-2 border-border/60 bg-card shadow-lg">
      <canvas
        ref={canvasRef}
        aria-label="게임판"
        className="block aspect-[17/10] w-full cursor-crosshair touch-none"
      />
    </div>
  );
}
