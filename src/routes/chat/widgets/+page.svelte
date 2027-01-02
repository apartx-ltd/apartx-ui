<script lang="ts">
  import { onMount } from 'svelte';
  import {
    createChatSession, registerChatDefaults, setMessageRendererRegistry, setChatI18n, setSlotContext,
    ChatMessageList, WidgetView, WidgetPinned, setWidgetChart, widgetFixtures, type ChartBlock, type WidgetViewData,
  } from '$lib/chat';
  import { ChartBlock as ChartRenderer } from '$lib/chat/widget/chart';
  // The chat barrel also exports the Message component under the same name: the type comes from its module.
  import type { Message } from '$lib/chat/types';
  import { ConfirmDialog } from '$lib/ui/overlays';
  import { Button } from '$lib/ui/display';
  import { toggleDarkMode } from '$lib/theme/apply-theme';
  import { createMockTransport } from '../mock-transport';
  import { createMockWidgetBackend } from './mock-handlers.svelte';

  setChatI18n((key, opts) => (opts?.defaultValue as string) ?? key);
  registerChatDefaults();
  setWidgetChart(ChartRenderer);
  // The `widget` type is built in: a host's own registry does not have to mention it.
  setMessageRendererRegistry({});

  // ── Gallery ────────────────────────────────────────────────────────────────
  // A card whose first press answers `stale`: someone else changed it in the meantime.
  const stale: WidgetViewData = {
    ...structuredClone(widgetFixtures.state_active),
    name: 'stale',
    header: { title: 'Stale card', subtitle: 'The first press answers stale' },
    blocks: [
      { type: 'text', alt: 'Text', text: 'Press Confirm: the reply brings a newer view.' },
      ...structuredClone(widgetFixtures.state_active.blocks.slice(1)),
    ],
  };
  // The chart kinds and flags the kit fixtures do not show.
  const chartCard = (name: string, block: Omit<ChartBlock, 'type' | 'alt'>): [string, WidgetViewData] =>
    [name, { ...structuredClone(widgetFixtures.chart_bar), name, blocks: [{ type: 'chart', alt: `Chart ${name}`, ...block }] }];
  const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
  const charts = [
    chartCard('chart_horizontal', {
      kind: 'bar', horizontal: true, unit: 'KZT', labels: ['A label of 20 chars.', 'Item B', 'Item C', 'Item D'],
      series: [{ label: 'Revenue', values: [1905000, 1420000, 1240000, 310000] }],
    }),
    chartCard('chart_mixed', {
      kind: 'bar', area: true, unit: 'KZT', labels: quarters,
      series: [{ label: 'Revenue', values: [120000, 90000, 160000, 210000] }, { label: 'Average', kind: 'line', values: [100000, 110000, 125000, 145000] }],
    }),
    chartCard('chart_month', {
      kind: 'bar', unit: 'KZT', labels: Array.from({ length: 31 }, (_, i) => `${i + 1} September 2026`),
      series: ['A series name of forty characters, full.', 'Second series of the month', 'Third'].map((label, s) => (
        { label, values: Array.from({ length: 31 }, (_, i) => 20000 + ((i * 7919 + s * 31337) % 90000)) })),
    }),
    // Names that differ only at the end.
    ...(['bar', 'pie'] as const).map((kind) => chartCard(kind === 'bar' ? 'chart_names' : 'chart_names_pie', {
      kind, unit: 'KZT', labels: Array.from({ length: 10 }, (_, i) => `Абая 12, кв. ${i + 41}`),
      series: [{ label: 'Revenue', values: [310000, 280000, 265000, 240000, 225000, 190000, 170000, 165000, 120000, 95000] }],
    })),
    chartCard('chart_doughnut', { kind: 'doughnut', unit: '%', labels: ['Direct', 'Channels', 'Other'], series: [{ label: 'Share', values: [52, 33, 15] }] }),
    chartCard('chart_polar', { kind: 'polarArea', labels: quarters, series: [{ label: 'Nights', values: [120, 180, 240, 150] }] }),
    chartCard('chart_bubble', {
      kind: 'bubble', unit: 'KZT',
      series: [
        { label: 'Item A', points: [{ x: 1, y: 42000, r: 6 }, { x: 4, y: 30000, r: 14 }] },
        { label: 'Item B', points: [{ x: 2, y: 25000, r: 10 }, { x: 5, y: 38000, r: 8 }] },
      ],
    }),
  ];
  const items: [string, WidgetViewData][] = [...Object.entries(widgetFixtures), ['stale', stale], ...charts];

  const backend = createMockWidgetBackend((messageId) => {
    if (messageId === 'gallery:field_errors') return 'invalid';
    if (messageId === 'gallery:stale') return 'stale';
    return 'ok';
  });
  for (const [key, view] of items) backend.current(`gallery:${key}`, view);

  let ready = $state(false);
  let dark = $state(false);
  let locale = $state<'en' | 'ru'>('en');
  let width = $state<375 | 720>(720);

  function setTheme(next: boolean) {
    dark = next;
    toggleDarkMode(next);
  }
  // The flag clears itself on the next press.
  const failNext = $derived(backend.failNext);

  // ── Feed ───────────────────────────────────────────────────────────────────
  const CHAT_ID = 'widgets-chat';
  const LINES = ['Hello!', 'Here is the summary.', 'Please take a look below.', 'Thanks.'];

  function feedHistory(): Message[] {
    const now = Date.now();
    const out: Message[] = [];
    const widgets: Record<number, [string, WidgetViewData]> = {
      28: ['wf-chart', structuredClone(widgetFixtures.chart_pie)],
      30: ['wf-long', structuredClone(widgetFixtures.long_content)],
      31: ['wf-carousel-done', structuredClone(widgetFixtures.choice_carousel_done)],
      32: ['wf-table', structuredClone(widgetFixtures.table_more)],
      33: ['wf-line', structuredClone(widgetFixtures.line)],
      34: ['wf-carousel', structuredClone(widgetFixtures.choice_carousel_many)],
      35: ['wf-danger', { ...structuredClone(widgetFixtures.danger_confirm), pin: true }],
      36: ['wf-fields', structuredClone(widgetFixtures.fields_more)],
      38: ['wf-form', { ...structuredClone(widgetFixtures.state_active), name: 'feed_form', pin: true, header: { title: 'Form card', subtitle: 'Type, scroll away and back' } }],
    };
    const total = 40;
    for (let seq = 1; seq <= total; seq++) {
      const createdAt = new Date(now - (total - seq) * 60_000);
      const widget = widgets[seq];
      if (widget) {
        const [id, view] = widget;
        backend.current(id, view);
        out.push({ _id: id, chatId: CHAT_ID, seq, userId: 'service', type: 'widget', text: view.header?.title ?? '', createdAt, meta: { widget: { view } } });
        continue;
      }
      const mine = seq % 2 === 0;
      out.push({
        _id: `wt${seq}`, chatId: CHAT_ID, seq, userId: mine ? 'me' : 'them', type: 'text',
        text: mine ? `Message ${seq}.` : LINES[seq % LINES.length], createdAt, delivery: mine ? 'read' : undefined,
      });
    }
    return out;
  }

  const mock = createMockTransport({ history: feedHistory(), autoInbound: false });
  const session = createChatSession(mock.transport, { chatId: CHAT_ID, meUserId: 'me', pageSize: 20 });

  // Handlers and the viewer's language reach the built-in widget slot through the slot context.
  setSlotContext(() => ({ widget: backend.handlers, language: locale }));

  // Newest first: the card waiting longest sits behind "+N".
  const pinned = $derived(
    (session.messages as Message[])
      .filter((m) => m.type === 'widget' && (m.meta?.widget?.view as WidgetViewData | undefined)?.pin)
      .map((m) => ({ messageId: m._id, view: m.meta!.widget.view as WidgetViewData }))
      .reverse()
  );

  let listCmp = $state<ChatMessageList>();
  let scrollResult = $state<string>();

  /** Brings a feed row into view; the strip's popover closes first (its focus return must not undo the scroll). */
  async function scrollToMessage(messageId: string) {
    await new Promise((r) => requestAnimationFrame(r));
    scrollResult = String(listCmp?.scrollToMessage(messageId));
  }

  function labelFor(m: Message) {
    return {
      timeLabel: m.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      authorName: m.userId === 'me' ? 'You' : 'Peer',
    };
  }

  onMount(() => {
    session.open();
    ready = true;
    return () => {
      session.dispose();
      mock.dispose();
      setSlotContext(() => ({}));
      toggleDarkMode(false);
    };
  });
</script>

<ConfirmDialog />

<div data-testid="gallery" data-ready={ready ? 'true' : undefined} class="mx-auto flex max-w-5xl flex-col gap-6">
  <header class="flex flex-col gap-3">
    <h1 class="text-headline-sm">Chat widgets</h1>
    <p class="text-body-md text-on-surface-variant">
      Every kit fixture, rendered by <code>WidgetView</code> with local mock handlers: a press answers after 600 ms;
      “Form with errors” answers <code>invalid</code>, “Stale card” answers <code>stale</code> once.
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <Button variant="outlined" size="sm" data-testid="gallery-theme" data-value={dark ? 'dark' : 'light'} onclick={() => setTheme(!dark)}>
        Theme: {dark ? 'dark' : 'light'}
      </Button>
      <Button variant="outlined" size="sm" data-testid="gallery-locale" data-value={locale} onclick={() => (locale = locale === 'en' ? 'ru' : 'en')}>
        Locale: {locale}
      </Button>
      <Button variant="outlined" size="sm" data-testid="gallery-width" data-value={String(width)} onclick={() => (width = width === 720 ? 375 : 720)}>
        Width: {width}
      </Button>
      <Button variant={failNext ? 'filled' : 'outlined'} color="error" size="sm" data-testid="gallery-fail-next" data-value={failNext ? 'armed' : 'off'} onclick={() => (backend.failNext = true)}>
        {failNext ? 'Next press fails' : 'Network down for the next press'}
      </Button>
      <Button variant="outlined" size="sm" data-testid="gallery-scroll-missing" onclick={() => scrollToMessage('no-such-message')}>
        Scroll to a missing message
      </Button>
      <span class="text-label-md text-on-surface-variant">act calls: <span data-testid="gallery-act-count">{backend.actCount}</span></span>
    </div>
    <div class="text-label-md text-on-surface-variant">
      Routes opened:
      <ul data-testid="gallery-route-log" class="inline">
        {#each backend.routes as route, i (i)}<li class="inline after:content-[',_'] last:after:content-none"><code>{route}</code></li>{/each}
      </ul>
      {#if backend.routes.length === 0}<span>none</span>{/if}
    </div>
  </header>

  <section class="flex flex-col gap-3">
    <h2 class="text-title-lg">Feed</h2>
    <div data-testid="gallery-feed" data-scroll-result={scrollResult} class="flex h-[560px] max-w-full flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface" style:width="{width}px">
      <WidgetPinned items={pinned} onSelect={scrollToMessage} />
      {#if session.status === 'ready'}
        <div class="min-h-0 flex-1">
          <ChatMessageList bind:this={listCmp} {session} meUserId="me" {labelFor} />
        </div>
      {:else}
        <div class="grid flex-1 place-items-center text-on-surface-variant">Loading…</div>
      {/if}
    </div>
  </section>

  <section class="flex flex-col gap-3">
    <h2 class="text-title-lg">Fixtures</h2>
    <div class="flex flex-col gap-6">
      {#each items as [key, view] (key)}
        <div data-testid="gallery-item" data-fixture={key} class="flex max-w-full flex-col gap-1" style:width="{width}px">
          <code class="text-label-sm text-on-surface-variant">{key}</code>
          <WidgetView messageId={`gallery:${key}`} {view} handlers={backend.handlers} {locale} />
        </div>
      {/each}
    </div>
  </section>
</div>
