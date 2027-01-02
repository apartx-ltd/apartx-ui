import type { WidgetAction, WidgetBlock, WidgetViewData } from './types'

const card = (name: string, patch: Partial<WidgetViewData> = {}): WidgetViewData => ({
  schema: 1,
  name,
  layout: 'card',
  provenance: 'system',
  state: 'active',
  version: 1,
  blocks: [],
  actions: [],
  ...patch
})

const withBlock = (name: string, block: WidgetBlock): WidgetViewData =>
  card(name, { header: { title: 'Sample card' }, blocks: [block] })

/** A tiny inline picture, so the demo shows images without the network. */
const picture = (fill: string, w = 160, h = 90): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${fill}"/><circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 4}" fill="#ffffff" fill-opacity="0.6"/></svg>`)}`

const confirmAction: WidgetAction = { id: 'confirm', label: 'Confirm', style: 'primary', kind: 'submit' }
const declineAction: WidgetAction = { id: 'decline', label: 'Decline', style: 'secondary', kind: 'submit' }

const choiceOptions = [
  { id: 'a', label: 'Item A', description: 'First option', price: { value: 12000, currency: 'USD' } },
  { id: 'b', label: 'Item B', description: 'Second option', price: { value: 18000, currency: 'USD' } },
  { id: 'c', label: 'Item C', description: 'Third option', disabled: true }
]

/** Five picture tiles: more than any card is wide. */
const carouselOptions = [
  { id: 'a', label: 'Item A', description: 'First option', price: { value: 12000, currency: 'USD' }, imageUrl: picture('#8a7fb5', 160, 120) },
  { id: 'b', label: 'Item B with a long name', description: 'Second option', price: { value: 18000, currency: 'USD' }, imageUrl: picture('#c08a5a', 160, 120) },
  { id: 'c', label: 'Item C', description: 'Third option', price: { value: 21000, currency: 'USD' }, imageUrl: picture('#5f8f7a', 160, 120) },
  { id: 'd', label: 'Item D', description: 'Fourth option', price: { value: 24000, currency: 'USD' }, imageUrl: picture('#7c9cbf', 160, 120) },
  { id: 'e', label: 'Item E', description: 'Fifth option', price: { value: 30000, currency: 'USD' }, imageUrl: picture('#b56f7a', 160, 120) }
]

const stateCard = (state: WidgetViewData['state'], patch: Partial<WidgetViewData> = {}): WidgetViewData => {
  const editable = state === 'active' || state === 'failed'
  const closed = state === 'expired' || state === 'cancelled'
  return card(`state_${state}`, {
    state,
    header: { title: 'Sample card', subtitle: 'Two buttons', badge: { text: state, tone: 'neutral' } },
    blocks: [
      { type: 'text', alt: 'Description', text: 'Please review the details below.' },
      { type: 'rows', alt: 'Details', rows: [{ label: 'Item A', value: 'First' }, { label: 'Total', value: { money: { value: 54100, currency: 'USD' } }, total: true }] },
      { type: 'fields', alt: 'Form', key: 'form', readonly: !editable, fields: [{ key: 'note', type: 'text', label: 'Note', value: 'Sample' }] }
    ],
    actions: closed ? [] : [confirmAction, declineAction],
    ...patch
  })
}

const longText = 'A long text value that must wrap and never overflow the card container width'

export const widgetFixtures: Record<string, WidgetViewData> = {
  text: withBlock('text', { type: 'text', alt: 'Text', text: 'Plain text of the card.' }),
  rows: withBlock('rows', {
    type: 'rows',
    alt: 'Rows',
    rows: [
      { label: 'Item A', value: 'First' },
      { label: 'Date', value: { date: '2026-12-10' } },
      { label: 'Total', value: { money: { value: 54100, currency: 'USD' } }, total: true }
    ]
  }),
  table: withBlock('table', {
    type: 'table',
    alt: 'Table',
    columns: [{ key: 'name', label: 'Name' }, { key: 'price', label: 'Price', align: 'end' }],
    rows: [
      { name: 'Item A', price: { money: { value: 1000, currency: 'USD' } } },
      { name: 'Item B', price: { money: { value: 2500, currency: 'USD' } } }
    ]
  }),
  table_more: withBlock('table_more', {
    type: 'table',
    alt: 'Table',
    key: 'items',
    columns: [{ key: 'name', label: 'Name' }, { key: 'qty', label: 'Qty', align: 'end' }],
    rows: [{ name: 'Item A', qty: '1' }, { name: 'Item B', qty: '2' }, { name: 'Item C', qty: '3' }],
    more: { count: 5, actionId: 'items_more' }
  }),
  steps: withBlock('steps', {
    type: 'steps',
    alt: 'Steps',
    tz: 'Asia/Almaty',
    steps: [
      { label: 'Step one', state: 'done', at: '2026-12-10T09:00:00Z' },
      { label: 'Step two', state: 'active', eta: '2026-12-10T12:00:00Z' },
      { label: 'Step three', state: 'pending' },
      { label: 'Step four', state: 'delayed' },
      { label: 'Step five', state: 'failed' }
    ],
    progress: 40
  }),
  metrics: withBlock('metrics', {
    type: 'metrics',
    alt: 'Metrics',
    metrics: [{ key: 'a', label: 'Metric A', value: '120', delta: '+5%' }, { key: 'b', label: 'Metric B', value: '8' }],
    series: { values: [1, 3, 2, 5, 4], reference: [2, 2, 3, 3, 4], ariaLabel: 'Trend' }
  }),
  files: withBlock('files', {
    type: 'files',
    alt: 'Files',
    files: [
      { fileId: 'f1', name: 'document-a.pdf', mime: 'application/pdf', sizeBytes: 245000, pages: 3, url: 'https://example.com/a.pdf' },
      { fileId: 'f2', name: 'image-b.png', mime: 'image/png', sizeBytes: 90000, thumbUrl: picture('#7c9cbf', 40, 40) }
    ]
  }),
  code: withBlock('code', { type: 'code', alt: 'Code', code: '482 193', secret: true }),
  person: withBlock('person', { type: 'person', alt: 'Person', name: 'Person A', role: 'Role A', initials: 'PA' }),
  media: withBlock('media', { type: 'media', alt: 'Image', url: picture('#5f8f7a'), caption: 'Caption' }),
  map: card('map', {
    schema: 2,
    header: { title: 'Sample card' },
    blocks: [{ type: 'map', alt: 'Office on the map', lat: 43.238949, lng: 76.889709, title: 'Abay Ave 1, Almaty', zoom: 16 }]
  }),
  chart_bar: withBlock('chart_bar', {
    type: 'chart',
    alt: '1 Jan: 120,000 KZT; 2 Jan: 90,000 KZT; … 14 Jan: 205,000 KZT',
    kind: 'bar',
    labels: Array.from({ length: 14 }, (_, i) => `${i + 1} Jan`),
    series: [{ label: 'Revenue', values: [120000, 90000, 0, 45000, 160000, 210000, 185000, 130000, 95000, 110000, 60000, 175000, 240000, 205000] }],
    unit: 'KZT'
  }),
  chart_line_area: withBlock('chart_line_area', {
    type: 'chart',
    alt: 'Nights by week: 41, 48, 55, 52, 64, 70',
    kind: 'line',
    area: true,
    stacked: true,
    labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5', 'Week 6'],
    series: [
      { label: 'Item A', values: [20, 22, 27, 25, 30, 31] },
      { label: 'Item B', values: [12, 15, 14, 16, 19, 22] },
      { label: 'Item C', values: [9, 11, 14, 11, 15, 17] }
    ],
    unit: 'nights'
  }),
  chart_stacked: withBlock('chart_stacked', {
    type: 'chart',
    alt: 'Revenue by month: October 1,240,000 KZT, November 1,420,000 KZT, December 1,905,000 KZT',
    kind: 'bar',
    stacked: true,
    labels: ['October', 'November', 'December'],
    series: [
      { label: 'Direct', values: [540000, 610000, 820000] },
      { label: 'Channels', values: [480000, 560000, 735000] },
      { label: 'Extras', values: [220000, 250000, 350000] }
    ],
    unit: 'KZT'
  }),
  chart_horizontal: withBlock('chart_horizontal', {
    type: 'chart',
    alt: 'Revenue: A label of 20 chars. 1,905,000 KZT, Item B 1,420,000 KZT, Item C 1,240,000 KZT, Item D 310,000 KZT',
    kind: 'bar',
    horizontal: true,
    labels: ['A label of 20 chars.', 'Item B', 'Item C', 'Item D'],
    series: [{ label: 'Revenue', values: [1905000, 1420000, 1240000, 310000] }],
    unit: 'KZT'
  }),
  chart_horizontal12: withBlock('chart_horizontal12', {
    type: 'chart',
    alt: 'Revenue of twelve items: from 1,905,000 KZT (North building, 1) to 120,000 KZT (South building, 12)',
    kind: 'bar',
    horizontal: true,
    labels: [
      'North building, 1', 'North building, 2', 'North building, 3', 'North building, 4', 'West building, no. 5', 'West building, no. 6',
      'West building, no. 7', 'East building, no. 8', 'East building, no. 9', 'East building, 10', 'South building, 11', 'South building, 12'
    ],
    series: [{ label: 'Revenue', values: [1905000, 1740000, 1580000, 1420000, 1240000, 1100000, 960000, 810000, 640000, 480000, 310000, 120000] }],
    unit: 'KZT'
  }),
  chart_mixed: withBlock('chart_mixed', {
    type: 'chart',
    alt: 'Revenue by quarter: 120,000, 90,000, 160,000, 210,000 KZT; the average grows from 100,000 to 145,000 KZT',
    kind: 'bar',
    labels: ['Q1', 'Q2', 'Q3', 'Q4'],
    series: [
      { label: 'Revenue', values: [120000, 90000, 160000, 210000] },
      { label: 'Average', values: [100000, 110000, 125000, 145000], kind: 'line' }
    ],
    unit: 'KZT'
  }),
  chart_pie: withBlock('chart_pie', {
    type: 'chart',
    alt: 'Twelve shares of the total, the largest is Item A: 18 %',
    kind: 'pie',
    labels: ['Item A', 'Item B', 'Item C', 'Item D', 'Item E', 'Item F', 'Item G', 'A label of 20 chars.', 'Item I', 'Item J', 'Item K', 'Other'],
    series: [{ label: 'Share', values: [18, 14, 12, 10, 9, 8, 7, 6, 5, 4, 4, 3] }],
    unit: '%'
  }),
  chart_radar: withBlock('chart_radar', {
    type: 'chart',
    alt: 'Ratings of two items by five criteria',
    kind: 'radar',
    labels: ['Cleanliness', 'Location', 'Comfort', 'Price', 'Service'],
    series: [{ label: 'Item A', values: [9, 7, 8, 6, 9] }, { label: 'Item B', values: [6, 9, 7, 8, 5] }]
  }),
  chart_scatter: withBlock('chart_scatter', {
    type: 'chart',
    alt: 'Item A: 6 points; Item B: 5 points',
    kind: 'scatter',
    series: [
      { label: 'Item A', points: [{ x: 1, y: 42000 }, { x: 2, y: 39000 }, { x: 3, y: 36500 }, { x: 5, y: 33000 }, { x: 7, y: 30000 }, { x: 14, y: 24000 }] },
      { label: 'Item B', points: [{ x: 1, y: 28000 }, { x: 2, y: 27500 }, { x: 4, y: 24000 }, { x: 9, y: 19000 }, { x: 12, y: 17500 }] }
    ],
    unit: 'KZT'
  }),
  chart_doughnut: withBlock('chart_doughnut', {
    type: 'chart',
    alt: 'Direct: 52 %, Channels: 33 %, Other: 15 %',
    kind: 'doughnut',
    labels: ['Direct', 'Channels', 'Other'],
    series: [{ label: 'Share', values: [52, 33, 15] }],
    unit: '%'
  }),
  chart_polar: withBlock('chart_polar', {
    type: 'chart',
    alt: 'Nights by quarter: 120, 180, 240, 150',
    kind: 'polarArea',
    labels: ['Q1', 'Q2', 'Q3', 'Q4'],
    series: [{ label: 'Nights', values: [120, 180, 240, 150] }]
  }),
  chart_bubble: withBlock('chart_bubble', {
    type: 'chart',
    alt: 'Item A: 2 points; Item B: 2 points',
    kind: 'bubble',
    series: [
      { label: 'Item A', points: [{ x: 1, y: 42000, r: 6 }, { x: 4, y: 30000, r: 14 }] },
      { label: 'Item B', points: [{ x: 2, y: 25000, r: 10 }, { x: 5, y: 38000, r: 8 }] }
    ],
    unit: 'KZT'
  }),
  choice_chips: withBlock('choice_chips', { type: 'choice', alt: 'Choice', key: 'pick', variant: 'chips', options: choiceOptions, selected: ['a'] }),
  choice_list: withBlock('choice_list', {
    type: 'choice',
    alt: 'Choice',
    key: 'pick',
    variant: 'list',
    multi: true,
    min: 1,
    max: 2,
    options: [
      { ...choiceOptions[0], blocks: [{ type: 'text', alt: 'Note', text: 'Extra details' }] },
      choiceOptions[1],
      choiceOptions[2]
    ],
    selected: []
  }),
  choice_carousel: withBlock('choice_carousel', {
    type: 'choice',
    alt: 'Choice',
    key: 'pick',
    variant: 'carousel',
    options: [
      { ...choiceOptions[0], imageUrl: picture('#8a7fb5', 160, 120) },
      { ...choiceOptions[1], imageUrl: picture('#c08a5a', 160, 120) }
    ]
  }),
  choice_carousel_many: card('choice_carousel_many', {
    header: { title: 'Sample card' },
    blocks: [{ type: 'choice', alt: 'Choice', key: 'pick', variant: 'carousel', options: carouselOptions }],
    actions: [confirmAction]
  }),
  // Text-only tiles, filled to their right edge, and a strip where one tile has no picture.
  choice_carousel_plain: card('choice_carousel_plain', {
    header: { title: 'Sample card' },
    blocks: [{
      type: 'choice', alt: 'Choice', key: 'pick', variant: 'carousel',
      options: carouselOptions.map(({ imageUrl: _, ...option }) => ({ ...option, description: 'A description that fills the tile over several lines' }))
    }],
    actions: [confirmAction]
  }),
  choice_carousel_mixed: card('choice_carousel_mixed', {
    header: { title: 'Sample card' },
    blocks: [{
      type: 'choice', alt: 'Choice', key: 'pick', variant: 'carousel',
      options: carouselOptions.map((option) => (option.id === 'c'
        ? { ...option, imageUrl: undefined, description: 'No picture here: a description that fills the whole tile, line after line, down to its price' }
        : option))
    }],
    actions: [confirmAction]
  }),
  // The answered card: the choice is locked and the picked tile is the last one, past the edge of the strip.
  choice_carousel_done: card('choice_carousel_done', {
    state: 'done',
    header: { title: 'Sample card' },
    blocks: [{ type: 'choice', alt: 'Choice', key: 'pick', variant: 'carousel', readonly: true, options: carouselOptions, selected: ['e'] }],
    result: { text: 'Done', tone: 'success' }
  }),
  // The server allows at most 5 fields in a block: the field types are split over two cards.
  fields: withBlock('fields', {
    type: 'fields',
    alt: 'Form',
    key: 'form',
    fields: [
      { key: 'name', type: 'text', label: 'Name', required: true, placeholder: 'Name' },
      { key: 'note', type: 'textarea', label: 'Note', maxLength: 200 },
      { key: 'qty', type: 'number', label: 'Quantity', value: 1, step: 1, min: 1 },
      { key: 'phone', type: 'phone', label: 'Phone' },
      { key: 'email', type: 'email', label: 'Email' }
    ]
  }),
  fields_more: withBlock('fields_more', {
    type: 'fields',
    alt: 'Form',
    key: 'form',
    fields: [
      { key: 'code', type: 'code', label: 'Code', pattern: '^\\d{6}$' },
      { key: 'flag', type: 'toggle', label: 'Option', help: 'Hint', price: { value: 500, currency: 'USD' } },
      { key: 'kind', type: 'select', label: 'Kind', options: [{ id: 'x', label: 'Kind X' }, { id: 'y', label: 'Kind Y' }] },
      { key: 'period', type: 'dateRange', label: 'Period' }
    ]
  }),
  upload: withBlock('upload', {
    type: 'upload',
    alt: 'Upload',
    key: 'docs',
    minFiles: 1,
    maxFiles: 3,
    accept: ['image/*', 'application/pdf'],
    maxMb: 10,
    hints: ['Hint one', 'Hint two'],
    files: [
      { fileId: 'u1', name: 'file-a.pdf', mime: 'application/pdf', sizeBytes: 120000, status: 'uploaded' },
      { fileId: 'u2', name: 'file-b.png', mime: 'image/png', status: 'uploading', progress: 0.4 },
      { fileId: 'u3', name: 'file-c.png', mime: 'image/png', status: 'failed', error: 'Too large' }
    ]
  }),
  section: withBlock('section', {
    type: 'section',
    alt: 'Section',
    title: 'More details',
    collapsed: true,
    blocks: [
      { type: 'text', alt: 'Text', text: 'Hidden text' },
      { type: 'rows', alt: 'Rows', rows: [{ label: 'Item A', value: 'First' }] },
      { type: 'fields', alt: 'Form', key: 'extra', fields: [{ key: 'note', type: 'text', label: 'Note' }] }
    ]
  }),

  state_active: stateCard('active'),
  state_processing: stateCard('processing', { actions: [{ ...confirmAction, disabled: true }, { ...declineAction, disabled: true }] }),
  state_done: stateCard('done', { result: { text: 'Done', tone: 'success', items: [{ label: 'Step one', state: 'done' }] } }),
  state_failed: stateCard('failed', { result: { text: 'Failed', tone: 'danger', items: [{ label: 'Step one', state: 'failed' }] } }),
  state_expired: stateCard('expired'),
  state_cancelled: stateCard('cancelled'),

  line: card('line', { layout: 'line', header: { title: 'Item A' }, result: { text: 'Done', tone: 'success' }, state: 'done' }),
  provenance_system: card('provenance_system', { provenance: 'system', header: { title: 'System card' }, blocks: [{ type: 'text', alt: 'Text', text: 'From the system.' }] }),
  provenance_agent: card('provenance_agent', { provenance: 'agent', header: { title: 'Agent card' }, blocks: [{ type: 'text', alt: 'Text', text: 'From the agent.' }] }),
  provenance_user: card('provenance_user', { provenance: 'user', header: { title: 'User card' }, blocks: [{ type: 'text', alt: 'Text', text: 'From the user.' }] }),

  field_errors: card('field_errors', {
    header: { title: 'Form with errors' },
    blocks: [{
      type: 'fields',
      alt: 'Form',
      key: 'form',
      fields: [
        { key: 'name', type: 'text', label: 'Name', required: true, error: 'Required' },
        { key: 'email', type: 'email', label: 'Email', value: 'bad', error: 'Invalid email' }
      ]
    }],
    actions: [confirmAction]
  }),

  unknown_block: card('unknown_block', {
    header: { title: 'Unknown block' },
    blocks: [
      { type: 'text', alt: 'Text', text: 'Known block.' },
      { type: 'hologram', alt: 'Alternative text of an unknown block' }
    ],
    actions: [confirmAction]
  }),
  future_schema: card('future_schema', {
    schema: 3,
    header: { title: 'Future card' },
    blocks: [
      { type: 'text', alt: 'Text', text: 'Known block.' },
      { type: 'slider', alt: 'Alternative text of an input block', key: 'level' }
    ],
    actions: [confirmAction]
  }),

  future_schema_display: card('future_schema_display', {
    schema: 3,
    header: { title: 'Future card' },
    blocks: [
      { type: 'text', alt: 'Text', text: 'Known block.' },
      { type: 'hologram', alt: 'Alternative text of a display block' }
    ],
    actions: [confirmAction]
  }),

  navigation: card('navigation', {
    header: { title: 'Navigation' },
    blocks: [{ type: 'text', alt: 'Text', text: 'Links and pages.' }],
    actions: [
      { id: 'site', label: 'Open site', style: 'secondary', kind: 'link', url: 'https://example.com/page' },
      { id: 'page', label: 'Open page', style: 'secondary', kind: 'route', route: 'items/a' },
      { id: 'details', label: 'Details', style: 'ghost', kind: 'open' }
    ]
  }),
  timer: card('timer', {
    header: { title: 'Timed card' },
    blocks: [{ type: 'text', alt: 'Text', text: 'Answer before the deadline.' }],
    timer: { until: '2030-01-01T02:14:00.000Z', label: 'Time left' },
    actions: [confirmAction]
  }),

  danger_confirm: card('danger_confirm', {
    header: { title: 'Dangerous action' },
    blocks: [{ type: 'text', alt: 'Text', text: 'This cannot be undone.' }],
    actions: [
      { id: 'remove', label: 'Remove', style: 'danger', kind: 'submit', confirm: { title: 'Remove item?', body: 'This cannot be undone.' } },
      { id: 'keep', label: 'Keep', style: 'secondary', kind: 'submit' }
    ]
  }),
  action_options: card('action_options', {
    header: { title: 'Action with options' },
    blocks: [{ type: 'text', alt: 'Text', text: 'Pick a variant.' }],
    actions: [
      { id: 'send', label: 'Send', style: 'primary', kind: 'submit', options: [{ id: 'now', label: 'Now' }, { id: 'later', label: 'Later' }] },
      { id: 'skip', label: 'Skip', style: 'ghost', kind: 'submit' }
    ]
  }),

  long_content: card('long_content', {
    header: { title: longText, subtitle: longText },
    blocks: [
      {
        type: 'table',
        alt: 'Wide table',
        columns: [
          { key: 'a', label: 'Column A' },
          { key: 'b', label: 'Column B' },
          { key: 'c', label: 'Column C', align: 'end' },
          { key: 'd', label: 'Column D', align: 'end' }
        ],
        rows: [{ a: longText, b: 'Value', c: '12', d: { money: { value: 123456789012, currency: 'USD' } } }]
      },
      { type: 'rows', alt: 'Rows', rows: [{ label: longText, value: { money: { value: 9876543210987, currency: 'KZT' } }, total: true }] }
    ],
    actions: [
      { id: 'long', label: 'A primary button label long enough to wrap', style: 'primary', kind: 'submit' },
      { id: 'other', label: 'Other', style: 'secondary', kind: 'submit' }
    ]
  })
}
