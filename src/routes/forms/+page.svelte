<script lang="ts">
  import {
    TextField, Select, Checkbox, Switch, FormField, DatePicker,
    Label, FormSelect, FormCheckbox, FormDatePicker,
    RadioGroup, Combobox, PhoneInput, DateRangePicker, RangeCalendar, ColorPicker, ColorPalette,
  } from '$lib/ui/forms';
  import { Button } from '$lib/ui/display';
  import { countryPhoneData } from 'phone';

  let text = $state('');
  let notes = $state('');
  let select = $state('');
  let checked = $state(false);
  let on = $state(true);
  let date = $state('');
  let fselect = $state('');
  let fchecked = $state(false);
  let fdate = $state('');
  let radio = $state('email');
  let radioDesc = $state('ask');
  let combo = $state('');
  let comboFree = $state('');
  let phone = $state('');
  let phoneIntl = $state('');
  let color = $state<string | null>(null);
  let range = $state({ start: '', end: '' });

  // RangeCalendar: дни 10–12 каждого месяца заняты, минимум две ночи.
  const today = new Date().toISOString().slice(0, 10);
  let stay = $state({ start: '', end: '' });
  let stayStart = $state<string | undefined>();
  const isBusy = (day: string) => ['10', '11', '12'].includes(day.slice(8));
  const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
  function stayDisabled(day: string): boolean {
    if (!stayStart || day < stayStart) return isBusy(day);
    if (day < addDays(stayStart, 2)) return true;
    // Выезд возможен, пока все ночи до него свободны; сам день выезда может быть занят.
    for (let night = stayStart; night < day; night = addDays(night, 1)) if (isBusy(night)) return true;
    return false;
  }

  // Настоящая таблица стран из пакета `phone` — ровно то, что передаёт кабинет.
  // `phone` тут dev-зависимость демо-площадки: сам кит остаётся без зависимостей,
  // страны всегда приходят от потребителя. Урезанная выборка в демо была враньём —
  // на ней «+81» не показывал Японию просто потому, что её не было в списке.
  const demoCountries = countryPhoneData;
</script>

<h1 class="text-headline-md mb-6">Forms</h1>

<div class="flex max-w-md flex-col gap-6">
  <TextField bind:value={text} label="Text field" placeholder="Type something…" />

  <!-- multiline: растёт с текстом от rows строк до maxRows, дальше прокрутка внутри. -->
  <TextField
    bind:value={notes}
    multiline
    rows={4}
    maxRows={8}
    maxlength={2000}
    label="Multiline text field"
    placeholder="Several lines of text…"
  />
  <p class="text-body-sm text-on-surface-variant">{notes.length} / 2000</p>

  <Select
    bind:value={select}
    label="Select"
    placeholder="Choose…"
    options={[
      { value: 'a', label: 'Option A' },
      { value: 'b', label: 'Option B' },
      { value: 'c', label: 'Option C' },
    ]}
  />

  <Select
    bind:value={select}
    label="Select (clearable)"
    placeholder="Any"
    clearable
    options={[
      { value: 'a', label: 'Option A' },
      { value: 'b', label: 'Option B' },
      { value: 'c', label: 'Option C' },
    ]}
  />

  <Checkbox bind:checked label="Accept terms" />
  <Switch bind:checked={on} label="Enabled" />

  <DatePicker bind:value={date} label="Date picker" placeholder="Pick a date" />

  <ColorPicker bind:value={color} defaultValue="#003580" label="Booking color" />
  <div class="flex items-start gap-4">
    <TextField bind:value={text} label="Text field" placeholder="Next to the field variant" class="flex-1" />
    <ColorPicker variant="field" bind:value={color} defaultValue="#003580" label="Color" class="flex-1" />
  </div>
  <ColorPalette bind:value={color} defaultValue="#003580" />
  <p class="text-body-sm text-on-surface-variant">Color value: {color ?? 'null (default)'}</p>

  <!-- FormField is a form-aware TextField wrapper (same props as TextField). -->
  <FormField label="FormField (TextField wrapper)" placeholder="Wrapped field" />

  <div class="flex flex-col gap-1">
    <Label text="Standalone Label" required for="standalone-input" />
    <TextField id="standalone-input" placeholder="Labelled via <Label for>" />
  </div>

  <FormSelect
    bind:value={fselect}
    label="FormSelect"
    placeholder="Choose…"
    options={[
      { value: 'x', label: 'Option X' },
      { value: 'y', label: 'Option Y' },
    ]}
  />

  <FormCheckbox bind:checked={fchecked} label="FormCheckbox" error={fchecked ? '' : 'You must accept'} />

  <FormDatePicker bind:value={fdate} label="FormDatePicker" placeholder="Pick a date" />

  <RadioGroup
    bind:value={radio}
    label="RadioGroup"
    options={[
      { value: 'email', label: 'Email' },
      { value: 'sms', label: 'SMS' },
      { value: 'push', label: 'Push' },
    ]}
  />

  <RadioGroup
    bind:value={radioDesc}
    label="RadioGroup (with descriptions)"
    options={[
      { value: 'ask', label: 'Ask every time', description: 'You confirm each action before it runs.' },
      { value: 'auto', label: 'Run automatically', description: 'Actions run without asking.' },
      { value: 'off', label: 'Off' },
    ]}
  />

  <Combobox
    bind:value={combo}
    label="Combobox (searchable, creatable, groups, row action)"
    creatable
    options={[
      { value: 'almaty', label: 'Almaty' },
      { value: 'astana', label: 'Astana' },
      { value: 'shymkent', label: 'Shymkent' },
      { value: 'berlin', label: 'Berlin', group: 'Custom' },
      { value: 'paris', label: 'Paris', group: 'Custom' },
    ]}
  >
    {#snippet itemTrailing(opt)}
      {#if opt.group}
        <Button variant="icon" size="sm" aria-label="Remove" onclick={() => alert(`remove ${opt.value}`)}>×</Button>
      {/if}
    {/snippet}
  </Combobox>

  <Combobox
    bind:value={comboFree}
    label="Combobox (freeSolo — typed text is the value)"
    freeSolo
    options={[
      { value: 'cash', label: 'Cash' },
      { value: 'card', label: 'Card' },
    ]}
  />

  <PhoneInput bind:value={phone} label="PhoneInput (legacy)" defaultCountryCode="+7" />

  <PhoneInput
    bind:value={phoneIntl}
    label="PhoneInput + countries"
    countries={demoCountries}
    trunkRule={{ prefix: '8', dialCode: '+7' }}
    placeholder="+7 701 123 4567"
  />

  <DateRangePicker bind:value={range} label="DateRangePicker" />

  <!-- RangeCalendar: гашение дней от выбранного заезда и подпись под числом. -->
  <div data-testid="demo-range-calendar">
    <RangeCalendar
      bind:value={stay}
      minValue={today}
      isDateDisabled={stayDisabled}
      dayLabel={(day) => (isBusy(day) ? undefined : '25 000')}
      onStartChange={(start) => (stayStart = start)}
    />
    <p class="text-body-sm text-on-surface-variant">{stay.start}→{stay.end} · start={stayStart ?? '—'}</p>
  </div>

  <p class="text-body-sm text-on-surface-variant">
    text=<code>{text}</code> · select=<code>{select}</code> ·
    checked=<code>{checked}</code> · on=<code>{on}</code> · date=<code>{date}</code> ·
    radio=<code>{radio}</code> · combo=<code>{combo}</code> · phone=<code>{phone}</code> ·
    phoneIntl=<code>{phoneIntl}</code> ·
    range=<code>{range.start}→{range.end}</code>
  </p>
</div>
