<script module lang="ts">
  // Last user position per `positionKey`, refreshed on every settled scroll and consumed by the
  // NEXT entry into the same key: re-entering a chat lands where the user left it, not at the
  // unread divider / bottom. `anchorId` is the getKey of the first visible row, `delta` how far
  // its top sits above the viewport top, `depth` how many rows were loaded (the restore path
  // re-fetches history down to it). `pinned: true` means "was at the bottom" → default targeting.
  export interface SavedListPosition {
    anchorId: string | number;
    delta: number;
    pinned: boolean;
    depth: number;
  }
  const positionMemory = new Map<string, SavedListPosition>();
  export function getSavedPosition(key: string): SavedListPosition | undefined {
    return positionMemory.get(key);
  }
  /** Forget a saved position (e.g. the host cleared/reset the conversation). */
  export function clearMessagesPosition(key: string): void {
    positionMemory.delete(key);
  }

  /**
   * "Scrolled away from the bottom" for the host's scroll-to-bottom button. `distance` is how far the
   * content bottom sits below the viewport bottom. Read content shows the button only past
   * `awayThreshold`; rows from `mustSeeFrom` on are content the user must not miss (a chat's unread
   * tail): while the list holds such rows and isn't at the bottom (`bottomTolerance`, the same
   * "stuck" tolerance as the pin, so a sub-pixel overhang never toggles it) the button shows however
   * little is hidden. Hidden content below the edge is always the list's tail, so a valid
   * `mustSeeFrom` (≤ the last index) means part of it is must-see.
   */
  export function isScrolledAway({ distance, awayThreshold, bottomTolerance, mustSeeFrom = null, count }: {
    distance: number;
    awayThreshold: number;
    bottomTolerance: number;
    mustSeeFrom?: number | null;
    count: number;
  }): boolean {
    if (distance > awayThreshold) return true;
    if (mustSeeFrom == null || mustSeeFrom < 0 || mustSeeFrom >= count) return false;
    return distance > bottomTolerance;
  }

  /** Whether the must-see tail from anchor `from` has been seen: the user reached the bottom once since it was set. */
  export type MustSeeLatch = { from: number | null; seen: boolean };

  /**
   * Next latch from the current anchor and geometry. Reaching the bottom (`bottomTolerance`, as in
   * `isScrolledAway`) marks the anchor seen; a different anchor (a new unread tail) starts unseen.
   */
  export function mustSeeLatch(prev: MustSeeLatch, { mustSeeFrom, distance, bottomTolerance }: {
    mustSeeFrom: number | null;
    distance: number;
    bottomTolerance: number;
  }): MustSeeLatch {
    const from = mustSeeFrom ?? null;
    const seen = (prev.from === from && prev.seen) || distance <= bottomTolerance;
    return { from, seen };
  }

  /** The anchor `isScrolledAway` should still enforce: none once seen — the plain threshold applies again. */
  export function armedFrom(latch: MustSeeLatch): number | null {
    return latch.seen ? null : latch.from;
  }
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import VirtualList from './VirtualList.svelte';

  /**
   * Messages/feed preset over `VirtualList`. The virtua Svelte adapter has no
   * `reverse` prop, so bottom-anchored behaviour is driven manually via
   * `scrollToIndex(last, { align: 'end' })`, and `shift` keeps the scroll
   * position when older items are prepended.
   *
   * ## Positioning model (the part that makes it deterministic)
   *
   * virtua is top-anchored and measures row heights asynchronously AFTER paint, so during load the
   * scroll geometry lies: every late reflow (an image decoding, a font swap, the on-screen keyboard)
   * momentarily reads as "not at the bottom". Deriving the stuck-state from geometry therefore races
   * the very reflows it should correct. Instead:
   *
   * - `pinned` — "we owe the user the bottom". While pinned, ANY change in the world (content
   *   height, viewport height, appended rows) re-asserts the bottom. ONLY a user gesture (wheel /
   *   touch / scrollbar / keys — tracked via a gesture window closed by scrollend) or the imperative
   *   `stick()` may flip it; geometry observed outside a gesture never does.
   * - `settling` — from the first data until the content height is frame-stable (hard cap
   *   SETTLE_MAX_MS). The list is hidden (`visibility:hidden` — layout and virtua's ResizeObserver
   *   measurements still run) and every resize unconditionally re-asserts the target, so the reveal
   *   shows the exact landing position with zero visible jumping.
   *
   * Bind the component to call `scrollToBottom()` / `stick()` after sending.
   *
   * @example
   * let feed;
   * <MessagesList bind:this={feed} data={messages} getKey={(m) => m._id}
   *               hasMore={store.hasMore()} onLoadOlder={() => store.fetch()}>
   *   {#snippet children(m, i)}<Message {m} />{/snippet}
   * </MessagesList>
   */
  let {
    data,
    items,
    getKey,
    children,
    hasMore = false,
    onLoadOlder,
    /** Pixels from the top at which to trigger loading older items. */
    loadOlderThreshold = 100,
    /** Pixels from the bottom still considered "stuck" to the bottom. */
    stickThreshold = 1.5,
    onStickChange,
    /** Distance from the bottom (px) past which `onScrollAwayChange(true)` fires — drives a
     *  host scroll-to-bottom button. Larger than `stickThreshold` so the button only shows
     *  after a deliberate scroll up, not on a hair off the bottom. */
    scrollAwayThreshold = 100,
    /** Index from which rows must not stay hidden below the viewport (e.g. a chat's unread tail):
     *  while any such row is below the edge, `onScrollAwayChange(true)` fires regardless of
     *  `scrollAwayThreshold` — at the bottom (`stickThreshold`) it clears as usual. Once the user has
     *  reached the bottom, the tail is seen and `scrollAwayThreshold` applies again; a different
     *  value re-arms the rule. null/−1 = none. */
    mustSeeFrom = null,
    onScrollAwayChange,
    /** Index to land on at first load: the unread divider, else < 1 for the bottom. Positioning is
     *  driven ONCE, here — the host must not also call scrollToBottom/scrollToIndex on open. */
    initialIndex = null,
    /** Fired when the settle phase completes (true) or a new one begins (false) — lets the host
     *  show a loading indicator over the still-hidden list instead of a blank pane. */
    onSettledChange,
    /** When set, remember the user's scroll position under this key (module-level, survives
     *  remounts) and restore it on the next entry — a saved NON-pinned position takes priority
     *  over `initialIndex`/bottom. Requires `getKey` (positions anchor to a row id). */
    positionKey,
    class: className,
    ...restProps
  }: {
    data?: any[];
    items?: any[];
    getKey?: (item: any, index: number) => string | number;
    children: any;
    hasMore?: boolean;
    onLoadOlder?: () => Promise<void> | void;
    loadOlderThreshold?: number;
    stickThreshold?: number;
    onStickChange?: (stuck: boolean) => void;
    scrollAwayThreshold?: number;
    mustSeeFrom?: number | null;
    onScrollAwayChange?: (away: boolean) => void;
    initialIndex?: number | null;
    onSettledChange?: (settled: boolean) => void;
    positionKey?: string;
    class?: string;
    [key: string]: any;
  } = $props();

  const rows = $derived(data ?? items ?? []);

  let list = $state<VirtualList | null>(null);
  let isPrepend = $state(false);

  // Settle phase needs enough frames for virtua's async measurements to converge, but must not
  // keep the user staring at a blank pane — the cap doubles as the safety net for throttled rAF.
  const SETTLE_STABLE_FRAMES = 3;
  const SETTLE_MAX_MS = 400;
  // A position restore may need to page history back down to the saved anchor while hidden —
  // allow it more time (the host shows a spinner), but bound it: cap fires → reveal wherever we
  // are (anchor if it loaded, default target otherwise).
  const RESTORE_MAX_MS = 1500;
  const RESTORE_DEPTH_CAP = 200;
  // A gesture with no resulting scroll (e.g. wheel-down while already at the bottom) must not leave
  // the window open for a later reflow-induced scroll to be misread as the user.
  const GESTURE_IDLE_MS = 300;

  // Plain (non-reactive) scroll bookkeeping.
  let pinned = true;
  let gestureWindow = false;
  let gestureTimer: ReturnType<typeof setTimeout> | null = null;
  let settling = false;
  // A `stick: 'release'` scroll asked for between the first data and `beginSettle`; applied instead of settling.
  let pendingRelease: { i: number; align?: 'start' | 'center' | 'end' } | null = null;
  let settleRaf = 0;
  let settleCap: ReturnType<typeof setTimeout> | null = null;
  let prevLen = 0;
  let fetchingOlder = false;
  let prevAway = false;
  // Plain variable: read and written only inside updateAway, never drives rendering.
  let mustSee: MustSeeLatch = { from: null, seen: false };

  // Hidden until the first settle completes (reset when the list empties — a new session).
  let settled = $state(false);

  function setSettled(v: boolean) {
    if (settled === v) return;
    settled = v;
    onSettledChange?.(v);
  }

  function setPinned(v: boolean) {
    if (pinned === v) return;
    pinned = v;
    onStickChange?.(v);
  }

  export function scrollToBottom() {
    if (list && rows.length) list.scrollToIndex(rows.length - 1, { align: 'end' });
  }
  /**
   * Scroll a row into place. `stick: 'keep'` (default) leaves the bottom pin as it is — while pinned, the
   * next reflow pulls the list back to the bottom. `stick: 'release'` is for "go to message": it ends the
   * settle phase and releases the pin exactly like a user gesture does, so the list STAYS at the row.
   * Positions through virtua's `scrollToIndex` only — never by writing `scrollTop`.
   * Returns `false` (nothing scrolled) when the list is not ready or `i` is out of range.
   */
  export function scrollToIndex(i: number, opts?: { align?: 'start' | 'center' | 'end'; stick?: 'keep' | 'release' }): boolean {
    if (!list || i < 0 || i >= rows.length) return false;
    const { stick: stickMode = 'keep', ...virtualOpts } = opts ?? {};
    if (stickMode === 'keep') { list.scrollToIndex(i, virtualOpts); return true; }
    // Data is in but the first settle has not started yet: it would re-pin; take over instead.
    if (!settling && !settled) { pendingRelease = { i, align: virtualOpts.align }; return true; }
    if (settling) finishSettle();
    setPinned(false);
    list.scrollToIndex(i, { align: 'start', ...virtualOpts });
    return true;
  }
  export function stick() {
    setPinned(true);
    scrollToBottom();
  }

  // Saved position from a previous visit that should override default targeting, or null.
  // `pinned: true` memories don't count — "was at the bottom" falls through to the normal
  // unread-divider/bottom logic (new unread arriving while away still gets its divider landing).
  function savedTarget(): SavedListPosition | null {
    if (!positionKey || !getKey) return null;
    const saved = positionMemory.get(positionKey);
    return saved && !saved.pinned ? saved : null;
  }
  function findAnchorIndex(saved: SavedListPosition): number {
    if (!getKey) return -1;
    for (let i = 0; i < rows.length; i++) if (getKey(rows[i], i) === saved.anchorId) return i;
    return -1;
  }

  // Land on the saved position (re-entry, anchor row back at its saved viewport offset) when one
  // exists and its anchor is loaded; else `initialIndex` (the unread divider, aligned to the
  // bottom of the viewport) when the host supplies a valid one; else the last row. Re-read from
  // current props on every call — data may still be arriving in chunks while settling, and the
  // anchor is re-resolved by id so prepends shifting indices can't stale it.
  function assertTarget() {
    const last = rows.length - 1;
    if (last < 0) return;
    const saved = savedTarget();
    if (saved) {
      const idx = findAnchorIndex(saved);
      if (idx >= 0) {
        setPinned(false);
        list?.scrollToIndex(idx, { align: 'start', offset: saved.delta });
        return;
      }
    }
    const target = initialIndex != null && initialIndex > 0 && initialIndex <= last ? initialIndex : last;
    setPinned(target === last);
    list?.scrollToIndex(target, { align: 'end' });
  }

  function cancelSettleWatch() {
    if (settleRaf) cancelAnimationFrame(settleRaf);
    settleRaf = 0;
    if (settleCap) clearTimeout(settleCap);
    settleCap = null;
  }

  // True while a saved position still needs more history: anchor not loaded, more exists, and
  // we're under the depth cap. Drives hidden-phase paging below.
  function restorePending(): boolean {
    const saved = savedTarget();
    if (!saved) return false;
    if (findAnchorIndex(saved) >= 0) return false;
    return hasMore && rows.length < Math.min(saved.depth, RESTORE_DEPTH_CAP);
  }

  // Page older history toward the saved anchor while the list is hidden. Same guards as the
  // scroll-triggered path (single-flight + `shift` keeps positions stable under the prepend).
  function requestOlderForRestore() {
    if (fetchingOlder || !hasMore) return;
    fetchingOlder = true;
    isPrepend = true;
    Promise.resolve(onLoadOlder?.()).finally(() => { fetchingOlder = false; });
  }

  // Watch getScrollSize() across frames: stable for SETTLE_STABLE_FRAMES ⇒ virtua's measurements
  // have converged and the asserted target is final ⇒ reveal. While a position restore is still
  // paging toward its anchor, keep the phase open (extended cap) and don't count stability.
  function beginSettle() {
    settling = true;
    setSettled(false);
    assertTarget();
    cancelSettleWatch();
    let stable = 0;
    let lastSize = -1;
    const frame = () => {
      if (!settling) return;
      if (restorePending()) {
        requestOlderForRestore();
        stable = 0;
        lastSize = -1;
        settleRaf = requestAnimationFrame(frame);
        return;
      }
      const size = list?.getScrollSize() ?? -1;
      if (size === lastSize) stable++;
      if (size !== lastSize) { stable = 0; lastSize = size; }
      if (stable >= SETTLE_STABLE_FRAMES) { finishSettle(); return; }
      settleRaf = requestAnimationFrame(frame);
    };
    settleRaf = requestAnimationFrame(frame);
    settleCap = setTimeout(finishSettle, savedTarget() ? RESTORE_MAX_MS : SETTLE_MAX_MS);
  }

  // "Scrolled away from bottom" for the host's scroll-to-bottom button. Gated on `settled`:
  // during the hidden settle phase virtua emits scroll events with transient geometry (the
  // mount-time onscroll(0) against an already-estimated full scrollSize reads as "way off the
  // bottom"), and the host's button lives OUTSIDE the hidden wrapper — it would flash over the
  // spinner on every entry. Recomputed once at reveal so a restored mid-history position shows
  // the button immediately.
  function updateAway(offset?: number) {
    if (!list) return;
    const off = offset ?? list.getScrollOffset();
    const distance = list.getScrollSize() - list.getViewportSize() - off;
    // Only settled geometry counts as having reached the bottom (the settle phase scrolls transiently).
    if (settled) mustSee = mustSeeLatch(mustSee, { mustSeeFrom, distance, bottomTolerance: stickThreshold });
    const away = settled && isScrolledAway({
      distance,
      awayThreshold: scrollAwayThreshold,
      bottomTolerance: stickThreshold,
      mustSeeFrom: armedFrom(mustSee),
      count: rows.length,
    });
    if (away !== prevAway) { prevAway = away; onScrollAwayChange?.(away); }
  }

  function finishSettle() {
    cancelSettleWatch();
    if (!settling) { setSettled(true); updateAway(); return; }
    settling = false;
    setSettled(true);
    if (pinned) scrollToBottom();
    updateAway();
  }

  // On count change: an empty→N transition (fresh load / new session) enters the settle phase;
  // a self-initiated prepend keeps position (shift); anything else while pinned re-asserts the
  // bottom. While settling, chunked loads (offline-first stores deliver in bursts) re-assert
  // the target instead.
  $effect(() => {
    const len = rows.length;
    if (len === prevLen) return;
    const wasPrepend = isPrepend;
    const wasEmpty = prevLen === 0;
    prevLen = len;
    if (len === 0) {
      settling = false;
      setSettled(false);
      cancelSettleWatch();
      setPinned(true);
      pendingRelease = null;
      if (prevAway) { prevAway = false; onScrollAwayChange?.(false); }
      mustSee = { from: null, seen: false };
      return;
    }
    tick().then(() => {
      if (wasPrepend) {
        isPrepend = false;
        // Restore paging prepends while hidden — re-assert so the anchor (once it loads) is
        // targeted before reveal. Post-settle prepends keep position via `shift` as before.
        if (settling) assertTarget();
        return;
      }
      if (wasEmpty && pendingRelease) {
        const { i, align = 'start' } = pendingRelease;
        pendingRelease = null;
        setSettled(true);
        setPinned(false);
        list?.scrollToIndex(i, { align });
        return;
      }
      if (wasEmpty) { beginSettle(); return; }
      if (settling) { assertTarget(); return; }
      if (pinned) scrollToBottom();
    });
  });

  // Content OR viewport height changed without a scroll (media decoded, keyboard opened…):
  // virtua keeps the top offset, so a bottom-pinned list would silently drift up. Re-assert.
  // Geometry can't unpin (see handleScroll), so this always wins — no race. Positioning goes
  // through virtua's own scrollToIndex ONLY: writing scrollTop directly desyncs virtua's internal
  // offset and its deferred compensation then fights the pin (oscillation) — the estimate→measured
  // correction churn is instead removed at the source by the `cacheKey` measured-size reuse.
  function handleContentResize() {
    if (settling) { assertTarget(); return; }
    if (pinned) { scrollToBottom(); return; }
    // Not pinned: virtua keeps the top offset and emits no scroll, yet content below the edge may
    // have grown (a new row arrived) — re-evaluate the scroll-to-bottom button.
    updateAway();
  }

  // --- User-gesture window: the ONLY thing allowed to change `pinned` via geometry. Opened by an
  // input event on the list, kept open while scroll events keep arriving, closed by scrollend
  // (virtua synthesizes it cross-browser) or GESTURE_IDLE_MS of quiescence.
  function armGestureTimer() {
    if (gestureTimer) clearTimeout(gestureTimer);
    gestureTimer = setTimeout(() => { gestureWindow = false; }, GESTURE_IDLE_MS);
  }
  function openGestureWindow() {
    // The user grabbed the list — their intent overrides the settle phase.
    if (settling) finishSettle();
    gestureWindow = true;
    armGestureTimer();
  }
  function handleScrollEnd() {
    gestureWindow = false;
    if (gestureTimer) clearTimeout(gestureTimer);
    gestureTimer = null;
  }

  function handleScroll(offset: number) {
    if (!list) return;
    const scrollSize = list.getScrollSize();
    const viewport = list.getViewportSize();

    // Geometry may flip `pinned` ONLY while the user is actually interacting. Reflow-induced
    // scroll events (virtua's jump compensation, late measurements) land outside the window
    // and must not: during load they'd read as "not at the bottom" and strand the list.
    if (gestureWindow) {
      armGestureTimer();
      setPinned(offset - scrollSize + viewport >= -stickThreshold);
    }

    // "Scrolled away from bottom" for the host's scroll-to-bottom button (coarser threshold;
    // settle-gated — see updateAway).
    updateAway(offset);

    // Near the top → load older items, keeping position via `shift`. Gated on `settled` so the
    // mount-time onscroll(0) can't prepend and shift indices under the initial positioning.
    if (settled && offset < loadOlderThreshold && !fetchingOlder && hasMore) {
      fetchingOlder = true;
      isPrepend = true;
      Promise.resolve(onLoadOlder?.()).finally(() => { fetchingOlder = false; });
    }

    // Remember the user's place for the next entry into this key. Settled scrolls only — the
    // hidden settle phase's positioning asserts must not overwrite the position being restored.
    // Scrolls while pinned record `pinned: true` (→ default targeting next time), so only leaving
    // mid-history yields an anchor restore.
    if (positionKey && getKey && settled && rows.length) {
      const idx = list.findItemIndex(offset);
      if (idx >= 0 && idx < rows.length) {
        positionMemory.set(positionKey, {
          anchorId: getKey(rows[idx], idx),
          delta: offset - list.getItemOffset(idx),
          pinned,
          depth: rows.length,
        });
      }
    }
  }
</script>

<!-- display:contents — no box, so the scroller's layout/measurement is untouched; visibility (an
     inherited property) and the gesture listeners still apply through it. Hidden until settled.
     Not an interactive element: the handlers only OBSERVE bubbling input to open the gesture
     window (scrolling itself stays native), hence the a11y ignore. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  style="display:contents; visibility:{settled ? 'visible' : 'hidden'}"
  onwheel={openGestureWindow}
  ontouchstart={openGestureWindow}
  ontouchmove={openGestureWindow}
  onpointerdown={openGestureWindow}
  onkeydown={openGestureWindow}
>
  <VirtualList
    bind:this={list}
    data={rows}
    {getKey}
    shift={isPrepend}
    onscroll={handleScroll}
    onscrollend={handleScrollEnd}
    onContentResize={handleContentResize}
    class={className}
    {...restProps}
  >
    {#snippet children(item, index)}
      {@render children(item, index)}
    {/snippet}
  </VirtualList>
</div>
