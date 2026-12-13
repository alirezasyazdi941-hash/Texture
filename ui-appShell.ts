import { projectManager } from './engine-projectManager';
import { getDict, toLocalDigits } from './i18n';
import { store } from './state-studioStore';
import type { Language, WorkspaceId } from './types';
import { el } from './ui-domHelpers';
import { renderCanvasWorkspace } from './ui-workspaces-canvasView';
import { renderCollectionWorkspace } from './ui-workspaces-collectionView';
import { renderColorWorkspace } from './ui-workspaces-colorView';
import { renderDiscoverWorkspace } from './ui-workspaces-discoverView';
import { renderExportWorkspace } from './ui-workspaces-exportView';
import { renderMaterialWorkspace } from './ui-workspaces-materialView';
import { renderPreviewWorkspace } from './ui-workspaces-previewView';
import { renderStudioWorkspace } from './ui-workspaces-studioView';

const WORKSPACE_ORDER: WorkspaceId[] = [
  'discover',
  'collection',
  'studio',
  'material',
  'color',
  'canvas',
  'preview',
  'export',
];

export class VoidAppShell {
  private root: HTMLElement;
  private headerEl: HTMLElement;
  private navEl: HTMLElement;
  private stageEl: HTMLElement;
  private cleanupWorkspace: (() => void) | null = null;
  private currentWorkspace: WorkspaceId | null = null;
  private currentLang: Language | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.headerEl = el('header', {
      className: 'w-full flex flex-col shrink-0 void-hairline-b',
      style: 'background-color: var(--void-bg);',
    });
    this.navEl = el('nav', {
      className: 'w-full flex items-center gap-6 px-4 md:px-8 overflow-x-auto void-dashed-t',
    });
    this.stageEl = el('div', { className: 'workspace-stage' });

    this.root.appendChild(this.headerEl);
    this.headerEl.appendChild(this.navEl);
    this.root.appendChild(this.stageEl);

    store.subscribe(() => this.syncUI());
    this.syncUI();
    void projectManager.init();
  }

  private renderHeaderTop() {
    const dict = getDict(store.lang);
    // Remove previous top row if present (keep navEl)
    const existingTop = this.headerEl.querySelector('[data-void-top]');
    if (existingTop) existingTop.remove();

    const langBtn = el(
      'button',
      {
        className: 'font-mono-tech text-[11px] tracking-[0.14em] py-1 px-2',
        style: 'color: var(--void-accent); border-bottom: 1px solid var(--void-line-strong);',
        'aria-label': 'Switch language FA / EN',
      },
      [
        el('span', { style: store.lang === 'fa' ? 'color: var(--void-accent);' : 'color: var(--void-muted);' }, ['FA']),
        el('span', { style: 'color: var(--void-muted);' }, ['/']),
        el('span', { style: store.lang === 'en' ? 'color: var(--void-accent);' : 'color: var(--void-muted);' }, ['EN']),
      ]
    );
    langBtn.addEventListener('click', () => store.toggleLanguage());

    const topRow = el(
      'div',
      {
        'data-void-top': 'true',
        className: 'flex items-center justify-between gap-4 px-4 md:px-8 py-2.5 min-w-0',
      },
      [
        el('div', { className: 'flex items-center gap-3 min-w-0' }, [
          el('span', { className: 'void-point' }),
          el(
            'button',
            {
              className: 'p-0 text-[12px] md:text-[13px] tracking-[0.18em] font-medium truncate',
              style: 'color: var(--void-text);',
            },
            [dict.appTitle]
          ),
          el(
            'span',
            {
              className: 'hidden sm:inline text-[10px] tracking-[0.1em] truncate',
              style: 'color: var(--void-muted);',
            },
            [`— ${store.doc.name} (${toLocalDigits(store.doc.canvas.widthCm, store.lang)}×${toLocalDigits(
              store.doc.canvas.heightCm,
              store.lang
            )} ${dict.common.cm})`]
          ),
        ]),
        el('div', { className: 'flex items-center gap-4 shrink-0' }, [langBtn]),
      ]
    );

    const titleBtn = topRow.querySelector('button');
    titleBtn?.addEventListener('click', () => store.setWorkspace('discover'));

    this.headerEl.insertBefore(topRow, this.navEl);
  }

  private renderNav() {
    const dict = getDict(store.lang);
    this.navEl.innerHTML = '';
    for (let i = 0; i < WORKSPACE_ORDER.length; i++) {
      const ws = WORKSPACE_ORDER[i];
      const active = store.workspace === ws;
      const btn = el(
        'button',
        {
          className: `void-nav-item shrink-0 flex items-center gap-2 ${active ? 'is-active' : ''}`,
        },
        [
          el(
            'span',
            {
              className: 'font-mono-tech text-[9px]',
              style: active ? 'color: var(--void-accent);' : 'color: var(--void-muted);',
            },
            [toLocalDigits(String(i + 1).padStart(2, '0'), store.lang)]
          ),
          el('span', {}, [dict.workspaces[ws]]),
        ]
      );
      btn.addEventListener('click', () => store.setWorkspace(ws));
      this.navEl.appendChild(btn);
    }
  }

  private mountWorkspace(ws: WorkspaceId) {
    this.cleanupWorkspace?.();
    this.cleanupWorkspace = null;
    this.stageEl.innerHTML = '';

    switch (ws) {
      case 'discover':
        this.cleanupWorkspace = renderDiscoverWorkspace(this.stageEl);
        break;
      case 'collection':
        this.cleanupWorkspace = renderCollectionWorkspace(this.stageEl);
        break;
      case 'studio':
        this.cleanupWorkspace = renderStudioWorkspace(this.stageEl);
        break;
      case 'material':
        this.cleanupWorkspace = renderMaterialWorkspace(this.stageEl);
        break;
      case 'color':
        this.cleanupWorkspace = renderColorWorkspace(this.stageEl);
        break;
      case 'canvas':
        this.cleanupWorkspace = renderCanvasWorkspace(this.stageEl);
        break;
      case 'preview':
        this.cleanupWorkspace = renderPreviewWorkspace(this.stageEl);
        break;
      case 'export':
        this.cleanupWorkspace = renderExportWorkspace(this.stageEl);
        break;
    }
  }

  private syncUI() {
    this.renderHeaderTop();
    this.renderNav();
    if (this.currentWorkspace !== store.workspace || this.currentLang !== store.lang) {
      this.currentWorkspace = store.workspace;
      this.currentLang = store.lang;
      this.mountWorkspace(store.workspace);
    }
  }
}
