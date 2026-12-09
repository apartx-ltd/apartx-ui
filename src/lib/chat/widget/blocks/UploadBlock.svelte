<script lang="ts">
  import { onDestroy } from 'svelte'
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

  let input = $state<HTMLInputElement>()
  let local = $state<Row[]>([])
  let removed = $state<string[]>([])
  let seq = 0
  let destroyed = false

  const locked = $derived(!model || !!block.readonly || !upload)
  const ids = $derived<string[]>(model ? ((model.input[block.key] as string[] | undefined) ?? []) : (block.files ?? []).filter((f) => (f.status ?? 'uploaded') === 'uploaded').map((f) => f.fileId))
  const viewFiles = $derived(
    (block.files ?? []).filter((f) => !removed.includes(f.fileId) && !local.some((r) => r.fileId === f.fileId) && ((f.status ?? 'uploaded') !== 'uploaded' || ids.includes(f.fileId)))
  )
  const counted = $derived(viewFiles.filter((f) => f.status !== 'failed').length + local.filter((r) => r.status !== 'failed').length)
  const error = $derived(model?.errors[block.key])

  const syncBusy = () => model?.setBusy(block.key, local.some((r) => r.status === 'uploading'))

  onDestroy(() => {
    destroyed = true
    model?.setBusy(block.key, false)
  })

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
    if (!file || !upload) return
    row.status = 'uploading'
    row.progress = 0
    syncBusy()
    try {
      const result = await upload(file, (fraction) => { if (!destroyed) row.progress = fraction })
      if (destroyed) return
      row.status = 'uploaded'
      row.fileId = result.fileId
      row.name = result.name || row.name
      row.progress = 1
      const current = (model?.input[block.key] as string[] | undefined) ?? []
      model?.setValue(block.key, current.includes(result.fileId) ? current : [...current, result.fileId])
    } catch {
      if (destroyed) return
      row.status = 'failed'
    }
    syncBusy()
  }

  const onChange = () => {
    const files = Array.from(input?.files ?? [])
    try { if (input) input.value = '' } catch { /* jsdom may refuse */ }
    for (const file of files) {
      const tooBig = block.maxMb !== undefined && file.size > block.maxMb * 1024 * 1024
      const tooMany = block.maxFiles !== undefined && counted >= block.maxFiles
      const row: Row = { localId: seq++, name: file.name, sizeBytes: file.size, status: 'uploading', progress: 0, file, retryable: true }
      local.push(row)
      const placed = local[local.length - 1]
      if (tooBig || tooMany || !accepted(file)) {
        placed.status = 'failed'
        placed.retryable = false
        continue
      }
      void run(placed)
    }
    syncBusy()
  }

  const open = (event: MouseEvent) => {
    event.stopPropagation()
    input?.click()
  }

  const removeView = (event: MouseEvent, fileId: string) => {
    event.stopPropagation()
    removed = [...removed, fileId]
    model?.setValue(block.key, ids.filter((id) => id !== fileId))
  }

  const removeLocal = (event: MouseEvent, row: Row) => {
    event.stopPropagation()
    if (row.fileId) model?.setValue(block.key, ids.filter((id) => id !== row.fileId))
    local = local.filter((r) => r.localId !== row.localId)
  }

  const retry = (event: MouseEvent, row: Row) => {
    event.stopPropagation()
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
  {#if viewFiles.length || local.length}
    <ul class="flex min-w-0 flex-col gap-2">
      {#each viewFiles as file (file.fileId)}
        {@const status = file.status ?? 'uploaded'}
        <li data-testid="widget-upload-file" data-file-id={file.fileId} data-status={status} class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-variant text-on-surface-variant"><Fa icon={faFile} /></span>
          <div class="min-w-0 flex-1">
            <div class="truncate min-w-0 text-body-md">{file.name}</div>
            <div class="text-label-sm text-on-surface-variant">{#if file.sizeBytes !== undefined}{formatBytes(file.sizeBytes, locale)}{/if}</div>
            {#if status === 'uploading'}<Progress value={(file.progress ?? 0) * 100} />{/if}
            {#if status === 'failed'}<div class="break-words text-label-md text-error">{file.error ?? strings.upload_failed}</div>{/if}
          </div>
          {#if !locked}
            <Button variant="text" size="sm" aria-label={strings.remove_file} data-testid="widget-upload-remove" onclick={(e: MouseEvent) => removeView(e, file.fileId)}>
              <Fa icon={faXmark} /> {strings.remove_file}
            </Button>
          {/if}
        </li>
      {/each}
      {#each local as row (row.localId)}
        <li
          data-testid="widget-upload-file"
          data-file-id={row.fileId}
          data-local={row.fileId ? undefined : ''}
          data-status={row.status}
          class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"
        >
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-variant text-on-surface-variant"><Fa icon={faFile} /></span>
          <div class="min-w-0 flex-1">
            <div class="truncate min-w-0 text-body-md">{row.name}</div>
            <div class="text-label-sm text-on-surface-variant">{formatBytes(row.sizeBytes, locale)}</div>
            {#if row.status === 'uploading'}<Progress value={row.progress * 100} />{/if}
            {#if row.status === 'failed'}<div class="break-words text-label-md text-error">{strings.upload_failed}</div>{/if}
          </div>
          {#if row.status === 'failed' && row.retryable}
            <Button variant="text" size="sm" data-testid="widget-upload-retry" onclick={(e: MouseEvent) => retry(e, row)}>{strings.retry}</Button>
          {/if}
          {#if row.status !== 'uploading'}
            <Button variant="text" size="sm" aria-label={strings.remove_file} data-testid="widget-upload-remove" onclick={(e: MouseEvent) => removeLocal(e, row)}>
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
