<script lang="ts">
  import { onDestroy } from 'svelte'
  import Button from '../../../ui/display/Button.svelte'
  import { copyText } from '../../../ui/utils/clipboard'
  import { widgetStrings, type WidgetStrings } from '../strings'
  import type { CodeBlock } from '../types'

  let { block, strings = widgetStrings() }: { block: CodeBlock, strings?: WidgetStrings } = $props()

  let copied = $state(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let mounted = true

  async function copy(event: MouseEvent) {
    event.stopPropagation()
    if (!(await copyText(block.code)) || !mounted) return
    copied = true
    clearTimeout(timer)
    timer = setTimeout(() => { copied = false }, 2000)
  }

  onDestroy(() => {
    mounted = false
    clearTimeout(timer)
  })
</script>

<div data-testid="widget-block-code" data-key={block.key} class="flex min-w-0 items-center justify-between gap-3 rounded-md bg-surface-variant/40 p-3">
  <code class="min-w-0 break-all font-mono text-title-lg tracking-widest">{block.code}</code>
  <Button variant="tonal" size="sm" data-testid="widget-code-copy" onclick={copy}>{copied ? strings.copied : strings.copy}</Button>
</div>
