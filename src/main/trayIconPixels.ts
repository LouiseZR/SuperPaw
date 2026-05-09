export type Rgb = [number, number, number];

export function renderHeartTrayIcon(size: number, color: Rgb): Buffer {
  const buf = Buffer.alloc(size * size * 4, 0);
  const [r, g, b] = color;

  function fillPixel(x: number, y: number): void {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const i = (y * size + x) * 4;
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = 255;
  }

  const rows: Array<Array<[number, number]>> = [
    [],
    [],
    [],
    [
      [5, 8],
      [14, 17]
    ],
    [
      [4, 10],
      [12, 18]
    ],
    [[3, 19]],
    [[2, 20]],
    [[2, 20]],
    [[3, 19]],
    [[3, 19]],
    [[4, 18]],
    [[4, 18]],
    [[5, 17]],
    [[6, 16]],
    [[7, 15]],
    [[8, 14]],
    [[9, 13]],
    [[10, 12]]
  ];

  rows.forEach((spans, y) => {
    for (const [start, end] of spans) {
      for (let x = start; x <= end; x++) {
        fillPixel(x, y);
      }
    }
  });

  return buf;
}
