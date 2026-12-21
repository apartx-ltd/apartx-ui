// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import Message from './Message.svelte';
import Probe from './message-layout.harness.svelte';
import { setMessageRendererRegistry } from './registry.svelte';
import type { Message as Msg } from './types';

let app: any;
let host: HTMLElement;

const msg = (over: Partial<Msg> = {}): Msg =>
  ({ _id: 'm1', chatId: 'c', userId: 'u1', type: 'probe_center', createdAt: new Date('2026-12-07T10:00:00Z'), ...over }) as Msg;

function render(props: { message: Msg } & Record<string, any>) {
  host = document.createElement('div');
  document.body.appendChild(host);
  app = mount(Message, { target: host, props });
  flushSync();
  return host;
}
const row = () => host.querySelector('[data-testid="chat-message"]') as HTMLElement;

beforeEach(() => {
  setMessageRendererRegistry({
    probe_center: { body: Probe, layout: 'center' },
    probe_bubble: { body: Probe },
  });
});
afterEach(() => {
  if (app) unmount(app);
  app = null;
  host?.remove();
  document.body.innerHTML = '';
  setMessageRendererRegistry({});
});

describe('Message layout', () => {
  it('center: no bubble, body inside, data-layout set', () => {
    render({ message: msg(), meUserId: 'u2' });
    expect(row().getAttribute('data-layout')).toBe('center');
    expect(row().className).toContain('justify-center');
    expect(row().querySelector('[data-testid="probe-body"]')).toBeTruthy();
    expect(row().querySelector('.bg-surface-container')).toBeNull();
    expect(row().querySelector('.bg-primary-container')).toBeNull();
  });

  it('center: no bubble even for my own message', () => {
    render({ message: msg(), meUserId: 'u1' });
    expect(row().querySelector('.bg-surface-container')).toBeNull();
    expect(row().querySelector('.bg-primary-container')).toBeNull();
    expect(row().querySelector('[data-testid="probe-body"]')).toBeTruthy();
  });

  it('bubble (default): no data-layout, bubble present', () => {
    render({ message: msg({ type: 'probe_bubble' }), meUserId: 'u2' });
    expect(row().hasAttribute('data-layout')).toBe(false);
    expect(row().querySelector('.bg-surface-container')).toBeTruthy();
  });

  it('center: row click does not open the menu, contextmenu does', () => {
    const onContextMenu = vi.fn();
    render({ message: msg(), meUserId: 'u2', menuOnClick: true, onContextMenu });
    row().click();
    flushSync();
    expect(onContextMenu).not.toHaveBeenCalled();
    row().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    flushSync();
    expect(onContextMenu).toHaveBeenCalledTimes(1);
  });

  it('center: incoming unread message calls onRead once', () => {
    const onRead = vi.fn();
    render({ message: msg(), meUserId: 'u2', onRead, readByMe: false });
    expect(onRead).toHaveBeenCalledTimes(1);
  });

  it('center: removed message falls back to the deleted plaque', () => {
    render({ message: msg({ removedAt: new Date() }), meUserId: 'u2', deletedLabel: 'Gone' });
    expect(row().textContent).toContain('Gone');
    expect(row().querySelector('[data-testid="probe-body"]')).toBeNull();
    expect(row().hasAttribute('data-layout')).toBe(false);
  });
});
