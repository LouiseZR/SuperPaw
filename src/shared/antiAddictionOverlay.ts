export type OverlayRectangle = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type AntiAddictionOverlayBoundsInput = {
  workArea: OverlayRectangle;
  margin: number;
  minimumWidth?: number;
  minimumHeight?: number;
};

export function calculateAntiAddictionOverlayBounds({
  workArea,
  margin
}: AntiAddictionOverlayBoundsInput): OverlayRectangle {
  const inset = Math.max(0, Math.trunc(margin));
  const availableWidth = Math.max(1, workArea.width - inset * 2);
  const availableHeight = Math.max(1, workArea.height - inset * 2);

  return {
    x: workArea.x + inset,
    y: workArea.y + inset,
    width: availableWidth,
    height: availableHeight
  };
}
