import { SelectedArea, GRID_WIDTH, GRID_HEIGHT } from '@/types/game';

type Cell = { row: number; col: number };

function clamp(value: number, max: number): number {
  return Math.max(0, Math.min(max, value));
}

function toArea(start: Cell, end: Cell): SelectedArea {
  return {
    startRow: Math.min(start.row, end.row),
    startCol: Math.min(start.col, end.col),
    endRow: Math.max(start.row, end.row),
    endCol: Math.max(start.col, end.col),
  };
}

interface Handlers {
  /** 선택 영역이 바뀔 때. 선택이 끝나거나 취소되면 null */
  onChange: (area: SelectedArea | null) => void;
  onSelect: (area: SelectedArea) => void;
}

/** 마우스, 터치, 펜 드래그를 게임판의 사각형 영역으로 변환 */
export class InputHandler {
  // 두 번째 손가락이 닿아도 선택이 끝나거나 옮겨 가지 않도록 처음 닿은 포인터만 추적
  private pointerId: number | null = null;
  private start: Cell | null = null;
  private area: SelectedArea | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private handlers: Handlers
  ) {
    canvas.addEventListener('pointerdown', this.handleDown);
    canvas.addEventListener('pointermove', this.handleMove);
    canvas.addEventListener('pointerup', this.handleUp);
    canvas.addEventListener('pointercancel', this.handleCancel);
    canvas.addEventListener('lostpointercapture', this.handleCancel);
  }

  cleanup(): void {
    this.canvas.removeEventListener('pointerdown', this.handleDown);
    this.canvas.removeEventListener('pointermove', this.handleMove);
    this.canvas.removeEventListener('pointerup', this.handleUp);
    this.canvas.removeEventListener('pointercancel', this.handleCancel);
    this.canvas.removeEventListener('lostpointercapture', this.handleCancel);
    if (this.pointerId !== null) this.finish();
  }

  /** 게임판 밖으로 나간 좌표는 가장자리 칸으로 제한 */
  private toCell(event: PointerEvent): Cell {
    const rect = this.canvas.getBoundingClientRect();
    return {
      row: clamp(Math.floor(((event.clientY - rect.top) / rect.height) * GRID_HEIGHT), GRID_HEIGHT - 1),
      col: clamp(Math.floor(((event.clientX - rect.left) / rect.width) * GRID_WIDTH), GRID_WIDTH - 1),
    };
  }

  private handleDown = (event: PointerEvent) => {
    if (this.pointerId !== null || event.button !== 0) return;
    this.canvas.setPointerCapture(event.pointerId);
    this.pointerId = event.pointerId;
    this.start = this.toCell(event);
    this.update(event);
  };

  private handleMove = (event: PointerEvent) => {
    if (event.pointerId === this.pointerId) this.update(event);
  };

  private handleUp = (event: PointerEvent) => {
    if (event.pointerId !== this.pointerId) return;
    this.update(event);
    const area = this.area;
    this.finish();
    if (area) this.handlers.onSelect(area);
  };

  // 알림이나 전화로 끊긴 드래그는 사용자가 끝낸 것이 아니므로 선택 취소
  private handleCancel = (event: PointerEvent) => {
    if (event.pointerId === this.pointerId) this.finish();
  };

  private update(event: PointerEvent): void {
    if (!this.start) return;
    this.area = toArea(this.start, this.toCell(event));
    this.handlers.onChange(this.area);
  }

  private finish(): void {
    this.pointerId = null;
    this.start = null;
    this.area = null;
    this.handlers.onChange(null);
  }
}
