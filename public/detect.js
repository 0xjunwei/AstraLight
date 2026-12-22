// Find one newly illuminated white phone. Use unmirrored pixels from a
// stationary camera. Reject ambiguous frames so the host can place a pin.
export function detect(before, after, width, height) {
  const size = width * height;
  if (!Number.isInteger(width) || !Number.isInteger(height) ||
      width < 8 || height < 8 || before?.length !== 4 * size ||
      after?.length !== 4 * size) return null;

  const delta = new Int16Array(size);
  const histogram = new Uint32Array(511);
  const luma = (frame, i) =>
    (54 * frame[i] + 183 * frame[i + 1] + 19 * frame[i + 2]) >> 8;

  for (let p = 0; p < size; p++) {
    const d = luma(after, p * 4) - luma(before, p * 4);
    delta[p] = d;
    histogram[d + 255]++;
  }
  // Compensate for modest exposure changes. Large changes or camera
  // motion make frame subtraction unreliable; ask for another capture.
  let shift = -255, count = 0;
  while ((count += histogram[shift + 255]) < size / 2) shift++;
  if (Math.abs(shift) > 45) return null;

  const mask = new Uint8Array(size);
  let changed = 0, lit = 0;
  for (let p = 0; p < size; p++) {
    const rise = delta[p] - shift;
    if (Math.abs(rise) > 52) changed++;
    if (rise < 68 || delta[p] < 60) continue;
    const i = p * 4, level = luma(after, i);
    const min = Math.min(after[i], after[i + 1], after[i + 2]);
    if (level < 164 || min < 128 || level - delta[p] > 146) continue;
    // Bright core pixels distinguish a screen from its diffuse glow.
    mask[p] = (level >= 190 && min >= 152 && rise >= 92) ? 2 : 1;
    lit++;
  }
  if (changed > 0.16 * size || lit > 0.06 * size || lit < 10) return null;

  const queue = new Int32Array(lit);
  let best = 0, second = 0, point = null;
  for (let start = 0; start < size; start++) {
    if (!mask[start]) continue;
    let n = 1, core = mask[start] - 1;
    queue[0] = start;
    mask[start] = 0;
    let left = width, right = 0, top = height, bottom = 0;
    let sx = 0, sy = 0, weight = 0;
    for (let k = 0; k < n; k++) {
      const p = queue[k], x = p % width, y = (p / width) | 0;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
      const w = delta[p] - shift;
      sx += (x + 0.5) * w; sy += (y + 0.5) * w; weight += w;
      for (let v = Math.max(0, y - 1); v <= Math.min(y + 1, height - 1); v++) {
        for (let u = Math.max(0, x - 1); u <= Math.min(x + 1, width - 1); u++) {
          const q = v * width + u;
          if (!mask[q]) continue;
          core += mask[q] - 1;
          mask[q] = 0;
          queue[n++] = q;
        }
      }
    }
    const w = right - left + 1, h = bottom - top + 1;
    if (n < 10 || n > size * 0.04 || core < n * 0.35 ||
        Math.min(w, h) < 3 || Math.max(w / h, h / w) > 4.5 ||
        n < w * h * 0.3) continue;

    // A nearby patch going dark at the same time often means a white
    // object moved. A phone switching on should add light locally.
    const pad = Math.max(4, Math.ceil(Math.max(w, h) * 0.7));
    let lost = 0;
    for (let y = Math.max(0, top - pad); y <= Math.min(height - 1, bottom + pad); y++) {
      for (let x = Math.max(0, left - pad); x <= Math.min(width - 1, right + pad); x++) {
        const p = y * width + x;
        if (delta[p] - shift < -75 && luma(before, p * 4) > 155) lost++;
      }
    }
    if (lost > n * 0.55) continue;
    const score = weight / Math.sqrt(n) * (0.5 + 0.5 * core / n);
    if (score > best) {
      second = best;
      best = score;
      point = { x: sx / weight / width, y: sy / weight / height };
    } else second = Math.max(second, score);
  }
  return second > 0.6 * best ? null : point;
}
