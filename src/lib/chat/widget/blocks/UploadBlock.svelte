<script lang="ts">
  import Fa from 'svelte-fa'
  import { faFile, faXmark } from '@fortawesome/free-solid-svg-icons'
  import Button from '../../../ui/display/Button.svelte'
  import Progress from '../../../ui/display/Progress.svelte'
  import { formatBytes } from '../format'
  import { widgetStrings, type WidgetStrings } from '../strings'
  import type { WidgetModel } from '../model.svelte'
  import type { UploadBlock, UploadedFile } from '../types'

  let { block, locale = 'en', strings = widgetStrings(), model = undefined, upload = undefined }: {
    block: UploadBlock
    locale?: string
    strings?: WidgetStrings
    model?: WidgetModel | undefined
    upload?: ((file: File, onProgress: (fraction: number) => void) => Promise<UploadedFile>) | undefined
  } = $props()

  type Row = {
    localId: number
    name: string
    sizeBytes: number
    status: 'uploading' | 'uploaded' | 'failed'
    progress: number
    fileId?: string
    file?: File
    retryable: boolean
  }
  type Scratch = { rows: Row[], removed: string[], seq: number }

  // The rows live in the model, so uploads outlive this component (collapsed section, recycled feed row).
  const key = block.key
  const scratch = $derived(model?.local<Scratch>(key, () => ({ rows: [], removed: [], seq: 0 })))
  const local = $derived(scratch?.rows ?? [])

  let input = $state<HTMLInputElement>()

  const locked = $derived(!model || !!block.readonly || !upload)
  const ids = $derived<string[]>(model ? ((model.input[block.key] as string[] | undefined) ?? []) : (block.files ?? []).filter((f) => (f.status ?? 'uploaded') === 'uploaded').map((f) => f.fileId))
  const viewFiles = $derived(
    (block.files ?? []).filter((f) => !scratch?.removed.includes(f.fileId) && !local.some((r) => r.fileId === f.fileId) && ((f.status ?? 'uploaded') !== 'uploaded' || ids.includes(f.fileId)))
  )
  const counted = $derived(viewFiles.filter((f) => f.status !== 'failed').length + local.filter((r) => r.status !== 'failed').length)
  const error = $derived(model?.errors[block.key])

  // The shape both the view's files and the local rows are drawn in.
  const items = $derived([
    ...viewFiles.map((f) => ({
      id: f.fileId,
      fileId: f.fileId as string | undefined,
      name: f.name,
      sizeBytes: f.sizeBytes,
      status: f.status ?? 'uploaded',
      progress: f.progress ?? 0,
      error: f.error ?? strings.upload_failed,
      retryable: false,
      row: undefined as Row | undefined
    })),
    ...local.map((r) => ({
      id: `l${r.localId}`,
      fileId: r.fileId,
      name: r.name,
      sizeBytes: r.sizeBytes as number | undefined,
      status: r.status,
      progress: r.progress,
      error: strings.upload_failed,
      retryable: r.retryable,
      row: r as Row | undefined
    }))
  ])

  const syncBusy = () => model?.setBusy(key, (scratch?.rows ?? []).some((r) => r.status === 'uploading'))

  const accepted = (file: File) => {
    const accept = block.accept ?? []
    if (accept.length === 0) return true
    const name = file.name.toLowerCase()
    return accept.some((entry) => {
      const e = entry.toLowerCase()
      if (e.startsWith('.')) return name.endsWith(e)
      if (e.endsWith('/*')) return file.type.toLowerCase().startsWith(e.slice(0, -1))
      return file.type.toLowerCase() === e
    })
  }

  const run = async (row: Row) => {
    const file = row.file
    if (!file || !upload || !model) return
    row.status = 'uploading'
    row.progress = 0
    syncBusy()
    try {
      const result = await upload(file, (fraction) => { row.progress = fraction })
      row.status = 'uploaded'
      row.fileId = result.fileId
      row.name = result.name || row.name
      row.progress = 1
      const current = (model.input[key] as string[] | undefined) ?? []
      model.setValue(key, current.includes(result.fileId) ? current : [...current, result.fileId])
    } catch {
      row.status = 'failed'
    }
    syncBusy()
  }

  const full = () => block.maxFiles !== undefined && counted >= block.maxFiles

  const onChange = () => {
    if (!scratch) return
    const files = Array.from(input?.files ?? [])
    try { if (input) input.value = '' } catch { /* jsdom may refuse */ }
    for (const file of files) {
      const tooBig = block.maxMb !== undefined && file.size > block.maxMb * 1024 * 1024
      const blocked = tooBig || full() || !accepted(file)
      scratch.rows.push({ localId: scratch.seq++, name: file.name, sizeBytes: file.size, status: blocked ? 'failed' : 'uploading', progress: 0, file, retryable: !blocked })
      if (!blocked) void run(scratch.rows[scratch.rows.length - 1])
    }
    syncBusy()
  }

  const open = (event: MouseEvent) => {
    event.stopPropagation()
    input?.click()
  }

  const remove = (event: MouseEvent, item: (typeof items)[number]) => {
    event.stopPropagation()
    if (!scratch) return
    if (item.fileId) model?.setValue(key, ids.filter((id) => id !== item.fileId))
    if (item.row) scratch.rows = scratch.rows.filter((r) => r.localId !== item.row!.localId)
    else scratch.removed = [...scratch.removed, item.id]
  }

  const retry = (event: MouseEvent, row: Row) => {
    event.stopPropagation()
    if (full()) return
    void run(row)
  }
</script>

<div data-testid="widget-block-upload" data-key={block.key} class="flex min-w-0 flex-col gap-2">
  {#if !locked}
    <div class="flex flex-wrap items-center gap-2">
      <Button variant="outlined" size="sm" data-testid="widget-upload-add" onclick={open}>{strings.add_files}</Button>
      <input
        bind:this={input}
        type="file"
        hidden
        data-testid="widget-upload-input"
        accept={block.accept?.length ? block.accept.join(',') : undefined}
        multiple={(block.maxFiles ?? 1) > 1}
        onchange={onChange}
        onclick={(event) => event.stopPropagation()}
      />
    </div>
  {/if}
  {#each block.hints ?? [] as hint}
    <p data-testid="widget-upload-hint" class="break-words text-label-md text-on-surface-variant">{hint}</p>
  {/each}
  {#if items.length}
    <ul class="flex min-w-0 flex-col gap-2">
      {#each items as item (item.id)}
        <li
          data-testid="widget-upload-file"
          data-file-id={item.fileId}
          data-local={item.row && !item.fileId ? '' : undefined}
          data-status={item.status}
          class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"
        >
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-variant text-on-surface-variant"><Fa icon={faFile} /></span>
          <div class="min-w-0 flex-1">
            <div class="truncate min-w-0 text-body-md">{item.name}</div>
            <div class="text-label-sm text-on-surface-variant">{#if item.sizeBytes !== undefined}{formatBytes(item.sizeBytes, locale)}{/if}</div>
            {#if item.status === 'uploading'}<Progress value={item.progress * 100} />{/if}
            {#if item.status === 'failed'}<div class="break-words text-label-md text-error">{item.error}</div>{/if}
          </div>
          {#if !locked && item.status === 'failed' && item.retryable && item.row}
            <Button variant="text" size="sm" data-testid="widget-upload-retry" onclick={(e: MouseEvent) => retry(e, item.row!)}>{strings.retry}</Button>
          {/if}
          {#if !locked && item.status !== 'uploading'}
            <Button variant="text" size="sm" aria-label={strings.remove_file} data-testid="widget-upload-remove" onclick={(e: MouseEvent) => remove(e, item)}>
              <Fa icon={faXmark} /> {strings.remove_file}
            </Button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if error}
    <p role="alert" data-testid="widget-block-error" class="break-words text-label-md text-error">{error}</p>
  {/if}
</div>
