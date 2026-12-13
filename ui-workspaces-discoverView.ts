import { SAMPLE_DESIGNS } from './data-designs';
import { renderSampleThumbnail } from './engine-textureEngine';
import { getDict, toLocalDigits } from './i18n';
import { store } from './state-studioStore';
import { el, sectionHeading } from './ui-domHelpers';

export function renderDiscoverWorkspace(root: HTMLElement): () => void {
  const dict = getDict(store.lang);
  const featured = [SAMPLE_DESIGNS[0], SAMPLE_DESIGNS[6], SAMPLE_DESIGNS[15], SAMPLE_DESIGNS[25]];

  const openStudioBtn = el(
    'button',
    {
      className: 'void-action-line text-[12px] tracking-[0.14em]',
      style: 'color: var(--void-accent); border-bottom-color: var(--void-accent); max-width: 260px;',
    },
    [el('span', {}, [dict.discover.enterStudio]), el('span', {}, ['→'])]
  );
  openStudioBtn.addEventListener('click', () => store.setWorkspace('studio'));

  const browseBtn = el(
    'button',
    {
      className: 'void-action-line text-[12px] tracking-[0.14em]',
      style: 'max-width: 260px;',
    },
    [el('span', {}, [dict.discover.browseCollection]), el('span', {}, ['↗'])]
  );
  browseBtn.addEventListener('click', () => store.setWorkspace('collection'));

  const capList = el('div', { className: 'grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5 mt-4' }, [
    ...[
      [dict.discover.cap1Title, dict.discover.cap1Desc],
      [dict.discover.cap2Title, dict.discover.cap2Desc],
      [dict.discover.cap3Title, dict.discover.cap3Desc],
      [dict.discover.cap4Title, dict.discover.cap4Desc],
    ].map(([t, d]) =>
      el('div', { className: 'pb-4 void-dashed-b flex flex-col gap-1.5' }, [
        el('div', { className: 'flex items-center gap-2' }, [
          el('span', { className: 'void-point' }),
          el('span', { className: 'text-[11px] tracking-[0.12em]', style: 'color: var(--void-text);' }, [t]),
        ]),
        el('p', { className: 'text-[12px] m-0', style: 'color: var(--void-muted);' }, [d]),
      ])
    ),
  ]);

  const featuredStrip = el('div', { className: 'grid grid-cols-2 lg:grid-cols-4 gap-6 mt-4' });
  for (const sample of featured) {
    const thumb = document.createElement('canvas');
    const aspect = sample.canvas.widthCm / sample.canvas.heightCm;
    thumb.width = 240;
    thumb.height = Math.round(240 / aspect);
    thumb.style.width = '100%';
    thumb.style.height = '180px';
    thumb.style.objectFit = 'contain';
    thumb.style.display = 'block';
    thumb.style.borderBottom = '1px solid var(--void-line)';
    renderSampleThumbnail(sample, thumb);

    const item = el(
      'button',
      {
        className: 'flex flex-col items-stretch text-start p-0 pb-3 void-hairline-b hover:opacity-90',
        style: 'white-space: normal;',
      },
      [
        thumb,
        el('div', { className: 'flex items-center justify-between pt-2.5' }, [
          el('span', { className: 'font-mono-tech text-[10px]', style: 'color: var(--void-accent);' }, [
            sample.code,
          ]),
          el('span', { className: 'font-mono-tech text-[10px]', style: 'color: var(--void-muted);' }, [
            `${toLocalDigits(sample.canvas.widthCm, store.lang)}×${toLocalDigits(sample.canvas.heightCm, store.lang)} ${dict.common.cm}`,
          ]),
        ]),
        el('div', { className: 'text-[13px] mt-1', style: 'color: var(--void-text);' }, [
          store.lang === 'fa' ? sample.titleFa : sample.titleEn,
        ]),
      ]
    );
    item.addEventListener('click', () => store.loadSample(sample, 'studio'));
    featuredStrip.appendChild(item);
  }

  const wrapper = el(
    'div',
    {
      className: 'w-full h-full overflow-y-auto px-5 md:px-12 py-8 flex flex-col gap-10',
    },
    [
      // Hero open composition (zero boxes, pure hairlines and spacing)
      el('section', { className: 'flex flex-col gap-5 pb-8 void-hairline-b max-w-5xl' }, [
        el('div', { className: 'flex items-center gap-3' }, [
          el('span', { className: 'void-point' }),
          el(
            'span',
            { className: 'font-mono-tech text-[11px] tracking-[0.2em]', style: 'color: var(--void-accent);' },
            [dict.discover.indexLabel]
          ),
        ]),
        el(
          'h1',
          {
            className: 'm-0 text-[26px] md:text-[40px] font-light leading-tight tracking-tight',
            style: 'color: var(--void-text);',
          },
          [dict.discover.headline]
        ),
        el('p', { className: 'm-0 text-[13px] md:text-[15px] max-w-2xl', style: 'color: var(--void-muted);' }, [
          dict.discover.subhead,
        ]),
        el('div', { className: 'flex flex-wrap items-center gap-8 pt-2' }, [openStudioBtn, browseBtn]),
      ]),

      // Capabilities
      el('section', { className: 'max-w-5xl' }, [
        sectionHeading(dict.discover.capabilitiesTitle),
        capList,
      ]),

      // Featured Specimens
      el('section', { className: 'max-w-5xl pb-8' }, [
        sectionHeading(dict.discover.featuredTitle),
        featuredStrip,
      ]),
    ]
  );

  root.appendChild(wrapper);
  return () => wrapper.remove();
}
