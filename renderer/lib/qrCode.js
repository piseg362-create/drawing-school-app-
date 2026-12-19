/**
 * Pure JavaScript ISO/IEC 18004 QR Code Generator (Versions 1–10, Error Correction M, Byte Mode).
 * Works completely offline in both Node.js and Browser/Electron Canvas/SVG without external dependencies.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGenerator(ecCount) {
  let poly = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function computeRsRemainder(dataBytes, ecCount) {
  const gen = buildRsGenerator(ecCount);
  const res = new Uint8Array(dataBytes.length + ecCount);
  res.set(dataBytes, 0);
  for (let i = 0; i < dataBytes.length; i++) {
    const factor = res[i];
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], factor);
      }
    }
  }
  return res.slice(dataBytes.length);
}

// Level M specifications for Versions 1..10
const VERSION_SPECS = [
  null,
  { version: 1, size: 21, totalData: 16, ecPerBlock: 10, groups: [[1, 16]], remainder: 0, align: [] },
  { version: 2, size: 25, totalData: 28, ecPerBlock: 16, groups: [[1, 28]], remainder: 7, align: [6, 18] },
  { version: 3, size: 29, totalData: 44, ecPerBlock: 26, groups: [[1, 44]], remainder: 7, align: [6, 22] },
  { version: 4, size: 33, totalData: 64, ecPerBlock: 18, groups: [[2, 32]], remainder: 7, align: [6, 26] },
  { version: 5, size: 37, totalData: 86, ecPerBlock: 24, groups: [[2, 43]], remainder: 7, align: [6, 30] },
  { version: 6, size: 41, totalData: 108, ecPerBlock: 16, groups: [[4, 27]], remainder: 7, align: [6, 34] },
  { version: 7, size: 45, totalData: 124, ecPerBlock: 18, groups: [[4, 31]], remainder: 0, align: [6, 22, 38] },
  { version: 8, size: 49, totalData: 154, ecPerBlock: 22, groups: [[2, 38], [2, 39]], remainder: 0, align: [6, 24, 42] },
  { version: 9, size: 53, totalData: 182, ecPerBlock: 22, groups: [[3, 36], [2, 37]], remainder: 0, align: [6, 26, 46] },
  { version: 10, size: 57, totalData: 216, ecPerBlock: 26, groups: [[4, 43], [1, 44]], remainder: 0, align: [6, 28, 50] },
];

function selectVersion(byteLength) {
  for (let v = 1; v < VERSION_SPECS.length; v++) {
    const spec = VERSION_SPECS[v];
    const countBits = v <= 9 ? 8 : 16;
    const totalBitsNeeded = 4 + countBits + byteLength * 8;
    if (totalBitsNeeded <= spec.totalData * 8) {
      return spec;
    }
  }
  throw new Error(`QR payload too long (${byteLength} bytes). Maximum supported is 213 bytes.`);
}

function encodeBytesToCodewords(bytes, spec) {
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode indicator (0100)
  pushBits(0b0100, 4);
  // Character count indicator
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  // Payload bytes
  for (const b of bytes) {
    pushBits(b, 8);
  }

  const maxBits = spec.totalData * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  pushBits(0, terminatorLen);

  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    codewords.push(val);
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (codewords.length < spec.totalData) {
    codewords.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  // Split into RS blocks
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [blockCount, dataLen] of spec.groups) {
    for (let b = 0; b < blockCount; b++) {
      const slice = codewords.slice(offset, offset + dataLen);
      offset += dataLen;
      dataBlocks.push(slice);
      ecBlocks.push(computeRsRemainder(slice, spec.ecPerBlock));
    }
  }

  // Interleave data codewords + EC codewords
  const finalBits = [];
  const appendByte = (byte) => {
    for (let i = 7; i >= 0; i--) finalBits.push((byte >>> i) & 1);
  };

  const maxDataBlockLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataBlockLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) appendByte(block[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const block of ecBlocks) {
      appendByte(block[i]);
    }
  }
  for (let i = 0; i < spec.remainder; i++) {
    finalBits.push(0);
  }

  return finalBits;
}

function getBchFormatBits(maskIndex) {
  // Error correction M = 00
  const data = (0b00 << 3) | (maskIndex & 0b111);
  let d = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((d >>> i) & 1) {
      d ^= poly << (i - 10);
    }
  }
  return ((data << 10) | d) ^ 0b101010000010010;
}

function getBchVersionBits(version) {
  let d = version << 12;
  const poly = 0b1111100100101;
  for (let i = 17; i >= 12; i--) {
    if ((d >>> i) & 1) {
      d ^= poly << (i - 12);
    }
  }
  return (version << 12) | d;
}

function createBaseMatrix(spec) {
  const n = spec.size;
  const modules = Array.from({ length: n }, () => new Array(n).fill(false));
  const reserved = Array.from({ length: n }, () => new Array(n).fill(false));

  const setFixed = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    modules[r][c] = Boolean(dark);
    reserved[r][c] = true;
  };

  const drawFinder = (top, left) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const isDark =
          inOuter &&
          (r === 0 ||
            r === 6 ||
            c === 0 ||
            c === 6 ||
            (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFixed(rr, cc, isDark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Alignment patterns
  const centers = spec.align;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const rCenter = centers[i];
      const cCenter = centers[j];
      if (reserved[rCenter][cCenter]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const isDark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFixed(rCenter + dr, cCenter + dc, isDark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    const dark = i % 2 === 0;
    if (!reserved[6][i]) setFixed(6, i, dark);
    if (!reserved[i][6]) setFixed(i, 6, dark);
  }

  // Dark module
  setFixed(4 * spec.version + 9, 8, true);

  // Reserve format info strips
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = n - 8; i < n; i++) {
    reserved[8][i] = true;
  }
  for (let i = n - 7; i < n; i++) {
    reserved[i][8] = true;
  }

  // Version info for versions >= 7
  if (spec.version >= 7) {
    const vBits = getBchVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((vBits >>> i) & 1);
      const r = Math.floor(i / 3);
      const c = (i % 3) + n - 11;
      setFixed(r, c, bit);
      setFixed(c, r, bit);
    }
  }

  return { modules, reserved };
}

function applyDataAndMask(spec, bitStream, maskIndex) {
  const { modules, reserved } = createBaseMatrix(spec);
  const n = spec.size;

  const maskFn = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ][maskIndex];

  let bitIdx = 0;
  let upward = true;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (reserved[r][c]) continue;
        const bit = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
        modules[r][c] = Boolean(bit) !== maskFn(r, c);
      }
    }
    upward = !upward;
  }

  // Write 15-bit BCH format info per ISO/IEC 18004 (bit 14 = MSB, bit 0 = LSB)
  const fmt = getBchFormatBits(maskIndex);
  const strip1Coords = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const strip2Coords = [
    [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
    [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1],
  ];
  for (let b = 0; b < 15; b++) {
    const bit = Boolean((fmt >>> (14 - b)) & 1);
    const [r1, c1] = strip1Coords[b];
    const [r2, c2] = strip2Coords[b];
    modules[r1][c1] = bit;
    modules[r2][c2] = bit;
  }

  return modules;
}

function evaluatePenalty(modules) {
  const n = modules.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same-color modules in row/col
  for (let r = 0; r < n; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < n; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < n; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const color = modules[r][c];
      if (
        modules[r][c + 1] === color &&
        modules[r + 1][c] === color &&
        modules[r + 1][c + 1] === color
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 4: dark ratio deviation from 50%
  let darkCount = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const pct = (darkCount * 100) / (n * n);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;

  return penalty;
}

/**
 * Generates an ISO/IEC 18004 QR matrix for any UTF-8 string (up to ~213 bytes).
 */
export function encodeQrMatrix(text) {
  const utf8Bytes = Array.from(new TextEncoder().encode(String(text || "")));
  const spec = selectVersion(utf8Bytes.length);
  const bitStream = encodeBytesToCodewords(utf8Bytes, spec);

  let bestMask = 0;
  let bestModules = null;
  let lowestPenalty = Infinity;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = applyDataAndMask(spec, bitStream, mask);
    const penalty = evaluatePenalty(candidate);
    if (penalty < lowestPenalty) {
      lowestPenalty = penalty;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  return {
    version: spec.version,
    size: spec.size,
    mask: bestMask,
    modules: bestModules,
  };
}

/**
 * Renders a crisp inline SVG markup string for a given payload.
 */
export function renderQrSvg(
  text,
  { margin = 2, fg = "#111827", bg = "#ffffff", size = 180 } = {}
) {
  const { size: n, modules } = encodeQrMatrix(text);
  const total = n + margin * 2;
  const rects = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c]) {
        rects.push(`<rect x="${c + margin}" y="${r + margin}" width="1" height="1" fill="${fg}"/>`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${bg}"/>${rects.join("")}</svg>`;
}

/**
 * Draws a crisp QR code directly onto a 2D canvas context.
 */
export function drawQrToCanvas(
  ctx,
  text,
  x,
  y,
  targetSize,
  { margin = 2, fg = "#0f172a", bg = "#ffffff" } = {}
) {
  const { size: n, modules } = encodeQrMatrix(text);
  const totalModules = n + margin * 2;
  const cell = targetSize / totalModules;

  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, targetSize, targetSize);

  ctx.fillStyle = fg;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c]) {
        const px = Math.floor(x + (c + margin) * cell);
        const py = Math.floor(y + (r + margin) * cell);
        const nextPx = Math.floor(x + (c + margin + 1) * cell);
        const nextPy = Math.floor(y + (r + margin + 1) * cell);
        ctx.fillRect(px, py, Math.max(1, nextPx - px), Math.max(1, nextPy - py));
      }
    }
  }
  ctx.restore();
}
