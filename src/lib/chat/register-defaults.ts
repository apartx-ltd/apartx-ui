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
      estimateHeight: (message: Message) => {
        const view = message.meta?.widget?.view;
        return view ? estimateWidgetHeight(view) : undefined;
      },
    },
  });
}
