/**
 * Auto-crops a crisp square head portrait from a transparent pet/character frame data URL.
 * Focuses on the upper ~46% alpha bounding band so keyboards, desk props, and sideways tails
 * never skew the crop away from the cat/character's face and ears.
 */

const PORTRAIT_SCAN_MAX = 256;

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export async function cropHeadPortraitFromDataUrl(
  rawDataUrl: string | null | undefined,
  outputSize = 144,
): Promise<string | null> {
  if (!rawDataUrl || typeof rawDataUrl !== 'string' || !rawDataUrl.startsWith('data:image/')) {
    return null;
  }
  const img = await loadImageElement(rawDataUrl);
  if (!img || img.naturalWidth < 8 || img.naturalHeight < 8) return null;

  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  const scale = Math.min(1, PORTRAIT_SCAN_MAX / Math.max(srcW, srcH));
  const scanW = Math.max(16, Math.round(srcW * scale));
  const scanH = Math.max(16, Math.round(srcH * scale));

  const scanCanvas = document.createElement('canvas');
  scanCanvas.width = scanW;
  scanCanvas.height = scanH;
  const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
  if (!scanCtx) return null;

  scanCtx.clearRect(0, 0, scanW, scanH);
  scanCtx.drawImage(img, 0, 0, scanW, scanH);

  let pixels: Uint8ClampedArray;
  try {
    pixels = scanCtx.getImageData(0, 0, scanW, scanH).data;
  } catch {
    return null;
  }

  let minX = scanW;
  let maxX = -1;
  let minY = scanH;
  let maxY = -1;
  for (let y = 0; y < scanH; y++) {
    const rowOff = y * scanW * 4;
    for (let x = 0; x < scanW; x++) {
      if (pixels[rowOff + x * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) return null;

  const boxW = maxX - minX + 1;
  const boxH = maxY - minY + 1;

  // Scan the top 45% vertical band of the silhouette to locate the head/ears center
  // without being pulled horizontally by a wide keyboard, mouse pad, or sideways tail.
  const headBandBottom = Math.min(maxY, Math.round(minY + boxH * 0.45));
  let headMinX = scanW;
  let headMaxX = -1;
  for (let y = minY; y <= headBandBottom; y++) {
    const rowOff = y * scanW * 4;
    for (let x = minX; x <= maxX; x++) {
      if (pixels[rowOff + x * 4 + 3] > 28) {
        if (x < headMinX) headMinX = x;
        if (x > headMaxX) headMaxX = x;
      }
    }
  }
  if (headMaxX <= headMinX) {
    headMinX = minX;
    headMaxX = maxX;
  }

  const invScale = 1 / scale;
  const realMinY = minY * invScale;
  const realBoxH = boxH * invScale;
  const realHeadMinX = headMinX * invScale;
  const realHeadMaxX = (headMaxX + 1) * invScale;
  const realHeadW = Math.max(16, realHeadMaxX - realHeadMinX);
  const realHeadCx = (realHeadMinX + realHeadMaxX) * 0.5;

  // Tight square crop around the head & ears with slight headroom so hats/ears never clip.
  const desiredSide = Math.max(realHeadW * 1.18, realBoxH * 0.46);
  const maxAllowedSide = Math.min(srcW, srcH, Math.max(realHeadW * 1.55, realBoxH * 0.78));
  const cropSide = clamp(desiredSide, 32, Math.max(32, maxAllowedSide));

  const sx = clamp(realHeadCx - cropSide * 0.5, 0, Math.max(0, srcW - cropSide));
  const sy = clamp(realMinY - cropSide * 0.09, 0, Math.max(0, srcH - cropSide));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outputSize;
  outCanvas.height = outputSize;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;

  outCtx.clearRect(0, 0, outputSize, outputSize);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, outputSize, outputSize);

  try {
    const webp = outCanvas.toDataURL('image/webp', 0.9);
    if (webp && webp.startsWith('data:image/webp')) return webp;
  } catch {
    // fallback to png below
  }
  try {
    return outCanvas.toDataURL('image/png');
  } catch {
    return null;
  }
}
