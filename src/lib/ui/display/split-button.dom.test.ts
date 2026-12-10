// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import Harness from './split-button.harness.svelte';

const byTestId = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const settle = async () => {
  flushSync();
  await new Promise((r) => setTimeout(r, 0));
  flushSync();
};

let comp: any = null;
function setup(props: Record<string, unknown> = {}) {
  const target = document.createElement('div');
  document.body.appendChild(target);
  comp = mount(Harness as any, { target, props });
  flushSync();
}

beforeEach(() => {
  document.body.innerHTML = '';
});
afterEach(() => {
  try { if (comp) unmount(comp); } catch { /* уже размонтирован */ }
  comp = null;
  document.body.innerHTML = '';
});

describe('SplitButton', () => {
  it('основная часть — подпись первого значения, data-value', () => {
    setup();
    expect(byTestId('sb')!.textContent).toContain('Save');
    expect(byTestId('sb')!.textContent).not.toContain('close');
    expect(byTestId('sb')!.dataset.value).toBe('save');
  });

  it('основная часть растёт на ширину корня (корень с w-full — кнопка во всю ширину)', () => {
    setup();
    expect(byTestId('sb')!.classList).toContain('grow');
    expect(byTestId('sb-toggle')!.classList).toContain('shrink-0');
  });

  it('клик по основной части зовёт onclick со значением', () => {
    const onclick = vi.fn();
    setup({ onclick });
    byTestId('sb')!.click();
    expect(onclick).toHaveBeenCalledTimes(1);
    expect(onclick.mock.calls[0][1]).toBe('save');
  });

  it('стрелка открывает меню, выбор меняет значение и подпись без onclick', async () => {
    const onclick = vi.fn();
    setup({ onclick });
    const toggle = byTestId('sb-toggle')!;
    expect(toggle.getAttribute('aria-haspopup')).toBe('menu');
    expect(toggle.getAttribute('aria-label')).toBe('More');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    await settle();
    expect(byTestId('sb-toggle')!.getAttribute('aria-expanded')).toBe('true');
    expect(onclick).not.toHaveBeenCalled();

    byTestId('sb-option-save_and_close')!.click();
    await settle();
    expect(byTestId('sb-toggle')!.getAttribute('aria-expanded')).toBe('false');
    expect(byTestId('sb')!.textContent).toContain('Save and close');
    expect(byTestId('sb')!.dataset.value).toBe('save_and_close');
    expect(onclick).not.toHaveBeenCalled();

    byTestId('sb')!.click();
    expect(onclick).toHaveBeenCalledTimes(1);
    expect(onclick.mock.calls[0][1]).toBe('save_and_close');
  });

  it('текущее значение в меню отмечено галочкой', async () => {
    setup();
    byTestId('sb-toggle')!.click();
    await settle();
    expect(byTestId('sb-option-save')!.querySelector('svg')).not.toBeNull();
    expect(byTestId('sb-option-save_and_close')!.querySelector('svg')).toBeNull();
  });

  for (const flag of ['disabled', 'loading'] as const) {
    it(`${flag}: обе части заблокированы`, () => {
      const onclick = vi.fn();
      setup({ onclick, [flag]: true });
      expect((byTestId('sb') as HTMLButtonElement).disabled).toBe(true);
      expect((byTestId('sb-toggle') as HTMLButtonElement).disabled).toBe(true);
      byTestId('sb')!.click();
      byTestId('sb-toggle')!.click();
      flushSync();
      expect(onclick).not.toHaveBeenCalled();
      expect(byTestId('sb-toggle')!.getAttribute('aria-expanded')).toBe('false');
    });
  }

  it('клики частей и пунктов не всплывают к родителю', async () => {
    const onparentclick = vi.fn();
    setup({ onparentclick });
    byTestId('sb')!.click();
    byTestId('sb-toggle')!.click();
    await settle();
    byTestId('sb-option-save_and_close')!.click();
    await settle();
    expect(onparentclick).not.toHaveBeenCalled();
  });

  it('bind:value в обе стороны: родитель меняет подпись, выбор меняет значение родителя', async () => {
    setup({ value: 'save' });
    expect(byTestId('outer-value')!.textContent).toBe('save');

    byTestId('set-outer')!.click();
    await settle();
    expect(byTestId('sb')!.textContent).toContain('Save and close');
    expect(byTestId('sb')!.dataset.value).toBe('save_and_close');

    byTestId('sb-toggle')!.click();
    await settle();
    byTestId('sb-option-save')!.click();
    await settle();
    expect(byTestId('outer-value')!.textContent).toBe('save');
    expect(byTestId('sb')!.dataset.value).toBe('save');
  });
});
