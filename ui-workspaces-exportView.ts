import {
  computeExportDimensions,
  exportProjectJSON,
  exportRaster,
  exportSVG,
  parseAndValidateProjectJSON,
} from './engine-exportEngine';
import { projectManager } from './engine-projectManager';
import { renderArtworkBuffers } from './engine-textureEngine';
import { getDict, toLocalDigits } from './i18n';
import { store } from './state-studioStore';
import { createSliderControl, el, sectionHeading } from './ui-domHelpers';

export function renderExportWorkspace(root: HTMLElement): () => void {
  const dict = getDict(store.lang);
  const layout = el('div', { className: 'void-split-layout' });
  const inspector = el('aside', { className: 'void-inspector-pane void-hairline-e flex flex-col gap-6' });
  const stage = el('main', { className: 'void-stage-pane flex-col gap-4 p-6 md:p-10' });

  layout.appendChild(inspector);
  layout.appendChild(stage);
  root.appendChild(layout);

  const previewCanvas = document.createElement('canvas');
  previewCanvas.style.maxWidth = '85%';
  previewCanvas.style.maxHeight = '56vh';
  previewCanvas.style.border = '1px solid var(--void-line-strong)';
  const summaryLine = el('div', { className: 'font-mono-tech text-[11px]', style: 'color: var(--void-accent);' });
  const feedbackLine = el('div', { className: 'text-[11px]', style: 'color: var(--void-text-secondary);' });

  stage.appendChild(previewCanvas);
  stage.appendChild(summaryLine);
  stage.appendChild(feedbackLine);

  const renderStage = () => {
    const es = store.exportSettings;
    const dims = computeExportDimensions(store.doc, es);
    const aspect = dims.width / Math.max(1, dims.height);
    const maxS = 440;
    previewCanvas.width = aspect >= 1 ? maxS : Math.max(120, Math.round(maxS * aspect));
    previewCanvas.height = aspect >= 1 ? Math.max(120, Math.round(maxS / aspect)) : maxS;

    renderArtworkBuffers(store.doc, previewCanvas, {
      applyLighting: es.bakeLighting,
      transparentBackground: es.format === 'png' && es.transparentBg,
    });

    summaryLine.textContent = `${es.format.toUpperCase()} · ${toLocalDigits(dims.width, store.lang)} × ${toLocalDigits(
      dims.height,
      store.lang
    )} ${dict.common.px}`;
  };

  const renderInspector = () => {
    const prevScroll = inspector.scrollTop;
    inspector.innerHTML = '';
    const es = store.exportSettings;

    // 1. Format Selection
    const formats: ('png' | 'jpeg' | 'svg' | 'json')[] = ['png', 'jpeg', 'svg', 'json'];
    const fmtRow = el('div', { className: 'grid grid-cols-4 gap-2' });
    for (const fmt of formats) {
      const b = el(
        'button',
        { className: `void-action-line font-mono-tech text-[11px] justify-center ${es.format === fmt ? 'is-active' : ''}` },
        [fmt.toUpperCase()]
      );
      b.addEventListener('click', () => {
        es.format = fmt;
        renderInspector();
        renderStage();
      });
      fmtRow.appendChild(b);
    }
    inspector.appendChild(el('section', {}, [sectionHeading(dict.export.format), fmtRow]));

    // 2. Options per format
    const optSection = el('section', { className: 'flex flex-col gap-3' }, [
      sectionHeading(dict.export.renderedSummary),
    ]);

    if (es.format === 'png' || es.format === 'jpeg' || es.format === 'svg') {
      const scaleRow = el('div', { className: 'grid grid-cols-3 gap-2' });
      for (const s of [1, 2, 4] as const) {
        const b = el(
          'button',
          {
            className: `void-action-line font-mono-tech text-[11px] justify-center ${
              !es.useCustomSize && es.scale === s ? 'is-active' : ''
            }`,
          },
          [`${toLocalDigits(s, store.lang)}×`]
        );
        b.addEventListener('click', () => {
          es.useCustomSize = false;
          es.scale = s;
          renderInspector();
          renderStage();
        });
        scaleRow.appendChild(b);
      }
      optSection.appendChild(
        el('div', { className: 'text-[10px] tracking-[0.1em]', style: 'color: var(--void-muted);' }, [
          dict.export.resolutionScale,
        ])
      );
      optSection.appendChild(scaleRow);

      const customToggle = el(
        'button',
        { className: `void-action-line text-[10px] ${es.useCustomSize ? 'is-active' : ''}` },
        [el('span', {}, [dict.export.useCustomDim]), el('span', {}, [es.useCustomSize ? '■' : '□'])]
      );
      customToggle.addEventListener('click', () => {
        es.useCustomSize = !es.useCustomSize;
        renderInspector();
        renderStage();
      });
      optSection.appendChild(customToggle);

      if (es.useCustomSize) {
        const wIn = document.createElement('input');
        wIn.type = 'number';
        wIn.min = '200';
        wIn.max = '4800';
        wIn.value = String(es.customWidthPx);
        wIn.className = 'font-mono-tech text-[11px]';
        wIn.addEventListener('change', () => {
          es.customWidthPx = Math.max(200, Math.min(4800, Number(wIn.value) || 1200));
          renderStage();
        });

        const hIn = document.createElement('input');
        hIn.type = 'number';
        hIn.min = '200';
        hIn.max = '4800';
        hIn.value = String(es.customHeightPx);
        hIn.className = 'font-mono-tech text-[11px]';
        hIn.addEventListener('change', () => {
          es.customHeightPx = Math.max(200, Math.min(4800, Number(hIn.value) || 1600));
          renderStage();
        });

        optSection.appendChild(
          el('div', { className: 'grid grid-cols-2 gap-3' }, [
            el('label', { className: 'flex flex-col gap-1 text-[10px]', style: 'color: var(--void-muted);' }, [
              dict.export.widthPx,
              wIn,
            ]),
            el('label', { className: 'flex flex-col gap-1 text-[10px]', style: 'color: var(--void-muted);' }, [
              dict.export.heightPx,
              hIn,
            ]),
          ])
        );
      }

      const bakeBtn = el(
        'button',
        { className: `void-action-line text-[10px] ${es.bakeLighting ? 'is-active' : ''}` },
        [el('span', {}, [dict.export.bakeLighting]), el('span', {}, [es.bakeLighting ? '■' : '□'])]
      );
      bakeBtn.addEventListener('click', () => {
        es.bakeLighting = !es.bakeLighting;
        renderInspector();
        renderStage();
      });
      optSection.appendChild(bakeBtn);
    }

    if (es.format === 'png' || es.format === 'svg') {
      const trBtn = el(
        'button',
        { className: `void-action-line text-[10px] ${es.transparentBg ? 'is-active' : ''}` },
        [el('span', {}, [dict.export.transparentBg]), el('span', {}, [es.transparentBg ? '■' : '□'])]
      );
      trBtn.addEventListener('click', () => {
        es.transparentBg = !es.transparentBg;
        renderInspector();
        renderStage();
      });
      optSection.appendChild(trBtn);
    }

    if (es.format === 'jpeg') {
      optSection.appendChild(
        createSliderControl({
          label: dict.export.jpegQuality,
          value: es.jpegQuality * 100,
          min: 20,
          max: 100,
          step: 2,
          unit: '%',
          lang: store.lang,
          onInput: (v) => {
            es.jpegQuality = v / 100;
          },
        })
      );
    }

    if (es.format === 'svg') {
      optSection.appendChild(
        el('p', { className: 'm-0 text-[11px]', style: 'color: var(--void-muted);' }, [dict.export.svgNote])
      );
    }
    if (es.format === 'json') {
      optSection.appendChild(
        el('p', { className: 'm-0 text-[11px]', style: 'color: var(--void-muted);' }, [dict.export.jsonNote])
      );
    }

    const downloadBtn = el(
      'button',
      {
        className: 'void-action-line text-[12px] tracking-[0.14em] pt-3',
        style: 'color: var(--void-accent); border-bottom-color: var(--void-accent);',
      },
      [el('span', {}, [dict.export.downloadBtn]), el('span', {}, ['↓'])]
    );
    downloadBtn.addEventListener('click', async () => {
      try {
        if (es.format === 'png') await exportRaster(store.doc, es, 'png');
        else if (es.format === 'jpeg') await exportRaster(store.doc, es, 'jpeg');
        else if (es.format === 'svg') exportSVG(store.doc, es);
        else exportProjectJSON(store.doc);
        feedbackLine.textContent = `${es.format.toUpperCase()} — OK`;
      } catch (err) {
        feedbackLine.textContent = err instanceof Error ? err.message : 'Export error';
      }
    });

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      try {
        const text = await f.text();
        const doc = parseAndValidateProjectJSON(text);
        store.loadDocument(doc, 'studio');
        await projectManager.saveActiveProject();
        feedbackLine.textContent = dict.export.importSuccess;
      } catch {
        feedbackLine.textContent = dict.export.importError;
      }
    });

    const importBtn = el('button', { className: 'void-action-line text-[11px]' }, [
      el('span', {}, [dict.export.importBtn]),
      el('span', {}, ['↑']),
    ]);
    importBtn.addEventListener('click', () => fileInput.click());

    optSection.appendChild(downloadBtn);
    optSection.appendChild(importBtn);
    optSection.appendChild(fileInput);

    inspector.appendChild(optSection);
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
