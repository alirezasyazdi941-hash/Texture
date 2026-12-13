import { renderArtworkBuffers } from './engine-textureEngine';
import { store } from './state-studioStore';
import type { WallPresetId } from './types';

interface WallTheme {
  wallTop: string;
  wallBottom: string;
  trim: string;
  floor: string;
  furniture: string;
  furnitureShade: string;
  lightTint: string;
  frameColor: string;
}

const WALL_THEMES: Record<WallPresetId, WallTheme> = {
  'minimal-white': {
    wallTop: '#F4F3EF',
    wallBottom: '#E6E4DE',
    trim: '#D5D2CA',
    floor: '#CEC6B8',
    furniture: '#E7E4DC',
    furnitureShade: '#C7C1B5',
    lightTint: 'rgba(255,255,255,0.28)',
    frameColor: '#1E2022',
  },
  'warm-beige': {
    wallTop: '#E4D8C5',
    wallBottom: '#D2C2AA',
    trim: '#BBA88D',
    floor: '#9F8A70',
    furniture: '#C8B59B',
    furnitureShade: '#9B876C',
    lightTint: 'rgba(255,240,215,0.22)',
    frameColor: '#3A2E23',
  },
  'modern-luxury': {
    wallTop: '#242930',
    wallBottom: '#171B21',
    trim: '#353C45',
    floor: '#2C2824',
    furniture: '#463F39',
    furnitureShade: '#26221F',
    lightTint: 'rgba(255,228,185,0.16)',
    frameColor: '#C9A45A',
  },
  'dark-architectural': {
    wallTop: '#0E1318',
    wallBottom: '#070A0E',
    trim: '#18212A',
    floor: '#05070A',
    furniture: '#141B23',
    furnitureShade: '#090D12',
    lightTint: 'rgba(143,216,255,0.12)',
    frameColor: '#8FD8FF',
  },
};

export class WallMockupEngine {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private artCanvas: HTMLCanvasElement;
  private unsubscribe: () => void;
  private resizeObserver: ResizeObserver;
  private dragging = false;
  private startPointer = { x: 0, y: 0 };
  private startOffset = { x: 0, y: 0 };
  private renderQueued = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.canvas.style.touchAction = 'none';
    this.canvas.style.cursor = 'grab';
    this.container.appendChild(this.canvas);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;

    this.artCanvas = document.createElement('canvas');
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.handleResize();

    this.unsubscribe = store.subscribe(() => this.scheduleRender());
    this.scheduleRender();
  }

  private bindEvents() {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private onPointerDown = (e: PointerEvent) => {
    this.dragging = true;
    this.canvas.style.cursor = 'grabbing';
    this.startPointer = { x: e.clientX, y: e.clientY };
    this.startOffset = { x: store.doc.mockup.offsetX, y: store.doc.mockup.offsetY };
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const rect = this.canvas.getBoundingClientRect();
    const dx = (e.clientX - this.startPointer.x) / Math.max(1, rect.width);
    const dy = (e.clientY - this.startPointer.y) / Math.max(1, rect.height);
    store.mutateDoc((d) => {
      d.mockup.offsetX = Math.max(-0.32, Math.min(0.32, this.startOffset.x + dx));
      d.mockup.offsetY = Math.max(-0.24, Math.min(0.24, this.startOffset.y + dy));
    }, false);
  };

  private onPointerUp = () => {
    if (!this.dragging) return;
    this.dragging = false;
    this.canvas.style.cursor = 'grab';
    store.pushHistorySnapshot(true);
  };

  private handleResize() {
    const rect = this.container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(120, Math.floor(rect.width * dpr));
    const h = Math.max(120, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.scheduleRender();
    }
  }

  scheduleRender() {
    if (this.renderQueued) return;
    this.renderQueued = true;
    requestAnimationFrame(() => {
      this.renderQueued = false;
      this.render();
    });
  }

  private render() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;
    const doc = store.doc;
    const theme = WALL_THEMES[doc.mockup.wall];

    // 1. Architectural wall plane
    const wallGrad = ctx.createLinearGradient(0, 0, 0, h * 0.78);
    wallGrad.addColorStop(0, theme.wallTop);
    wallGrad.addColorStop(1, theme.wallBottom);
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, h * 0.78);

    // Subtle gallery spotlight cone
    const spot = ctx.createRadialGradient(w * 0.5, h * 0.12, w * 0.04, w * 0.5, h * 0.42, w * 0.52);
    spot.addColorStop(0, theme.lightTint);
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h * 0.78);

    // Architectural wall paneling hairlines for luxury/architectural walls
    if (doc.mockup.wall === 'modern-luxury' || doc.mockup.wall === 'dark-architectural') {
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      for (const frac of [0.18, 0.82]) {
        ctx.beginPath();
        ctx.moveTo(w * frac, 0);
        ctx.lineTo(w * frac, h * 0.78);
        ctx.stroke();
      }
    }

    // Baseboard & floor
    ctx.fillStyle = theme.trim;
    ctx.fillRect(0, h * 0.765, w, h * 0.02);
    ctx.fillStyle = theme.floor;
    ctx.fillRect(0, h * 0.785, w, h * 0.215);

    // Minimalist architectural bench / credenza silhouette for scale reference
    const benchW = w * 0.54;
    const benchH = h * 0.11;
    const benchX = (w - benchW) / 2;
    const benchY = h * 0.73;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(benchX + 6, benchY + benchH, benchW - 12, h * 0.024);
    ctx.fillStyle = theme.furniture;
    ctx.fillRect(benchX, benchY, benchW, benchH * 0.75);
    ctx.fillStyle = theme.furnitureShade;
    ctx.fillRect(benchX, benchY + benchH * 0.75, benchW, benchH * 0.25);

    // 2. Render artwork maintaining exact cm aspect ratio
    const aspect = Math.max(0.25, Math.min(3.5, doc.canvas.widthCm / Math.max(1, doc.canvas.heightCm)));
    const bufMax = 420;
    const bw = aspect >= 1 ? bufMax : Math.max(120, Math.round(bufMax * aspect));
    const bh = aspect >= 1 ? Math.max(120, Math.round(bufMax / aspect)) : bufMax;
    if (this.artCanvas.width !== bw || this.artCanvas.height !== bh) {
      this.artCanvas.width = bw;
      this.artCanvas.height = bh;
    }
    renderArtworkBuffers(doc, this.artCanvas, { applyLighting: true });

    // Compute physical proportional size on wall
    const baseWallSpan = Math.min(w * 0.44, h * 0.42);
    const scaleFactor = doc.mockup.artScale;
    let artW = baseWallSpan * scaleFactor;
    let artH = artW / aspect;
    if (artH > h * 0.52) {
      artH = h * 0.52;
      artW = artH * aspect;
    }

    const artX = w * (0.5 + doc.mockup.offsetX) - artW / 2;
    const artY = h * (0.38 + doc.mockup.offsetY) - artH / 2;

    // Realistic wall cast shadow matching light azimuth
    const azRad = (doc.lighting.azimuth * Math.PI) / 180;
    const shadowOx = -Math.cos(azRad) * 14;
    const shadowOy = Math.max(8, Math.sin(azRad) * 8 + 10);

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.48)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetX = shadowOx;
    ctx.shadowOffsetY = shadowOy;
    ctx.fillStyle = '#000000';
    ctx.fillRect(artX, artY, artW, artH);
    ctx.restore();

    if (doc.mockup.showFrame) {
      const framePad = Math.max(4, Math.min(artW, artH) * 0.025);
      ctx.fillStyle = theme.frameColor;
      ctx.fillRect(artX - framePad, artY - framePad, artW + framePad * 2, artH + framePad * 2);
      ctx.fillStyle = '#0B0D10';
      ctx.fillRect(artX - 2, artY - 2, artW + 4, artH + 4);
    }

    ctx.drawImage(this.artCanvas, artX, artY, artW, artH);

    // Subtle physical dimensions caption on wall corner
    ctx.fillStyle = doc.mockup.wall === 'minimal-white' || doc.mockup.wall === 'warm-beige'
      ? 'rgba(20, 26, 32, 0.55)'
      : 'rgba(205, 235, 255, 0.55)';
    ctx.font = `${Math.max(10, Math.round(w * 0.014))}px JetBrains Mono, monospace`;
    ctx.fillText(`${doc.canvas.widthCm} × ${doc.canvas.heightCm} cm`, artX, artY + artH + 20);
  }

  dispose() {
    this.unsubscribe();
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.remove();
  }
}
