import { InteractiveCanvasEngine } from './engine-canvasEngine';
import { parseAndValidateProjectJSON } from './engine-exportEngine';
import { projectManager } from './engine-projectManager';
import { getDict, toLocalDigits } from './i18n';
import { store } from './state-studioStore';
import type { ShapeKind, StudioTool } from './types';
import { createSliderControl, el, sectionHeading } from './ui-domHelpers';

export function renderStudioWorkspace(root: HTMLElement): () => void {
  const dict = getDict(store.lang);

  const layout = el('div', { className: 'flex flex-col w-full h-full overflow-hidden' });

  // Top precision command bar (hairline separated)
  const topBar = el('div', {
    className: 'flex items-center justify-between gap-3 px-4 py-1.5 void-hairline-b overflow-x-auto shrink-0',
  });

  const split = el('div', { className: 'void-split-layout flex-1 min-h-0' });
  const inspector = el('aside', { className: 'void-inspector-pane void-hairline-e flex flex-col gap-5' });
  const stage = el('main', { className: 'void-stage-pane' });

  split.appendChild(inspector);
  split.appendChild(stage);
  layout.appendChild(topBar);
  layout.appendChild(split);
  root.appendChild(layout);

  // Mount interactive canvas engine once (preserved across store updates)
  const canvasEngine = new InteractiveCanvasEngine(stage);

  const renderTopBar = () => {
    topBar.innerHTML = '';
    const mkBtn = (label: string, active: boolean, disabled: boolean, onClick: () => void) => {
      const b = el(
        'button',
        {
          className: 'text-[10px] tracking-[0.12em] py-1 px-2',
          disabled,
          style: active ? 'color: var(--void-accent); border-bottom: 1px solid var(--void-accent);' : '',
        },
        [label]
      );
      b.addEventListener('click', onClick);
      return b;
    };

    const leftCmds = el('div', { className: 'flex items-center gap-2' }, [
      mkBtn(dict.studio.undo, false, store.historyIndex <= 0, () => store.undo()),
      mkBtn(
        dict.studio.redo,
        false,
        store.historyIndex >= store.history.length - 1,
        () => store.redo()
      ),
      el('span', { className: 'text-[10px]', style: 'color: var(--void-line-strong);' }, ['|']),
      mkBtn(dict.studio.grid, store.showGrid, false, () => {
        store.showGrid = !store.showGrid;
        store.emit();
      }),
      mkBtn(dict.studio.guides, store.showGuides, false, () => {
        store.showGuides = !store.showGuides;
        store.emit();
      }),
      el('span', { className: 'text-[10px]', style: 'color: var(--void-line-strong);' }, ['|']),
      mkBtn(dict.studio.zoomOut, false, false, () => {
        store.zoom = Math.max(0.4, store.zoom * 0.85);
        store.emit();
      }),
      el(
        'span',
        { className: 'font-mono-tech text-[10px]', style: 'color: var(--void-muted);' },
        [`${toLocalDigits(Math.round(store.zoom * 100), store.lang)}%`]
      ),
      mkBtn(dict.studio.zoomIn, false, false, () => {
        store.zoom = Math.min(3.5, store.zoom * 1.15);
        store.emit();
      }),
      mkBtn(dict.studio.fitView, false, false, () => {
        store.zoom = 1;
        store.panX = 0;
        store.panY = 0;
        store.emit();
      }),
    ]);

    const resetBtn = mkBtn(dict.studio.reset, false, false, () => {
      store.resetCanvasObjects();
    });

    const rightStatus = el('div', { className: 'flex items-center gap-3' }, [
      el(
        'span',
        { className: 'font-mono-tech text-[10px]', style: 'color: var(--void-muted);' },
        [
          `${toLocalDigits(store.doc.canvas.widthCm, store.lang)}×${toLocalDigits(
            store.doc.canvas.heightCm,
            store.lang
          )} ${dict.common.cm}`,
        ]
      ),
      el('span', { className: 'void-point' }),
      el('span', { className: 'text-[10px] tracking-[0.1em]', style: 'color: var(--void-muted);' }, [
        dict.studio.autosaved,
      ]),
      resetBtn,
    ]);

    topBar.appendChild(leftCmds);
    topBar.appendChild(rightStatus);
  };

  const renderInspector = () => {
    const prevScroll = inspector.scrollTop;
    inspector.innerHTML = '';

    // 1. TOOLS
    const tools: { id: StudioTool; label: string }[] = [
      { id: 'select', label: dict.studio.select },
      { id: 'brush', label: dict.studio.brush },
      { id: 'knife', label: dict.studio.knife },
      { id: 'eraser', label: dict.studio.eraser },
      { id: 'shape', label: dict.studio.shape },
    ];

    const toolRow = el('div', { className: 'flex flex-wrap gap-1.5' });
    for (const t of tools) {
      const b = el(
        'button',
        {
          className: `void-action-line text-[10px] tracking-[0.1em] ${store.tool === t.id ? 'is-active' : ''}`,
          style: 'width: auto; padding: 5px 8px;',
        },
        [t.label]
      );
      b.addEventListener('click', () => store.setTool(t.id));
      toolRow.appendChild(b);
    }

    const toolSection = el('section', {}, [sectionHeading(dict.studio.tools), toolRow]);

    // Shape picker if shape tool active
    if (store.tool === 'shape') {
      const shapes: ShapeKind[] = ['arc', 'wave', 'ring', 'circle', 'rect', 'line', 'ridge', 'polygon'];
      const sRow = el('div', { className: 'flex flex-wrap gap-1.5 pt-3' });
      for (const s of shapes) {
        const sb = el(
          'button',
          {
            className: `void-action-line text-[10px] ${store.brush.shapeKind === s ? 'is-active' : ''}`,
            style: 'width: auto; padding: 4px 6px;',
          },
          [dict.studio.shapes[s]]
        );
        sb.addEventListener('click', () => {
          store.brush.shapeKind = s;
          store.emit();
        });
        sRow.appendChild(sb);
      }
      const fillToggle = el(
        'button',
        {
          className: `void-action-line text-[10px] mt-2 ${store.brush.filled ? 'is-active' : ''}`,
        },
        [el('span', {}, [dict.studio.filled]), el('span', {}, [store.brush.filled ? '■' : '□'])]
      );
      fillToggle.addEventListener('click', () => {
        store.brush.filled = !store.brush.filled;
        store.emit();
      });
      toolSection.appendChild(sRow);
      toolSection.appendChild(fillToggle);
    }

    // Brush / Knife / Eraser / Shape settings
    if (store.tool !== 'select') {
      toolSection.appendChild(
        el('div', { className: 'pt-2 flex flex-col gap-0.5' }, [
          createSliderControl({
            label: dict.studio.brushSize,
            value: store.brush.size * 100,
            min: 0.5,
            max: 14,
            step: 0.2,
            lang: store.lang,
            decimals: 1,
            onInput: (v) => {
              store.brush.size = v / 100;
            },
          }),
          createSliderControl({
            label: dict.studio.softness,
            value: store.brush.softness * 100,
            min: 0,
            max: 100,
            step: 1,
            unit: '%',
            lang: store.lang,
            onInput: (v) => {
              store.brush.softness = v / 100;
            },
          }),
          createSliderControl({
            label: dict.studio.opacity,
            value: store.brush.opacity * 100,
            min: 10,
            max: 100,
            step: 1,
            unit: '%',
            lang: store.lang,
            onInput: (v) => {
              store.brush.opacity = v / 100;
            },
          }),
          createSliderControl({
            label: dict.studio.relief,
            value: store.brush.relief,
            min: -1,
            max: 1,
            step: 0.05,
            lang: store.lang,
            decimals: 2,
            onInput: (v) => {
              store.brush.relief = v;
            },
          }),
        ])
      );
    }

    inspector.appendChild(toolSection);

    // 2. SELECTED OBJECT INSPECTOR
    const selected = store.getSelectedObject();
    const selSection = el('section', {}, [sectionHeading(dict.studio.objectInspector)]);
    if (!selected) {
      selSection.appendChild(
        el('p', { className: 'm-0 text-[11px]', style: 'color: var(--void-muted);' }, [
          dict.studio.noSelection,
        ])
      );
    } else {
      const colorInput = document.createElement('input');
      colorInput.type = 'color';
      colorInput.value = selected.color;
      colorInput.addEventListener('input', () => {
        store.mutateDoc((d) => {
          const target = d.objects.find((o) => o.id === selected.id);
          if (target) target.color = colorInput.value;
        }, false);
      });
      colorInput.addEventListener('change', () => store.pushHistorySnapshot(true));

      selSection.appendChild(
        el('div', { className: 'flex items-center justify-between py-1.5 void-dashed-b' }, [
          el('span', { className: 'text-[10px] tracking-[0.1em]', style: 'color: var(--void-muted);' }, [
            dict.studio.color,
          ]),
          el('div', { className: 'flex items-center gap-2' }, [
            el('span', { className: 'font-mono-tech text-[11px]' }, [selected.color.toUpperCase()]),
            colorInput,
          ]),
        ])
      );

      if (!selected.points) {
        selSection.appendChild(
          createSliderControl({
            label: dict.studio.width,
            value: selected.w * 100,
            min: 4,
            max: 100,
            step: 1,
            unit: '%',
            lang: store.lang,
            onInput: (v) => {
              store.mutateDoc((d) => {
                const target = d.objects.find((o) => o.id === selected.id);
                if (target) target.w = v / 100;
              }, false);
            },
            onChangeEnd: () => store.pushHistorySnapshot(true),
          })
        );
        selSection.appendChild(
          createSliderControl({
            label: dict.studio.height,
            value: selected.h * 100,
            min: 2,
            max: 100,
            step: 1,
            unit: '%',
            lang: store.lang,
            onInput: (v) => {
              store.mutateDoc((d) => {
                const target = d.objects.find((o) => o.id === selected.id);
                if (target) target.h = v / 100;
              }, false);
            },
            onChangeEnd: () => store.pushHistorySnapshot(true),
          })
        );
        selSection.appendChild(
          createSliderControl({
            label: dict.studio.rotation,
            value: Math.round((selected.rotation * 180) / Math.PI),
            min: -180,
            max: 180,
            step: 1,
            unit: dict.common.deg,
            lang: store.lang,
            onInput: (v) => {
              store.mutateDoc((d) => {
                const target = d.objects.find((o) => o.id === selected.id);
                if (target) target.rotation = (v * Math.PI) / 180;
              }, false);
            },
            onChangeEnd: () => store.pushHistorySnapshot(true),
          })
        );
      }

      selSection.appendChild(
        createSliderControl({
          label: dict.studio.relief,
          value: selected.relief,
          min: -1,
          max: 1,
          step: 0.05,
          lang: store.lang,
          decimals: 2,
          onInput: (v) => {
            store.mutateDoc((d) => {
              const target = d.objects.find((o) => o.id === selected.id);
              if (target) target.relief = v;
            }, false);
          },
          onChangeEnd: () => store.pushHistorySnapshot(true),
        })
      );

      const dupBtn = el('button', { className: 'void-action-line text-[10px] flex-1' }, [
        dict.studio.duplicate,
      ]);
      dupBtn.addEventListener('click', () => store.duplicateSelected());
      const delBtn = el(
        'button',
        { className: 'void-action-line text-[10px] flex-1', style: 'color: #FF8F9E;' },
        [dict.studio.delete]
      );
      delBtn.addEventListener('click', () => store.deleteSelected());
      selSection.appendChild(el('div', { className: 'flex gap-3 pt-2' }, [dupBtn, delBtn]));
    }
    inspector.appendChild(selSection);

    // 3. LAYER MANAGEMENT
    const layerHeader = el('div', { className: 'flex items-center justify-between pb-2 mb-2 void-dashed-b' }, [
      el('div', { className: 'flex items-center gap-2' }, [
        el('span', { className: 'void-point' }),
        el('span', { className: 'text-[10px] tracking-[0.16em]', style: 'color: var(--void-text-secondary);' }, [
          dict.studio.layers,
        ]),
      ]),
      (() => {
        const addBtn = el(
          'button',
          { className: 'text-[10px] tracking-[0.1em] p-0', style: 'color: var(--void-accent);' },
          [dict.studio.addLayer]
        );
        addBtn.addEventListener('click', () => store.addLayer());
        return addBtn;
      })(),
    ]);

    const layersList = el('div', { className: 'flex flex-col gap-1' });
    for (const layer of [...store.doc.layers].reverse()) {
      const isAct = layer.id === store.activeLayerId;
      const nameBtn = el(
        'button',
        {
          className: 'text-[11px] flex-1 justify-start p-0 text-start truncate',
          style: isAct ? 'color: var(--void-accent);' : 'color: var(--void-text-secondary);',
        },
        [isAct ? '● ' + layer.name : layer.name]
      );
      nameBtn.addEventListener('click', () => {
        store.activeLayerId = layer.id;
        store.emit();
      });

      const visBtn = el(
        'button',
        {
          className: 'font-mono-tech text-[9px] p-1',
          style: layer.visible ? 'color: var(--void-text);' : 'color: var(--void-muted); opacity:0.45;',
        },
        [layer.visible ? '◉' : '○']
      );
      visBtn.addEventListener('click', () => {
        store.mutateDoc((d) => {
          const target = d.layers.find((l) => l.id === layer.id);
          if (target) target.visible = !target.visible;
        });
      });

      const lockBtn = el(
        'button',
        {
          className: 'font-mono-tech text-[9px] p-1',
          style: layer.locked ? 'color: var(--void-accent);' : 'color: var(--void-muted);',
        },
        [layer.locked ? 'L' : 'U']
      );
      lockBtn.addEventListener('click', () => {
        store.mutateDoc((d) => {
          const target = d.layers.find((l) => l.id === layer.id);
          if (target) target.locked = !target.locked;
        });
      });

      const delLayerBtn = el(
        'button',
        {
          className: 'font-mono-tech text-[10px] p-1',
          disabled: store.doc.layers.length <= 1,
        },
        ['×']
      );
      delLayerBtn.addEventListener('click', () => store.deleteLayer(layer.id));

      layersList.appendChild(
        el('div', { className: 'flex items-center gap-2 py-1 void-dashed-b' }, [
          nameBtn,
          visBtn,
          lockBtn,
          delLayerBtn,
        ])
      );
    }
    inspector.appendChild(el('section', {}, [layerHeader, layersList]));

    // 4. INDEXEDDB PROJECTS
    const projNameInput = document.createElement('input');
    projNameInput.type = 'text';
    projNameInput.value = store.doc.name;
    projNameInput.placeholder = dict.studio.projectNamePlaceholder;
    projNameInput.className = 'text-[12px]';
    projNameInput.addEventListener('change', () => {
      void projectManager.renameActiveProject(projNameInput.value);
    });

    const saveBtn = el('button', { className: 'void-action-line text-[10px] flex-1', style: 'color:var(--void-accent);' }, [
      dict.studio.saveProject,
    ]);
    saveBtn.addEventListener('click', () => void projectManager.saveActiveProject());

    const newBtn = el('button', { className: 'void-action-line text-[10px] flex-1' }, [
      dict.studio.newProject,
    ]);
    newBtn.addEventListener('click', () => void projectManager.createNewProject(dict.common.untitled));

    const dupProjBtn = el('button', { className: 'void-action-line text-[10px] flex-1' }, [
      dict.studio.duplicateProject,
    ]);
    dupProjBtn.addEventListener('click', () => void projectManager.duplicateProject(store.doc.id));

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
        store.statusMessage = dict.export.importSuccess;
      } catch {
        store.statusMessage = dict.export.importError;
      }
      store.emit();
    });

    const importBtn = el('button', { className: 'void-action-line text-[10px]' }, [
      dict.studio.importJson,
    ]);
    importBtn.addEventListener('click', () => fileInput.click());

    const savedList = el('div', { className: 'flex flex-col gap-1 pt-2' });
    for (const p of store.savedProjects.slice(0, 8)) {
      const openBtn = el(
        'button',
        {
          className: 'text-[11px] flex-1 justify-start p-0 truncate',
          style: p.id === store.doc.id ? 'color: var(--void-accent);' : 'color: var(--void-text-secondary);',
        },
        [p.name]
      );
      openBtn.addEventListener('click', () => void projectManager.openProject(p.id));

      const rmBtn = el('button', { className: 'font-mono-tech text-[10px] p-1' }, ['×']);
      rmBtn.addEventListener('click', () => void projectManager.deleteProject(p.id));

      savedList.appendChild(
        el('div', { className: 'flex items-center justify-between py-1 void-dashed-b' }, [openBtn, rmBtn])
      );
    }

    inspector.appendChild(
      el('section', { className: 'pb-6' }, [
        sectionHeading(dict.studio.projects),
        projNameInput,
        el('div', { className: 'flex gap-2 pt-2' }, [saveBtn, newBtn, dupProjBtn]),
        importBtn,
        fileInput,
        store.statusMessage
          ? el('div', { className: 'text-[10px] pt-1', style: 'color: var(--void-accent);' }, [
              store.statusMessage,
            ])
          : null,
        savedList,
      ])
    );

    inspector.scrollTop = prevScroll;
  };

  renderTopBar();
  renderInspector();

  const onKeyDown = (e: KeyboardEvent) => {
    if (document.activeElement?.tagName === 'INPUT') return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (store.selectedObjectId) {
        e.preventDefault();
        store.deleteSelected();
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const unsub = store.subscribe(() => {
    renderTopBar();
    renderInspector();
  });

  return () => {
    unsub();
    window.removeEventListener('keydown', onKeyDown);
    canvasEngine.dispose();
    layout.remove();
  };
}
