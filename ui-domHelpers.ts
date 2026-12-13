import { toLocalDigits } from './i18n';
import type { Language } from './types';

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean | undefined> = {},
  children: (HTMLElement | string | null | undefined)[] = []
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child == null) continue;
    if (typeof child === 'string') node.appendChild(document.createTextNode(child));
    else node.appendChild(child);
  }
  return node;
}

export function sectionHeading(label: string, accentDot = true): HTMLElement {
  return el('div', { className: 'flex items-center gap-2 pb-2 mb-3 void-dashed-b' }, [
    accentDot ? el('span', { className: 'void-point' }) : el('span', { className: 'void-point-muted' }),
    el(
      'span',
      {
        className: 'text-[10px] tracking-[0.16em] uppercase font-medium',
        style: 'color: var(--void-text-secondary);',
      },
      [label]
    ),
  ]);
}

export interface SliderOpts {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  lang: Language;
  decimals?: number;
  onInput: (val: number) => void;
  onChangeEnd?: (val: number) => void;
}

export function createSliderControl(opts: SliderOpts): HTMLElement {
  const decimals = opts.decimals ?? (opts.step < 1 ? 2 : 0);
  const formatVal = (v: number) =>
    `${toLocalDigits(v.toFixed(decimals), opts.lang)}${opts.unit ? ` ${opts.unit}` : ''}`;

  const valSpan = el(
    'span',
    {
      className: 'font-mono-tech text-[11px]',
      style: 'color: var(--void-accent);',
    },
    [formatVal(opts.value)]
  );

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(opts.min);
  input.max = String(opts.max);
  input.step = String(opts.step);
  input.value = String(opts.value);

  input.addEventListener('input', () => {
    const v = parseFloat(input.value);
    valSpan.textContent = formatVal(v);
    opts.onInput(v);
  });

  if (opts.onChangeEnd) {
    input.addEventListener('change', () => {
      opts.onChangeEnd?.(parseFloat(input.value));
    });
  }

  return el('div', { className: 'flex flex-col gap-1 py-1.5' }, [
    el('div', { className: 'flex items-center justify-between gap-2' }, [
      el(
        'span',
        {
          className: 'text-[10px] tracking-[0.1em] uppercase',
          style: 'color: var(--void-muted);',
        },
        [opts.label]
      ),
      valSpan,
    ]),
    input,
  ]);
}
