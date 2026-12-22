'use client';

import { useGameContext } from '@/contexts/GameContext';
import { Button } from '@/components/ui/button';

/** 방금 끝난 게임의 저장 결과 */
export function SaveStatus() {
  const { saveState, saveGame } = useGameContext();

  if (saveState.status === 'failed') {
    return (
      <div role="alert" className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-foreground">
        <p>{saveState.message}</p>
        {saveState.canRetry && (
          <Button onClick={saveGame}>
            다시 저장
          </Button>
        )}
      </div>
    );
  }

  return (
    <p role="status" className="text-sm text-muted-foreground">
      {saveState.status === 'saving' && '기록을 저장하는 중'}
      {saveState.status === 'saved' &&
        (saveState.updated ? '내 최고 기록을 새로 세웠습니다' : `내 최고 기록은 ${saveState.best.score}점입니다`)}
    </p>
  );
}
