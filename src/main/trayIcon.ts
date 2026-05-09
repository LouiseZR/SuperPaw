import { nativeImage, nativeTheme } from "electron";

import { renderHeartTrayIcon } from "./trayIconPixels";

export function createTrayImage(): Electron.NativeImage {
  const size = 22;

  if (process.platform === "darwin") {
    const image = nativeImage.createFromBuffer(renderHeartTrayIcon(size, [0, 0, 0]), {
      width: size,
      height: size
    });
    image.setTemplateImage(true);
    return image;
  }

  const color: [number, number, number] = nativeTheme.shouldUseDarkColors
    ? [255, 255, 255]
    : [0, 0, 0];
  return nativeImage.createFromBuffer(renderHeartTrayIcon(size, color), { width: size, height: size });
}
