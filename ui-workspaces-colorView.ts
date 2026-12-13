import {
  contrastRatio,
  hexToRgb,
  hslToRgb,
  renderArtworkBuffers,
  rgbToHex,
  rgbToHsl,
} from './engine-textureEngine';
import { getDict, toLocalDigits } from './i18n';
import { store } from './state-studioStore';
import { el, sectionHeading } from './ui-domHelpers';

export function renderColorWorkspace(root: HTMLElement): () => void {
  const dict = getDict(store.lang);
  const layout = el('div', { className: 'void-split-layout' });
  const inspector = el('aside', { className: 'void-inspector-pane void-hairline-e flex flex-col gap-6' });
  const stage = el('main', { className: 'void-stage-pane flex-col gap-6 p-6 md:p-10' });

  layout.appendChild(inspector);
  layout.appendChild(stage);
  root.appendChild(layout);

  const previewCanvas = document.createElement('canvas');
  previewCanvas.style.maxWidth = '86%';
  previewCanvas.style.maxHeight = '58vh';
  previewCanvas.style.border = '1px solid var(--void-line-strong)';
  stage.appendChild(previewCanvas);

  const swatchStrip = el('div', { className: 'flex items-center gap-6 pt-2' });
  const contrastLine = el('div', { className: 'font-mono-tech text-[11px]', style: 'color: var(--void-muted);' });
  stage.appendChild(swatchStrip);
  stage.appendChild(contrastLine);

  const renderStage = () => {
    const aspect = store.doc.canvas.widthCm / Math.max(1, store.doc.canvas.heightCm);
    const maxS = 440;
    previewCanvas.width = aspect >= 1 ? maxS : Math.max(140, Math.round(maxS * aspect));
    previewCanvas.height = aspect >= 1 ? Math.max(140, Math.round(maxS / aspect)) : maxS;
    renderArtworkBuffers(store.doc, previewCanvas, { applyLighting: true });

    swatchStrip.innerHTML = '';
    const entries: [string, string][] = [
      [dict.color.targetBg, store.doc.colors.background],
      [dict.color.targetMaterial, store.doc.colors.material],
      [dict.color.targetAccent, store.doc.colors.accent],
    ];
    for (const [label, hex] of entries) {
      swatchStrip.appendChild(
        el('div', { className: 'flex items-center gap-2' }, [
          el('span', {
            style: `width:16px;height:16px;background:${hex};border:1px solid var(--void-line-strong);display:inline-block;`,
          }),
          el('div', { className: 'flex flex-col' }, [
            el('span', { className: 'text-[9px] tracking-[0.12em]', style: 'color: var(--void-muted);' }, [label]),
            el('span', { className: 'font-mono-tech text-[11px]' }, [hex.toUpperCase()]),
          ]),
        ])
      );
    }

    const ratio = contrastRatio(store.doc.colors.background, store.doc.colors.accent);
    const note = ratio >= 3 ? dict.color.contrastPass : dict.color.contrastSubtle;
    contrastLine.textContent = `${dict.color.contrast}: ${toLocalDigits(ratio.toFixed(2), store.lang)}:1 — ${note}`;
  };

  const applyTargetColor = (hex: string, recordHistory = true) => {
    const target = store.doc.colors.activeTarget;
    store.mutateDoc((d) => {
      d.colors[target] = hex.toUpperCase();
      if (target === 'background') {
        d.canvas.backgroundColor = hex.toUpperCase();
        d.canvas.backgroundPreset = 'custom';
      }
      // Also update selected object if user wants live color experiment
      if (store.selectedObjectId) {
        const obj = d.objects.find((o) => o.id === store.selectedObjectId);
        if (obj) obj.color = hex.toUpperCase();
      }
    }, recordHistory);
  };

  const renderInspector = () => {
    const prevScroll = inspector.scrollTop;
    inspector.innerHTML = '';

    // 1. Target Selector
    const targets: { id: 'background' | 'material' | 'accent'; label: string }[] = [
      { id: 'background', label: dict.color.targetBg },
      { id: 'material', label: dict.color.targetMaterial },
      { id: 'accent', label: dict.color.targetAccent },
    ];
    const targetRow = el('div', { className: 'flex gap-2' });
    for (const t of targets) {
      const active = store.doc.colors.activeTarget === t.id;
      const b = el(
        'button',
        { className: `void-action-line text-[10px] flex-1 ${active ? 'is-active' : ''}` },
        [t.label]
      );
      b.addEventListener('click', () => {
        store.doc.colors.activeTarget = t.id;
        renderInspector();
      });
      targetRow.appendChild(b);
    }
    inspector.appendChild(el('section', {}, [sectionHeading(dict.color.target), targetRow]));

    // 2. Full Picker + HEX + RGB + HSL
    const activeHex = store.doc.colors[store.doc.colors.activeTarget];
    const [r, g, b] = hexToRgb(activeHex);
    const [h, s, l] = rgbToHsl(r, g, b);

    const picker = document.createElement('input');
    picker.type = 'color';
    picker.value = activeHex;
    picker.style.width = '100%';
    picker.style.height = '28px';
    picker.addEventListener('input', () => applyTargetColor(picker.value, false));
    picker.addEventListener('change', () => store.pushHistorySnapshot(true));

    const hexInput = document.createElement('input');
    hexInput.type = 'text';
    hexInput.value = activeHex.toUpperCase();
    hexInput.className = 'font-mono-tech text-[12px]';
    hexInput.addEventListener('change', () => {
      if (/^#[0-9A-Fa-f]{6}$/.test(hexInput.value.trim())) {
        applyTargetColor(hexInput.value.trim(), true);
        renderInspector();
      }
    });

    const mkNum = (val: number, max: number, onChg: (n: number) => void) => {
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.min = '0';
      inp.max = String(max);
      inp.value = String(val);
      inp.className = 'font-mono-tech text-[11px]';
      inp.addEventListener('change', () => {
        const n = Math.max(0, Math.min(max, Number(inp.value) || 0));
        onChg(n);
      });
      return inp;
    };

    const rIn = mkNum(r, 255, (nr) => {
      applyTargetColor(rgbToHex(nr, g, b), true);
      renderInspector();
    });
    const gIn = mkNum(g, 255, (ng) => {
      applyTargetColor(rgbToHex(r, ng, b), true);
      renderInspector();
    });
    const bIn = mkNum(b, 255, (nb) => {
      applyTargetColor(rgbToHex(r, g, nb), true);
      renderInspector();
    });

    const hIn = mkNum(h, 360, (nh) => {
      const [rr, gg, bb] = hslToRgb(nh, s, l);
      applyTargetColor(rgbToHex(rr, gg, bb), true);
      renderInspector();
    });
    const sIn = mkNum(s, 100, (ns) => {
      const [rr, gg, bb] = hslToRgb(h, ns, l);
      applyTargetColor(rgbToHex(rr, gg, bb), true);
      renderInspector();
    });
    const lIn = mkNum(l, 100, (nl) => {
      const [rr, gg, bb] = hslToRgb(h, s, nl);
      applyTargetColor(rgbToHex(rr, gg, bb), true);
      renderInspector();
    });

    inspector.appendChild(
      el('section', { className: 'flex flex-col gap-3' }, [
        sectionHeading(dict.color.picker),
        picker,
        el('div', { className: 'flex items-center gap-3' }, [
          el('span', { className: 'text-[10px] w-10', style: 'color: var(--void-muted);' }, [dict.color.hex]),
          hexInput,
        ]),
        el('div', { className: 'grid grid-cols-4 items-center gap-2' }, [
          el('span', { className: 'text-[10px]', style: 'color: var(--void-muted);' }, [dict.color.rgb]),
          rIn,
          gIn,
          bIn,
        ]),
        el('div', { className: 'grid grid-cols-4 items-center gap-2' }, [
          el('span', { className: 'text-[10px]', style: 'color: var(--void-muted);' }, [dict.color.hsl]),
          hIn,
          sIn,
          lIn,
        ]),
      ])
    );

    // 3. Save custom palette
    const palNameInput = document.createElement('input');
    palNameInput.type = 'text';
    palNameInput.placeholder = dict.color.paletteName;
    palNameInput.className = 'text-[12px]';
    const savePalBtn = el('button', { className: 'void-action-line text-[10px]', style: 'color: var(--void-accent);' }, [
      dict.color.savePalette,
    ]);
    savePalBtn.addEventListener('click', () => {
      store.saveCustomPalette(palNameInput.value);
      palNameInput.value = '';
      renderInspector();
    });

    // 4. Palettes List
    const palList = el('div', { className: 'flex flex-col gap-2 pb-6' });
    for (const pal of store.getAllPalettes()) {
      const btn = el('button', { className: 'void-action-line py-2' }, [
        el('div', { className: 'flex flex-col items-start text-start' }, [
          el('span', { className: 'text-[9px] tracking-[0.12em]', style: 'color: var(--void-muted);' }, [
            dict.color.groups[pal.group],
          ]),
          el('span', { className: 'text-[11px]', style: 'color: var(--void-text);' }, [
            store.lang === 'fa' ? pal.nameFa : pal.nameEn,
          ]),
        ]),
        el(
          'div',
          { className: 'flex gap-1' },
          pal.colors.map((c) =>
            el('span', {
              style: `width:12px;height:12px;background:${c};border:1px solid var(--void-line-strong);display:inline-block;`,
            })
          )
        ),
      ]);
      btn.addEventListener('click', () => {
        store.applyPalette(pal);
        renderInspector();
      });
      palList.appendChild(btn);
    }

    inspector.appendChild(
      el('section', { className: 'flex flex-col gap-2' }, [
        sectionHeading(dict.color.palettes),
        palNameInput,
        savePalBtn,
        palList,
      ])
    );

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
