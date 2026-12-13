import type {
  ArtworkDocument,
  DesignObject,
  Layer,
  LightingParams,
  MaterialParams,
  MaterialPresetId,
  SampleDesign,
} from './types';

function hash2D(ix: number, iy: number, seed: number): number {
  let n = ix * 374761393 + iy * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number, octaves = 3): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise(x * freq, y * freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [235, 232, 224];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360 / 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lum = (hex: string) => {
    const [r, g, b] = hexToRgb(hex).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = lum(hexA);
  const l2 = lum(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

// Cache synthesized procedural heightfields by signature
let cachedKey = '';
let cachedSize = 0;
let cachedNoiseField: Float32Array | null = null;

export function generateMaterialField(
  width: number,
  height: number,
  materialId: MaterialPresetId,
  params: MaterialParams
): Float32Array {
  const key = `${width}x${height}:${materialId}:${JSON.stringify(params)}`;
  if (cachedKey === key && cachedNoiseField && cachedSize === width * height) {
    return cachedNoiseField;
  }

  const out = new Float32Array(width * height);
  const rad = (params.direction * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const freq = Math.max(0.15, params.frequency) * 6.5;
  const seedMap: Record<MaterialPresetId, number> = {
    'fine-plaster': 11,
    'rough-plaster': 23,
    'modeling-paste': 37,
    'marble-powder': 53,
    'sand-texture': 71,
    concrete: 89,
    'stone-relief': 103,
    'organic-clay': 131,
    'smooth-gesso': 157,
    impasto: 179,
  };
  const seed = seedMap[materialId] ?? 19;

  for (let y = 0; y < height; y++) {
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const rx = nx * cosA - ny * sinA;
      const ry = nx * sinA + ny * cosA;

      let h = 0.5;
      const baseNoise = fbm(rx * freq, ry * freq * (1 + params.variation), seed, 3);
      const fineGrain = valueNoise(
        nx * freq * 12 + params.randomness * 4,
        ny * freq * 12,
        seed + 7
      );

      if (materialId === 'sand-texture') {
        const grain = valueNoise(nx * freq * 18, ny * freq * 18, seed + 2);
        const ripple = 0.5 + 0.5 * Math.sin(rx * freq * 5 + baseNoise * 4);
        h = grain * 0.65 + ripple * 0.35;
      } else if (materialId === 'impasto' || materialId === 'modeling-paste') {
        const streak = fbm(rx * freq * 0.7, ry * freq * 3.8, seed, 3);
        const ridge = Math.abs(streak - 0.5) * 2;
        h = 1 - Math.pow(ridge, 0.55 + params.edgeSharpness * 0.8);
      } else if (materialId === 'stone-relief' || materialId === 'concrete') {
        const strata = fbm(rx * freq * 0.9, ry * freq * 2.2, seed, 4);
        const pits = fineGrain < 0.22 * params.density ? -0.32 : 0;
        h = strata + pits;
      } else if (materialId === 'marble-powder') {
        const vein = Math.sin(rx * freq * 3 + fbm(rx * freq * 2, ry * freq * 2, seed, 3) * 6);
        h = 0.5 + 0.3 * vein + 0.2 * fineGrain;
      } else if (materialId === 'smooth-gesso') {
        const brush = valueNoise(rx * freq * 1.2, ry * freq * 16, seed);
        h = 0.45 + brush * 0.25 + fineGrain * 0.1;
      } else {
        h = baseNoise * (1 - params.roughness * 0.45) + fineGrain * (params.roughness * 0.45);
      }

      // Apply density, sharpness & randomness modulation
      const randJitter = (hash2D(x, y, seed + 99) - 0.5) * params.randomness * 0.25;
      h = (h - 0.5) * (0.5 + params.edgeSharpness * 0.9) + 0.5;
      h = 0.5 + (h - 0.5) * params.intensity * (0.45 + params.density * 0.7) + randJitter;
      out[y * width + x] = Math.max(0, Math.min(1, h));
    }
  }

  cachedKey = key;
  cachedSize = width * height;
  cachedNoiseField = out;
  return out;
}

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  sides: number
) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
    const px = cx + Math.cos(a) * rx;
    const py = cy + Math.sin(a) * ry;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawObjectToContext(
  ctx: CanvasRenderingContext2D,
  obj: Omit<DesignObject, 'id' | 'layerId'>,
  width: number,
  height: number,
  mode: 'color' | 'height',
  layerOpacity = 1
) {
  const minDim = Math.min(width, height);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, obj.opacity * layerOpacity));

  const isEraser = obj.kind === 'eraser';
  if (mode === 'height') {
    const hVal = isEraser
      ? 36
      : Math.max(10, Math.min(255, Math.round(110 + obj.relief * 135)));
    ctx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    ctx.strokeStyle = `rgb(${hVal},${hVal},${hVal})`;
  } else {
    ctx.fillStyle = obj.color;
    ctx.strokeStyle = obj.color;
  }

  if (obj.softness > 0.05) {
    ctx.shadowColor = mode === 'height' ? (ctx.fillStyle as string) : obj.color;
    ctx.shadowBlur = obj.softness * minDim * 0.045;
  }

  if (obj.kind === 'stroke' || obj.kind === 'knife' || obj.kind === 'eraser') {
    const pts = obj.points ?? [];
    if (pts.length > 0) {
      const lw = Math.max(1.5, obj.strokeWidth * minDim);
      ctx.lineWidth = lw;
      ctx.lineCap = obj.kind === 'knife' ? 'butt' : 'round';
      ctx.lineJoin = obj.kind === 'knife' ? 'bevel' : 'round';

      ctx.beginPath();
      ctx.moveTo(pts[0].x * width, pts[0].y * height);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const mx = ((prev.x + curr.x) * 0.5) * width;
        const my = ((prev.y + curr.y) * 0.5) * height;
        ctx.quadraticCurveTo(prev.x * width, prev.y * height, mx, my);
      }
      if (pts.length > 1) {
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x * width, last.y * height);
      } else {
        ctx.lineTo(pts[0].x * width + 0.5, pts[0].y * height + 0.5);
      }
      ctx.stroke();

      // Palette knife secondary crest ridge for tactile impasto edge
      if (obj.kind === 'knife' && pts.length > 1) {
        ctx.save();
        ctx.globalAlpha *= mode === 'height' ? 0.9 : 0.32;
        ctx.lineWidth = Math.max(1, lw * 0.22);
        if (mode === 'height') {
          ctx.strokeStyle = 'rgb(252,252,252)';
        } else {
          ctx.strokeStyle = '#FFFFFF';
        }
        ctx.translate(lw * 0.16, -lw * 0.16);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
    return;
  }

  // Geometric / organic shape primitives
  const cx = obj.x * width;
  const cy = obj.y * height;
  const w = Math.max(4, obj.w * width);
  const h = Math.max(4, obj.h * height);
  const lw = Math.max(1.5, obj.strokeWidth * minDim);

  ctx.translate(cx, cy);
  ctx.rotate(obj.rotation);
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (obj.shape) {
    case 'circle': {
      ctx.beginPath();
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      if (obj.filled) ctx.fill();
      else ctx.stroke();
      break;
    }
    case 'ring': {
      ctx.beginPath();
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'arc': {
      ctx.beginPath();
      ctx.ellipse(0, 0, w / 2, h / 2, 0, -Math.PI * 0.85, Math.PI * 0.15);
      if (obj.filled) {
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.stroke();
      }
      break;
    }
    case 'rect': {
      if (obj.filled) ctx.fillRect(-w / 2, -h / 2, w, h);
      else ctx.strokeRect(-w / 2, -h / 2, w, h);
      break;
    }
    case 'line': {
      ctx.beginPath();
      ctx.moveTo(-w / 2, 0);
      ctx.lineTo(w / 2, 0);
      ctx.stroke();
      break;
    }
    case 'ridge': {
      ctx.beginPath();
      ctx.moveTo(-w / 2, h * 0.25);
      ctx.quadraticCurveTo(0, -h * 0.65, w / 2, h * 0.25);
      ctx.stroke();
      if (mode === 'height') {
        ctx.lineWidth = Math.max(1, lw * 0.35);
        ctx.strokeStyle = 'rgb(255,255,255)';
        ctx.stroke();
      }
      break;
    }
    case 'wave': {
      const cycles = obj.waveCount ?? 2;
      const steps = 40;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = (t - 0.5) * w;
        const py = Math.sin(t * Math.PI * 2 * cycles) * (h * 0.38);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
    }
    case 'polygon': {
      drawPolygonPath(ctx, 0, 0, w / 2, h / 2, obj.sides ?? 6);
      if (obj.filled) ctx.fill();
      else ctx.stroke();
      break;
    }
    default: {
      ctx.beginPath();
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      if (obj.filled) ctx.fill();
      else ctx.stroke();
    }
  }

  ctx.restore();
}

export interface RenderArtworkOptions {
  applyLighting?: boolean;
  transparentBackground?: boolean;
  layerFilter?: Layer[];
}

export function renderArtworkBuffers(
  source: {
    canvas: { backgroundColor: string };
    materialId: MaterialPresetId;
    materialParams: MaterialParams;
    lighting: LightingParams;
    layers: Layer[];
    objects: Omit<DesignObject, 'id' | 'layerId'>[] | DesignObject[];
  },
  targetCanvas: HTMLCanvasElement,
  opts: RenderArtworkOptions = {}
): { heightField: Float32Array; width: number; height: number } {
  const width = targetCanvas.width;
  const height = targetCanvas.height;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) {
    return { heightField: new Float32Array(width * height), width, height };
  }

  // 1. Draw Color Buffer
  ctx.clearRect(0, 0, width, height);
  if (!opts.transparentBackground) {
    ctx.fillStyle = source.canvas.backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }

  const layerMap = new Map<string, Layer>();
  for (const l of source.layers) layerMap.set(l.id, l);

  // Height offscreen canvas
  const hCanvas = document.createElement('canvas');
  hCanvas.width = width;
  hCanvas.height = height;
  const hCtx = hCanvas.getContext('2d');
  if (hCtx) {
    hCtx.fillStyle = 'rgb(70,70,70)';
    hCtx.fillRect(0, 0, width, height);
  }

  for (const obj of source.objects) {
    const fullObj = obj as DesignObject;
    const layer = fullObj.layerId ? layerMap.get(fullObj.layerId) : undefined;
    if (layer && !layer.visible) continue;
    const lOpacity = layer ? layer.opacity : 1;
    const isEraser = obj.kind === 'eraser';

    if (isEraser) {
      if (opts.transparentBackground) {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        drawObjectToContext(ctx, obj, width, height, 'color', lOpacity);
        ctx.restore();
      } else {
        const patched: Omit<DesignObject, 'id' | 'layerId'> = {
          ...obj,
          color: source.canvas.backgroundColor,
        };
        drawObjectToContext(ctx, patched, width, height, 'color', lOpacity);
      }
    } else {
      drawObjectToContext(ctx, obj, width, height, 'color', lOpacity);
    }

    if (hCtx) {
      drawObjectToContext(hCtx, obj, width, height, 'height', lOpacity);
    }
  }

  // 2. Synthesize Procedural Material Field + Combine with Object Height
  const matField = generateMaterialField(width, height, source.materialId, source.materialParams);
  const combinedHeight = new Float32Array(width * height);
  const hData = hCtx ? hCtx.getImageData(0, 0, width, height).data : null;
  const reliefScale = source.materialParams.reliefHeight;

  for (let i = 0; i < width * height; i++) {
    const objH = hData ? hData[i * 4] / 255 : 0.27;
    const matH = matField[i];
    // Combine base object elevation with procedural plaster/paste micro-relief
    const h = objH * (0.7 + reliefScale * 0.45) + (matH - 0.5) * (0.28 + reliefScale * 0.42);
    combinedHeight[i] = Math.max(0, Math.min(1, h));
  }

  // 3. Apply Procedural Grazing / Directional Lighting
  if (opts.applyLighting !== false) {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const light = source.lighting;
    const az = (light.azimuth * Math.PI) / 180;
    const el = (light.elevation * Math.PI) / 180;
    const lx = Math.cos(el) * Math.cos(az);
    const ly = Math.cos(el) * Math.sin(az);
    const lz = Math.sin(el);
    const exagg = 4.2 * light.reliefExaggeration * (0.4 + reliefScale * 0.8);

    for (let y = 0; y < height; y++) {
      const y0 = Math.max(0, y - 1);
      const y1 = Math.min(height - 1, y + 1);
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        if (data[idx + 3] === 0) continue;

        const x0 = Math.max(0, x - 1);
        const x1 = Math.min(width - 1, x + 1);

        const dhx = (combinedHeight[y * width + x1] - combinedHeight[y * width + x0]) * exagg;
        const dhy = (combinedHeight[y1 * width + x] - combinedHeight[y0 * width + x]) * exagg;

        // Normal = normalize(-dhx, -dhy, 1)
        const invLen = 1 / Math.sqrt(dhx * dhx + dhy * dhy + 1);
        const nx = -dhx * invLen;
        const ny = -dhy * invLen;
        const nz = invLen;

        const dot = Math.max(0, nx * lx + ny * ly + nz * lz);
        const shadowTerm = 1 - light.shadowDepth * (1 - dot) * 0.72;
        const shade =
          light.ambient * 0.48 +
          dot * light.intensity * 0.78 * shadowTerm;

        // Subtle surface grain tint
        const grainBoost = (matField[y * width + x] - 0.5) * 0.14 * source.materialParams.intensity;
        const contrast = light.contrast;
        const factor = Math.max(0.22, Math.min(1.75, shade + grainBoost));

        for (let c = 0; c < 3; c++) {
          let val = data[idx + c] * factor;
          val = ((val / 255 - 0.5) * contrast + 0.5) * 255;
          data[idx + c] = Math.max(0, Math.min(255, Math.round(val)));
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return { heightField: combinedHeight, width, height };
}

export function renderSampleThumbnail(sample: SampleDesign, canvas: HTMLCanvasElement) {
  const defaultLighting: LightingParams = {
    azimuth: sample.lighting.azimuth ?? 40,
    elevation: sample.lighting.elevation ?? 30,
    intensity: sample.lighting.intensity ?? 1.15,
    shadowDepth: sample.lighting.shadowDepth ?? 0.68,
    ambient: sample.lighting.ambient ?? 0.52,
    contrast: sample.lighting.contrast ?? 1.08,
    reliefExaggeration: sample.lighting.reliefExaggeration ?? 1.45,
  };
  renderArtworkBuffers(
    {
      canvas: { backgroundColor: sample.colors[0] },
      materialId: sample.materialId,
      materialParams: sample.materialParams,
      lighting: defaultLighting,
      layers: [{ id: 'l1', name: 'Base', visible: true, locked: false, opacity: 1 }],
      objects: sample.objects,
    },
    canvas,
    { applyLighting: true }
  );
}

export function buildMaterialSpecimenCanvas(
  materialId: MaterialPresetId,
  params: MaterialParams,
  color: string,
  lighting: LightingParams,
  targetCanvas: HTMLCanvasElement
) {
  renderArtworkBuffers(
    {
      canvas: { backgroundColor: color },
      materialId,
      materialParams: params,
      lighting,
      layers: [{ id: 'l1', name: 'Specimen', visible: true, locked: false, opacity: 1 }],
      objects: [
        {
          kind: 'knife',
          x: 0.5,
          y: 0.5,
          w: 1,
          h: 1,
          rotation: 0,
          color,
          opacity: 0.9,
          relief: 0.85,
          strokeWidth: 0.14,
          softness: 0.12,
          filled: false,
          points: [
            { x: 0.14, y: 0.68 },
            { x: 0.45, y: 0.52 },
            { x: 0.86, y: 0.34 },
          ],
        },
        {
          kind: 'shape',
          shape: 'arc',
          x: 0.5,
          y: 0.5,
          w: 0.56,
          h: 0.56,
          rotation: -0.35,
          color,
          opacity: 0.88,
          relief: 0.72,
          strokeWidth: 0.055,
          softness: 0.16,
          filled: false,
        },
      ],
    },
    targetCanvas,
    { applyLighting: true }
  );
}
