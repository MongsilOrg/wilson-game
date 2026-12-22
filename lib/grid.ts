import { GRID_WIDTH, GRID_HEIGHT, SelectedArea } from '@/types/game';

const TARGET_SUM = 10;

/** 화면과 서버의 점수 재계산이 함께 쓰는 게임판 */
export class Grid {
  private cells: number[];

  /** @param board 왼쪽 위부터 가로로 늘어놓은 칸 값 */
  constructor(board: number[]) {
    if (board.length !== GRID_WIDTH * GRID_HEIGHT) {
      throw new Error('게임판 크기가 올바르지 않습니다.');
    }
    this.cells = [...board];
  }

  /** 지운 칸은 0 */
  getValue(row: number, col: number): number {
    return this.cells[row * GRID_WIDTH + col];
  }

  /**
   * 영역의 합이 10이면 지우고 지운 개수를 반환, 아니면 0
   */
  clearArea({ startRow, startCol, endRow, endCol }: SelectedArea): number {
    const targets: number[] = [];
    let sum = 0;

    for (let row = startRow; row <= endRow; row++) {
      for (let col = startCol; col <= endCol; col++) {
        const index = row * GRID_WIDTH + col;
        if (this.cells[index] === 0) continue;
        sum += this.cells[index];
        targets.push(index);
      }
    }

    if (sum !== TARGET_SUM) return 0;
    for (const index of targets) this.cells[index] = 0;
    return targets.length;
  }
}
