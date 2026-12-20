// Natural Earth II, 1:50m shaded relief with water (NE2_50M_SR_W), resized to 2048×1024.
// https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-2/
export type SoyuzTexture = (longitude: number, latitude: number, size: number) => HTMLCanvasElement;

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
  let frame: ImageData;
  let target: Uint32Array;
  let lastLat: number, lastLon: number;

  return (longitude, latitude, size) => {
    if (size !== layer.width || !frame) {
      layer.width = layer.height = size;
      frame = ctx.createImageData(size, size);
      target = new Uint32Array(frame.data.buffer);
    } else if (lastLat === latitude && lastLon === longitude) {
      return layer;
    }
    lastLat = latitude;
    lastLon = longitude;
    const sin = Math.sin(latitude * Math.PI / 180);
    const cos = Math.cos(latitude * Math.PI / 180);
    const u0 = width * (1.5 + longitude / 360);

    // Inverse orthographic projection, using the same camera as the country borders.
    for (let row = 0; row < size; row++) {
      const y = 1 - (2 * row + 1) / size;
      const span = 1 - y * y;
      const start = Math.floor(size * (1 - Math.sqrt(span)) / 2);
      for (let col = start; col < size - start; col++) {
        const x = (2 * col + 1) / size - 1;
        const z = Math.sqrt(Math.max(0, span - x * x));
        const u = Math.floor(u0 + Math.atan2(x, z * cos - y * sin) * width / (2 * Math.PI)) % width;
        const v = Math.floor(Math.acos(Math.min(1, Math.max(-1, z * sin + y * cos))) * height / Math.PI);
        target[row * size + col] = source[Math.min(height - 1, v) * width + u];
      }
    }
    ctx.putImageData(frame, 0, 0);
    return layer;
  };
}
