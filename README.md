# apartx-ui

ApartX Svelte 5 UI Kit — a themeable component library shared across
ApartX front-ends (`apartx-admin`, and in future `apartx-cabinet` /
`apartx-spaces`).

- **Svelte 5** (runes throughout: `$props`/`$state`/`$derived`/`$effect`, snippets)
- **Tailwind CSS v4** with a semantic design-token system
- **Source-based, no build step** — consumers compile the raw `.svelte`/`.ts`
  sources directly through their own bundler (Meteor + rspack, Vite, etc.). The
  repo ships no compiled artifacts; `package.json` `exports` point at sources.

This repo also contains a SvelteKit **demo / playground** (`src/routes`) so the
components can be developed and reviewed in isolation.

## Layout

```
src/
├── lib/                      # === the library (what consumers import) ===
│   ├── index.ts              # main barrel — all components + utils
│   ├── ui/
│   │   ├── structure/        # Page, Header, Content, Footer, Toolbar, Title,
│   │   │                     #   BackButton, Searchbar, Segment, SplitPane,
│   │   │                     #   ResizablePanes, Menu, DrawerButton
│   │   ├── display/          # Button, Icon, Badge, Card, Callout, Chip, Avatar, Tabs,
│   │   │                     #   WorkTabs, Separator, Progress, Skeleton, Loading, Fab,
│   │   │                     #   Link, Accordion, AccordionItem, PopoverJson, Text
│   │   ├── data/             # List, Item, ListHeader, DataTable, Pagination, Tree
│   │   ├── forms/            # TextField, Select, Checkbox, Switch, FormField,
│   │   │                     #   DatePicker, createForm
│   │   ├── overlays/         # Dialog, ConfirmDialog (+ confirm service),
│   │   │                     #   Drawer, Tooltip, DropdownMenu, ToasterMount
│   │   └── utils/            # cn, date
│   ├── hooks/                # useMobile, useDebounce, useLocalStorage,
│   │                         #   useDisclosure, useSearchQuery
│   ├── scanner/              # QrScanner — камера + видоискатель, onScan(text), paused;
│   │                         #   subpath apartx-ui/scanner, jsqr — optional peer
│   ├── code/                 # CodeEditor, CodeDiff (CodeMirror 6);
│   │                         #   subpath apartx-ui/code, not in the main barrel
│   ├── terminal/             # Terminal (xterm.js 6);
│   │                         #   subpath apartx-ui/terminal, not in the main barrel
│   ├── theme/                # applyTheme, generateTokens (runtime palette)
│   └── styles/               # tokens.css (@theme), typescale.css
└── routes/                   # === demo playground (not published) ===
```

## Demo

```bash
npm install
npm run dev        # http://localhost:5173 — one route per category
npm run build      # production build of the demo (also validates compilation)
npm run check      # svelte-check
```

## Consuming the kit (source-based via git submodule)

Add as a submodule in the consumer repo and point a path alias at `src/lib`:

```bash
git submodule add https://github.com/apartx-ltd/apartx-ui.git apartx-ui
```

Then import from the main barrel or a category subpath:

```svelte
<script>
  import { Button, Dialog } from 'apartx-ui';
  // or, tree-friendly: import { Button } from 'apartx-ui/display';
</script>
```

The consumer's bundler must:

1. Compile `.svelte` / `.svelte.ts` from the submodule (do **not** exclude it
   from the svelte loader rule).
2. Resolve the `apartx-ui` alias to `apartx-ui/src/lib` (and the subpaths).
3. Scan the submodule for Tailwind classes — add to the app's `app.css`:
   `@source '../../apartx-ui/src/lib/**/*.{svelte,ts}';`
4. Import the kit stylesheet barrel once (after `@import 'tailwindcss'`):
   `@import 'apartx-ui/styles';`. Import the barrel, not individual files —
   it carries tokens, typescale, role aliases, utilities and animations, and
   picks up anything added later. Cherry-picking silently drops whatever the
   list misses (`<Text>` renders unstyled without `typography-roles.css`).

`bits-ui`, `svelte`, and `svelte-fa` are **peer dependencies** — keep a single
version across the consumer and the kit (a second `bits-ui` instance breaks
Dialog/DatePicker/Accordion context).

### Theming

The kit ships a neutral ApartX-blue fallback palette in `styles/tokens.css`.
To rebrand at runtime, call `applyTheme(seedHex)` once near app start; it
generates the full palette from a seed and sets the `--theme-*` CSS variables.

### Typography — `<Text>` and the `text-<role>` aliases

Text is described by a **role**, not by a hand-picked "scale + colour" pair:

```svelte
<script>
  import { Text } from 'apartx-ui/display';
</script>

<Text role="hint">Verify your phone or email first</Text>
<Text role="caption" tone="error" as="span">That code has expired</Text>

<p class="text-hint">…</p>   <!-- where the component is inconvenient -->
```

Roles (tag · scale · default tone; unmarked = the default `on-surface`):
`page-title` (h1 · headline-md), `section-title` (h2 · title-lg),
`group-title` (h3 · title-md), `item-title` (div · title-md), `item-subtitle`
(div · title-sm · muted), `body` (p · body-lg), `hint` (p · body-md · muted),
`caption` (p · body-sm · muted), `action` (span · label-lg), `label` (span ·
label-md · muted), `overline` (span · label-sm · muted).

Tones: `default`, `muted`, `inherit`, `primary`, `secondary`, `tertiary`,
`error`, `success`, `warning`. Use `tone="inherit"` for text on a coloured
surface (`bg-* text-on-*` on the container) — the colour is inherited rather
than repeated on every child.

`role` is **required**: there is no dominant role, and a silent default would
mask a forgotten choice. `as` overrides the role's tag; a `tone` prop or a bare
utility class always wins over the alias, because the aliases are authored into
`@layer components` and utilities outrank them.

The aliases live in `styles/typography-roles.css` (pulled in by the
`apartx-ui/styles` barrel); the role list itself is `ui/utils/typography.ts`.

Not to be confused with `structure/Title` — that is the toolbar heading
(truncating, for the header slot), not a text role. For a page heading inside
the content use `<Text role="page-title">`.

### Callout — "action needed" on a page

A tonal container with an optional icon, a title, an explanation and stacked
full-width actions. Use it instead of a hand-coloured `Card` with a heading, a
paragraph and a button:

```svelte
<Callout icon={faIdCard} title="Self check-in" data-testid="checkin-callout">
  Verify your identity before arrival.
  {#snippet actions()}<Button variant="filled">Start check-in</Button>{/snippet}
</Callout>
<Callout tone="error" title="Cancelled" />
```

`tone` is an M3 container pair — `primary` (default), `secondary`, `tertiary`,
`error` — so text and icon always contrast the fill and follow the brand theme.
The title renders as `<Text role="group-title" as="h3">`, the body as
`<Text role="hint">`, both with `tone="inherit"`. `title` accepts a string or a
snippet; extra attributes (`data-testid`, `role`) land on the root.

### Code — `CodeEditor` and `CodeDiff`

Import them from `apartx-ui/code`: CodeMirror stays out of the main barrel. The packages the host installs
are listed in `docs/consuming.md` §2.

```svelte
<script>
  import { CodeDiff, CodeEditor } from 'apartx-ui/code';
</script>

<CodeEditor bind:value={text} language="json" label="Settings" error={problem} />

<div class="h-96">
  {#key file.id}
    <CodeEditor bind:value={file.text} language="yaml" size="fill" label={file.name} />
  {/key}
</div>

<div class="h-96"><CodeDiff original={saved} value={text} language="yaml" /></div>
```

- `size="field"` (default) is a form field that grows from `minLines` to `maxLines`; `size="fill"` takes the whole
  parent, with line numbers, folding and search. In `fill` the label is only the accessible name and **`error` is
  ignored**: show the message next to the editor. `Tab` leaves a field, and indents in `fill` (`Esc`, then `Tab` leaves).
- A different `value` from the host is a new document and starts a new undo history. Two documents with the same
  text cannot be told apart by value, so switching documents needs `{#key id}` — otherwise they share the history.
- The first edit turns every CRLF into LF. To answer "has it changed?", compare with the original text brought to LF.
- Inside a dialog a `fill` editor keeps `Tab` and the first `Esc` to itself, and so does an `Esc` that closes the
  search panel; a second `Esc` within two seconds reaches the host and closes the dialog.
- A document with a line over 10 000 characters is shown without soft wrap. Format minified JSON before showing it:
  in lines over about 200 000 characters a scrollbar jump can show a blank area. `JSON.parse` with `JSON.stringify`
  changes the data, so it will not do for a document that is saved (`docs/consuming.md` §2).
- `CodeDiff` is read-only: two columns, or one on a narrow screen (`layout="auto"`). Line endings are not compared.
  Collapsed unchanged lines open with a click only, not from the keyboard.

### Tree — `Tree`

```svelte
<Tree {nodes} label="Files" bind:expanded bind:selected onLoad={load} onActivate={(node) => open(node.id)} />
```

```js
let nodes = $state([{ id: 'docs', label: 'Documents', expandable: true }]); // $state: load() changes nodes in place

async function load({ id }) {
  const node = find(id);          // the host's own lookup in `nodes`
  node.state = 'loading';
  try {
    node.children = await fetchChildren(id); // [] — loaded and empty
    node.state = undefined;
  } catch {
    node.state = 'error';         // the tree shows Retry
  }
}
```

The host owns the data and sets the node's `state`; the tree only asks. `onLoad` is called once per opening of a
node that has `expandable: true` and no `children`, also when it is open from the start; Retry asks again. A click
selects (`onSelect`), a double click or Enter activates (`onActivate`). A node with `selectable: false` is only a
heading: a click, Enter and Space open and close it, and `onActivate` never fires. There is no virtualization: the
tree is meant for about a thousand visible rows.

### Resizable panes — `ResizablePanes`

```svelte
<script>
  import { ResizablePanes } from 'apartx-ui/structure';
  import { useLocalStorage } from 'apartx-ui/hooks';

  const sizes = useLocalStorage('main-panes', {});
  const panes = [
    { id: 'list', label: 'List', size: 240, min: 160 },
    { id: 'main', flex: true, min: 320 },
  ];
</script>

<ResizablePanes {panes} bind:sizes={sizes.current}>
  {#snippet pane(id)}
    {#if id === 'list'}<Files />{:else}<Document />{/if}
  {/snippet}
</ResizablePanes>
```

Exactly one pane has `flex` and takes the rest; the parent must have a height. **The host saves `sizes` itself** —
they are what the user chose, in pixels; when the window is too small the panes are shown narrower and `sizes` stay
as they were. **A pane clips its content**; scrolling belongs to the content, so wrap a tree or a list in
`<div class="h-full overflow-auto">`. The component is a stacking context: a `fixed` overlay inside a pane that is not
portaled stacks within it, below whatever the page puts above the component.

### Work tabs — `WorkTabs`

```svelte
<WorkTabs
  items={tabs}
  value={active}
  label="Open files"
  onValueChange={(value) => (active = value)}
  onPin={pin}
  onClose={close}
/>
```

The strip draws the tabs and reports clicks; **the host decides everything** — whether there is one preview tab, how
many tabs are allowed, whether to ask before closing a `dirty` one. A tab without `pinned` is a preview, in italics.
`onPin` fires only for a preview tab: on a double click, and on Enter when the tab is already active; the host then
sets `pinned`. Without `onClose` there are no close buttons. When the host closes the active tab, it changes `items`
and `value` together, in one update: otherwise focus goes to the first tab and stays there.

The close button sits inside the `tablist`, next to its tab; strict ARIA checkers may report it. From the keyboard
`Delete` closes the tab. Right-to-left is not supported.

### Terminal — `Terminal`

Import it from `apartx-ui/terminal`; xterm.js is loaded in the browser on mount. The parent must have a height.

```svelte
<script>
  import { Terminal } from 'apartx-ui/terminal';
  let term;

  async function show(stream) {
    for await (const part of stream) await term.write(part); // Uint8Array or string
  }
</script>

<div class="h-96">
  <Terminal bind:this={term} label="Shell" onData={send} onResize={({ cols, rows }) => resize(cols, rows)} />
</div>
```

- **Always await `write()`.** It resolves when the part has been processed, so fast output does not pile up; it
  rejects when more than 50 MB is waiting.
- `disabled` is a finished session or a read-only view: the output keeps coming and scrolls, but `onData` is silent.
  That includes the terminal's automatic replies, so a program that queries the terminal gets no answer.
- `Tab` goes to the program and does not leave the terminal (unless it is `disabled`), so the host must give keyboard
  users its own way out: a shortcut, for example. The output is not available to screen readers.
- On a touch screen a one-finger swipe acts as the mouse wheel: it scrolls the scrollback, and a full-screen program
  gets what the wheel would send it. A row of keys (Esc, Tab, Ctrl, arrows) appears under the terminal (`keyRow`).
- Methods: `write`, `clear`, `focus`, `getSize`. Links in the output do not open: the output is not trusted.

### Navigation — router-agnostic

The kit never owns routing. Instead a host adapts its router to the `Navigator`
contract (`apartx-ui/navigation`) and injects it once near the Svelte root.
Nav-aware components (`<Link>`, …) consume it; without it they degrade to native
`<a href>`.

```svelte
<script>
  import { setNavigator, matchActive, type Navigator } from 'apartx-ui/navigation';
  import { goto } from '$app/navigation';   // or your router
  import { page } from '$app/state';

  const navigator: Navigator = {
    push: (href) => goto(href),
    replace: (href) => goto(href, { replaceState: true }),
    back: () => history.back(),
    get current() {
      return { pathname: page.url.pathname, search: page.url.search, hash: page.url.hash };
    },
    isActive: (href, opts) => matchActive(page.url.pathname, href, opts),
  };
  setNavigator(navigator);
</script>
```

`<Link>` also accepts a per-instance `navigate` prop override.

### Page transitions — `<PageTransition>`

Animate view changes without owning routing — pass a `key` that changes per
route. Respects `prefers-reduced-motion`.

```svelte
<script>
  import { PageTransition } from 'apartx-ui/navigation';
  import { page } from '$app/state';
</script>

<PageTransition key={page.url.pathname}>
  {@render children()}
</PageTransition>
```

**`slideStyle`** (`'auto' | 'ios' | 'shared-axis'`, default `'auto'`) chooses the mobile
slide: `ios` is a full-width opaque push; `shared-axis` is a short Material slide with a
content fade. `'auto'` resolves by OS (iOS → `ios`, Android/other → `shared-axis`).
Orthogonal to `mode`; ignored on desktop (always crossfades). Accepts a `() => SlideStyle`
function, resolved lazily per navigation like `direction`.

### VirtualRouter and `configureNav`

`<VirtualRouter hashParam prefix?>` routes a **subtree** (a side panel, say) by the
`#<hashParam>=<path>` pair of the real URL, while the rest of the app keeps routing by
the real pathname. Nested `<Router>`/`<Route>`/`useRouter()` read the virtual path;
`push`/`replace`/`back` rewrite only that fragment pair (other pairs and the pathname are
untouched) and go through the real router. `prefix` is the base the subtree's routes are
declared under (`/accounts`); it is not written into the fragment.

Fragment format: `#key=value&key2=value2`. Values stay readable (`#panel=/accounts/42?tab=1`);
only `%`, `&` and `#` are percent-escaped. Helpers: `parseHashParams`, `formatHashParams`,
`splitUrl`, `withHashParams(url, { key: value | null })`.

`configureNav({ keepHash, intercept })` is an optional, global hook on `navigate`/`replace`.
Without a call, navigation behaves exactly as before. Each call **replaces** the previous
config wholesale (keys you omit are dropped, not kept).

- `keepHash: string[]` — fragment pairs carried over from the current URL onto a target
  that doesn't set them (so the panel survives ordinary page navigation). Per call, opt out
  with `{ keepHash: false }`: `navigate(to, { keepHash: false })`,
  `useRouter().push/replace(url, { keepHash: false })` — `intercept` still runs. Closing a
  panel = navigate to an address without the pair and with `keepHash: false`.
- `intercept(to, from) => string | null` — gets the address *after* `keepHash`; returns the
  final address (possibly a different one) or `null` to cancel the navigation. `from` is
  `{ pathname, search, hash, origin?, scopedTo? }`.
- Order: `keepHash`, then `intercept`. Both run when the target is resolved, i.e. *before*
  the leave guard (`useNavigationGuard`); a guard-confirmed retry is not resolved twice.
- Once `configureNav` has been called, `navigate` does not ask the leave guard when only the
  fragment changes (pathname and search stay) — same as the browser history adapter. A dirty
  form inside the panel is therefore not guarded on in-panel navigation. Without a
  `configureNav` call the guard is asked as before.

`intercept` sees two shapes of `to`:

- **Raw navigation** (`navigate`, `use:link`, plain `<Link>`, chat links): `to` is the target
  path with the current pairs carried over — `/accounts/bookings#panel=/properties/p1`;
  `from.scopedTo` is `undefined`.
- **From inside a `VirtualRouter`** (its `useRouter().push/replace`, scoped `<Link>`, the
  scoped `Navigator`): `to` is the *current* path with the panel pair rewritten —
  `/accounts/chats/c1#panel=/billing`; `from.scopedTo` is the full virtual target the subtree
  asked for (`/accounts/billing`, with search). Return `from.scopedTo + from.hash` (or any
  other URL) to send it to the main screen instead.

`origin` is the router scope the navigation started from: `VirtualRouter` renders
`data-router-scope="<hashParam>"`, and `<Link>`, `use:link` and chat links pass the nearest
scope as `from.origin` (absent in the main area), so `intercept` can e.g. redirect a link
clicked inside the panel to the panel itself. `routerScopeOf(el)` reads it.

`<Link to>` inside a `VirtualRouter` takes a virtual path but renders the **full real
href** including the fragment, so ctrl/middle-click and copy-link work. An absolute/external
`to` (`https://…`) stays a plain link. `VirtualRouter` also provides a scoped `Navigator`
(`getNavigator()`) to its subtree, so kit components navigate inside the panel.
Nested `VirtualRouter`s are not supported.
Hash-only navigations skip the leave guard; a host that wants to protect a dirty panel form
on close calls `requestLeave(() => navigate(url, { keepHash: false }))` (`isLeaveBlocked()` tells whether a guard is dirty).

#### Panel history

A `VirtualRouter` keeps a journal of every navigation, per `hashParam` (module-level, so it
keeps recording while the panel is closed; a page reload loses it). The journal needs the
history adapter's index: `HistoryAdapter.position?: number` is the index of the current
entry (the browser adapter exposes `history.state.idx`). Custom adapters should expose it;
without `position` the old rule applies (any history entry counts as "back" — history first).

`back(href?)` of the panel router:

1. If the previous history entry is a step of the same panel at the same main address
   (`pathname + search`), it calls `history.back()` — the browser Back and the panel's Back
   agree.
2. Otherwise it replaces to the route's `<Route back>`, which wins over the page's `href`
   inside a `VirtualRouter` (the route knows the parent inside the panel, `href` is the page's
   fallback on the main screen), else to `href`.
3. Otherwise it does nothing.

`currentHasParent` is reactive (rule 1 holds, or the route has a `back`).

`<VirtualRouter backAtRoot="hide">` (`'show'` by default, read once at mount) makes the kit
`BackButton` of the owning toolbar (see Host chrome) disappear while there is nothing to go
back to. A `BackButton` with `href` is always shown.

#### Host chrome

A host that wraps a subtree (a side panel) can contribute a control to the subtree's pages
— typically a close button — without the pages knowing about it:
`setHostChrome({ end })` once above the subtree (`getHostChrome()` reads it).

Per `Page`, exactly one kit `Toolbar` owns the host chrome and renders `end` after its own
`end`. The first toolbar by rank owns it: a toolbar inside `Header` beats others; a `Header`
toolbar mounted later takes over; after the owner unmounts, the remaining toolbars re-claim in
tree order. `BackButton`s of the owning toolbar follow `backAtRoot`.

Nothing claims in `Dialog`, `BottomSheet`, `Drawer`, `DocumentDialog` (and a `Page` inside
them), in `Footer`, or in a `Toolbar` outside `Page`. `BackButton`s in overlays and in
non-owning toolbars are unaffected. On SSR the host `end` appears after hydration. Without
`setHostChrome` nothing changes.

```svelte
<!-- side panel host -->
<script>
  import { Button, Icon } from 'apartx-ui/display';
  import { setHostChrome } from 'apartx-ui/navigation';
  import { VirtualRouter } from 'apartx-ui/router';
  import { faXmark } from '@fortawesome/free-solid-svg-icons';
  setHostChrome({ end: closeButton });
</script>

{#snippet closeButton()}
  <Button variant="icon" aria-label="Close" onclick={closePanel}><Icon icon={faXmark} /></Button>
{/snippet}

<VirtualRouter hashParam="panel" prefix="/accounts" backAtRoot="hide">
  <Routes />
</VirtualRouter>
```

Chat cards: `openLink(target, ctx?)` hands the registered link handler a `LinkOpenContext`
(`{ origin? }`) as the second argument when the clicked element sits in a router scope
(no scope → called with one argument, as before). Chat links reach `from.origin` of
`intercept` only if the host handler forwards it: `navigate(path, { origin: ctx?.origin })`.

Host example:

```svelte
<script>
  import { configureNav, VirtualRouter, Router, Route } from 'apartx-ui/router';

  configureNav({
    keepHash: ['panel'],
    intercept: (to, from) =>
      // openInPanel(to) — host helper: the URL that opens `to` in the panel, or null to cancel
      from.origin === 'panel' || !to.startsWith('/accounts') ? to : openInPanel(to),
  });
</script>

<VirtualRouter hashParam="panel" prefix="/accounts">
  <Router>
    <Route path="/accounts/:id">…</Route>
  </Router>
</VirtualRouter>
```

### Chat widgets — `WidgetView`

A widget is a chat message whose body is a **view** built by the server: a header, a list of blocks (`text`,
`rows`, `table`, `steps`, `metrics`, `files`, `code`, `person`, `media`, `map`, `chart`, `section` and the input blocks
`choice`, `fields`, `upload`), actions and an optional timer/result (`WidgetViewData`, schema `WIDGET_SCHEMA`). The kit draws
any view and knows nothing about what a card means. Strings of the view arrive in the viewer's language; money
comes in minor units (`{ value, currency }`) and dates as ISO — the kit formats them with `Intl` by the locale.
Its own few strings (`Copy`, `Try again`, …) go through `chatT('chat.widget.*')` (`widgetStrings()`).

`WidgetView` renders one widget anywhere (`messageId`, `view`, `handlers?`, `locale?`, `strings?`, `onOpen?`,
`frameless?` — `true` drops the card's own border, background and padding when it sits in a frame of its own, as
the feed bubble does). The typed input lives in a model keyed by `messageId` outside the component, so it survives
the feed row being unmounted; `dropWidgetModel(messageId)` forgets it. The model always uses the handlers of the
latest mounted view of that message. Views are built per viewer at the same version and the model takes only a
newer version, so **the host calls `resetWidgetModels()` when the viewer changes** (an account switch without a
reload); a card mounted before the reset takes a fresh model with the next view of its message. A failed press
(network) is cleared when a view newer than the pressed version arrives by a live update — the server did run it.

Robustness: a malformed view does not break the feed — in the feed slot a view without `blocks` or one that throws
while rendering shows the same fallback line as a message without a view, and `estimateHeight` returns `undefined`
for it. Server ids in lists (block keys, option ids, field keys…) may repeat. Server URLs become links only for
`http:`, `https:`, `mailto:` and `tel:` (a `link` action with any other URL is not shown, a file without a safe URL
has no download link). A field type newer than the kit is shown read-only and never enters the input; with a newer
`schema` it also hides `submit` and asks to update the app, like an unknown input block.

The host executes everything through `WidgetHandlers`:

```ts
interface WidgetHandlers {
  // A submit action: the reply is { status: 'ok' | 'stale' | 'invalid', view, errors? } — the new view is drawn,
  // `invalid` puts `errors['<block>.<field>']` under the fields and keeps what was typed.
  act(args: { messageId, actionId, option?, version, input, key }): Promise<WidgetReply>
  change?(args: { messageId, version, input }): Promise<WidgetReply>     // live recalculation, 400 ms after typing
  detail?(args: { messageId, id, page? }): Promise<{ view, nextPage? }>  // `open` actions and a table's "more"
  route?(route: string, message: { _id: string }): void                  // `route` actions — the host's router
  upload?(file, { messageId, blockKey, onProgress }): Promise<UploadedFile>
}
```

`key` is the idempotency key of a press (a UUIDv4 built from `crypto.getRandomValues`, so it works on the
Chrome 80 compat target): a retry after a network error resends the same key, a new press gets a new one. Without handlers the card is drawn with its submit buttons disabled.

**In the feed nothing has to be registered**: the `widget` message type is built into `registerChatDefaults()` and
survives `setMessageRendererRegistry(...)` — the host's map does not need to mention it. A widget message carries
`meta.widget.view` (and `meta.widget.text` — the fallback line for an old client). The handlers and the viewer's
language reach the built-in slot through the slot context:

```ts
import { setSlotContext } from 'apartx-ui/chat';

setSlotContext(() => ({ ...hostContext, widget: handlers, language: i18n.language }));
```

**The `chart` block is plugged in by the host**, because it brings chart.js. Call `setWidgetChart` while the component
above the chat is created; without it a card shows the block's `alt` text and is not considered outdated:

```ts
import { setWidgetChart } from 'apartx-ui/chat';
import { ChartBlock } from 'apartx-ui/chat/widget-chart';

setWidgetChart(ChartBlock);
```

It draws every kind of chart.js (`bar`, `line`, `pie`, `doughnut`, `radar`, `polarArea`, `scatter`, `bubble`) in the
colors of the theme and redraws when the theme changes.

`WidgetPinned` is a strip above the feed for widgets waiting for the viewer (`items: { messageId, view }[]`,
`onSelect(messageId)`, `strings?`, `title?`). It never acts: tapping it only tells the host which message to scroll to.

```svelte
<WidgetPinned items={pinned} onSelect={(id) => feed.scrollToMessage(id)} />
<ChatMessageList bind:this={feed} {session} />
```

`ChatMessageList.scrollToMessage(messageId, { align? })` (default `align: 'start'`) scrolls the feed to that message
and keeps it there: the feed's stick-to-bottom is released the way a user gesture releases it, and the move goes
through the virtualizer's `scrollToIndex`, so a row that is not mounted yet is reached too. Returns `false` when
the message is not among the session's messages or nothing was scrolled.

Formatters for host code that shows the same values: `formatWidgetMoney`, `formatWidgetDate`, `formatWidgetValue`.
`widgetFixtures` holds sample views of every block and state; the demo route `/chat/widgets` renders them all with
mock handlers (theme, locale and width switches) and a feed with the pinned strip.
A `table` block in a card shows at most 8 rows (`TableBlock`'s `limit`, `BlockList`'s `tableLimit`); the detail view
(`WidgetDetail`) shows every row it got. `npm run widget:fixtures` prints `widgetFixtures` as JSON — the server checks
them against its view schema; the server's own views for the kit's test live in `test-data/chat/server-views.json`.

## Scope

Pure, standalone UI lives here. App-specific concerns intentionally **stay in
the consumer**: Meteor hooks (`useTracker`/`useMethod`/`useSubscription`), the
i18n wrapper, app routing (`useRouter`, `match-route`), and brand assets. All
user-facing text is passed in via props (English defaults), so the consumer
owns translation.

**Product knowledge stays out too** (since 0.10.0). The kit ships *mechanisms*
and the host supplies *meaning*: the modal registry (`apartx-ui/modals`) does not
know which modals exist; the link registry (`apartx-ui/links`) parses
`#/<type>/<id>` but not what a type opens; `<ToasterMount>` mounts sonner and
owns the z-band, but the error toast's action row, help articles, support
hand-off and push-permission prompts belong to a product layer built on top of
the kit; chat (`apartx-ui/chat`) is a generic engine — booking/role markers,
avatars and per-app link types come in through snippets and the slot context.
When a component needs a product concept (an article id, a support channel, a
booking) to work, it is in the wrong package.
