import { describe, it, expect, vi } from 'vitest';
import { InputHandler } from '@/lib/input-handler';
import { GRID_WIDTH, GRID_HEIGHT } from '@/types/game';

const CELL = 10;

/** 화면에 LEFT, TOP만큼 떨어져 그려진 게임판 */
const LEFT = 40;
const TOP = 20;

function setup() {
  const listeners = new Map<string, (e: unknown) => void>();
  const canvas = {
    setPointerCapture: vi.fn(),
    getBoundingClientRect: () => ({ left: LEFT, top: TOP, width: GRID_WIDTH * CELL, height: GRID_HEIGHT * CELL }),
    addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, fn),
    removeEventListener: (type: string) => listeners.delete(type),
  } as unknown as HTMLCanvasElement;
  const onChange = vi.fn();
  const onSelect = vi.fn();
  const handler = new InputHandler(canvas, { onChange, onSelect });
  /** 좌표는 게임판 왼쪽 위 기준 */
  const fire = (type: string, x = 0, y = 0, init: { pointerId?: number; button?: number } = {}) =>
    listeners.get(type)!({ clientX: LEFT + x, clientY: TOP + y, pointerId: 1, button: 0, ...init });
  return { handler, listeners, onChange, onSelect, fire };
}

describe('InputHandler', () => {
  it('누른 칸부터 뗀 칸까지 선택한다', () => {
    const { onChange, onSelect, fire } = setup();
    fire('pointerdown', 5, 5);
    fire('pointermove', 35, 25);
    expect(onChange).toHaveBeenLastCalledWith({ startRow: 0, startCol: 0, endRow: 2, endCol: 3 });
    fire('pointerup', 35, 25);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ startRow: 0, startCol: 0, endRow: 2, endCol: 3 });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('오른쪽 아래에서 왼쪽 위로 끌어도 같은 영역이다', () => {
    const { onSelect, fire } = setup();
    fire('pointerdown', 35, 25);
    fire('pointerup', 5, 5);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ startRow: 0, startCol: 0, endRow: 2, endCol: 3 });
  });

  it('게임판 밖으로 나가면 가장자리 칸으로 제한한다', () => {
    const { onChange, fire } = setup();
    fire('pointerdown', 105, 55);
    fire('pointermove', 500, 500);
    expect(onChange).toHaveBeenLastCalledWith({
      startRow: 5,
      startCol: 10,
      endRow: GRID_HEIGHT - 1,
      endCol: GRID_WIDTH - 1,
    });
    fire('pointermove', -500, -500);
    expect(onChange).toHaveBeenLastCalledWith({ startRow: 0, startCol: 0, endRow: 5, endCol: 10 });
  });

  it('두 번째 손가락은 선택을 옮기거나 끝내지 않는다', () => {
    const { onChange, onSelect, fire } = setup();
    fire('pointerdown', 5, 5);
    fire('pointerdown', 155, 95, { pointerId: 2 });
    fire('pointermove', 155, 95, { pointerId: 2 });
    fire('pointerup', 155, 95, { pointerId: 2 });
    expect(onSelect).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenLastCalledWith({ startRow: 0, startCol: 0, endRow: 0, endCol: 0 });
    fire('pointerup', 15, 5);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ startRow: 0, startCol: 0, endRow: 0, endCol: 1 });
  });

  it('시스템이 끊은 드래그는 선택으로 치지 않고, 다음 드래그는 다시 받는다', () => {
    const { onChange, onSelect, fire } = setup();
    fire('pointerdown', 5, 5);
    fire('pointercancel');
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(onSelect).not.toHaveBeenCalled();
    fire('pointerdown', 5, 5, { pointerId: 2 });
    fire('pointerup', 5, 5, { pointerId: 2 });
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it('마우스 오른쪽 버튼으로는 선택하지 않는다', () => {
    const { onChange, fire } = setup();
    fire('pointerdown', 5, 5, { button: 2 });
    fire('pointermove', 35, 25);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('드래그 중에 정리하면 선택을 지우고 이벤트를 모두 뗀다', () => {
    const { handler, listeners, onChange, onSelect, fire } = setup();
    fire('pointerdown', 5, 5);
    handler.cleanup();
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(onSelect).not.toHaveBeenCalled();
    expect(listeners.size).toBe(0);
  });
});
