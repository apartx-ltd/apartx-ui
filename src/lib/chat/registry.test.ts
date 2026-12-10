import { describe, it, expect, beforeEach } from 'vitest';
import { setMessageRendererRegistry, setDefaultSlots, resolveComponents } from './registry.svelte';
import { setSlotContext, getSlotContext, setBuiltinSlots } from './registry.svelte';
import { registerChatDefaults } from './register-defaults';
import WidgetSlot from './widget/slots/WidgetSlot.svelte';
import MessageHeaderDefault from './slots/MessageHeaderDefault.svelte';

const A = { name: 'A' } as any, B = { name: 'B' } as any, DEF = { name: 'DEF' } as any;

beforeEach(() => {
  setDefaultSlots({ body: DEF });
  setMessageRendererRegistry({});
  setBuiltinSlots({});
});

describe('renderer registry', () => {
  it('returns default slots for an unregistered type', () => {
    expect(resolveComponents('nope').body).to.equal(DEF);
  });
  it('merges a registered slot set over defaults', () => {
    setMessageRendererRegistry({ booking: { body: A, footer: B } });
    const r = resolveComponents('booking');
    expect(r.body).to.equal(A);    // override
    expect(r.footer).to.equal(B);  // added
  });
  it('undefined type falls back to defaults', () => {
    expect(resolveComponents(undefined).body).to.equal(DEF);
  });
});

describe('slot context seam', () => {
  it('defaults to an empty object', () => {
    setSlotContext(() => ({}));
    expect(getSlotContext()).toEqual({});
  });
  it('returns the host-injected object', () => {
    const ctx = { t: (k: string) => k, peer: { _id: 'p' } };
    setSlotContext(() => ctx);
    expect(getSlotContext()).toBe(ctx);
  });
});

describe('built-in types', () => {
  const widgetMsg = (layout: 'card' | 'line') => ({ _id: 'w', type: 'widget', meta: { widget: { view: { layout } } } }) as any;

  it('resolveComponents("widget") after registerChatDefaults gives WidgetSlot without host registration', () => {
    registerChatDefaults();
    setMessageRendererRegistry({});
    expect(resolveComponents('widget').body).to.equal(WidgetSlot);
    expect(resolveComponents('widget').header).to.equal(MessageHeaderDefault); // defaults still merged under
  });

  it('setMessageRendererRegistry with other types keeps widget; a host entry for widget wins', () => {
    registerChatDefaults();
    setMessageRendererRegistry({ booking: { body: A } });
    expect(resolveComponents('widget').body).to.equal(WidgetSlot);
    setMessageRendererRegistry({ widget: { body: B } });
    expect(resolveComponents('widget').body).to.equal(B);
    expect(resolveComponents('widget').layout).toBeUndefined(); // the host entry replaces the builtin, not merged
  });

  it('the widget builtin survives the reverse order (registry first, defaults after)', () => {
    setMessageRendererRegistry({ booking: { body: A } });
    registerChatDefaults();
    expect(resolveComponents('widget').body).to.equal(WidgetSlot);
    expect(resolveComponents('booking').body).to.equal(A);
  });

  it('setBuiltinSlots: a builtin merges over defaults, an unknown type still gets defaults', () => {
    setBuiltinSlots({ probe: { body: A } });
    expect(resolveComponents('probe').body).to.equal(A);
    expect(resolveComponents('nope').body).to.equal(DEF);
  });

  it('layout function: line view → center; card → bubble', () => {
    registerChatDefaults();
    const layout = resolveComponents('widget').layout as (m: any) => string;
    expect(typeof layout).toBe('function');
    expect(layout(widgetMsg('line'))).toBe('center');
    expect(layout(widgetMsg('card'))).toBe('bubble');
    expect(layout({ _id: 'w', type: 'widget', meta: {} })).toBe('bubble');
  });
});
