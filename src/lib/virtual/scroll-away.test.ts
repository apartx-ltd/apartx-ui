import { describe, it, expect } from 'vitest';
import { isScrolledAway } from './MessagesList.svelte';

// The host's scroll-to-bottom button. Read content below the edge shows it only past the coarse
// threshold; content from `mustSeeFrom` on (the unread tail) shows it as soon as any of it hides
// below the edge — with the list's own "at bottom" tolerance, so a sub-pixel overhang never toggles it.
const base = { awayThreshold: 100, bottomTolerance: 1.5, count: 40 };

describe('isScrolledAway', () => {
  it('read content: threshold unchanged', () => {
    expect(isScrolledAway({ ...base, distance: 44, mustSeeFrom: null })).toBe(false);
    expect(isScrolledAway({ ...base, distance: 100, mustSeeFrom: null })).toBe(false);
    expect(isScrolledAway({ ...base, distance: 101, mustSeeFrom: null })).toBe(true);
  });

  it('unread tail 44px below the edge → away', () => {
    // Observed: scrollHeight 3347, viewport 750, scrollTop 2553 — one 44px row below the anchor.
    expect(isScrolledAway({ ...base, distance: 3347 - 750 - 2553, mustSeeFrom: 38 })).toBe(true);
  });

  it('at the very bottom → not away, sub-pixel overhang included', () => {
    expect(isScrolledAway({ ...base, distance: 0, mustSeeFrom: 38 })).toBe(false);
    expect(isScrolledAway({ ...base, distance: 0.33, mustSeeFrom: 38 })).toBe(false);
    expect(isScrolledAway({ ...base, distance: 1.5, mustSeeFrom: 38 })).toBe(false);
  });

  it('no unread anchor → old behaviour', () => {
    expect(isScrolledAway({ ...base, distance: 44, mustSeeFrom: -1 })).toBe(false);
    expect(isScrolledAway({ ...base, distance: 44 })).toBe(false);
    expect(isScrolledAway({ ...base, distance: 44, mustSeeFrom: 40 })).toBe(false);
    expect(isScrolledAway({ ...base, distance: 150, mustSeeFrom: -1 })).toBe(true);
  });

  it('anchor is the last row and fully visible → not away', () => {
    expect(isScrolledAway({ ...base, distance: 0, mustSeeFrom: 39 })).toBe(false);
  });

  it('anchor is the last row and partly below the edge → away', () => {
    expect(isScrolledAway({ ...base, distance: 20, mustSeeFrom: 39 })).toBe(true);
  });
});
