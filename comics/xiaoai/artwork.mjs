import path from 'node:path';
import {chromium} from 'playwright';
import {atomicWrite, checkDestination, imageFile} from '../../src/files.mjs';

// Compose six independently cropped scenes into the locked diagonal gutters.
// The drawing model supplies scenes; the tool owns the page geometry.
export async function composeDiagonalArtwork(content, layout, directory) {
  const sourcePath = path.resolve(directory, content.artwork.sourceFile);
  const targetPath = await checkDestination(path.resolve(directory, content.artwork.file), [sourcePath]);
  const source = await imageFile(sourcePath);
  if (!Array.isArray(content.artwork.crops) || content.artwork.crops.length !== 6) {
    throw Error('斜切构图需要六格源画面裁切坐标');
  }
  const browser = await chromium.launch({headless: true});
  try {
    const page = await browser.newPage({viewport: {width: layout.canvas.width, height: layout.canvas.height}});
    const dataUrl = await page.evaluate(async ({url, crops, frames, canvasSize, geometry}) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvasSize.width;
      canvas.height = canvasSize.height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const {tiltPx, gapPx} = geometry;
      for (let i = 0; i < 6; i++) {
        const crop = crops[i], frame = frames[i];
        const {x, y, width: w, height: h} = frame;
        const [sx, sy, sw, sh] = crop.box;
        if (![sx, sy, sw, sh].every(Number.isFinite) || sw <= 0 || sh <= 0 || sx < 0 || sy < 0 || sx + sw > image.naturalWidth || sy + sh > image.naturalHeight) {
          throw Error(`第${i + 1}格源画面裁切越界`);
        }
        const topPad = crop.topPad || 0;
        if (!Number.isFinite(topPad) || topPad < 0 || topPad >= h / 3) throw Error(`第${i + 1}格顶部留白不合法`);
        ctx.save();
        ctx.beginPath();
        if (i % 2 === 0) {
          ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - tiltPx, y + h); ctx.lineTo(x, y + h);
        } else {
          ctx.moveTo(x + tiltPx + gapPx, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x + gapPx, y + h);
        }
        ctx.closePath(); ctx.clip();
        if (topPad) ctx.drawImage(image, sx, sy, sw, 1, x, y, w, topPad);
        const drawY = y + topPad, drawH = h - topPad, targetRatio = w / drawH, sourceRatio = sw / sh;
        let cx = sx, cy = sy, cw = sw, ch = sh;
        if (sourceRatio < targetRatio) {
          ch = sw / targetRatio;
          cy += (sh - ch) * (crop.focusY ?? .5);
        } else {
          cw = sh * targetRatio;
          cx += (sw - cw) * (crop.focusX ?? .5);
        }
        ctx.drawImage(image, cx, cy, cw, ch, x, drawY, w, drawH);
        ctx.restore();
      }
      return canvas.toDataURL('image/png');
    }, {url: source.url, crops: content.artwork.crops, frames: layout.panels, canvasSize: layout.canvas, geometry: layout.artworkComposition});
    await atomicWrite(targetPath, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  } finally {
    await browser.close();
  }
  return {sourcePath, targetPath};
}
