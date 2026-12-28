// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import Image from './Image.svelte';

// jsdom картинки не грузит: `complete` и `naturalWidth` подменяются на прототипе. У каждого
// теста свой `src` — успешно загруженные адреса компонент помнит до конца сессии.

let comp: any = null;
let target: HTMLElement;

function setup(src: string, state: { complete: boolean; naturalWidth: number }) {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(state.complete);
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(state.naturalWidth);
  const onStatusChange = vi.fn();
  target = document.createElement('div');
  document.body.appendChild(target);
  comp = mount(Image, { target, props: { src, onStatusChange } });
  flushSync();
  return { onStatusChange };
}

const img = () => target.querySelector('img') as HTMLImageElement;
const skeleton = () => target.querySelector('.animate-pulse');
const retry = () => target.querySelector('button');

function fire(type: 'load' | 'error') {
  img().dispatchEvent(new Event(type));
  flushSync();
}

afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  target?.remove();
  vi.restoreAllMocks();
});

describe('Image status after mount', () => {
  it('already loaded → visible at once, no skeleton', () => {
    const { onStatusChange } = setup('https://x/ready.jpg', { complete: true, naturalWidth: 100 });
    expect(img().classList.contains('opacity-100')).toBe(true);
    expect(skeleton()).toBeNull();
    expect(onStatusChange.mock.calls).toEqual([['loaded']]);
  });

  it('still loading → skeleton until the load event', () => {
    const { onStatusChange } = setup('https://x/slow.jpg', { complete: false, naturalWidth: 0 });
    expect(img().classList.contains('opacity-0')).toBe(true);
    expect(skeleton()).not.toBeNull();
    expect(onStatusChange).not.toHaveBeenCalled();
    fire('load');
    expect(img().classList.contains('opacity-100')).toBe(true);
    expect(skeleton()).toBeNull();
    expect(onStatusChange.mock.calls).toEqual([['loaded']]);
  });

  it('already broken → error state with retry', () => {
    const { onStatusChange } = setup('https://x/broken.jpg', { complete: true, naturalWidth: 0 });
    expect(retry()).not.toBeNull();
    expect(skeleton()).toBeNull();
    expect(onStatusChange.mock.calls).toEqual([['error']]);
  });

  it('error event, then retry → skeleton again on a fresh <img>', () => {
    setup('https://x/flaky.jpg', { complete: false, naturalWidth: 0 });
    const first = img();
    fire('error');
    expect(retry()).not.toBeNull();
    retry()!.click();
    flushSync();
    expect(retry()).toBeNull();
    expect(skeleton()).not.toBeNull();
    expect(img()).not.toBe(first);
  });
});
