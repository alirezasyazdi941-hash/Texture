import { SAMPLE_DESIGNS } from './data-designs';
import { getMaterialPreset } from './data-materials';
import { PRESET_PALETTES } from './data-palettes';
import type {
  ArtworkDocument,
  BrushSettings,
  ColorPalette,
  DesignObject,
  ExportSettings,
  Language,
  Layer,
  SampleDesign,
  StudioTool,
  WorkspaceId,
} from './types';


export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-4)}`;
}

export function createDocumentFromSample(sample: SampleDesign, name?: string): ArtworkDocument {
  const now = Date.now();
  const baseLayerId = uid('layer');
  const reliefLayerId = uid('layer');
  const splitIdx = Math.ceil(sample.objects.length / 2);

  const objects: DesignObject[] = sample.objects.map((o, idx) => ({
    ...JSON.parse(JSON.stringify(o)),
    id: uid('obj'),
    layerId: idx < splitIdx ? baseLayerId : reliefLayerId,
  }));

  const isSquare = sample.canvas.widthCm === sample.canvas.heightCm;
  const orientation = isSquare
    ? 'square'
    : sample.canvas.widthCm > sample.canvas.heightCm
      ? 'landscape'
      : 'portrait';

  return {
    id: uid('proj'),
    name: name ?? sample.titleEn,
    createdAt: now,
    updatedAt: now,
    sourceSampleId: sample.id,
    canvas: {
      orientation,
      widthCm: sample.canvas.widthCm,
      heightCm: sample.canvas.heightCm,
      lockAspect: true,
      backgroundPreset: 'custom',
      backgroundColor: sample.colors[0],
    },
    materialId: sample.materialId,
    materialParams: { ...sample.materialParams },
    colors: {
      background: sample.colors[0],
      material: sample.colors[1],
      accent: sample.colors[2],
      secondary: sample.colors[3],
      activeTarget: 'material',
    },
    lighting: {
      azimuth: sample.lighting.azimuth ?? 42,
      elevation: sample.lighting.elevation ?? 30,
      intensity: sample.lighting.intensity ?? 1.15,
      shadowDepth: sample.lighting.shadowDepth ?? 0.68,
      ambient: sample.lighting.ambient ?? 0.52,
      contrast: sample.lighting.contrast ?? 1.08,
      reliefExaggeration: sample.lighting.reliefExaggeration ?? 1.45,
    },
    mockup: {
      wall: 'minimal-white',
      artScale: 0.78,
      offsetX: 0,
      offsetY: -0.04,
      showFrame: true,
    },
    layers: [
      { id: baseLayerId, name: 'Layer 01 / Base', visible: true, locked: false, opacity: 1 },
      { id: reliefLayerId, name: 'Layer 02 / Relief', visible: true, locked: false, opacity: 1 },
    ],
    objects,
  };
}

export function createBlankDocument(name = 'Untitled Relief'): ArtworkDocument {
  const now = Date.now();
  const l1 = uid('layer');
  const mat = getMaterialPreset('fine-plaster');
  return {
    id: uid('proj'),
    name,
    createdAt: now,
    updatedAt: now,
    canvas: {
      orientation: 'portrait',
      widthCm: 60,
      heightCm: 80,
      lockAspect: false,
      backgroundPreset: 'ivory',
      backgroundColor: '#F3EFE6',
    },
    materialId: mat.id,
    materialParams: { ...mat.params },
    colors: {
      background: '#F3EFE6',
      material: '#FAF7F0',
      accent: '#C9A45A',
      secondary: '#B5A894',
      activeTarget: 'material',
    },
    lighting: {
      azimuth: 40,
      elevation: 32,
      intensity: 1.15,
      shadowDepth: 0.68,
      ambient: 0.52,
      contrast: 1.08,
      reliefExaggeration: 1.45,
    },
    mockup: {
      wall: 'minimal-white',
      artScale: 0.78,
      offsetX: 0,
      offsetY: -0.04,
      showFrame: true,
    },
    layers: [{ id: l1, name: 'Layer 01 / Ground', visible: true, locked: false, opacity: 1 }],
    objects: [],
  };
}

type Listener = () => void;

class StudioStore {
  lang: Language;
  workspace: WorkspaceId = 'discover';
  previewMode: 'lighting' | 'mockup' = 'lighting';
  doc: ArtworkDocument;
  activeLayerId: string;
  selectedObjectId: string | null = null;
  tool: StudioTool = 'select';
  brush: BrushSettings = {
    size: 0.042,
    softness: 0.16,
    opacity: 0.94,
    relief: 0.85,
    shapeKind: 'arc',
    filled: true,
  };
  showGrid = true;
  showGuides = true;
  zoom = 1;
  panX = 0;
  panY = 0;

  history: ArtworkDocument[] = [];
  historyIndex = -1;
  savedProjects: ArtworkDocument[] = [];
  customPalettes: ColorPalette[] = [];
  exportSettings: ExportSettings = {
    format: 'png',
    scale: 2,
    customWidthPx: 1800,
    customHeightPx: 2400,
    useCustomSize: false,
    transparentBg: false,
    bakeLighting: true,
    jpegQuality: 0.92,
  };
  statusMessage = '';

  private listeners = new Set<Listener>();
  private autosaveHook?: (doc: ArtworkDocument) => void;
  private settingsHook?: (settings: { lang: Language; customPalettes: ColorPalette[] }) => void;
  private autosaveTimer?: number;

  constructor() {
    this.lang = 'en';
    this.doc = createDocumentFromSample(SAMPLE_DESIGNS[0], SAMPLE_DESIGNS[0].titleEn);
    this.activeLayerId = this.doc.layers[this.doc.layers.length - 1].id;
    this.pushHistorySnapshot(false);
    this.applyLanguageToDom();
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setAutosaveHook(fn: (doc: ArtworkDocument) => void) {
    this.autosaveHook = fn;
  }

  emit() {
    for (const fn of this.listeners) fn();
  }

  setLanguage(lang: Language) {
    this.lang = lang;
    this.persistSettings();
    this.applyLanguageToDom();
    this.emit();
  }

  toggleLanguage() {
    this.setLanguage(this.lang === 'en' ? 'fa' : 'en');
  }

  private applyLanguageToDom() {
    document.documentElement.lang = this.lang;
    document.documentElement.dir = this.lang === 'fa' ? 'rtl' : 'ltr';
  }

  setWorkspace(ws: WorkspaceId) {
    this.workspace = ws;
    this.emit();
  }

  setPreviewMode(mode: 'lighting' | 'mockup') {
    this.previewMode = mode;
    this.emit();
  }

  setTool(tool: StudioTool) {
    this.tool = tool;
    this.emit();
  }

  selectObject(id: string | null) {
    this.selectedObjectId = id;
    if (id) {
      const found = this.doc.objects.find((o) => o.id === id);
      if (found) this.activeLayerId = found.layerId;
    }
    this.emit();
  }

  getSelectedObject(): DesignObject | undefined {
    return this.doc.objects.find((o) => o.id === this.selectedObjectId);
  }

  getActiveColor(): string {
    const { colors } = this.doc;
    if (colors.activeTarget === 'accent') return colors.accent;
    if (colors.activeTarget === 'background') return colors.background;
    return colors.material;
  }

  pushHistorySnapshot(scheduleSave = true) {
    const clone: ArtworkDocument = JSON.parse(JSON.stringify(this.doc));
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(clone);
    if (this.history.length > 60) {
      this.history.shift();
    }
    this.historyIndex = this.history.length - 1;
    if (scheduleSave) this.scheduleAutosave();
  }

  mutateDoc(mutator: (doc: ArtworkDocument) => void, recordHistory = true) {
    mutator(this.doc);
    this.doc.updatedAt = Date.now();
    if (recordHistory) {
      this.pushHistorySnapshot(true);
    } else {
      this.scheduleAutosave();
    }
    this.emit();
  }

  undo() {
    if (this.historyIndex <= 0) return;
    this.historyIndex -= 1;
    this.doc = JSON.parse(JSON.stringify(this.history[this.historyIndex]));
    if (!this.doc.layers.some((l) => l.id === this.activeLayerId)) {
      this.activeLayerId = this.doc.layers[0]?.id ?? '';
    }
    if (
      this.selectedObjectId &&
      !this.doc.objects.some((o) => o.id === this.selectedObjectId)
    ) {
      this.selectedObjectId = null;
    }
    this.scheduleAutosave();
    this.emit();
  }

  redo() {
    if (this.historyIndex >= this.history.length - 1) return;
    this.historyIndex += 1;
    this.doc = JSON.parse(JSON.stringify(this.history[this.historyIndex]));
    if (!this.doc.layers.some((l) => l.id === this.activeLayerId)) {
      this.activeLayerId = this.doc.layers[0]?.id ?? '';
    }
    this.scheduleAutosave();
    this.emit();
  }

  loadSample(sample: SampleDesign, targetWorkspace: WorkspaceId = 'studio') {
    const title = this.lang === 'fa' ? sample.titleFa : sample.titleEn;
    this.doc = createDocumentFromSample(sample, title);
    this.activeLayerId = this.doc.layers[this.doc.layers.length - 1].id;
    this.selectedObjectId = null;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.pushHistorySnapshot(true);
    this.workspace = targetWorkspace;
    this.emit();
  }

  loadDocument(doc: ArtworkDocument, targetWorkspace?: WorkspaceId) {
    this.doc = JSON.parse(JSON.stringify(doc));
    this.activeLayerId = this.doc.layers[this.doc.layers.length - 1]?.id ?? '';
    this.selectedObjectId = null;
    this.history = [];
    this.historyIndex = -1;
    this.pushHistorySnapshot(false);
    if (targetWorkspace) this.workspace = targetWorkspace;
    this.emit();
  }

  resetCanvasObjects() {
    this.mutateDoc((d) => {
      const l1 = uid('layer');
      d.layers = [{ id: l1, name: 'Layer 01 / Ground', visible: true, locked: false, opacity: 1 }];
      d.objects = [];
      this.activeLayerId = l1;
      this.selectedObjectId = null;
    });
  }

  addLayer() {
    this.mutateDoc((d) => {
      const num = d.layers.length + 1;
      const newLayer: Layer = {
        id: uid('layer'),
        name: `Layer ${String(num).padStart(2, '0')}`,
        visible: true,
        locked: false,
        opacity: 1,
      };
      d.layers.push(newLayer);
      this.activeLayerId = newLayer.id;
    });
  }

  deleteLayer(layerId: string) {
    if (this.doc.layers.length <= 1) return;
    this.mutateDoc((d) => {
      d.layers = d.layers.filter((l) => l.id !== layerId);
      d.objects = d.objects.filter((o) => o.layerId !== layerId);
      if (this.activeLayerId === layerId) {
        this.activeLayerId = d.layers[d.layers.length - 1].id;
      }
      if (
        this.selectedObjectId &&
        !d.objects.some((o) => o.id === this.selectedObjectId)
      ) {
        this.selectedObjectId = null;
      }
    });
  }

  duplicateSelected() {
    const obj = this.getSelectedObject();
    if (!obj) return;
    this.mutateDoc((d) => {
      const copy: DesignObject = {
        ...JSON.parse(JSON.stringify(obj)),
        id: uid('obj'),
        x: Math.min(0.92, obj.x + 0.04),
        y: Math.min(0.92, obj.y + 0.04),
      };
      if (copy.points) {
        copy.points = copy.points.map((pt) => ({
          ...pt,
          x: pt.x + 0.04,
          y: pt.y + 0.04,
        }));
      }
      d.objects.push(copy);
      this.selectedObjectId = copy.id;
    });
  }

  deleteSelected() {
    if (!this.selectedObjectId) return;
    const id = this.selectedObjectId;
    this.mutateDoc((d) => {
      d.objects = d.objects.filter((o) => o.id !== id);
      this.selectedObjectId = null;
    });
  }

  applyPalette(palette: ColorPalette) {
    this.mutateDoc((d) => {
      d.colors.background = palette.colors[0];
      d.colors.material = palette.colors[1];
      d.colors.accent = palette.colors[2];
      d.colors.secondary = palette.colors[3];
      d.canvas.backgroundColor = palette.colors[0];
      d.canvas.backgroundPreset = 'custom';
    });
  }

  saveCustomPalette(name: string) {
    const trimmed = name.trim() || 'Custom Palette';
    const pal: ColorPalette = {
      id: uid('pal'),
      group: 'custom',
      nameEn: trimmed,
      nameFa: trimmed,
      colors: [
        this.doc.colors.background,
        this.doc.colors.material,
        this.doc.colors.accent,
        this.doc.colors.secondary,
      ],
    };
    this.customPalettes = [pal, ...this.customPalettes];
    this.persistSettings();
    this.emit();
  }

  getAllPalettes(): ColorPalette[] {
    return [...this.customPalettes, ...PRESET_PALETTES];
  }

  /** Called by projectManager after reading settings from IndexedDB. */
  hydrateSettings(settings: { lang?: unknown; customPalettes?: unknown } | null) {
    if (!settings) return;
    this.lang = settings.lang === 'fa' ? 'fa' : 'en';
    if (Array.isArray(settings.customPalettes)) {
      this.customPalettes = settings.customPalettes as ColorPalette[];
    }
    this.applyLanguageToDom();
  }

  setSettingsHook(fn: (settings: { lang: Language; customPalettes: ColorPalette[] }) => void) {
    this.settingsHook = fn;
  }

  private persistSettings() {
    this.settingsHook?.({ lang: this.lang, customPalettes: this.customPalettes });
  }

  private scheduleAutosave() {
    if (this.autosaveTimer) window.clearTimeout(this.autosaveTimer);
    this.autosaveTimer = window.setTimeout(() => {
      this.autosaveHook?.(this.doc);
    }, 450);
  }
}

export const store = new StudioStore();
