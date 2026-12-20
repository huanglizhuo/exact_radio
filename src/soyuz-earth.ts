// Natural Earth II, 1:50m shaded relief with water (NE2_50M_SR_W), resized to 2048×1024.
// https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-2/
export type SoyuzTexture = (longitude: number, latitude: number, size: number) => HTMLCanvasElement;

interface SphereLUT {
  size: number;
  indices: Uint32Array;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
}

const MAX_CACHED_LUTS = 4;
const lutCache = new Map<number, SphereLUT>();

function getSphereLUT(size: number): SphereLUT {
  const cached = lutCache.get(size);
  if (cached) return cached;

  const rowStarts = new Int32Array(size);
  let count = 0;
  for (let row = 0; row < size; row++) {
    const y = 1 - (2 * row + 1) / size;
    const span = 1 - y * y;
    const start = Math.floor((size * (1 - Math.sqrt(span))) / 2);
    rowStarts[row] = start;
    const rowLen = size - 2 * start;
    if (rowLen > 0) count += rowLen;
  }

  const indices = new Uint32Array(count);
  const xs = new Float32Array(count);
  const ys = new Float32Array(count);
  const zs = new Float32Array(count);

  let k = 0;
  for (let row = 0; row < size; row++) {
    const y = 1 - (2 * row + 1) / size;
    const span = 1 - y * y;
    const start = rowStarts[row];
    const end = size - start;
    const rowOffset = row * size;
    for (let col = start; col < end; col++) {
      const x = (2 * col + 1) / size - 1;
      const z2 = span - x * x;
      indices[k] = rowOffset + col;
      xs[k] = x;
      ys[k] = y;
      zs[k] = z2 > 0 ? Math.sqrt(z2) : 0;
      k += 1;
    }
  }

  const lut: SphereLUT = { size, indices, x: xs, y: ys, z: zs };
  if (lutCache.size >= MAX_CACHED_LUTS) {
    const oldestKey = lutCache.keys().next().value;
    if (oldestKey !== undefined) lutCache.delete(oldestKey);
  }
  lutCache.set(size, lut);
  return lut;
}

export async function loadSoyuzTexture(url: string): Promise<SoyuzTexture> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  const { width, height } = image;
  const layer = document.createElement('canvas');
  layer.width = width;
  layer.height = height;
  const ctx = layer.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, width, height).data;

  // Deeper sea and warmer land under the glass. Tint the flat map once, before projecting.
  for (let i = 0; i < pixels.length; i += 4) {
    const blue = Math.min(1, Math.max(0, (pixels[i + 2] - pixels[i]) / 65));
    const green = Math.min(1, Math.max(0, (pixels[i + 1] - pixels[i]) / 32)) * (1 - blue);
    pixels[i] -= 75 * blue + 28 * green;
    pixels[i + 1] -= 41 * blue + 12 * green;
    pixels[i + 2] -= 24 * blue + 25 * green + 12;
  }

  const source = new Uint32Array(pixels.buffer);
  const widthOver2Pi = width / (2 * Math.PI);
  const heightOverPi = height / Math.PI;
  const maxV = height - 1;
  let frame: ImageData;
  let target: Uint32Array;
  let lut: SphereLUT;
  let lastLat: number, lastLon: number;

  return (longitude, latitude, size) => {
    if (size !== layer.width || !frame) {
      layer.width = layer.height = size;
      frame = ctx.createImageData(size, size);
      target = new Uint32Array(frame.data.buffer);
      lut = getSphereLUT(size);
    } else if (lastLat === latitude && lastLon === longitude) {
      return layer;
    }
    lastLat = latitude;
    lastLon = longitude;
    const rad = (latitude * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    const u0 = width * (1.5 + longitude / 360);

    const { indices, x: xs, y: ys, z: zs } = lut;
    const len = indices.length;

    // Inverse orthographic projection, using the same camera as the country borders.
    for (let i = 0; i < len; i++) {
      const x = xs[i];
      const y = ys[i];
      const z = zs[i];
      const u = Math.floor(u0 + Math.atan2(x, z * cos - y * sin) * widthOver2Pi) % width;
      const c = z * sin + y * cos;
      const v = Math.floor(Math.acos(c > 1 ? 1 : c < -1 ? -1 : c) * heightOverPi);
      target[indices[i]] = source[(v > maxV ? maxV : v) * width + u];
    }
    ctx.putImageData(frame, 0, 0);
    return layer;
  };
}
