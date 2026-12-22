'use client';

import { useEffect } from 'react';
import { useAudio } from '@/hooks/useAudio';
import { useGameContext } from '@/contexts/GameContext';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Volume2, VolumeX } from 'lucide-react';

export function AudioControl() {
  const { gameState, starting } = useGameContext();
  // 게임판을 받은 뒤에 재생하면 사용자 동작과 이어지지 않아 iOS가 재생을 막을 수 있음
  const shouldPlay = starting || gameState === 'playing';
  const { isPlaying, volume, setVolume, toggle, play, pause } = useAudio('/background-music.mp3');

  useEffect(() => {
    if (shouldPlay) {
      play();
    } else {
      pause();
    }
  }, [shouldPlay, play, pause]);

  return (
    <div className="flex items-center sm:gap-3">
      <Button
        variant="ghost"
        size="icon"
        onClick={toggle}
        className="touch-manipulation shrink-0 hover:bg-primary/10"
        aria-label={isPlaying ? '음악 끄기' : '음악 켜기'}
      >
        {isPlaying ? (
          <Volume2 className="h-4 w-4 text-primary" />
        ) : (
          <VolumeX className="h-4 w-4 text-muted-foreground" />
        )}
      </Button>
      <div className="flex items-center gap-2 min-w-[100px] sm:min-w-[120px]">
        <Slider
          value={[volume]}
          onValueChange={([value]) => setVolume(value)}
          min={0}
          max={1}
          step={0.01}
          className="flex-1"
          aria-label="음악 볼륨"
        />
        <span className="text-xs font-semibold text-foreground min-w-[2.5rem] text-right tabular-nums">
          {Math.round(volume * 100)}%
        </span>
      </div>
    </div>
  );
}
