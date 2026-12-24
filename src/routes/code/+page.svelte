<script lang="ts">
  import { CodeDiff, CodeEditor, type CodeLanguage } from '$lib/code';
  import { Button } from '$lib/ui/display';
  import { Switch } from '$lib/ui/forms';
  import { Dialog } from '$lib/ui/overlays';
  import { Segment } from '$lib/ui/structure';

  const JSON_SAMPLE = JSON.stringify(
    {
      title: 'Sample document',
      count: 3,
      published: true,
      author: null,
      tags: ['alpha', 'beta'],
      size: { width: 640, height: 480 },
    },
    null,
    2,
  );
  const YAML_SAMPLE = [
    '# Sample settings',
    'title: "Sample document"',
    'count: 3',
    'published: true',
    'author: null',
    'tags:',
    '  - alpha',
    '  - beta',
    'size:',
    '  width: 640',
    '  height: 480',
    '',
  ].join('\n');

  // Поле формы: ошибка — от разбора текущего текста.
  let field = $state('{\n  "name": "demo",\n  "limit": 10,\n}');
  let disabled = $state(false);
  const fieldError = $derived.by(() => {
    if (!field.trim()) return '';
    try {
      JSON.parse(field);
      return '';
    } catch {
      return 'This is not valid JSON';
    }
  });

  // На всю область: у каждого языка свой текст, переключение подставляет другой документ.
  let language = $state<CodeLanguage>('json');
  let readonly = $state(false);
  let documents = $state<Record<CodeLanguage, string>>({ json: JSON_SAMPLE, yaml: YAML_SAMPLE, text: '' });

  let dialogOpen = $state(false);
  let dialogText = $state(YAML_SAMPLE);

  // Разница: правка, удаление, вставка и длинный неизменный кусок между ними.
  const chapters = Array.from({ length: 12 }, (_, i) => `  - name: "Chapter ${i + 1}"\n    pages: ${10 + i}`);
  const DIFF_BEFORE = [
    '# Sample settings',
    'title: "Sample document"',
    'count: 3',
    'published: false',
    'author: null',
    'chapters:',
    ...chapters,
    'size:',
    '  width: 640',
    '  height: 480',
    '',
  ].join('\n');
  const DIFF_AFTER = DIFF_BEFORE.replace('"Sample document"', '"Sample document, second edition"')
    .replace('author: null\n', '')
    .replace('published: false', 'published: true # reviewed')
    .replace('  height: 480', '  height: 480\n  depth: 24\n  unit: "px"');
  let layout = $state<'auto' | 'split' | 'unified'>('auto');
  let unchanged = $state(false);

  let big = $state('');
  function loadBig(formatted: boolean) {
    const items: string[] = [];
    for (let i = 0, length = 0; length < 1024 * 1024; i++) {
      const item = JSON.stringify({ id: i, name: `item ${i}`, active: i % 2 === 0 });
      items.push(item);
      length += item.length + 1;
    }
    const minified = `[${items.join(',')}]`;
    big = formatted ? JSON.stringify(JSON.parse(minified), null, 2) : minified;
  }
</script>

<div class="mx-auto flex max-w-4xl flex-col gap-8">
  <header class="flex flex-col gap-1">
    <h1 class="text-headline-sm">Code</h1>
    <p class="text-body-md text-on-surface-variant">
      Code editor on CodeMirror 6: a form field or a whole pane, JSON and YAML.
    </p>
  </header>

  <section class="flex flex-col gap-3">
    <h2 class="text-title-md">Form field</h2>
    <Switch bind:checked={disabled} label="Disabled" class="" onchange={undefined} />
    <div data-testid="code-field">
      <CodeEditor
        bind:value={field}
        language="json"
        label="Settings"
        placeholder="Paste JSON"
        error={fieldError}
        {disabled}
        required
      />
    </div>
  </section>

  <section class="flex flex-col gap-3">
    <h2 class="text-title-md">Whole pane</h2>
    <div class="flex flex-wrap items-center gap-4">
      <Segment
        bind:value={language}
        items={[
          { value: 'json', label: 'JSON' },
          { value: 'yaml', label: 'YAML' },
        ]}
      />
      <Switch bind:checked={readonly} label="Read only" class="" onchange={undefined} />
    </div>
    <div class="h-80 overflow-hidden rounded-sm border border-outline-variant" data-testid="code-fill">
      <CodeEditor bind:value={documents[language]} {language} {readonly} size="fill" label="Document" />
    </div>
  </section>

  <section class="flex flex-col items-start gap-3">
    <h2 class="text-title-md">In a dialog</h2>
    <p class="text-body-md text-on-surface-variant">
      Tab indents and the first Esc stays in the editor: after it Tab leaves, and a second Esc closes the dialog.
    </p>
    <Button variant="tonal" class="" onclick={() => (dialogOpen = true)} data-testid="code-dialog-open">
      Edit in a dialog
    </Button>
    <Dialog bind:open={dialogOpen} title="Edit document" layout="flush">
      <div class="h-72" data-testid="code-dialog">
        <CodeEditor bind:value={dialogText} language="yaml" size="fill" label="Document in a dialog" />
      </div>
    </Dialog>
  </section>

  <section class="flex flex-col gap-3">
    <h2 class="text-title-md">Difference</h2>
    <div class="flex flex-wrap items-center gap-4">
      <Segment
        bind:value={layout}
        items={[
          { value: 'auto', label: 'Auto' },
          { value: 'split', label: 'Split' },
          { value: 'unified', label: 'Unified' },
        ]}
      />
      <Switch bind:checked={unchanged} label="Same text" class="" onchange={undefined} />
    </div>
    <div class="h-96 overflow-hidden rounded-sm border border-outline-variant" data-testid="code-diff">
      <CodeDiff original={DIFF_BEFORE} value={unchanged ? DIFF_BEFORE : DIFF_AFTER} language="yaml" {layout} />
    </div>
  </section>

  <section class="flex flex-col gap-3">
    <h2 class="text-title-md">Large document</h2>
    <p class="text-body-md text-on-surface-variant">
      One giant line is shown without wrapping, and jumps along it are imprecise. Format minified
      JSON before showing it.
    </p>
    <div class="flex flex-wrap gap-2">
      <Button variant="tonal" class="" onclick={() => loadBig(false)}>Load 1 MiB</Button>
      <Button variant="tonal" class="" onclick={() => loadBig(true)} data-testid="code-big-formatted">
        Load formatted
      </Button>
    </div>
    <div class="h-80 overflow-hidden rounded-sm border border-outline-variant" data-testid="code-big">
      <CodeEditor value={big} language="json" readonly size="fill" label="Large document" />
    </div>
  </section>
</div>
