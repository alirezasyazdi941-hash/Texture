import { renderArtworkBuffers } from './engine-textureEngine';
import { store, uid } from './state-studioStore';
import type { DesignObject, StrokePoint } from './types';

type DragMode =
  | 'none'
  | 'draw'
  | 'move'
  | 'resize-tl'
  | 'resize-tr'
  | 'resize-bl'
  | 'resize-br'
  | 'rotate'
  | 'pan'
  | 'place-shape';

export class InteractiveCanvasEngine {
  private container: HTMLElement;
  private displayCanvas: HTMLCanvasElement;
  private bufferCanvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private unsubscribe: () => void;

  private dragMode: DragMode = 'none';
  private activeObjectId: string | null = null;
  private startNorm = { x: 0, y: 0 };
  private startPointer = { x: 0, y: 0 };
  private initialObjSnapshot: DesignObject | null = null;
  private initialPan = { x: 0, y: 0 };
  private liveStrokePoints: StrokePoint[] = [];
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartZoom = 1;
  private renderQueued = false;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement) {
    this.container = container;
    this.displayCanvas = document.createElement('canvas');
    this.displayCanvas.className = 'studio-canvas-viewport';
    this.displayCanvas.style.width = '100%';
    this.displayCanvas.style.height = '100%';
    this.displayCanvas.style.display = 'block';
    this.container.appendChild(this.displayCanvas);

    this.bufferCanvas = document.createElement('canvas');
    const ctx = this.displayCanvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.handleResize();

    this.unsubscribe = store.subscribe(() => this.scheduleRender());
    this.scheduleRender();
  }

  private handleResize() {
    const rect = this.container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(100, Math.floor(rect.width * dpr));
    const h = Math.max(100, Math.floor(rect.height * dpr));
    if (this.displayCanvas.width !== w || this.displayCanvas.height !== h) {
      this.displayCanvas.width = w;
      this.displayCanvas.height = h;
      this.scheduleRender();
    }
  }

  private getCanvasRectInViewport(): { x: number; y: number; w: number; h: number } {
    const vw = this.displayCanvas.width;
    const vh = this.displayCanvas.height;
    const { widthCm, heightCm } = store.doc.canvas;
    const aspect = Math.max(0.2, Math.min(5, widthCm / Math.max(1, heightCm)));
    const pad = Math.min(vw, vh) * 0.14;
    const maxW = vw - pad;
    const maxH = vh - pad;

    let baseW = maxW;
    let baseH = baseW / aspect;
    if (baseH > maxH) {
      baseH = maxH;
      baseW = baseH * aspect;
    }

    const w = baseW * store.zoom;
    const h = baseH * store.zoom;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const x = (vw - w) / 2 + store.panX * dpr;
    const y = (vh - h) / 2 + store.panY * dpr;
    return { x, y, w, h };
  }

  private clientToCanvasNorm(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.displayCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = (clientX - rect.left) * dpr;
    const py = (clientY - rect.top) * dpr;
    const cr = this.getCanvasRectInViewport();
    return {
      x: (px - cr.x) / cr.w,
      y: (py - cr.y) / cr.h,
    };
  }

  private getObjectBounds(obj: DesignObject): { minX: number; maxX: number; minY: number; maxY: number; cx: number; cy: number } {
    if (obj.points && obj.points.length > 0) {
      let minX = 1;
      let maxX = 0;
      let minY = 1;
      let maxY = 0;
      for (const p of obj.points) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const pad = Math.max(0.03, obj.strokeWidth * 0.6);
      minX -= pad;
      maxX += pad;
      minY -= pad;
      maxY += pad;
      return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
    }
    const hw = Math.max(0.03, obj.w / 2);
    const hh = Math.max(0.03, obj.h / 2);
    return {
      minX: obj.x - hw,
      maxX: obj.x + hw,
      minY: obj.y - hh,
      maxY: obj.y + hh,
      cx: obj.x,
      cy: obj.y,
    };
  }

  private hitTestHandle(norm: { x: number; y: number }, obj: DesignObject): DragMode {
    const b = this.getObjectBounds(obj);
    const cr = this.getCanvasRectInViewport();
    const tol = 18 / Math.max(1, Math.min(cr.w, cr.h));

    // Rotate handle above top-center
    const rotY = b.minY - 26 / Math.max(1, cr.h);
    if (Math.hypot(norm.x - b.cx, norm.y - rotY) < tol) return 'rotate';
    if (Math.hypot(norm.x - b.minX, norm.y - b.minY) < tol) return 'resize-tl';
    if (Math.hypot(norm.x - b.maxX, norm.y - b.minY) < tol) return 'resize-tr';
    if (Math.hypot(norm.x - b.minX, norm.y - b.maxY) < tol) return 'resize-bl';
    if (Math.hypot(norm.x - b.maxX, norm.y - b.maxY) < tol) return 'resize-br';
    return 'none';
  }

  private hitTestObjects(norm: { x: number; y: number }): DesignObject | null {
    const layerMap = new Map(store.doc.layers.map((l) => [l.id, l]));
    for (let i = store.doc.objects.length - 1; i >= 0; i--) {
      const obj = store.doc.objects[i];
      const layer = layerMap.get(obj.layerId);
      if (layer && (!layer.visible || layer.locked)) continue;

      if (obj.points && obj.points.length > 0) {
        const tol = Math.max(0.03, obj.strokeWidth * 0.75);
        for (const p of obj.points) {
          if (Math.hypot(norm.x - p.x, norm.y - p.y) <= tol) return obj;
        }
      } else {
        // Transform into object local frame
        const dx = norm.x - obj.x;
        const dy = norm.y - obj.y;
        const cos = Math.cos(-obj.rotation);
        const sin = Math.sin(-obj.rotation);
        const lx = dx * cos - dy * sin;
        const ly = dx * sin + dy * cos;
        const hw = Math.max(0.035, obj.w / 2);
        const hh = Math.max(0.035, obj.h / 2);
        if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) return obj;
      }
    }
    return null;
  }

  private bindEvents() {
    this.displayCanvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.displayCanvas.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      store.zoom = Math.max(0.4, Math.min(3.5, store.zoom * factor));
      store.emit();
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    this.displayCanvas.setPointerCapture(e.pointerId);
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch zoom & pan on touch screens (iPhone Safari)
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      this.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.pinchStartZoom = store.zoom;
      this.dragMode = 'pan';
      this.startPointer = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      this.initialPan = { x: store.panX, y: store.panY };
      return;
    }

    if (e.button === 1 || (e.button === 0 && e.shiftKey && store.tool === 'select')) {
      this.dragMode = 'pan';
      this.startPointer = { x: e.clientX, y: e.clientY };
      this.initialPan = { x: store.panX, y: store.panY };
      return;
    }

    const norm = this.clientToCanvasNorm(e.clientX, e.clientY);
    this.startNorm = norm;
    this.startPointer = { x: e.clientX, y: e.clientY };

    const activeLayer = store.doc.layers.find((l) => l.id === store.activeLayerId);
    const layerLocked = activeLayer?.locked ?? false;

    if (store.tool === 'select') {
      const selected = store.getSelectedObject();
      if (selected) {
        const handle = this.hitTestHandle(norm, selected);
        if (handle !== 'none') {
          this.dragMode = handle;
          this.activeObjectId = selected.id;
          this.initialObjSnapshot = JSON.parse(JSON.stringify(selected));
          return;
        }
      }

      const hit = this.hitTestObjects(norm);
      if (hit) {
        store.selectObject(hit.id);
        this.dragMode = 'move';
        this.activeObjectId = hit.id;
        this.initialObjSnapshot = JSON.parse(JSON.stringify(hit));
      } else {
        store.selectObject(null);
        this.dragMode = 'pan';
        this.initialPan = { x: store.panX, y: store.panY };
      }
      return;
    }

    if (layerLocked) return;

    if (store.tool === 'shape') {
      const newObj: DesignObject = {
        id: uid('obj'),
        layerId: store.activeLayerId,
        kind: 'shape',
        shape: store.brush.shapeKind,
        x: Math.max(0.05, Math.min(0.95, norm.x)),
        y: Math.max(0.05, Math.min(0.95, norm.y)),
        w: 0.08,
        h: 0.08,
        rotation: 0,
        color: store.getActiveColor(),
        opacity: store.brush.opacity,
        relief: store.brush.relief,
        strokeWidth: store.brush.size * 0.7,
        softness: store.brush.softness,
        filled: store.brush.filled,
        sides: 6,
        waveCount: 2,
      };
      store.doc.objects.push(newObj);
      store.selectedObjectId = newObj.id;
      this.activeObjectId = newObj.id;
      this.dragMode = 'place-shape';
      this.scheduleRender();
      return;
    }

    // Brush / Palette Knife / Eraser freehand stroke
    const kind =
      store.tool === 'knife' ? 'knife' : store.tool === 'eraser' ? 'eraser' : 'stroke';
    this.liveStrokePoints = [{ x: norm.x, y: norm.y, pressure: e.pressure || 0.8 }];
    const strokeObj: DesignObject = {
      id: uid('obj'),
      layerId: store.activeLayerId,
      kind,
      x: 0.5,
      y: 0.5,
      w: 1,
      h: 1,
      rotation: 0,
      color: store.getActiveColor(),
      opacity: store.brush.opacity,
      relief: kind === 'eraser' ? -0.7 : store.brush.relief,
      strokeWidth: store.brush.size,
      softness: kind === 'knife' ? 0.08 : store.brush.softness,
      filled: false,
      points: this.liveStrokePoints,
    };
    store.doc.objects.push(strokeObj);
    this.activeObjectId = strokeObj.id;
    this.dragMode = 'draw';
    this.scheduleRender();
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (this.activePointers.size === 2 && this.dragMode === 'pan') {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.pinchStartDist > 10) {
        store.zoom = Math.max(0.4, Math.min(3.5, this.pinchStartZoom * (dist / this.pinchStartDist)));
      }
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      store.panX = this.initialPan.x + (midX - this.startPointer.x);
      store.panY = this.initialPan.y + (midY - this.startPointer.y);
      this.scheduleRender();
      return;
    }

    if (this.dragMode === 'none') return;

    if (this.dragMode === 'pan') {
      store.panX = this.initialPan.x + (e.clientX - this.startPointer.x);
      store.panY = this.initialPan.y + (e.clientY - this.startPointer.y);
      this.scheduleRender();
      return;
    }

    const norm = this.clientToCanvasNorm(e.clientX, e.clientY);
    const obj = store.doc.objects.find((o) => o.id === this.activeObjectId);
    if (!obj) return;

    if (this.dragMode === 'draw') {
      const last = this.liveStrokePoints[this.liveStrokePoints.length - 1];
      if (!last || Math.hypot(norm.x - last.x, norm.y - last.y) > 0.004) {
        this.liveStrokePoints.push({ x: norm.x, y: norm.y, pressure: e.pressure || 0.8 });
        this.scheduleRender();
      }
      return;
    }

    if (this.dragMode === 'place-shape') {
      const dx = norm.x - this.startNorm.x;
      const dy = norm.y - this.startNorm.y;
      obj.x = (this.startNorm.x + norm.x) / 2;
      obj.y = (this.startNorm.y + norm.y) / 2;
      obj.w = Math.max(0.06, Math.abs(dx));
      obj.h = Math.max(0.06, Math.abs(dy));
      this.scheduleRender();
      return;
    }

    const snap = this.initialObjSnapshot;
    if (!snap) return;

    if (this.dragMode === 'move') {
      const dx = norm.x - this.startNorm.x;
      const dy = norm.y - this.startNorm.y;
      if (obj.points && snap.points) {
        obj.points = snap.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
      } else {
        obj.x = snap.x + dx;
        obj.y = snap.y + dy;
      }
      this.scheduleRender();
      return;
    }

    if (this.dragMode === 'rotate' && !obj.points) {
      const angle0 = Math.atan2(this.startNorm.y - snap.y, this.startNorm.x - snap.x);
      const angle1 = Math.atan2(norm.y - snap.y, norm.x - snap.x);
      obj.rotation = snap.rotation + (angle1 - angle0);
      this.scheduleRender();
      return;
    }

    if (this.dragMode.startsWith('resize-')) {
      const dx = norm.x - this.startNorm.x;
      const dy = norm.y - this.startNorm.y;
      if (obj.points && snap.points) {
        const b = this.getObjectBounds(snap);
        const bw = Math.max(0.05, b.maxX - b.minX);
        const bh = Math.max(0.05, b.maxY - b.minY);
        const sx = Math.max(0.2, 1 + (this.dragMode.includes('r') ? dx : -dx) / bw);
        const sy = Math.max(0.2, 1 + (this.dragMode.includes('b') ? dy : -dy) / bh);
        obj.points = snap.points.map((p) => ({
          ...p,
          x: b.cx + (p.x - b.cx) * sx,
          y: b.cy + (p.y - b.cy) * sy,
        }));
      } else {
        const signX = this.dragMode.includes('r') ? 1 : -1;
        const signY = this.dragMode.includes('b') ? 1 : -1;
        obj.w = Math.max(0.04, snap.w + dx * signX * 2);
        obj.h = Math.max(0.04, snap.h + dy * signY * 2);
      }
      this.scheduleRender();
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    if (this.dragMode === 'none') return;

    const wasMutating =
      this.dragMode === 'draw' ||
      this.dragMode === 'place-shape' ||
      this.dragMode === 'move' ||
      this.dragMode === 'rotate' ||
      this.dragMode.startsWith('resize-');

    if (wasMutating) {
      store.doc.updatedAt = Date.now();
      store.pushHistorySnapshot(true);
      store.emit();
    }

    this.dragMode = 'none';
    this.activeObjectId = null;
    this.initialObjSnapshot = null;
    this.liveStrokePoints = [];
  };

  scheduleRender() {
    if (this.renderQueued) return;
    this.renderQueued = true;
    requestAnimationFrame(() => {
      this.renderQueued = false;
      this.render();
    });
  }

  private render() {
    const vw = this.displayCanvas.width;
    const vh = this.displayCanvas.height;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, vw, vh);

    // Subtle dark architectural cross-hair grid behind canvas
    ctx.fillStyle = '#04070B';
    ctx.fillRect(0, 0, vw, vh);

    const cr = this.getCanvasRectInViewport();

    // Render artwork at capped crisp resolution for fast 60fps interaction
    const maxBuf = 520;
    const aspect = cr.w / Math.max(1, cr.h);
    const bw = aspect >= 1 ? maxBuf : Math.max(160, Math.round(maxBuf * aspect));
    const bh = aspect >= 1 ? Math.max(160, Math.round(maxBuf / aspect)) : maxBuf;
    if (this.bufferCanvas.width !== bw || this.bufferCanvas.height !== bh) {
      this.bufferCanvas.width = bw;
      this.bufferCanvas.height = bh;
    }

    renderArtworkBuffers(store.doc, this.bufferCanvas, { applyLighting: true });

    // Subtle elevation shadow under physical canvas slab
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.drawImage(this.bufferCanvas, cr.x, cr.y, cr.w, cr.h);
    ctx.restore();

    // Canvas structural hairline border
    ctx.strokeStyle = '#1C3244';
    ctx.lineWidth = 1;
    ctx.strokeRect(cr.x, cr.y, cr.w, cr.h);

    // Grid overlay
    if (store.showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(143, 216, 255, 0.12)';
      ctx.lineWidth = 1;
      const steps = 8;
      for (let i = 1; i < steps; i++) {
        const gx = cr.x + (cr.w * i) / steps;
        const gy = cr.y + (cr.h * i) / steps;
        ctx.beginPath();
        ctx.moveTo(gx, cr.y);
        ctx.lineTo(gx, cr.y + cr.h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cr.x, gy);
        ctx.lineTo(cr.x + cr.w, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Rule-of-thirds & center crosshair guides
    if (store.showGuides) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(143, 216, 255, 0.25)';
      ctx.lineWidth = 1;
      [1 / 3, 2 / 3].forEach((t) => {
        ctx.beginPath();
        ctx.moveTo(cr.x + cr.w * t, cr.y);
        ctx.lineTo(cr.x + cr.w * t, cr.y + cr.h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cr.x, cr.y + cr.h * t);
        ctx.lineTo(cr.x + cr.w, cr.y + cr.h * t);
        ctx.stroke();
      });
      // Center luminous crosshair
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(143, 216, 255, 0.45)';
      const midX = cr.x + cr.w / 2;
      const midY = cr.y + cr.h / 2;
      ctx.beginPath();
      ctx.moveTo(midX - 8, midY);
      ctx.lineTo(midX + 8, midY);
      ctx.moveTo(midX, midY - 8);
      ctx.lineTo(midX, midY + 8);
      ctx.stroke();
      ctx.restore();
    }

    // Selection overlay & manipulation handles
    const selected = store.getSelectedObject();
    if (selected && store.tool === 'select') {
      const b = this.getObjectBounds(selected);
      const sx = cr.x + b.minX * cr.w;
      const sy = cr.y + b.minY * cr.h;
      const sw = (b.maxX - b.minX) * cr.w;
      const sh = (b.maxY - b.minY) * cr.h;

      ctx.save();
      ctx.strokeStyle = '#8FD8FF';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.setLineDash([]);

      // Corner handles (sharp squares, zero rounded corners)
      const corners = [
        [sx, sy],
        [sx + sw, sy],
        [sx, sy + sh],
        [sx + sw, sy + sh],
      ];
      ctx.fillStyle = '#04070B';
      for (const [hx, hy] of corners) {
        ctx.fillRect(hx - 4, hy - 4, 8, 8);
        ctx.strokeRect(hx - 4, hy - 4, 8, 8);
      }

      // Rotation handle if shape
      if (!selected.points) {
        const rx = sx + sw / 2;
        const ry = sy - 24;
        ctx.beginPath();
        ctx.moveTo(rx, sy);
        ctx.lineTo(rx, ry);
        ctx.stroke();
        ctx.fillStyle = '#8FD8FF';
        ctx.fillRect(rx - 3.5, ry - 3.5, 7, 7);
      }
      ctx.restore();
    }
  }

  dispose() {
    this.unsubscribe();
    this.resizeObserver.disconnect();
    this.displayCanvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.displayCanvas.removeEventListener('wheel', this.onWheel);
    this.displayCanvas.remove();
  }
}
