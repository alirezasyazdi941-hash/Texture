import { ReliefLightingEngine } from './engine-lightingEngine';
import { WallMockupEngine } from './engine-mockupEngine';
import { renderArtworkBuffers } from './engine-textureEngine';
import { getDict } from './i18n';
import { store } from './state-studioStore';
import type { WallPresetId } from './types';
import { createSliderControl, el, sectionHeading } from './ui-domHelpers';

export function renderPreviewWorkspace(root: HTMLElement): () => void {
  const dict = getDict(store.lang);
  const layout = el('div', { className: 'flex flex-col w-full h-full overflow-hidden' });

  const topBar = el('div', {
    className: 'flex items-center justify-between gap-4 px-5 py-2 void-hairline-b shrink-0',
  });

  const split = el('div', { className: 'void-split-layout flex-1 min-h-0' });
  const inspector = el('aside', { className: 'void-inspector-pane void-hairline-e flex flex-col gap-5' });
  const stage = el('main', { className: 'void-stage-pane' });

  split.appendChild(inspector);
  split.appendChild(stage);
  layout.appendChild(topBar);
  layout.appendChild(split);
  root.appendChild(layout);

  let activeEngine: { dispose: () => void } | null = null;
  let xrShown = false;

  const mountStageEngine = () => {
    activeEngine?.dispose();
    activeEngine = null;
    stage.innerHTML = '';

    if (store.previewMode === 'lighting') {
      activeEngine = new ReliefLightingEngine(stage);
    } else {
      activeEngine = new WallMockupEngine(stage);
    }
  };

  const renderTopBar = () => {
    topBar.innerHTML = '';
    const lightBtn = el(
      'button',
      {
        className: `void-nav-item ${store.previewMode === 'lighting' ? 'is-active' : ''}`,
      },
      [dict.preview.modeLighting]
    );
    lightBtn.addEventListener('click', () => {
      store.setPreviewMode('lighting');
      mountStageEngine();
      renderTopBar();
      renderInspector();
    });

    const mockupBtn = el(
      'button',
      {
        className: `void-nav-item ${store.previewMode === 'mockup' ? 'is-active' : ''}`,
      },
      [dict.preview.modeMockup]
    );
    mockupBtn.addEventListener('click', () => {
      store.setPreviewMode('mockup');
      mountStageEngine();
      renderTopBar();
      renderInspector();
    });

    const xrBtn = el(
      'button',
      {
        className: 'text-[10px] tracking-[0.12em]',
        style: 'color: var(--void-accent); border-bottom: 1px solid var(--void-accent);',
      },
      [xrShown ? dict.preview.exitXr : dict.preview.enterXr]
    );
    xrBtn.addEventListener('click', async () => {
      if (xrShown) {
        xrShown = false;
        document.body.classList.remove('xr-active');
      } else {
        xrShown = true;
        // xr.js is a separate, lazily loaded bundle (kept out of the main app.js).
        const xrUrl = './xr.js';
        const xr = await import(/* webpackIgnore: true */ xrUrl);
        xr.attachHost({ store, renderArtworkBuffers });
        await xr.launchXrGalleryPreview();
      }
      renderTopBar();
    });

    topBar.appendChild(el('div', { className: 'flex items-center gap-6' }, [lightBtn, mockupBtn]));
    topBar.appendChild(xrBtn);
  };

  const renderInspector = () => {
    inspector.innerHTML = '';
    const l = store.doc.lighting;

    if (store.previewMode === 'lighting') {
      const resetBtn = el('button', { className: 'void-action-line text-[10px]' }, [
        dict.preview.resetLight,
      ]);
      resetBtn.addEventListener('click', () => {
        store.mutateDoc((d) => {
          d.lighting = {
            azimuth: 42,
            elevation: 30,
            intensity: 1.15,
            shadowDepth: 0.68,
            ambient: 0.52,
            contrast: 1.08,
            reliefExaggeration: 1.45,
          };
        });
        renderInspector();
      });

      inspector.appendChild(
        el('section', { className: 'flex flex-col gap-1 pb-6' }, [
          sectionHeading(dict.preview.modeLighting),
          el('p', { className: 'm-0 mb-2 text-[11px]', style: 'color: var(--void-muted);' }, [
            dict.preview.dragLightHint,
          ]),
          createSliderControl({
            label: dict.preview.lightAzimuth,
            value: l.azimuth,
            min: 0,
            max: 360,
            step: 2,
            unit: dict.common.deg,
            lang: store.lang,
            onInput: (v) =>
              store.mutateDoc((d) => {
                d.lighting.azimuth = v;
              }, false),
            onChangeEnd: () => store.pushHistorySnapshot(true),
          }),
          createSliderControl({
            label: dict.preview.lightElevation,
            value: l.elevation,
            min: 10,
            max: 85,
            step: 1,
            unit: dict.common.deg,
            lang: store.lang,
            onInput: (v) =>
              store.mutateDoc((d) => {
                d.lighting.elevation = v;
              }, false),
            onChangeEnd: () => store.pushHistorySnapshot(true),
          }),
          createSliderControl({
            label: dict.preview.lightIntensity,
            value: l.intensity,
            min: 0.3,
            max: 2.0,
            step: 0.05,
            lang: store.lang,
            onInput: (v) =>
              store.mutateDoc((d) => {
                d.lighting.intensity = v;
              }, false),
            onChangeEnd: () => store.pushHistorySnapshot(true),
          }),
          createSliderControl({
            label: dict.preview.shadowDepth,
            value: l.shadowDepth,
            min: 0,
            max: 1,
            step: 0.02,
            lang: store.lang,
            onInput: (v) =>
              store.mutateDoc((d) => {
                d.lighting.shadowDepth = v;
              }, false),
            onChangeEnd: () => store.pushHistorySnapshot(true),
          }),
          createSliderControl({
            label: dict.preview.ambient,
            value: l.ambient,
            min: 0.1,
            max: 1,
            step: 0.02,
            lang: store.lang,
            onInput: (v) =>
              store.mutateDoc((d) => {
                d.lighting.ambient = v;
              }, false),
            onChangeEnd: () => store.pushHistorySnapshot(true),
          }),
          createSliderControl({
            label: dict.preview.contrast,
            value: l.contrast,
            min: 0.6,
            max: 1.8,
            step: 0.02,
            lang: store.lang,
            onInput: (v) =>
              store.mutateDoc((d) => {
                d.lighting.contrast = v;
              }, false),
            onChangeEnd: () => store.pushHistorySnapshot(true),
          }),
          createSliderControl({
            label: dict.preview.reliefExaggeration,
            value: l.reliefExaggeration,
            min: 0.3,
            max: 2.5,
            step: 0.05,
            lang: store.lang,
            onInput: (v) =>
              store.mutateDoc((d) => {
                d.lighting.reliefExaggeration = v;
              }, false),
            onChangeEnd: () => store.pushHistorySnapshot(true),
          }),
          el('div', { className: 'pt-3' }, [resetBtn]),
        ])
      );
    } else {
      const wallIds: WallPresetId[] = [
        'minimal-white',
        'warm-beige',
        'modern-luxury',
        'dark-architectural',
      ];
      const wallList = el('div', { className: 'flex flex-col gap-1' });
      for (const wId of wallIds) {
        const isAct = store.doc.mockup.wall === wId;
        const b = el('button', { className: `void-action-line text-[11px] ${isAct ? 'is-active' : ''}` }, [
          el('span', {}, [dict.preview.walls[wId]]),
          isAct ? el('span', { className: 'void-point' }) : el('span', {}),
        ]);
        b.addEventListener('click', () => {
          store.mutateDoc((d) => {
            d.mockup.wall = wId;
          });
          renderInspector();
        });
        wallList.appendChild(b);
      }

      const frameBtn = el(
        'button',
        { className: `void-action-line text-[10px] mt-2 ${store.doc.mockup.showFrame ? 'is-active' : ''}` },
        [el('span', {}, [dict.preview.showFrame]), el('span', {}, [store.doc.mockup.showFrame ? '■' : '□'])]
      );
      frameBtn.addEventListener('click', () => {
        store.mutateDoc((d) => {
          d.mockup.showFrame = !d.mockup.showFrame;
        });
        renderInspector();
      });

      inspector.appendChild(el('section', {}, [sectionHeading(dict.preview.wallEnv), wallList]));
      inspector.appendChild(
        el('section', { className: 'flex flex-col gap-1 pb-6' }, [
          sectionHeading(dict.preview.modeMockup),
          el('p', { className: 'm-0 mb-2 text-[11px]', style: 'color: var(--void-muted);' }, [
            dict.preview.dragWallHint,
          ]),
          createSliderControl({
            label: dict.preview.artScale,
            value: store.doc.mockup.artScale * 100,
            min: 35,
            max: 140,
            step: 1,
            unit: '%',
            lang: store.lang,
            onInput: (v) =>
              store.mutateDoc((d) => {
                d.mockup.artScale = v / 100;
              }, false),
            onChangeEnd: () => store.pushHistorySnapshot(true),
          }),
          createSliderControl({
            label: dict.preview.artPosX,
            value: store.doc.mockup.offsetX * 100,
            min: -32,
            max: 32,
            step: 1,
            unit: '%',
            lang: store.lang,
            onInput: (v) =>
              store.mutateDoc((d) => {
                d.mockup.offsetX = v / 100;
              }, false),
            onChangeEnd: () => store.pushHistorySnapshot(true),
          }),
          createSliderControl({
            label: dict.preview.artPosY,
            value: store.doc.mockup.offsetY * 100,
            min: -24,
            max: 24,
            step: 1,
            unit: '%',
            lang: store.lang,
            onInput: (v) =>
              store.mutateDoc((d) => {
                d.mockup.offsetY = v / 100;
              }, false),
            onChangeEnd: () => store.pushHistorySnapshot(true),
          }),
          frameBtn,
        ])
      );
    }
  };

  renderTopBar();
  renderInspector();
  mountStageEngine();

  return () => {
    document.body.classList.remove('xr-active');
    activeEngine?.dispose();
    layout.remove();
  };
}
