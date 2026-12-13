import { SAMPLE_DESIGNS } from './data-designs';
import { getMaterialPreset } from './data-materials';
import { renderSampleThumbnail } from './engine-textureEngine';
import { getDict, toLocalDigits } from './i18n';
import { store } from './state-studioStore';
import type { SampleCategory } from './types';
import { el } from './ui-domHelpers';

let activeCategory: SampleCategory | 'all' = 'all';

export function renderCollectionWorkspace(root: HTMLElement): () => void {
  const dict = getDict(store.lang);
  const categories: (SampleCategory | 'all')[] = [
    'all',
    'minimal-abstract',
    'geometric',
    'organic',
    'luxury',
    'palette-knife',
    'experimental',
  ];

  const container = el('div', {
    className: 'w-full h-full flex flex-col overflow-hidden',
  });

  const renderInner = () => {
    container.innerHTML = '';

    // Header + category hairline strip
    const catRow = el('div', {
      className: 'flex items-center gap-5 overflow-x-auto px-5 md:px-10 py-3 void-hairline-b shrink-0',
    });

    for (const cat of categories) {
      const btn = el(
        'button',
        {
          className: `void-nav-item ${activeCategory === cat ? 'is-active' : ''}`,
        },
        [dict.categories[cat]]
      );
      btn.addEventListener('click', () => {
        activeCategory = cat;
        renderInner();
      });
      catRow.appendChild(btn);
    }

    const filtered =
      activeCategory === 'all'
        ? SAMPLE_DESIGNS
        : SAMPLE_DESIGNS.filter((s) => s.category === activeCategory);

    const headerBar = el(
      'div',
      {
        className: 'flex flex-wrap items-baseline justify-between gap-2 px-5 md:px-10 pt-5 pb-3 void-dashed-b shrink-0',
      },
      [
        el('div', { className: 'flex items-center gap-2.5' }, [
          el('span', { className: 'void-point' }),
          el('span', { className: 'text-[13px] tracking-[0.15em]', style: 'color: var(--void-text);' }, [
            dict.collection.title,
          ]),
        ]),
        el(
          'span',
          { className: 'font-mono-tech text-[11px]', style: 'color: var(--void-muted);' },
          [`${toLocalDigits(filtered.length, store.lang)} ${dict.collection.countSuffix}`]
        ),
      ]
    );

    const listEl = el('div', {
      className: 'flex-1 overflow-y-auto px-5 md:px-10 py-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-10 gap-y-8',
    });

    for (const sample of filtered) {
      const thumb = document.createElement('canvas');
      const aspect = sample.canvas.widthCm / sample.canvas.heightCm;
      thumb.width = 260;
      thumb.height = Math.max(140, Math.round(260 / aspect));
      thumb.style.width = '100%';
      thumb.style.height = '210px';
      thumb.style.objectFit = 'contain';
      thumb.style.display = 'block';
      renderSampleThumbnail(sample, thumb);

      const mat = getMaterialPreset(sample.materialId);
      const swatches = el(
        'div',
        { className: 'flex items-center gap-1.5' },
        sample.colors.map((c) =>
          el('span', {
            style: `width: 10px; height: 10px; background:${c}; border: 1px solid var(--void-line-strong); display:inline-block;`,
            title: c,
          })
        )
      );

      const openBtn = el(
        'button',
        {
          className: 'void-action-line text-[11px] tracking-[0.12em] flex-1',
          style: 'color: var(--void-accent);',
        },
        [el('span', {}, [dict.collection.openInStudio]), el('span', {}, ['→'])]
      );
      openBtn.addEventListener('click', () => store.loadSample(sample, 'studio'));

      const previewBtn = el(
        'button',
        {
          className: 'void-action-line text-[11px] tracking-[0.12em] flex-1',
        },
        [el('span', {}, [dict.collection.previewPiece]), el('span', {}, ['◎'])]
      );
      previewBtn.addEventListener('click', () => store.loadSample(sample, 'preview'));

      const row = el('article', { className: 'flex flex-col gap-3 pb-5 void-hairline-b' }, [
        el('div', { className: 'flex items-center justify-between' }, [
          el('span', { className: 'font-mono-tech text-[10px]', style: 'color: var(--void-accent);' }, [
            sample.code,
          ]),
          el('span', { className: 'text-[10px] tracking-[0.1em]', style: 'color: var(--void-muted);' }, [
            dict.categories[sample.category],
          ]),
        ]),
        thumb,
        el('div', { className: 'flex items-start justify-between gap-3 pt-1' }, [
          el('div', { className: 'flex flex-col gap-0.5' }, [
            el('h3', { className: 'm-0 text-[14px] font-normal', style: 'color: var(--void-text);' }, [
              store.lang === 'fa' ? sample.titleFa : sample.titleEn,
            ]),
            el('p', { className: 'm-0 text-[11px]', style: 'color: var(--void-muted);' }, [
              store.lang === 'fa' ? sample.descFa : sample.descEn,
            ]),
          ]),
          swatches,
        ]),
        el(
          'div',
          {
            className: 'flex items-center justify-between text-[10px] font-mono-tech py-1 void-dashed-t',
            style: 'color: var(--void-muted);',
          },
          [
            el('span', {}, [store.lang === 'fa' ? mat.nameFa : mat.nameEn]),
            el('span', {}, [
              `${toLocalDigits(sample.canvas.widthCm, store.lang)}×${toLocalDigits(sample.canvas.heightCm, store.lang)} ${dict.common.cm}`,
            ]),
          ]
        ),
        el('div', { className: 'flex items-center gap-4' }, [openBtn, previewBtn]),
      ]);

      listEl.appendChild(row);
    }

    container.appendChild(headerBar);
    container.appendChild(catRow);
    container.appendChild(listEl);
  };

  renderInner();
  root.appendChild(container);
  return () => container.remove();
}
