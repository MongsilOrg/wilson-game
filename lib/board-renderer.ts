import { SelectedArea, GRID_WIDTH, GRID_HEIGHT } from '@/types/game';
import { BoardPalette } from '@/lib/board-palette';
import { Grid } from '@/lib/grid';

// 3배 화면에서 2배와 구분되지 않지만 칠하는 픽셀은 두 배가 넘음
const MAX_PIXEL_RATIO = 2;

const images = new Map<number, HTMLImageElement>();

/** 1부터 9까지의 이미지. 게임을 다시 시작해도 새로 받지 않음 */
export function loadImages(onLoad: () => void): () => void {
  for (let value = 1; value <= 9; value++) {
    if (!images.has(value)) {
      const image = new Image();
      image.src = `/wilson/number_${value}.png`;
      images.set(value, image);
    }
  }
  images.forEach((image) => image.addEventListener('load', onLoad));
  return () => images.forEach((image) => image.removeEventListener('load', onLoad));
}

/** 캔버스를 표시 크기와 화면 배율에 맞춤. 크기가 같으면 내용 유지 */
function resizeBoard(canvas: HTMLCanvasElement): void {
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

export function drawBoard(
  canvas: HTMLCanvasElement,
  grid: Grid,
  selection: SelectedArea | null,
  palette: BoardPalette
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.clientWidth === 0) return;
  resizeBoard(canvas);

  // 아래 좌표는 모두 CSS 픽셀. shadowBlur만 변환을 따르지 않아 배율을 직접 곱함
  const ratio = canvas.width / canvas.clientWidth;
  const width = canvas.width / ratio;
  const height = canvas.height / ratio;
  const cellWidth = width / GRID_WIDTH;
  const cellHeight = height / GRID_HEIGHT;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  ctx.fillStyle = palette.surface;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = palette.gridLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let row = 1; row < GRID_HEIGHT; row++) {
    ctx.moveTo(0, row * cellHeight);
    ctx.lineTo(width, row * cellHeight);
  }
  for (let col = 1; col < GRID_WIDTH; col++) {
    ctx.moveTo(col * cellWidth, 0);
    ctx.lineTo(col * cellWidth, height);
  }
  ctx.stroke();

  const radius = Math.min(cellWidth, cellHeight) / 2;
  for (let row = 0; row < GRID_HEIGHT; row++) {
    for (let col = 0; col < GRID_WIDTH; col++) {
      const value = grid.getValue(row, col);
      if (value === 0) continue;

      const x = (col + 0.5) * cellWidth;
      const y = (row + 0.5) * cellHeight;
      const isSelected =
        selection !== null &&
        row >= selection.startRow && row <= selection.endRow &&
        col >= selection.startCol && col <= selection.endCol;

      if (isSelected) {
        ctx.save();
        ctx.shadowColor = palette.selectedGlow;
        ctx.shadowBlur = 15 * ratio;
        ctx.strokeStyle = palette.selectedRing;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, radius - 1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const image = images.get(value);
      if (image?.complete && image.naturalWidth > 0) {
        // 원본에 흰 사각형 배경이 있어 원형으로 잘라내지 않으면 어두운 테마에서 흰 타일로 보임
        const source = Math.min(image.naturalWidth, image.naturalHeight);
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(
          image,
          (image.naturalWidth - source) / 2, (image.naturalHeight - source) / 2, source, source,
          x - radius, y - radius, radius * 2, radius * 2
        );
        ctx.restore();
      } else {
        // 이미지를 받지 못해도 플레이할 수 있도록 숫자 표시
        ctx.fillStyle = palette.text;
        ctx.font = `700 ${radius}px "Pretendard Variable", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(value), x, y);
      }
    }
  }

  if (selection) {
    const x = selection.startCol * cellWidth;
    const y = selection.startRow * cellHeight;
    const areaWidth = (selection.endCol - selection.startCol + 1) * cellWidth;
    const areaHeight = (selection.endRow - selection.startRow + 1) * cellHeight;
    ctx.save();
    ctx.fillStyle = palette.selectionFill;
    ctx.fillRect(x, y, areaWidth, areaHeight);
    ctx.strokeStyle = palette.selectionStroke;
    ctx.lineWidth = 3;
    ctx.shadowColor = palette.selectionGlow;
    ctx.shadowBlur = 10 * ratio;
    ctx.strokeRect(x + 1, y + 1, areaWidth - 2, areaHeight - 2);
    ctx.restore();
  }
}
