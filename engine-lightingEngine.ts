import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { renderArtworkBuffers } from './engine-textureEngine';
import { store } from './state-studioStore';

const isSoftwareGl = (() => {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

export class ReliefLightingEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private fallbackCanvas: HTMLCanvasElement | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private canvasMesh: THREE.Mesh | null = null;
  private frameGroup: THREE.Group | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private albedoTexture: THREE.CanvasTexture | null = null;
  private bumpTexture: THREE.DataTexture | null = null;
  private albedoCanvas: HTMLCanvasElement;
  private material: THREE.MeshStandardMaterial | null = null;
  private unsubscribe: () => void;
  private resizeObserver: ResizeObserver;
  private renderBusy = false;
  private renderDirty = false;
  private frameId = 0;

  private rotX = 0.08;
  private rotY = -0.14;
  private targetRotX = 0.08;
  private targetRotY = -0.14;
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };

  constructor(container: HTMLElement) {
    this.container = container;
    this.albedoCanvas = document.createElement('canvas');

    this.initRenderer();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.handleResize();

    this.unsubscribe = store.subscribe(() => {
      this.syncDocumentToScene();
      this.requestRender();
    });

    this.syncDocumentToScene();
    this.requestRender();
  }

  private initRenderer() {
    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.touchAction = 'none';
      this.container.appendChild(renderer.domElement);
      this.renderer = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x04070b);
      scene.fog = new THREE.FogExp2(0x04070b, 0.08);
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
      this.scene = scene;

      const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
      camera.position.set(0, 0.04, 2.35);
      this.camera = camera;

      const hemi = new THREE.HemisphereLight(0xd9eeff, 0x0a1017, 0.7);
      scene.add(hemi);
      this.hemiLight = hemi;

      const key = new THREE.DirectionalLight(0xfff6e8, 2.4);
      key.castShadow = !isSoftwareGl;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.02;
      key.position.set(2.2, 1.8, 2.4);
      scene.add(key);
      this.keyLight = key;

      const rim = new THREE.DirectionalLight(0x8fd8ff, 0.55);
      rim.position.set(-2.5, -1.2, -1.5);
      scene.add(rim);

      const group = new THREE.Group();
      scene.add(group);
      this.frameGroup = group;

      // Gallery canvas slab + recessed backing
      const slabGeo = new THREE.PlaneGeometry(1, 1, 96, 96);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.04,
      });
      this.material = mat;
      const mesh = new THREE.Mesh(slabGeo, mat);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = !isSoftwareGl;
      group.add(mesh);
      this.canvasMesh = mesh;

      const stretcherGeo = new THREE.BoxGeometry(1.005, 1.005, 0.045);
      const stretcherMat = new THREE.MeshStandardMaterial({
        color: 0x0c1219,
        roughness: 0.85,
        metalness: 0.1,
      });
      const stretcher = new THREE.Mesh(stretcherGeo, stretcherMat);
      stretcher.position.z = -0.025;
      group.add(stretcher);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const dom = renderer.domElement;
      dom.addEventListener('pointerdown', this.onPointerDown);
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
    } catch {
      // Fallback 2D canvas if WebGL context cannot be created
      const c = document.createElement('canvas');
      c.style.width = '100%';
      c.style.height = '100%';
      c.style.display = 'block';
      this.container.appendChild(c);
      this.fallbackCanvas = c;
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    this.dragging = true;
    this.lastPointer = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer = { x: e.clientX, y: e.clientY };
    this.targetRotY = Math.max(-0.85, Math.min(0.85, this.targetRotY + dx * 0.008));
    this.targetRotX = Math.max(-0.55, Math.min(0.55, this.targetRotX + dy * 0.008));
    this.requestRender();
  };

  private onPointerUp = () => {
    this.dragging = false;
  };

  private handleResize() {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(120, rect.width);
    const h = Math.max(120, rect.height);
    if (this.renderer && this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
      this.requestRender();
    } else if (this.fallbackCanvas) {
      this.fallbackCanvas.width = w;
      this.fallbackCanvas.height = h;
      this.requestRender();
    }
  }

  syncDocumentToScene() {
    const doc = store.doc;
    const aspect = Math.max(0.25, Math.min(3.5, doc.canvas.widthCm / Math.max(1, doc.canvas.heightCm)));
    const size = 384;
    const bw = aspect >= 1 ? size : Math.max(128, Math.round(size * aspect));
    const bh = aspect >= 1 ? Math.max(128, Math.round(size / aspect)) : size;

    this.albedoCanvas.width = bw;
    this.albedoCanvas.height = bh;

    const { heightField } = renderArtworkBuffers(doc, this.albedoCanvas, {
      applyLighting: true,
    });

    if (!this.renderer || !this.material || !this.frameGroup || !this.canvasMesh) {
      return;
    }

    // Update proportions
    const maxDim = 1.28;
    const scaleX = aspect >= 1 ? maxDim : maxDim * aspect;
    const scaleY = aspect >= 1 ? maxDim / aspect : maxDim;
    this.frameGroup.scale.set(scaleX, scaleY, 1);

    // Update Albedo texture
    if (this.albedoTexture) this.albedoTexture.dispose();
    const tex = new THREE.CanvasTexture(this.albedoCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.needsUpdate = true;
    this.albedoTexture = tex;

    // Update Displacement / Bump DataTexture
    if (this.bumpTexture) this.bumpTexture.dispose();
    const bumpBytes = new Uint8Array(bw * bh * 4);
    for (let i = 0; i < bw * bh; i++) {
      const v = Math.max(0, Math.min(255, Math.round(heightField[i] * 255)));
      bumpBytes[i * 4] = v;
      bumpBytes[i * 4 + 1] = v;
      bumpBytes[i * 4 + 2] = v;
      bumpBytes[i * 4 + 3] = 255;
    }
    const bumpTex = new THREE.DataTexture(bumpBytes, bw, bh, THREE.RGBAFormat);
    bumpTex.needsUpdate = true;
    this.bumpTexture = bumpTex;

    this.material.map = tex;
    this.material.bumpMap = bumpTex;
    this.material.bumpScale = 0.045 * doc.lighting.reliefExaggeration * (0.4 + doc.materialParams.reliefHeight);
    this.material.displacementMap = bumpTex;
    this.material.displacementScale =
      0.042 * doc.lighting.reliefExaggeration * (0.35 + doc.materialParams.reliefHeight);
    this.material.roughness = 0.25 + doc.materialParams.roughness * 0.65;
    this.material.needsUpdate = true;

    // Update lights from LightingParams
    const l = doc.lighting;
    const az = (l.azimuth * Math.PI) / 180;
    const el = (l.elevation * Math.PI) / 180;
    const radius = 3.2;
    this.keyLight?.position.set(
      Math.cos(el) * Math.cos(az) * radius,
      Math.cos(el) * Math.sin(az) * radius,
      Math.sin(el) * radius
    );
    if (this.keyLight) {
      this.keyLight.intensity = 1.4 * l.intensity * (0.7 + l.shadowDepth * 0.6);
    }
    if (this.hemiLight) {
      this.hemiLight.intensity = 0.45 + l.ambient * 1.1;
    }
  }

  private afterDraw(cb: () => void) {
    if (!this.renderer) return cb();
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  requestRender() {
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      this.renderDirty = false;
      this.drawFrame();
      const done = () => {
        this.renderBusy = false;
        const settled =
          Math.abs(this.rotX - this.targetRotX) < 0.001 &&
          Math.abs(this.rotY - this.targetRotY) < 0.001;
        if (this.renderDirty || !settled) {
          this.requestRender();
        }
      };
      if (isSoftwareGl && this.renderer) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  private drawFrame() {
    if (this.fallbackCanvas) {
      const ctx = this.fallbackCanvas.getContext('2d');
      if (ctx) {
        const w = this.fallbackCanvas.width;
        const h = this.fallbackCanvas.height;
        ctx.fillStyle = '#04070B';
        ctx.fillRect(0, 0, w, h);
        const aspect = this.albedoCanvas.width / Math.max(1, this.albedoCanvas.height);
        const pad = 40;
        let dw = w - pad * 2;
        let dh = dw / aspect;
        if (dh > h - pad * 2) {
          dh = h - pad * 2;
          dw = dh * aspect;
        }
        ctx.drawImage(this.albedoCanvas, (w - dw) / 2, (h - dh) / 2, dw, dh);
      }
      return;
    }

    if (!this.renderer || !this.scene || !this.camera || !this.frameGroup) return;
    if (isSoftwareGl) {
      this.rotX = this.targetRotX;
      this.rotY = this.targetRotY;
    } else {
      this.rotX = THREE.MathUtils.damp(this.rotX, this.targetRotX, 12, 0.016);
      this.rotY = THREE.MathUtils.damp(this.rotY, this.targetRotY, 12, 0.016);
    }
    this.frameGroup.rotation.x = this.rotX;
    this.frameGroup.rotation.y = this.rotY;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unsubscribe();
    this.resizeObserver.disconnect();
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
    this.albedoTexture?.dispose();
    this.bumpTexture?.dispose();
    this.material?.dispose();
    this.canvasMesh?.geometry.dispose();
    this.fallbackCanvas?.remove();
  }
}
