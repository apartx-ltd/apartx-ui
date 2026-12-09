import type { UploadedFile, WidgetHandlers, WidgetInput, WidgetReply, WidgetViewData } from '$lib/chat';

// A local stand-in for the host's widget handlers: what a server would answer, kept in memory per message.

const ACT_MS = 600;
const DETAIL_MS = 400;

type Block = WidgetViewData['blocks'][number];

/** Per-message overrides: the answer a message's press gets instead of the default `ok`. */
export type ActBehaviour = 'ok' | 'invalid' | 'stale';

export interface MockWidgetBackend {
  handlers: WidgetHandlers;
  /** Number of `act` calls that reached the mock (a declined confirm never reaches it). */
  readonly actCount: number;
  /** Routes the `route` handler was asked to open, newest last. */
  readonly routes: string[];
  /** When true, the next `act` rejects as if the network were down. */
  failNext: boolean;
  /** The current view of a message: the last one the mock answered with, or `initial`. */
  current(messageId: string, initial: WidgetViewData): WidgetViewData;
}

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const clone = <T>(v: T): T => structuredClone(v);

/** The view with the pressed input written into its input blocks, so a redraw shows what was sent. */
function withInput(view: WidgetViewData, input: WidgetInput): WidgetViewData {
  const write = (block: Block): Block => {
    const b = block as Block & { key?: string; type: string };
    if (b.type === 'section' && 'blocks' in b) return { ...b, blocks: (b.blocks as Block[]).map(write) } as Block;
    if (!b.key || !(b.key in input)) return block;
    const value = input[b.key];
    if (b.type === 'choice') return { ...b, selected: value as string[] } as Block;
    if (b.type === 'fields' && 'fields' in b) {
      const values = (value ?? {}) as Record<string, unknown>;
      return {
        ...b,
        // Errors of the old view go: the server's errors of this answer come in the reply's `errors`.
        fields: (b.fields as { key: string }[]).map((f) => ({ ...f, value: values[f.key] as string | number | boolean | undefined, error: undefined })),
      } as Block;
    }
    return block;
  };
  return { ...view, blocks: view.blocks.map(write) };
}

/** Freezes input blocks: a finished card shows the accepted values read-only. */
function frozen(view: WidgetViewData): WidgetViewData {
  const freeze = (block: Block): Block => {
    const b = block as Block & { type: string };
    if (b.type === 'section' && 'blocks' in b) return { ...b, blocks: (b.blocks as Block[]).map(freeze) } as Block;
    return ['choice', 'fields', 'upload'].includes(b.type) ? ({ ...b, readonly: true } as Block) : block;
  };
  return { ...view, blocks: view.blocks.map(freeze) };
}

const detailRows = (from: number) =>
  Array.from({ length: 4 }, (_, i) => ({ name: `Item ${String.fromCharCode(65 + from + i)}`, qty: String(from + i + 1) }));

export function createMockWidgetBackend(behaviour: (messageId: string) => ActBehaviour = () => 'ok'): MockWidgetBackend {
  const views = new Map<string, WidgetViewData>();
  const routes = $state<string[]>([]);
  let actCount = $state(0);
  let failNext = $state(false);
  let uploads = 0;

  const remember = (messageId: string, view: WidgetViewData) => {
    views.set(messageId, view);
    return clone(view);
  };

  const backend: MockWidgetBackend = {
    get failNext() { return failNext; },
    set failNext(value) { failNext = value; },
    get actCount() { return actCount; },
    get routes() { return routes; },
    current(messageId, initial) {
      if (!views.has(messageId)) views.set(messageId, clone(initial));
      return views.get(messageId)!;
    },
    handlers: {
      async act({ messageId, actionId, option, input }): Promise<WidgetReply> {
        actCount++;
        await delay(ACT_MS);
        if (backend.failNext) {
          backend.failNext = false;
          throw new Error('network down (demo)');
        }
        const view = views.get(messageId);
        if (!view) throw new Error(`unknown message ${messageId}`);
        const mode = behaviour(messageId);

        const email = ((input.form ?? {}) as Record<string, unknown>).email;
        if (mode === 'invalid' && !String(email ?? '').includes('@')) {
          // The server keeps the card active and returns its own field errors; the typed text stays in the draft.
          const next = { ...withInput(view, input), version: view.version + 1 };
          return { status: 'invalid', view: remember(messageId, next), errors: { 'form.email': 'Check the address' } };
        }
        if (mode === 'stale' && view.version === 1) {
          // Someone else changed the card first: the reply carries the current view, the press is not repeated.
          const next: WidgetViewData = {
            ...view,
            version: 2,
            header: { ...view.header!, subtitle: 'Updated' },
            blocks: [{ type: 'text', alt: 'Text', text: 'Changed elsewhere. Check and press again.' }, ...view.blocks.slice(1)],
          };
          return { status: 'stale', view: remember(messageId, next) };
        }

        const label = view.actions.find((a) => a.id === actionId)?.label ?? actionId;
        const picked = option ? view.actions.find((a) => a.id === actionId)?.options?.find((o) => o.id === option)?.label : undefined;
        const next: WidgetViewData = {
          ...frozen(withInput(view, input)),
          state: 'done',
          version: view.version + 1,
          actions: [],
          timer: undefined,
          result: { text: picked ? `Done: ${label} · ${picked}` : `Done: ${label}`, tone: 'success' },
        };
        return { status: 'ok', view: remember(messageId, next) };
      },

      async change({ messageId, input }): Promise<WidgetReply> {
        const view = views.get(messageId);
        if (!view) throw new Error(`unknown message ${messageId}`);
        // An echo: the same view with the typed values written in, one version up.
        const next = { ...withInput(view, input), version: view.version + 1 };
        return { status: 'ok', view: remember(messageId, next) };
      },

      async detail({ page = 0 }) {
        await delay(DETAIL_MS);
        const view: WidgetViewData = {
          schema: 1,
          name: 'detail',
          layout: 'card',
          provenance: 'system',
          state: 'active',
          version: 1,
          header: { title: 'All items' },
          blocks: [{
            type: 'table',
            alt: 'Items',
            columns: [{ key: 'name', label: 'Name' }, { key: 'qty', label: 'Qty', align: 'end' }],
            rows: detailRows(page * 4),
          }],
          actions: [],
        };
        return { view, nextPage: page === 0 ? 1 : undefined };
      },

      route(route) {
        routes.push(route);
      },

      async upload(file, { onProgress }): Promise<UploadedFile> {
        for (let step = 1; step <= 5; step++) {
          await delay(200);
          onProgress(step / 5);
        }
        uploads++;
        return { fileId: `upload-${uploads}`, name: file.name, mime: file.type || undefined, sizeBytes: file.size, status: 'uploaded' };
      },
    },
  };
  return backend;
}
