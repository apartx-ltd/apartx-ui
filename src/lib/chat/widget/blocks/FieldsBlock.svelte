<script lang="ts">
  import TextField from '../../../ui/forms/TextField.svelte'
  import Switch from '../../../ui/forms/Switch.svelte'
  import RadioGroup from '../../../ui/forms/RadioGroup.svelte'
  import Select from '../../../ui/forms/Select.svelte'
  import DateRangePicker from '../../../ui/forms/DateRangePicker.svelte'
  import Button from '../../../ui/display/Button.svelte'
  import Icon from '../../../ui/display/Icon.svelte'
  import { faMinus, faPlus } from '@fortawesome/free-solid-svg-icons'
  import { untrack } from 'svelte'
  import { cn } from '../../../ui/utils/cn'
  import { formatMoney } from '../format'
  import { widgetStrings, type WidgetStrings } from '../strings'
  import { KNOWN_FIELD_TYPES, type WidgetModel } from '../model.svelte'
  import type { FieldsBlock, WidgetField } from '../types'

  let { block, locale = 'en', strings = widgetStrings(), model = undefined }: {
    block: FieldsBlock
    locale?: string
    strings?: WidgetStrings
    model?: WidgetModel | undefined
  } = $props()

  const uid = $props.id()
  let root = $state<HTMLElement>()

  type Values = Record<string, unknown>
  const locked = $derived(!model || !!block.readonly)
  // The model's input already carries the view's values under the draft, so an absent key means "emptied".
  const values = $derived<Values>(locked ? {} : ((model?.input[block.key] as Values | undefined) ?? {}))
  const current = (field: WidgetField): unknown => (locked ? field.value : values[field.key])
  const errorOf = (field: WidgetField) => model?.errors[`${block.key}.${field.key}`] ?? field.error

  const set = (field: WidgetField, value: unknown) => {
    const next: Values = { ...values }
    if (value === undefined || value === '') delete next[field.key]
    else next[field.key] = value
    model?.setValue(block.key, next)
  }

  const text = (field: WidgetField) => {
    const value = current(field)
    if (field.type === 'code' && locked) return '•'.repeat(value === undefined ? 6 : String(value).length)
    return value === undefined ? '' : String(value)
  }
  const setText = (field: WidgetField, value: string) => {
    if (field.type !== 'number') set(field, value)
  }
  // number: written from the input event, where `validity.badInput` is readable — transient text such as "1e" is skipped.
  const onNumberInput = (field: WidgetField, event: Event) => {
    if (field.type !== 'number') return
    const input = event.currentTarget as HTMLInputElement
    if (input.validity?.badInput) return
    const n = input.value === '' ? NaN : Number(input.value)
    set(field, Number.isNaN(n) ? undefined : n)
  }
  // number with `step`: "−"/"+" buttons. "−" stops at `min` (0 without it); on an empty field "+" starts from `min ?? 0`.
  const stepped = (field: WidgetField) => !locked && field.type === 'number' && typeof field.step === 'number' && field.step > 0
  const decimals = (n: number) => (String(n).split('.')[1] ?? '').length
  const nudge = (field: WidgetField, direction: 1 | -1) => {
    const step = field.step as number
    const floor = field.min ?? 0
    // Fractions: round to the decimals of step/min, or 0.1 + 0.2 would be stored as 0.30000000000000004.
    const now = current(field)
    const places = Math.min(20, Math.max(decimals(step), decimals(floor), typeof now === 'number' ? decimals(now) : 0))
    const put = (n: number) => set(field, Number(n.toFixed(places)))
    if (typeof now !== 'number') {
      if (direction === 1) put(floor + step)
      return
    }
    put(direction === 1 ? now + step : Math.max(floor, now - step))
  }

  // A half-picked range lives here: the model only gets a range once both ends are chosen,
  // and without this the picker would see the empty model value and drop its start.
  let partial = $state<Record<string, { start: string, end: string }>>({})
  const range = (field: WidgetField) => {
    const v = (locked ? undefined : values[field.key]) as { from?: string, to?: string } | undefined
    if (!v && partial[field.key]) return partial[field.key]
    return { start: v?.from ?? '', end: v?.to ?? '' }
  }
  const setRange = (field: WidgetField, v: { start: string, end: string }) => {
    if (v.start && v.end) {
      delete partial[field.key]
      set(field, { from: v.start, to: v.end })
      return
    }
    if (!v.start && !v.end) delete partial[field.key]
    else partial[field.key] = v
    if (values[field.key] !== undefined) set(field, undefined)
  }

  // A newer view version carries its own values: a stale half-picked start must not outlive it.
  $effect(() => {
    model?.view.version
    untrack(() => { partial = {} })
  })

  const control = (field: WidgetField) => {
    // A field type from a newer schema: shown, never edited (the model keeps it out of the input too).
    if (!KNOWN_FIELD_TYPES.includes(field.type)) return 'readonly'
    if (field.type === 'toggle') return 'switch'
    if (field.type === 'dateRange') return 'daterange'
    if (field.type === 'select') return (field.options?.length ?? 0) <= 3 ? 'radio' : 'select'
    return field.type === 'textarea' ? 'textarea' : 'input'
  }
  const inputType = (field: WidgetField) =>
    field.type === 'email' ? 'email' : field.type === 'phone' ? 'tel' : field.type === 'number' ? 'number' : 'text'
  const mode = (field: WidgetField) =>
    field.type === 'code' ? 'numeric' : field.type === 'phone' ? 'tel' : field.type === 'email' ? 'email' : undefined

  // Select and DateRangePicker take no id/aria props, so their label cannot be a `for` target: the wrapper becomes a named group.
  const grouped = (field: WidgetField) => field.type === 'select' && control(field) === 'select' || field.type === 'dateRange'
  const idOf = (field: WidgetField) => `${uid}-${field.key}`
  const errorId = (field: WidgetField) => `${idOf(field)}-error`
  // Primitives only get a non-empty `error` to turn red; the text itself is rendered once, below, by the block.
  // Relies on their contract: `{#if error}` renders a span and a truthy `error` only recolours border/label, so ' '
  // is enough. TextField points aria-describedby at its own (empty) span — `common()` overrides it with our error id.
  const flag = (field: WidgetField) => (errorOf(field) ? ' ' : '')
  const common = (field: WidgetField) => ({
    'aria-required': field.required ? 'true' : undefined,
    'aria-describedby': errorOf(field) ? errorId(field) : undefined
  })

  // After an `invalid` reply focus goes to the first field with an error. The view's own errors never move focus.
  let seen = untrack(() => model?.errors)
  $effect(() => {
    const errors = model?.errors
    if (errors === seen) return
    seen = errors
    const first = block.fields.find((f) => errors?.[`${block.key}.${f.key}`])
    if (!first || !root) return
    const wrapper = Array.from(root.querySelectorAll<HTMLElement>('[data-field-key]')).find((el) => el.dataset.fieldKey === first.key)
    wrapper?.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), [role="switch"], [role="radio"], button[role="combobox"], [data-segment]')?.focus()
  })

  // The picker's input row (wrapper > bits-ui root div > row) is sized for a page, not a bubble: at 375 its calendar
  // button stuck out of the box. Tighter gaps and padding fit both dates on one line in a full-width card; in a
  // narrower bubble the row wraps (the end date and the button move to a second line) instead of overflowing.
  // Done from here, through descendant variants, so the shared primitive stays untouched.
  const rangeFit = 'min-w-0 [&>div>div]:h-auto [&>div>div]:min-h-12 [&>div>div]:flex-wrap [&>div>div]:gap-1 [&>div>div]:px-2 [&>div>div]:py-1 [&_[role=spinbutton]]:px-0.5'

  const boxClass = (field: WidgetField) =>
    cn(
      'flex items-center gap-2 px-3 rounded-xs border transition-colors focus-within:border-2',
      errorOf(field) ? 'border-error' : 'border-outline hover:border-on-surface focus-within:border-primary',
      locked && 'pointer-events-none opacity-38'
    )
</script>

<div bind:this={root} data-testid="widget-block-fields" data-key={block.key} class="flex min-w-0 flex-col gap-3">
  <!-- Keyed by position: keys come from the server and a duplicate must not throw. -->
  {#each block.fields as field, i (i)}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div
      data-testid="widget-field"
      data-field-key={field.key}
      data-field-type={field.type}
      data-control={control(field)}
      role={grouped(field) ? 'group' : undefined}
      aria-labelledby={grouped(field) ? `${idOf(field)}-label` : undefined}
      aria-describedby={grouped(field) && errorOf(field) ? errorId(field) : undefined}
      class="flex w-full min-w-0 flex-col gap-1"
      onclick={(event) => event.stopPropagation()}
    >
      <div class="flex min-w-0 items-baseline justify-between gap-3">
        <svelte:element
          this={grouped(field) || field.type === 'toggle' || ['radio', 'readonly'].includes(control(field)) ? 'span' : 'label'}
          for={grouped(field) || field.type === 'toggle' || ['radio', 'readonly'].includes(control(field)) ? undefined : idOf(field)}
          id="{idOf(field)}-label"
          class={cn('min-w-0 break-words text-label-md', errorOf(field) ? 'text-error' : 'text-on-surface-variant')}
        >
          {field.label}{field.required ? ' *' : ''}
        </svelte:element>
        {#if field.price}<span class="shrink-0 text-label-md text-on-surface">{formatMoney(field.price, locale)}</span>{/if}
      </div>

      {#if control(field) === 'readonly'}
        <p data-testid="widget-field-value" class="min-w-0 break-words text-body-lg text-on-surface">
          {['string', 'number', 'boolean'].includes(typeof field.value) ? String(field.value) : ''}
        </p>
      {:else if field.type === 'textarea'}
        <div class={boxClass(field)}>
          <textarea
            id={idOf(field)}
            rows="3"
            value={text(field)}
            placeholder={field.placeholder}
            maxlength={field.maxLength}
            disabled={locked}
            aria-invalid={errorOf(field) ? 'true' : undefined}
            {...common(field)}
            class="min-h-24 min-w-0 flex-1 resize-y border-none bg-transparent py-3 text-body-lg text-on-surface outline-none placeholder:text-on-surface-variant/60"
            oninput={(event) => setText(field, event.currentTarget.value)}
          ></textarea>
        </div>
      {:else if field.type === 'toggle'}
        <Switch
          bind:checked={() => !!current(field), (v: boolean) => set(field, v)}
          disabled={locked}
          id={idOf(field)}
          aria-label={field.label}
          aria-describedby={errorOf(field) ? errorId(field) : undefined}
        />
      {:else if field.type === 'select' && control(field) === 'radio'}
        <RadioGroup
          bind:value={() => (current(field) as string | undefined) ?? '', (v: string) => set(field, v)}
          options={(field.options ?? []).map((o) => ({ value: o.id, label: o.label }))}
          disabled={locked}
          error={flag(field)}
          aria-labelledby="{idOf(field)}-label"
          {...common(field)}
        />
      {:else if field.type === 'select'}
        <Select
          bind:value={() => (current(field) as string | undefined) ?? '', (v: string) => set(field, v)}
          options={(field.options ?? []).map((o) => ({ value: o.id, label: o.label }))}
          placeholder={field.placeholder ?? ''}
          disabled={locked}
          error={flag(field)}
        />
      {:else if field.type === 'dateRange'}
        <DateRangePicker
          bind:value={() => range(field), (v: { start: string, end: string }) => setRange(field, v)}
          disabled={locked}
          {locale}
          numberOfMonths={1}
          error={flag(field)}
          class={rangeFit}
        />
      {:else}
        {#snippet decrease()}
          <Button variant="icon" size="sm" aria-label={strings.decrease} data-testid="widget-field-decrease" onclick={() => nudge(field, -1)}><Icon icon={faMinus} /></Button>
        {/snippet}
        {#snippet increase()}
          <Button variant="icon" size="sm" aria-label={strings.increase} data-testid="widget-field-increase" onclick={() => nudge(field, 1)}><Icon icon={faPlus} /></Button>
        {/snippet}
        <TextField
          bind:value={() => text(field), (v: string) => setText(field, v)}
          id={idOf(field)}
          type={inputType(field)}
          inputmode={mode(field)}
          autocomplete={field.type === 'code' ? 'one-time-code' : undefined}
          pattern={field.pattern}
          maxlength={field.maxLength}
          min={field.type === 'number' ? field.min : undefined}
          step={field.type === 'number' ? field.step : undefined}
          placeholder={field.placeholder}
          disabled={locked}
          error={flag(field)}
          oninput={(event: Event) => onNumberInput(field, event)}
          start={stepped(field) ? decrease : undefined}
          end={stepped(field) ? increase : undefined}
          class={field.type === 'code' ? '[&_input]:font-mono [&_input]:tracking-widest' : undefined}
          {...common(field)}
        />
      {/if}

      {#if errorOf(field)}
        <p role="alert" id={errorId(field)} data-testid="widget-field-error" class="break-words text-label-sm text-error">{errorOf(field)}</p>
      {:else if field.help}
        <p class="break-words text-label-sm text-on-surface-variant">{field.help}</p>
      {/if}
    </div>
  {/each}
</div>
