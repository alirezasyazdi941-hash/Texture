import * as THREE from 'three';
import * as xb from 'xrblocks';
import type { renderArtworkBuffers as RenderFn } from './engine-textureEngine';
import type { store as StoreT } from './state-studioStore';

/**
 * This file is built into its own self-contained bundle (xr.js) that is loaded
 * lazily. To avoid duplicating the app's singleton state inside that bundle,
 * the host passes the live store and renderer in through `attachHost()`.
 */
let store: typeof StoreT;
let renderArtworkBuffers: typeof RenderFn;

export function attachHost(host: { store: typeof StoreT; renderArtworkBuffers: typeof RenderFn }) {
  store = host.store;
  renderArtworkBuffers = host.renderArtworkBuffers;
}

/**
 * Optional XR Blocks spatial gallery preview launched on-demand from Preview.
 * Keeps the main VOID TEXTURE STUDIO 2D/WebGL laboratory unobstructed on load.
 */
class SpatialArtworkScript extends xb.Script {
  private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null;
  private texture: THREE.CanvasTexture | null = null;
  private artCanvas: HTMLCanvasElement;
  private unsubscribe: (() => void) | null = null;

  constructor() {
    super();
    this.artCanvas = document.createElement('canvas');
  }

  init() {
    this.add(new THREE.HemisphereLight(0xe4f4ff, 0x0a1017, 2.2));
    const key = new THREE.DirectionalLight(0xfff5e4, 2.0);
    key.position.set(1.5, 2.2, 2.0);
    this.add(key);

    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, xb.user.height - 0.15, -1.35);
    mesh.xb = { manipulation: true };
    this.mesh = mesh;
    this.add(mesh);

    const exitCard = new xb.UICard({
      size: { width: 0.44, height: 'auto' },
      manipulation: true,
      edge: true,
      style: { flexDirection: 'column', gap: 8, padding: 14 },
      children: [
        new xb.UIText({
          text: 'VOID TEXTURE STUDIO — XR GALLERY',
          style: { fontSize: 18, fontWeight: 'bold', textAlign: 'center' },
        }),
        new xb.UIExitButton(),
      ],
    });
    exitCard.position.set(0, xb.user.height - 0.85, -1.2);
    this.add(exitCard);

    this.syncArtwork();
    this.unsubscribe = store.subscribe(() => this.syncArtwork());
  }

  syncArtwork() {
    if (!this.mesh) return;
    const doc = store.doc;
    const aspect = Math.max(0.25, Math.min(3.5, doc.canvas.widthCm / Math.max(1, doc.canvas.heightCm)));
    const bw = aspect >= 1 ? 512 : Math.max(128, Math.round(512 * aspect));
    const bh = aspect >= 1 ? Math.max(128, Math.round(512 / aspect)) : 512;
    this.artCanvas.width = bw;
    this.artCanvas.height = bh;
    renderArtworkBuffers(doc, this.artCanvas, { applyLighting: true });

    if (this.texture) this.texture.dispose();
    const tex = new THREE.CanvasTexture(this.artCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.texture = tex;

    this.mesh.material.map = tex;
    this.mesh.material.needsUpdate = true;
    const base = 0.85;
    this.mesh.scale.set(aspect >= 1 ? base : base * aspect, aspect >= 1 ? base / aspect : base, 1);
  }

  dispose() {
    this.unsubscribe?.();
    this.texture?.dispose();
    this.mesh?.geometry.dispose();
    this.mesh?.material.dispose();
  }
}

let xrInitialized = false;

export async function launchXrGalleryPreview() {
  document.body.classList.add('xr-active');
  if (!xrInitialized) {
    xrInitialized = true;
    xb.add(new SpatialArtworkScript());
    const options = new xb.Options();
    options.setAppTitle('VOID TEXTURE STUDIO');
    options.setAppDescription('Spatial relief canvas preview.');
    await xb.init(options);
  }
  const simBtn = document.querySelector<HTMLButtonElement>('#XRButtonWrapper .XRButton, #XRButtonWrapper button');
  if (simBtn) {
    simBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

