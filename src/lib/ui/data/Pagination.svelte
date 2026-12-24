<script>
  import { cn } from '../utils/cn';

  let {
    page = $bindable(0),
    total = 0,
    perPage = 10,
    perPageOptions = [5, 10, 25, 50],
    onPerPageChange,
    // Link mode: real `<a href>` for every page (crawlable without JS). `page` stays 0-based.
    href,
    onNavigate,
    labels = {},
    class: className,
    ...restProps
  } = $props();

  let totalPages = $derived(Math.ceil(total / perPage));
  let from = $derived(page * perPage + 1);
  let to = $derived(Math.min((page + 1) * perPage, total));

  // Build a compact page list: [0, …, cur-1, cur, cur+1, …, last]
  // Negative numbers are ellipsis sentinels (kept distinct so they don't render as page buttons).
  let pageItems = $derived.by(() => {
    if (totalPages <= 1) return [];
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i);
    const last = totalPages - 1;
    let start = Math.max(1, page - 1);
    let end = Math.min(last - 1, page + 1);
    if (page <= 2) end = 3;
    if (page >= last - 2) start = last - 3;
    const items = [0];
    if (start > 1) items.push(-1);
    for (let i = start; i <= end; i++) items.push(i);
    if (end < last - 1) items.push(-2);
    items.push(last);
    return items;
  });

  // Tighter list for mobile: first … current … last (negatives = ellipsis).
  let pageItemsMobile = $derived.by(() => {
    if (totalPages <= 1) return [];
    if (totalPages <= 3) return Array.from({ length: totalPages }, (_, i) => i);
    const last = totalPages - 1;
    const items = [0];
    if (page > 1) items.push(-1);
    if (page !== 0 && page !== last) items.push(page);
    if (page < last - 1) items.push(-2);
    items.push(last);
    return items;
  });

  function prev() { if (page > 0) page--; }
  function next() { if (page < totalPages - 1) page++; }
  function goto(p) { if (p >= 0 && p < totalPages && p !== page) page = p; }

  let previousLabel = $derived(labels.previous ?? 'Previous page');
  let nextLabel = $derived(labels.next ?? 'Next page');
  let pageLabel = $derived(labels.page ?? ((/** @type {number} */ n) => `Page ${n}`));

  const arrowClass = 'w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-on-surface/8 disabled:opacity-38 disabled:cursor-not-allowed cursor-pointer';
</script>

{#if href}
  {#if totalPages > 1}
    <nav
      aria-label="Pagination"
      class={cn('flex items-center justify-center sm:justify-end gap-1 px-4 py-2 text-body-md text-on-surface-variant', className)}
      {...restProps}
    >
      {#snippet linkPager(/** @type {number[]} */ list)}
        {#each list as p, i (i)}
          {#if p < 0}
            <span class="px-1 text-on-surface-variant select-none">…</span>
          {:else}
            <a
              href={href(p)}
              class={cn(
                'min-w-8 h-8 px-2 rounded-full inline-flex items-center justify-center cursor-pointer text-label-md',
                p === page
                  ? 'bg-primary text-on-primary'
                  : 'hover:bg-on-surface/8 text-on-surface'
              )}
              onclick={(e) => onNavigate?.(p, e)}
              aria-current={p === page ? 'page' : undefined}
              aria-label={pageLabel(p + 1)}
            >{p + 1}</a>
          {/if}
        {/each}
      {/snippet}

      {#if page > 0}
        <a
          href={href(page - 1)}
          class={arrowClass}
          onclick={(e) => onNavigate?.(page - 1, e)}
          aria-label={previousLabel}
          title={previousLabel}
        >
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
        </a>
      {/if}

      <div class="hidden sm:flex items-center gap-1">{@render linkPager(pageItems)}</div>
      <div class="flex sm:hidden items-center gap-1">{@render linkPager(pageItemsMobile)}</div>

      {#if page < totalPages - 1}
        <a
          href={href(page + 1)}
          class={arrowClass}
          onclick={(e) => onNavigate?.(page + 1, e)}
          aria-label={nextLabel}
          title={nextLabel}
        >
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
        </a>
      {/if}
    </nav>
  {/if}
{:else}
<div
  class={cn('flex flex-col sm:flex-row items-center justify-center sm:justify-end gap-x-4 gap-y-1 px-4 py-2 text-body-md text-on-surface-variant', className)}
  {...restProps}
>
  {#if perPageOptions.length > 1}
    <div class="flex items-center gap-2 order-2 sm:order-1">
      <span>Rows per page:</span>
      <select
        class="bg-transparent border-none text-body-md text-on-surface cursor-pointer outline-none"
        value={perPage}
        onchange={(e) => {
          const val = Number(e.target.value);
          page = 0;
          onPerPageChange?.(val);
        }}
      >
        {#each perPageOptions as opt}
          <option value={opt}>{opt}</option>
        {/each}
      </select>
    </div>
  {/if}

  <span class="order-1 sm:order-2">{from}–{to} of {total}</span>

  {#snippet pager(list)}
    {#each list as p, i (i)}
      {#if p < 0}
        <span class="px-1 text-on-surface-variant select-none">…</span>
      {:else}
        <button
          type="button"
          class={cn(
            'min-w-8 h-8 px-2 rounded-full inline-flex items-center justify-center cursor-pointer text-label-md',
            p === page
              ? 'bg-primary text-on-primary'
              : 'hover:bg-on-surface/8 text-on-surface'
          )}
          onclick={() => goto(p)}
          aria-current={p === page ? 'page' : undefined}
          aria-label={pageLabel(p + 1)}
        >{p + 1}</button>
      {/if}
    {/each}
  {/snippet}

  <div class="flex items-center gap-1 order-3">
    <button
      type="button"
      class="w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-on-surface/8 disabled:opacity-38 disabled:cursor-not-allowed cursor-pointer"
      disabled={page === 0}
      onclick={prev}
      aria-label={previousLabel}
      title={previousLabel}
    >
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
    </button>

    <!-- Full numbered list on >= sm, tighter list on mobile -->
    <div class="hidden sm:flex items-center gap-1">{@render pager(pageItems)}</div>
    <div class="flex sm:hidden items-center gap-1">{@render pager(pageItemsMobile)}</div>

    <button
      type="button"
      class="w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-on-surface/8 disabled:opacity-38 disabled:cursor-not-allowed cursor-pointer"
      disabled={page >= totalPages - 1}
      onclick={next}
      aria-label={nextLabel}
      title={nextLabel}
    >
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
    </button>
  </div>
</div>
{/if}
