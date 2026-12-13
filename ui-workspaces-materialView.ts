import { MATERIAL_PRESETS } from './data-materials';
import { buildMaterialSpecimenCanvas, renderArtworkBuffers } from './engine-textureEngine';
import { getDict } from './i18n';
import { store } from './state-studioStore';
import type { MaterialParams } from './types';
import { createSliderControl, el, sectionHeading } from './ui-domHelpers';

export function renderMaterialWorkspace(root: HTMLElement): () => void {
  const dict = getDict(store.lang);
  const layout = el('div', { className: 'void-split-layout' });
  const inspector = el('aside', { className: 'void-inspector-pane void-hairline-e flex flex-col gap-6' });
  const stage = el('main', { className: 'void-stage-pane flex-col gap-6 p-6 md:p-10' });

  layout.appendChild(inspector);
  layout.appendChild(stage);
  root.appendChild(layout);

  // Stage elements: live material specimen + live artwork surface
  const specimenCanvas = document.createElement('canvas');
  specimenCanvas.width = 420;
  specimenCanvas.height = 420;
  specimenCanvas.style.width = 'min(420px, 82vw)';
  specimenCanvas.style.maxHeight = '48vh';
  specimenCanvas.style.aspectRatio = '1 / 1';
  specimenCanvas.style.objectFit = 'contain';
  specimenCanvas.style.border = '1px solid var(--void-line-strong)';

  const artMiniCanvas = document.createElement('canvas');
  artMiniCanvas.width = 260;
  artMiniCanvas.height = 260;
  artMiniCanvas.style.width = '180px';
  artMiniCanvas.style.maxHeight = '22vh';
  artMiniCanvas.style.objectFit = 'contain';
  artMiniCanvas.style.border = '1px solid var(--void-line)';

  const stageTitle = el('div', { className: 'text-[11px] tracking-[0.16em]', style: 'color: var(--void-accent);' });
  const stageDesc = el('p', { className: 'm-0 text-[12px] text-center max-w-md', style: 'color: var(--void-muted);' });

  stage.appendChild(stageTitle);
  stage.appendChild(
    el('div', { className: 'flex flex-col md:flex-row items-center justify-center gap-8' }, [
      specimenCanvas,
      el('div', { className: 'flex flex-col items-center gap-2' }, [
        artMiniCanvas,
        el('span', { className: 'text-[10px] tracking-[0.14em]', style: 'color: var(--void-muted);' }, [
          dict.material.applyToArtwork,
        ]),
      ]),
    ])
  );
  stage.appendChild(stageDesc);

  const renderCanvases = () => {
    const preset = MATERIAL_PRESETS.find((m) => m.id === store.doc.materialId) ?? MATERIAL_PRESETS[0];
    stageTitle.textContent = `${dict.material.specimenView} — ${store.lang === 'fa' ? preset.nameFa : preset.nameEn}`;
    stageDesc.textContent = store.lang === 'fa' ? preset.descFa : preset.descEn;

    buildMaterialSpecimenCanvas(
      store.doc.materialId,
      store.doc.materialParams,
      store.doc.colors.material,
      store.doc.lighting,
      specimenCanvas
    );

    const aspect = store.doc.canvas.widthCm / Math.max(1, store.doc.canvas.heightCm);
    artMiniCanvas.width = aspect >= 1 ? 260 : Math.max(120, Math.round(260 * aspect));
    artMiniCanvas.height = aspect >= 1 ? Math.max(120, Math.round(260 / aspect)) : 260;
    renderArtworkBuffers(store.doc, artMiniCanvas, { applyLighting: true });
  };

  const renderInspector = () => {
    const prevScroll = inspector.scrollTop;
    inspector.innerHTML = '';

    // 10 Presets
    const presetList = el('div', { className: 'flex flex-col gap-0.5' });
    for (const preset of MATERIAL_PRESETS) {
      const isAct = store.doc.materialId === preset.id;
      const btn = el(
        'button',
        {
          className: `void-action-line text-[12px] py-1.5 ${isAct ? 'is-active' : ''}`,
        },
        [
          el('span', {}, [store.lang === 'fa' ? preset.nameFa : preset.nameEn]),
          isAct ? el('span', { className: 'void-point' }) : el('span', {}),
        ]
      );
      btn.addEventListener('click', () => {
        store.mutateDoc((d) => {
          d.materialId = preset.id;
          d.materialParams = { ...preset.params };
        });
      });
      presetList.appendChild(btn);
    }

    // 9 Material Parameter Sliders
    const paramSpecs: {
      key: keyof MaterialParams;
      label: string;
      min: number;
      max: number;
      step: number;
      unit?: string;
    }[] = [
      { key: 'intensity', label: dict.material.intensity, min: 0, max: 1, step: 0.02 },
      { key: 'roughness', label: dict.material.roughness, min: 0, max: 1, step: 0.02 },
      { key: 'reliefHeight', label: dict.material.reliefHeight, min: 0, max: 1, step: 0.02 },
      { key: 'frequency', label: dict.material.frequency, min: 0.2, max: 4, step: 0.05 },
      { key: 'direction', label: dict.material.direction, min: 0, max: 360, step: 2, unit: dict.common.deg },
      { key: 'density', label: dict.material.density, min: 0, max: 1, step: 0.02 },
      { key: 'randomness', label: dict.material.randomness, min: 0, max: 1, step: 0.02 },
      { key: 'edgeSharpness', label: dict.material.edgeSharpness, min: 0, max: 1, step: 0.02 },
      { key: 'variation', label: dict.material.variation, min: 0, max: 1, step: 0.02 },
    ];

    const slidersWrap = el('div', { className: 'flex flex-col gap-1 pb-6' });
    for (const sp of paramSpecs) {
      slidersWrap.appendChild(
        createSliderControl({
          label: sp.label,
          value: store.doc.materialParams[sp.key],
          min: sp.min,
          max: sp.max,
          step: sp.step,
          unit: sp.unit,
          lang: store.lang,
          onInput: (val) => {
            store.mutateDoc((d) => {
              d.materialParams[sp.key] = val;
            }, false);
          },
          onChangeEnd: () => store.pushHistorySnapshot(true),
        })
      );
    }

    inspector.appendChild(el('section', {}, [sectionHeading(dict.material.presets), presetList]));
    inspector.appendChild(el('section', {}, [sectionHeading(dict.material.parameters), slidersWrap]));
    inspector.scrollTop = prevScroll;
  };

  renderInspector();
  renderCanvases();

  const unsub = store.subscribe(() => {
    renderCanvases();
  });

  // Also refresh preset selection buttons on discrete doc mutations
  const onDocClickRefresh = () => renderInspector();
  inspector.addEventListener('click', onDocClickRefresh);

  return () => {
    unsub();
    inspector.removeEventListener('click', onDocClickRefresh);
    layout.remove();
  };
}
