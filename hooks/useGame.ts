'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Grid } from '@/lib/grid';
import { drawBoard, loadImages } from '@/lib/board-renderer';
import { InputHandler } from '@/lib/input-handler';
import { GameState, GameRecord, BestRecord, Move, SaveResult, SelectedArea, StartedGame, GAME_SECONDS } from '@/types/game';
import { readBoardPalette } from '@/lib/board-palette';
import { useTheme } from '@/contexts/ThemeContext';
import { logger } from '@/lib/logger';
import { apiClient, readError } from '@/lib/api-client';

export type SaveState =
  | { status: 'none' }
  | { status: 'saving' }
  | { status: 'saved'; updated: boolean; best: BestRecord }
  | { status: 'failed'; message: string; canRetry: boolean };

interface CurrentGame {
  token: string;
  grid: Grid;
  moves: Move[];
  endsAt: number;
}

export function useGame() {
  // 화면을 돌리면 캔버스가 새로 생기므로 엘리먼트를 상태로 두고 다시 연결
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const gameRef = useRef<CurrentGame | null>(null);
  const selectionRef = useRef<SelectedArea | null>(null);
  const startingRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>('waiting');
  // 플레이 중에 다시 시작하면 gameState가 바뀌지 않아 새 게임을 구분하는 값
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_SECONDS);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>({ status: 'none' });
  // 저장 응답에 담겨 온 최신 값. null이면 처음 읽은 값을 표시
  const [best, setBest] = useState<BestRecord | null>(null);
  const [ranking, setRanking] = useState<GameRecord[] | null>(null);

  // 캔버스는 CSS를 못 쓰므로 테마가 바뀔 때마다 색을 다시 읽음
  const { theme } = useTheme();

  const draw = useCallback(() => {
    if (!canvas || !gameRef.current) return;
    drawBoard(canvas, gameRef.current.grid, selectionRef.current, readBoardPalette());
  }, [canvas]);

  const saveGame = useCallback(async () => {
    const game = gameRef.current;
    if (!game || game.moves.length === 0) return;

    // 응답을 기다리는 동안 새 게임을 시작했으면 지난 결과는 표시하지 않음
    const report = (state: SaveState) => {
      if (gameRef.current === game) setSaveState(state);
    };

    report({ status: 'saving' });
    try {
      const response = await apiClient.post(
        '/api/record',
        { token: game.token, moves: game.moves },
        { timeout: 15_000, retries: 1 }
      );
      if (!response.ok) {
        report({
          status: 'failed',
          message: await readError(response, '기록을 저장하지 못했습니다.'),
          canRetry: response.status >= 500,
        });
        return;
      }
      const result = (await response.json()) as SaveResult;
      setBest(result.best);
      setRanking(result.ranking);
      report({ status: 'saved', updated: result.updated, best: result.best });
    } catch (error) {
      logger.error('기록 저장 실패:', error);
      report({ status: 'failed', message: '서버에 연결하지 못해 기록을 저장하지 못했습니다.', canRetry: true });
    }
  }, []);

  const startGame = useCallback(async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    setStarting(true);
    setStartError(null);

    try {
      const response = await apiClient.post('/api/game', undefined, { timeout: 8_000, retries: 1 });
      if (!response.ok) {
        setStartError(await readError(response, '게임을 시작하지 못했습니다.'));
        return;
      }
      const { token, board } = (await response.json()) as StartedGame;
      gameRef.current = { token, grid: new Grid(board), moves: [], endsAt: Date.now() + GAME_SECONDS * 1000 };
      setScore(0);
      setTimeLeft(GAME_SECONDS);
      setSaveState({ status: 'none' });
      setGameState('playing');
      setRound((prev) => prev + 1);
    } catch (error) {
      logger.error('게임 시작 실패:', error);
      setStartError('서버에 연결하지 못했습니다.');
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  }, []);

  // 화면이 꺼지거나 탭이 뒤로 가면 interval이 늦어지므로 끝나는 시각과 비교
  useEffect(() => {
    if (gameState !== 'playing') return;

    const tick = () => {
      const game = gameRef.current;
      if (!game) return;
      const left = Math.max(0, Math.ceil((game.endsAt - Date.now()) / 1000));
      setTimeLeft(left);
      if (left === 0) {
        clearInterval(interval);
        setGameState('gameOver');
        saveGame();
      }
    };

    const interval = setInterval(tick, 200);
    return () => clearInterval(interval);
  }, [gameState, round, saveGame]);

  useEffect(() => loadImages(draw), [draw]);

  useEffect(() => {
    if (!canvas) return;
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [canvas, draw]);

  useEffect(() => {
    if (!canvas || gameState !== 'playing') return;

    let frame: number | null = null;
    const input = new InputHandler(canvas, {
      onChange: (area) => {
        selectionRef.current = area;
        frame ??= requestAnimationFrame(() => {
          frame = null;
          draw();
        });
      },
      onSelect: (area) => {
        const game = gameRef.current;
        // 시간이 끝난 뒤 다음 확인 전까지 들어온 조작은 무시
        if (!game || Date.now() >= game.endsAt) return;
        const cleared = game.grid.clearArea(area);
        if (cleared === 0) return;
        game.moves.push([area.startRow, area.startCol, area.endRow, area.endCol]);
        setScore((prev) => prev + cleared);
      },
    });

    return () => {
      input.cleanup();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [canvas, gameState, draw]);

  // 브라우저가 캔버스 내용을 지웠을 때를 대비해 남은 시간이 바뀔 때도 다시 그림
  useEffect(() => {
    draw();
  }, [draw, theme, gameState, round, timeLeft, score]);

  return {
    canvasRef: setCanvas,
    gameState,
    round,
    score,
    timeLeft,
    starting,
    startError,
    saveState,
    best,
    ranking,
    setRanking,
    startGame,
    saveGame,
  };
}
