export type Language = 'en' | 'fa';

export type WorkspaceId =
  | 'discover'
  | 'collection'
  | 'studio'
  | 'material'
  | 'color'
  | 'canvas'
  | 'preview'
  | 'export';

export type SampleCategory =
  | 'minimal-abstract'
  | 'geometric'
  | 'organic'
  | 'luxury'
  | 'palette-knife'
  | 'experimental';

export type MaterialPresetId =
  | 'fine-plaster'
  | 'rough-plaster'
  | 'modeling-paste'
  | 'marble-powder'
  | 'sand-texture'
  | 'concrete'
  | 'stone-relief'
  | 'organic-clay'
  | 'smooth-gesso'
  | 'impasto';

export interface MaterialParams {
  intensity: number; // 0..1
  roughness: number; // 0..1
  reliefHeight: number; // 0..1
  frequency: number; // 0.1..4.0
  direction: number; // 0..360 deg
  density: number; // 0..1
  randomness: number; // 0..1
  edgeSharpness: number; // 0..1
  variation: number; // 0..1
}

export interface MaterialPreset {
  id: MaterialPresetId;
  nameEn: string;
  nameFa: string;
  descEn: string;
  descFa: string;
  params: MaterialParams;
}

export interface ColorState {
  background: string;
  material: string;
  accent: string;
  secondary: string;
  activeTarget: 'background' | 'material' | 'accent';
}

export interface ColorPalette {
  id: string;
  group:
    | 'monochromatic'
    | 'neutral'
    | 'earth'
    | 'ivory-beige'
    | 'black-white'
    | 'gold-metallic'
    | 'custom';
  nameEn: string;
  nameFa: string;
  colors: [string, string, string, string]; // bg, material, accent, secondary
}

export type CanvasOrientation = 'square' | 'portrait' | 'landscape' | 'custom';

export interface CanvasConfig {
  orientation: CanvasOrientation;
  widthCm: number;
  heightCm: number;
  lockAspect: boolean;
  backgroundPreset: 'white' | 'ivory' | 'beige' | 'black' | 'custom';
  backgroundColor: string;
}

export interface LightingParams {
  azimuth: number; // 0..360
  elevation: number; // 10..85
  intensity: number; // 0..2
  shadowDepth: number; // 0..1
  ambient: number; // 0..1
  contrast: number; // 0.5..2
  reliefExaggeration: number; // 0.2..2.5
}

export type WallPresetId =
  | 'minimal-white'
  | 'warm-beige'
  | 'modern-luxury'
  | 'dark-architectural';

export interface MockupConfig {
  wall: WallPresetId;
  artScale: number; // 0.35..1.4
  offsetX: number; // -0.35..0.35
  offsetY: number; // -0.25..0.25
  showFrame: boolean;
}

export type StudioTool = 'select' | 'brush' | 'knife' | 'eraser' | 'shape';

export type ShapeKind =
  | 'arc'
  | 'wave'
  | 'ring'
  | 'circle'
  | 'rect'
  | 'line'
  | 'ridge'
  | 'polygon';

export interface StrokePoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  pressure?: number;
}

export interface DesignObject {
  id: string;
  layerId: string;
  kind: 'shape' | 'stroke' | 'knife' | 'eraser';
  shape?: ShapeKind;
  x: number; // normalized 0..1 center
  y: number; // normalized 0..1 center
  w: number; // normalized width
  h: number; // normalized height
  rotation: number; // radians
  color: string;
  opacity: number; // 0..1
  relief: number; // -1..1 height contribution
  strokeWidth: number; // normalized 0.002..0.15
  softness: number; // 0..1
  filled: boolean;
  points?: StrokePoint[];
  sides?: number;
  waveCount?: number;
  seed?: number;
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
}

export interface SampleDesign {
  id: string;
  code: string;
  titleEn: string;
  titleFa: string;
  category: SampleCategory;
  descEn: string;
  descFa: string;
  materialId: MaterialPresetId;
  materialParams: MaterialParams;
  colors: [string, string, string, string];
  canvas: { widthCm: number; heightCm: number };
  lighting: Partial<LightingParams>;
  objects: Omit<DesignObject, 'id' | 'layerId'>[];
}

export interface ArtworkDocument {
  id: string;
  name: string;
  updatedAt: number;
  createdAt: number;
  sourceSampleId?: string;
  canvas: CanvasConfig;
  materialId: MaterialPresetId;
  materialParams: MaterialParams;
  colors: ColorState;
  lighting: LightingParams;
  mockup: MockupConfig;
  layers: Layer[];
  objects: DesignObject[];
}

export interface BrushSettings {
  size: number; // 0.005..0.12 normalized
  softness: number; // 0..1
  opacity: number; // 0.05..1
  relief: number; // -1..1
  shapeKind: ShapeKind;
  filled: boolean;
}

export interface ExportSettings {
  format: 'png' | 'jpeg' | 'svg' | 'json';
  scale: 1 | 2 | 4;
  customWidthPx: number;
  customHeightPx: number;
  useCustomSize: boolean;
  transparentBg: boolean;
  bakeLighting: boolean;
  jpegQuality: number;
}
