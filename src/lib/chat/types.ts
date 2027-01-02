// Chat-core types. Pure data contracts — NO Meteor, NO svelte imports.

export interface ChannelDelivery {
  channel: string;
  state: 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  error?: string;
}

/** A chat message as the kit sees it. The host maps its own docs onto this shape. */
export interface Message {
  _id: string;
  chatId: string;
  /** Gap-free per-conversation sequence (iron-core). Absent on optimistic (not-yet-acked) messages. */
  seq?: number;
  userId?: string;            // author
  type?: string;              // renderer key; undefined → default text slots
  text?: string;
  createdAt: Date;
  read?: boolean | string[];  // legacy read[] array OR boolean (host-projected)
  delivery?: 'queued' | 'sent' | 'delivered' | 'read' | 'failed'; // server delivery projection (feature B)
  /** Per-external-channel (WhatsApp/Telegram) delivery status, independent of the in-app tick. */
  channels?: ChannelDelivery[];
  removedAt?: Date | null;    // soft-deleted
  meta?: Record<string, any>; // includes replyMessageId, clientToken, messenger, fileId, …
  /** Client-only optimistic state; absent for server messages. */
  sendState?: 'sending' | 'failed';
}

/** Normalized live event — the host adapter guarantees full docs (refetches behind the seam if needed). */
export type LiveEvent =
  | { type: 'upsert'; message: Message }
  | { type: 'delete'; targetId: string; hard: boolean };

/** Outgoing draft handed to the transport. `clientToken` is echoed back in the server message's meta for dedup. */
export interface OutgoingDraft {
  chatId: string;
  text: string;
  replyMessageId?: string;
  clientToken: string;
  attachments?: AttachmentRef[]; // host-opaque (e.g. {chatFileId}); passed through untouched (P4.1 = text-first)
}
export type AttachmentRef = Record<string, any>;

/** A media attachment the user picked (host-opaque `file`, e.g. a browser File). Passed to
 *  `session.sendMedia`. `previewUrl` (object/data URL) lets the optimistic bubble show something
 *  instantly; width/height reserve the media box so the row doesn't reflow when the upload lands. */
export interface MediaDraftInput {
  file: any;
  /** Renderer key — 'image' | 'video' | 'document' | … */
  type: string;
  text?: string;
  width?: number;
  height?: number;
  previewUrl?: string;
}

/** What the transport's `sendMedia` receives: the picked media plus the chat/token context and an
 *  `onProgress(fraction)` callback (0..1) the host calls during upload so the kit can reflect it on
 *  the optimistic message (`meta.uploadProgress`). */
export interface OutgoingMediaDraft extends MediaDraftInput {
  chatId: string;
  clientToken: string;
  replyMessageId?: string;
  onProgress: (fraction: number) => void;
}

/** The single Meteor seam — the host implements this. */
export interface ChatTransport {
  fetchOlder(args: { chatId: string; before?: Date; limit: number }): Promise<Message[]>;
  subscribeLive(chatId: string, onEvent: (e: LiveEvent) => void): () => void; // returns unsubscribe
  sendMessage(draft: OutgoingDraft): Promise<Message>;
  /** Optional media seam — the host uploads the file (reporting progress) then persists the message,
   *  returning the server message. Absent → `session.sendMedia` throws (text-only host). */
  sendMedia?(draft: OutgoingMediaDraft): Promise<Message>;
  markRead(args: { chatId: string; message: Message }): Promise<void>;
}

/** Persistence seam for composer drafts. Synchronous, localStorage-shaped. */
export interface DraftStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** Snapshot of the message being replied to — survives the original scrolling out of the loaded window. */
export interface ReplySnapshot {
  _id: string;
  authorName: string;
  textPreview: string;
}

/** The reducer's value — a plain object so the reducer is pure and unit-testable without runes. */
export interface MessageWindow {
  messages: Message[];                                  // ordered oldest→newest
  olderStatus: 'idle' | 'loading' | 'exhausted' | 'error';
}

export interface ChatSessionOptions {
  chatId: string;
  meUserId: string;
  /** Extra ids that also count as "me" (alias authorship): messages with these `userId`s are treated as my own. */
  meIds?: string[] | (() => string[]);
  /** Page size for fetchOlder. Default 25. */
  pageSize?: number;
  /** Draft persistence; omit to disable reload-survival (in-memory only). */
  draftStore?: DraftStore;
  /** Key namespace prefix for draft persistence (host injects, usually includes userId). Default 'chat-draft'. */
  draftKeyPrefix?: string;
  /** Debounce ms for persisting composer drafts. Default 400. */
  draftDebounceMs?: number;
  /** Resolve a display name for reply previews (composer reply bar). Default: the raw userId. */
  authorNameOf?: (message: Message) => string;
  /** Optional live per-user read watermark for THIS chat's dialog (event-sourced
   *  lastReadSeq). Read at open() to freeze the unread divider. Omit → legacy read[] fallback. */
  lastReadSeq?: () => number | null;
  /** Optional seq of the chat's newest message at entry (dialog.chat.lastMessage.seq). Read at
   *  open() to freeze the unread-divider CEILING: the divider anchors to the first message with
   *  lastReadSeq < seq <= this, so backlog that loads a beat after open() (re-open with unread,
   *  offline-first pull) still gets a divider, while messages arriving WHILE viewing (seq above the
   *  ceiling) never move it. Omit → no ceiling (anchor over all loaded messages past lastReadSeq). */
  lastMessageSeq?: () => number | null;
}

/** Renderer registry slot set — one component per slot, all optional. */
export interface SlotSet {
  header?: any;
  body?: any;
  time?: any;
  footer?: any;
  media?: any;
  /** Message row layout for this type. Absent = `'bubble'`. `'center'` renders only the `body` slot,
   *  centred in the feed with no bubble, header, time or footer; the row opens no tap menu
   *  (`menuOnClick` ignored; right-click still works). Removed messages keep the usual plaque.
   *  A function picks the layout per message (e.g. by the message's payload). */
  layout?: 'bubble' | 'center' | ((message: Message) => 'bubble' | 'center');
  /** Estimated rendered BUBBLE height (px) for this message type — app knowledge the kit can't
   *  derive (e.g. a booking card ≈ 140). Feeds cold-open positioning (see estimateMessageHeight);
   *  return undefined to fall back to the kit's built-in text/media heuristics. `charts` — whether
   *  this feed draws `chart` blocks of widgets (the host called `setWidgetChart`). */
  estimateHeight?: (message: Message, options?: { charts?: boolean }) => number | undefined;
}

/** i18n seam — a translate function. */
export type ChatT = (key: string, opts?: Record<string, any>) => string;

/**
 * Host handler behind the voice-note «Transcribe» button (AudioMedia). Reaches the slot through
 * the slot context: `setSlotContext(() => ({ ..., onTranscribe }))`. Called with the message when
 * its audio has no `file.transcript` yet; the host re-pushes the message with `file.transcript`
 * set. It MAY resolve with the text (a string or `{ text }`) — shown until the re-push lands. A
 * rejection shows the inline "couldn't transcribe" note. No handler → no button.
 */
export type AudioTranscribeHandler = (message: Message) => Promise<unknown>;

/**
 * Host voice recorder behind the composer's microphone (MessageInput `voice`). The kit only drives
 * the gesture (hold → record, release → send, slide left → cancel, slide up → lock) and shows
 * `recording`/`seconds`; capturing, uploading and sending the note are the host's.
 *
 * - `start()` MUST flip `recording` synchronously (the composer switches to the recording row on
 *   the same tick); it never throws — the host reports a denied microphone itself.
 * - `stop()` ends the recording and sends it; it never rejects — the host reports upload errors.
 * - `cancel()` drops the recording, nothing is sent.
 * - `recording` going back to `false` on its own (auto-stop, chat left) returns the composer to
 *   the idle state.
 * - `interaction: 'tap'` for recorders that cannot follow a held pointer (a native modal recorder):
 *   a tap starts, the recording row shows Cancel/Send buttons. Default `'hold'`.
 */
export interface VoiceRecorder {
  readonly recording: boolean;
  readonly seconds: number;
  readonly interaction?: 'hold' | 'tap';
  start(): void;
  stop(): Promise<void>;
  cancel(): void;
}
