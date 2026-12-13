import { renderArtworkBuffers } from './engine-textureEngine';
import { getDict, toLocalDigits } from './i18n';
import { store } from './state-studioStore';
import type { CanvasConfig, CanvasOrientation } from './types';
import { el, sectionHeading } from './ui-domHelpers';

const CM_PRESETS: [number, number][] = [
  [20, 20],
  [30, 40],
  [40, 50],
  [50, 70],
  [60, 80],
  [70, 100],
];

const BG_PRIMERS: {
  id: CanvasConfig['backgroundPreset'];
  color: string;
  labelKey: 'bgWhite' | 'bgIvory' | 'bgBeige' | 'bgBlack';
}[] = [
  { id: 'white', color: '#F6F5F1', labelKey: 'bgWhite' },
  { id: 'ivory', color: '#F3EFE6', labelKey: 'bgIvory' },
  { id: 'beige', color: '#E2D7C5', labelKey: 'bgBeige' },
  { id: 'black', color: '#101318', labelKey: 'bgBlack' },
];

export function renderCanvasWorkspace(root: HTMLElement): () => void {
  const dict = getDict(store.lang);
  const layout = el('div', { className: 'void-split-layout' });
  const inspector = el('aside', { className: 'void-inspector-pane void-hairline-e flex flex-col gap-6' });
  const stage = el('main', { className: 'void-stage-pane flex-col gap-4 p-6 md:p-10' });

  layout.appendChild(inspector);
  layout.appendChild(stage);
  root.appendChild(layout);

  const previewCanvas = document.createElement('canvas');
  previewCanvas.style.maxWidth = '85%';
  previewCanvas.style.maxHeight = '58vh';
  previewCanvas.style.border = '1px solid var(--void-accent)';
  const dimReadout = el('div', { className: 'font-mono-tech text-[12px]', style: 'color: var(--void-accent);' });

  stage.appendChild(previewCanvas);
  stage.appendChild(dimReadout);

  const renderStage = () => {
    const { widthCm, heightCm } = store.doc.canvas;
    const aspect = Math.max(0.25, Math.min(3.5, widthCm / Math.max(1, heightCm)));
    const maxS = 440;
    previewCanvas.width = aspect >= 1 ? maxS : Math.max(120, Math.round(maxS * aspect));
    previewCanvas.height = aspect >= 1 ? Math.max(120, Math.round(maxS / aspect)) : maxS;
    renderArtworkBuffers(store.doc, previewCanvas, { applyLighting: true });

    const ratio = (widthCm / Math.max(1, heightCm)).toFixed(2);
    dimReadout.textContent = `${toLocalDigits(widthCm, store.lang)} × ${toLocalDigits(heightCm, store.lang)} ${
      dict.common.cm
    }   ·   ${dict.canvas.aspectRatio} ${toLocalDigits(ratio, store.lang)}`;
  };

  const renderInspector = () => {
    const prevScroll = inspector.scrollTop;
    inspector.innerHTML = '';
    const c = store.doc.canvas;

    // 1. Orientation
    const orientations: { id: CanvasOrientation; label: string }[] = [
      { id: 'square', label: dict.canvas.square },
      { id: 'portrait', label: dict.canvas.portrait },
      { id: 'landscape', label: dict.canvas.landscape },
      { id: 'custom', label: dict.canvas.custom },
    ];
    const oriRow = el('div', { className: 'grid grid-cols-2 gap-2' });
    for (const o of orientations) {
      const btn = el(
        'button',
        { className: `void-action-line text-[10px] ${c.orientation === o.id ? 'is-active' : ''}` },
        [o.label]
      );
      btn.addEventListener('click', () => {
        store.mutateDoc((d) => {
          d.canvas.orientation = o.id;
          if (o.id === 'square') {
            d.canvas.heightCm = d.canvas.widthCm;
          } else if (o.id === 'portrait' && d.canvas.widthCm > d.canvas.heightCm) {
            [d.canvas.widthCm, d.canvas.heightCm] = [d.canvas.heightCm, d.canvas.widthCm];
          } else if (o.id === 'landscape' && d.canvas.heightCm > d.canvas.widthCm) {
            [d.canvas.widthCm, d.canvas.heightCm] = [d.canvas.heightCm, d.canvas.widthCm];
          }
        });
        renderInspector();
      });
      oriRow.appendChild(btn);
    }
    inspector.appendChild(el('section', {}, [sectionHeading(dict.canvas.orientation), oriRow]));

    // 2. Standard cm presets
    const presetGrid = el('div', { className: 'grid grid-cols-2 gap-2' });
    for (const [w, h] of CM_PRESETS) {
      const isAct = c.widthCm === w && c.heightCm === h;
      const b = el(
        'button',
        { className: `void-action-line font-mono-tech text-[11px] ${isAct ? 'is-active' : ''}` },
        [`${toLocalDigits(w, store.lang)} × ${toLocalDigits(h, store.lang)} ${dict.common.cm}`]
      );
      b.addEventListener('click', () => {
        store.mutateDoc((d) => {
          d.canvas.widthCm = w;
          d.canvas.heightCm = h;
          d.canvas.orientation = w === h ? 'square' : w > h ? 'landscape' : 'portrait';
        });
        renderInspector();
      });
      presetGrid.appendChild(b);
    }
    inspector.appendChild(el('section', {}, [sectionHeading(dict.canvas.presets), presetGrid]));

    // 3. Custom Width & Height + Aspect Lock
    const wInput = document.createElement('input');
    wInput.type = 'number';
    wInput.min = '10';
    wInput.max = '300';
    wInput.value = String(c.widthCm);
    wInput.className = 'font-mono-tech text-[12px]';

    const hInput = document.createElement('input');
    hInput.type = 'number';
    hInput.min = '10';
    hInput.max = '300';
    hInput.value = String(c.heightCm);
    hInput.className = 'font-mono-tech text-[12px]';

    const ratioBefore = c.widthCm / Math.max(1, c.heightCm);
    wInput.addEventListener('change', () => {
      const nw = Math.max(10, Math.min(300, Number(wInput.value) || 60));
      store.mutateDoc((d) => {
        d.canvas.widthCm = nw;
        if (d.canvas.lockAspect) {
          d.canvas.heightCm = Math.max(10, Math.round(nw / ratioBefore));
        }
        d.canvas.orientation = 'custom';
      });
      renderInspector();
    });
    hInput.addEventListener('change', () => {
      const nh = Math.max(10, Math.min(300, Number(hInput.value) || 80));
      store.mutateDoc((d) => {
        d.canvas.heightCm = nh;
        if (d.canvas.lockAspect) {
          d.canvas.widthCm = Math.max(10, Math.round(nh * ratioBefore));
        }
        d.canvas.orientation = 'custom';
      });
      renderInspector();
    });

    const lockBtn = el(
      'button',
      { className: `void-action-line text-[10px] ${c.lockAspect ? 'is-active' : ''}` },
      [el('span', {}, [dict.canvas.lockAspect]), el('span', {}, [c.lockAspect ? '●' : '○'])]
    );
    lockBtn.addEventListener('click', () => {
      store.mutateDoc((d) => {
        d.canvas.lockAspect = !d.canvas.lockAspect;
      });
      renderInspector();
    });

    inspector.appendChild(
      el('section', { className: 'flex flex-col gap-3' }, [
        sectionHeading(dict.canvas.custom),
        el('div', { className: 'grid grid-cols-2 gap-4' }, [
          el('label', { className: 'flex flex-col gap-1 text-[10px]', style: 'color: var(--void-muted);' }, [
            dict.canvas.widthCm,
            wInput,
          ]),
          el('label', { className: 'flex flex-col gap-1 text-[10px]', style: 'color: var(--void-muted);' }, [
            dict.canvas.heightCm,
            hInput,
          ]),
        ]),
        lockBtn,
      ])
    );

    // 4. Canvas Background Primer
    const bgList = el('div', { className: 'flex flex-col gap-1 pb-6' });
    for (const p of BG_PRIMERS) {
      const isAct = c.backgroundPreset === p.id;
      const b = el('button', { className: `void-action-line text-[11px] ${isAct ? 'is-active' : ''}` }, [
        el('span', {}, [dict.canvas[p.labelKey]]),
        el('span', {
          style: `width:14px;height:14px;background:${p.color};border:1px solid var(--void-line-strong);display:inline-block;`,
        }),
      ]);
      b.addEventListener('click', () => {
        store.mutateDoc((d) => {
          d.canvas.backgroundPreset = p.id;
          d.canvas.backgroundColor = p.color;
          d.colors.background = p.color;
        });
        renderInspector();
      });
      bgList.appendChild(b);
    }

    const customBg = document.createElement('input');
    customBg.type = 'color';
    customBg.value = c.backgroundColor;
    customBg.addEventListener('input', () => {
      store.mutateDoc((d) => {
        d.canvas.backgroundPreset = 'custom';
        d.canvas.backgroundColor = customBg.value.toUpperCase();
        d.colors.background = customBg.value.toUpperCase();
      }, false);
    });
    customBg.addEventListener('change', () => store.pushHistorySnapshot(true));

    bgList.appendChild(
      el('div', { className: 'flex items-center justify-between py-2 void-dashed-b' }, [
        el('span', { className: 'text-[11px]', style: 'color: var(--void-text-secondary);' }, [dict.canvas.bgCustom]),
        customBg,
      ])
    );

    inspector.appendChild(el('section', {}, [sectionHeading(dict.canvas.background), bgList]));
    inspector.scrollTop = prevScroll;
  };

  renderInspector();
  renderStage();
  const unsub = store.subscribe(() => renderStage());

  return () => {
    unsub();
    layout.remove();
  };
}
