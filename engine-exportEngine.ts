import { renderArtworkBuffers } from './engine-textureEngine';
import { uid } from './state-studioStore';
import type { ArtworkDocument, DesignObject, ExportSettings } from './types';

export function computeExportDimensions(
  doc: ArtworkDocument,
  settings: ExportSettings
): { width: number; height: number } {
  if (settings.useCustomSize) {
    return {
      width: Math.max(200, Math.min(4800, Math.round(settings.customWidthPx))),
      height: Math.max(200, Math.min(4800, Math.round(settings.customHeightPx))),
    };
  }
  const basePxPerCm = 14 * settings.scale;
  const w = Math.max(320, Math.min(4800, Math.round(doc.canvas.widthCm * basePxPerCm)));
  const h = Math.max(320, Math.min(4800, Math.round(doc.canvas.heightCm * basePxPerCm)));
  return { width: w, height: h };
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeSlug(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06ff]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'void-texture-artwork'
  );
}

export async function exportRaster(
  doc: ArtworkDocument,
  settings: ExportSettings,
  format: 'png' | 'jpeg'
): Promise<void> {
  const { width, height } = computeExportDimensions(doc, settings);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const transparent = format === 'png' && settings.transparentBg;
  renderArtworkBuffers(doc, canvas, {
    applyLighting: settings.bakeLighting,
    transparentBackground: transparent,
  });

  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const quality = format === 'jpeg' ? settings.jpegQuality : undefined;

  await new Promise<void>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Canvas encoding failed'));
          return;
        }
        triggerBlobDownload(blob, `${safeSlug(doc.name)}.${format}`);
        resolve();
      },
      mime,
      quality
    );
  });
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function objectToSvgElement(
  obj: DesignObject,
  width: number,
  height: number,
  layerOpacity: number
): string {
  const minDim = Math.min(width, height);
  const opacity = (obj.opacity * layerOpacity).toFixed(3);
  const lw = Math.max(1.5, obj.strokeWidth * minDim).toFixed(2);
  const color = escapeXml(obj.color);

  if (obj.kind === 'stroke' || obj.kind === 'knife' || obj.kind === 'eraser') {
    const pts = obj.points ?? [];
    if (pts.length === 0) return '';
    let d = `M ${(pts[0].x * width).toFixed(2)} ${(pts[0].y * height).toFixed(2)}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const mx = (((prev.x + curr.x) * 0.5) * width).toFixed(2);
      const my = (((prev.y + curr.y) * 0.5) * height).toFixed(2);
      d += ` Q ${(prev.x * width).toFixed(2)} ${(prev.y * height).toFixed(2)} ${mx} ${my}`;
    }
    if (pts.length > 1) {
      const last = pts[pts.length - 1];
      d += ` L ${(last.x * width).toFixed(2)} ${(last.y * height).toFixed(2)}`;
    }
    const strokeCol = obj.kind === 'eraser' ? 'none' : color;
    if (strokeCol === 'none') return '';
    const cap = obj.kind === 'knife' ? 'butt' : 'round';
    return `<path d="${d}" fill="none" stroke="${strokeCol}" stroke-width="${lw}" stroke-linecap="${cap}" stroke-linejoin="round" opacity="${opacity}" />`;
  }

  const cx = (obj.x * width).toFixed(2);
  const cy = (obj.y * height).toFixed(2);
  const w = Math.max(4, obj.w * width);
  const h = Math.max(4, obj.h * height);
  const deg = ((obj.rotation * 180) / Math.PI).toFixed(2);
  const transform = `translate(${cx} ${cy}) rotate(${deg})`;
  const fill = obj.filled ? color : 'none';
  const stroke = obj.filled ? 'none' : color;

  switch (obj.shape) {
    case 'circle':
    case 'ring': {
      const rx = (w / 2).toFixed(2);
      const ry = (h / 2).toFixed(2);
      const isRing = obj.shape === 'ring';
      return `<ellipse cx="0" cy="0" rx="${rx}" ry="${ry}" transform="${transform}" fill="${isRing ? 'none' : fill}" stroke="${isRing ? color : stroke}" stroke-width="${lw}" opacity="${opacity}" />`;
    }
    case 'rect': {
      return `<rect x="${(-w / 2).toFixed(2)}" y="${(-h / 2).toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" transform="${transform}" fill="${fill}" stroke="${stroke}" stroke-width="${lw}" opacity="${opacity}" />`;
    }
    case 'line': {
      return `<line x1="${(-w / 2).toFixed(2)}" y1="0" x2="${(w / 2).toFixed(2)}" y2="0" transform="${transform}" stroke="${color}" stroke-width="${lw}" stroke-linecap="round" opacity="${opacity}" />`;
    }
    case 'ridge': {
      const d = `M ${(-w / 2).toFixed(2)} ${(h * 0.25).toFixed(2)} Q 0 ${(-h * 0.65).toFixed(2)} ${(w / 2).toFixed(2)} ${(h * 0.25).toFixed(2)}`;
      return `<path d="${d}" transform="${transform}" fill="none" stroke="${color}" stroke-width="${lw}" stroke-linecap="round" opacity="${opacity}" />`;
    }
    case 'wave': {
      const cycles = obj.waveCount ?? 2;
      const steps = 40;
      let d = '';
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = ((t - 0.5) * w).toFixed(2);
        const py = (Math.sin(t * Math.PI * 2 * cycles) * (h * 0.38)).toFixed(2);
        d += i === 0 ? `M ${px} ${py}` : ` L ${px} ${py}`;
      }
      return `<path d="${d}" transform="${transform}" fill="none" stroke="${color}" stroke-width="${lw}" stroke-linecap="round" opacity="${opacity}" />`;
    }
    case 'polygon': {
      const sides = obj.sides ?? 6;
      const pts: string[] = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        pts.push(`${(Math.cos(a) * (w / 2)).toFixed(2)},${(Math.sin(a) * (h / 2)).toFixed(2)}`);
      }
      return `<polygon points="${pts.join(' ')}" transform="${transform}" fill="${fill}" stroke="${stroke}" stroke-width="${lw}" opacity="${opacity}" />`;
    }
    case 'arc':
    default: {
      const rx = w / 2;
      const ry = h / 2;
      const a0 = -Math.PI * 0.85;
      const a1 = Math.PI * 0.15;
      const x0 = (Math.cos(a0) * rx).toFixed(2);
      const y0 = (Math.sin(a0) * ry).toFixed(2);
      const x1 = (Math.cos(a1) * rx).toFixed(2);
      const y1 = (Math.sin(a1) * ry).toFixed(2);
      const d = `M ${x0} ${y0} A ${rx.toFixed(2)} ${ry.toFixed(2)} 0 0 1 ${x1} ${y1}${obj.filled ? ' Z' : ''}`;
      return `<path d="${d}" transform="${transform}" fill="${fill}" stroke="${stroke}" stroke-width="${lw}" stroke-linecap="round" opacity="${opacity}" />`;
    }
  }
}

export function exportSVG(doc: ArtworkDocument, settings: ExportSettings) {
  const { width, height } = computeExportDimensions(doc, settings);
  const layerMap = new Map(doc.layers.map((l) => [l.id, l]));
  const freq = (0.012 * doc.materialParams.frequency).toFixed(4);
  const surfaceScale = (1.5 + doc.materialParams.reliefHeight * 5).toFixed(2);

  const elements = doc.objects
    .map((obj) => {
      const layer = layerMap.get(obj.layerId);
      if (layer && !layer.visible) return '';
      return objectToSvgElement(obj, width, height, layer?.opacity ?? 1);
    })
    .filter(Boolean)
    .join('\n    ');

  const bgRect = settings.transparentBg
    ? ''
    : `<rect width="100%" height="100%" fill="${escapeXml(doc.canvas.backgroundColor)}" />`;

  const filterAttr = settings.bakeLighting ? ' filter="url(#voidReliefFilter)"' : '';

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <title>${escapeXml(doc.name)} — VOID TEXTURE STUDIO</title>
  <defs>
    <filter id="voidReliefFilter" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" result="noise" />
      <feDiffuseLighting in="noise" lighting-color="#ffffff" surfaceScale="${surfaceScale}" result="light">
        <feDistantLight azimuth="${doc.lighting.azimuth}" elevation="${doc.lighting.elevation}" />
      </feDiffuseLighting>
      <feBlend in="SourceGraphic" in2="light" mode="multiply" />
    </filter>
  </defs>
  <g${filterAttr}>
    ${bgRect}
    ${elements}
  </g>
</svg>`;

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, `${safeSlug(doc.name)}.svg`);
}

export function exportProjectJSON(doc: ArtworkDocument) {
  const payload = {
    schema: 'void-texture-studio/v1',
    exportedAt: new Date().toISOString(),
    project: doc,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerBlobDownload(blob, `${safeSlug(doc.name)}.voidstudio.json`);
}

export function parseAndValidateProjectJSON(raw: string): ArtworkDocument {
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const candidate = (parsed.project ?? parsed) as Partial<ArtworkDocument>;

  if (
    !candidate ||
    typeof candidate !== 'object' ||
    typeof candidate.name !== 'string' ||
    !candidate.canvas ||
    typeof candidate.canvas.widthCm !== 'number' ||
    typeof candidate.canvas.heightCm !== 'number' ||
    typeof candidate.canvas.backgroundColor !== 'string' ||
    !candidate.materialParams ||
    !candidate.colors ||
    !candidate.lighting ||
    !Array.isArray(candidate.layers) ||
    !Array.isArray(candidate.objects)
  ) {
    throw new Error('Invalid VOID TEXTURE STUDIO project schema');
  }

  return {
    ...(candidate as ArtworkDocument),
    id: typeof candidate.id === 'string' && candidate.id ? candidate.id : uid('proj'),
    updatedAt: Date.now(),
    createdAt: typeof candidate.createdAt === 'number' ? candidate.createdAt : Date.now(),
  };
}
