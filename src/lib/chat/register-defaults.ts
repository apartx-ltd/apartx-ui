import { setDefaultSlots, setBuiltinSlots } from './registry.svelte';
import MessageHeaderDefault from './slots/MessageHeaderDefault.svelte';
import MessageBodyDefault from './slots/MessageBodyDefault.svelte';
import MessageTimeDefault from './slots/MessageTimeDefault.svelte';
import WidgetSlot from './widget/slots/WidgetSlot.svelte';
import { estimateWidgetHeight } from './widget/estimate';
import type { Message } from './types';

/** Install the kit's default slots and built-in types (`widget`). Hosts call this once; the order relative to
 *  `setMessageRendererRegistry` does not matter — built-ins live apart from the host's map. */
export function registerChatDefaults(): void {
  setDefaultSlots({ header: MessageHeaderDefault, body: MessageBodyDefault, time: MessageTimeDefault });
  setBuiltinSlots({
    widget: {
      body: WidgetSlot,
      layout: (message: Message) => (message.meta?.widget?.view?.layout === 'line' ? 'center' : 'bubble'),
      // Called by the list for every row: a malformed view gets no estimate instead of throwing.
      estimateHeight: (message: Message, options?: { charts?: boolean }) => {
        const view = message.meta?.widget?.view;
        if (!view || typeof view !== 'object') return undefined;
        try {
          const h = estimateWidgetHeight(view, options);
          return Number.isFinite(h) ? h : undefined;
        } catch {
          return undefined;
        }
      },
    },
  });
}
