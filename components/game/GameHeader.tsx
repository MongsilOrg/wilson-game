'use client';

import { useGameContext } from '@/contexts/GameContext';
import { Card, CardContent } from '@/components/ui/card';
import { formatTime } from '@/lib/utils';
import { Trophy, Clock } from 'lucide-react';

export function GameHeader() {
  const { score, timeLeft } = useGameContext();
  const formattedTime = formatTime(timeLeft);
  const isWarning = timeLeft <= 30;
  const isCritical = timeLeft <= 10;

  return (
    <div className="grid w-full grid-cols-2 gap-3 sm:gap-4 short:w-20 short:shrink-0 short:grid-cols-1 short:gap-2">
      <Card className="border border-border/70 bg-card shadow-none">
        <CardContent className="p-4 sm:p-5 short:p-2">
          <div className="flex items-center gap-2 mb-2 short:mb-1 short:gap-1">
            <Trophy className="h-4 w-4 text-foreground short:hidden" />
            <div className="text-xs font-medium text-muted-foreground">점수</div>
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-foreground tabular-nums short:text-xl" aria-live="polite">
            {score}
          </div>
        </CardContent>
      </Card>
      <Card className="border border-border/70 bg-card shadow-none">
        <CardContent className="p-4 sm:p-5 short:p-2">
          <div className="flex items-center gap-2 mb-2 short:mb-1 short:gap-1">
            <Clock className="h-4 w-4 text-foreground short:hidden" />
            <div className="text-xs font-medium text-muted-foreground">남은 시간</div>
          </div>
          <div
            role="timer"
            // 스크린 리더가 매초 읽으면 방해가 되므로 남은 시간 10초 이하에서만 알린다.
            aria-live={isCritical ? 'assertive' : 'off'}
            aria-label={`남은 시간 ${formattedTime}`}
            className={`text-3xl sm:text-4xl font-bold tabular-nums transition-colors duration-300 short:text-xl ${
              isCritical ? 'text-destructive' : isWarning ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'
            }`}
          >
            {formattedTime}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
