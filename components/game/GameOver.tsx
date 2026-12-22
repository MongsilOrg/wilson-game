'use client';

import { useState } from 'react';
import { useGameContext } from '@/contexts/GameContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { SaveStatus } from '@/components/game/SaveStatus';
import { Trophy, RotateCcw } from 'lucide-react';

interface GameOverProps {
  canRestart: boolean;
}

export function GameOver(props: GameOverProps) {
  const { gameState } = useGameContext();
  return gameState === 'gameOver' ? <GameOverDialog {...props} /> : null;
}

function GameOverDialog({ canRestart }: GameOverProps) {
  const { score, startGame, starting, startError, saveState } = useGameContext();
  const [open, setOpen] = useState(true);
  const canRetrySave = saveState.status === 'failed' && saveState.canRetry;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg rounded-3xl border border-border/60 shadow-2xl px-6 sm:px-8 pt-8 pb-6 gap-6 bg-gradient-to-br from-card via-card to-secondary/20 short:gap-3 short:pt-5 short:pb-4">
        <DialogHeader className="text-center space-y-4">
          <div className="mx-auto w-20 h-20 rounded-full bg-gradient-to-br from-primary/30 via-primary/20 to-primary/10 flex items-center justify-center animate-bounce-in shadow-lg short:hidden">
            <Trophy className="h-10 w-10 text-primary" />
          </div>
          <DialogTitle className="text-2xl sm:text-3xl font-bold text-foreground short:text-xl">게임 종료!</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-center">
          <p className="text-xs font-semibold text-muted-foreground">최종 점수</p>
          <div className="text-6xl sm:text-7xl font-bold tabular-nums text-primary animate-pulse-glow short:text-5xl">
            {score}
          </div>
          <SaveStatus />
          {startError && (
            <p role="alert" className="text-sm text-destructive">
              {startError}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button variant="outline" onClick={() => setOpen(false)} className="flex-1 min-h-[48px]" size="lg">
            확인
          </Button>
          {canRestart && (
            <Button
              variant={canRetrySave ? 'outline' : 'default'}
              onClick={startGame}
              disabled={starting || saveState.status === 'saving'}
              className="flex-1 min-h-[48px]"
              size="lg"
            >
              <RotateCcw className="h-4 w-4 mr-2" />
              다시 시작
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
