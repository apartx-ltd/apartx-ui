<script lang="ts">
  // Test host for widget-feed.dom.test.ts: a feed row (Message) whose message can be replaced from outside.
  import { untrack } from 'svelte'
  import Message from '../Message.svelte'
  import type { Message as ChatMessage } from '../types'

  let { message, meUserId = 'me', menuOnClick = false, onContextMenu = undefined }: {
    message: ChatMessage
    meUserId?: string
    menuOnClick?: boolean
    onContextMenu?: (info: { message: ChatMessage, x: number, y: number }) => void
  } = $props()

  let current = $state.raw(untrack(() => message))

  export function setMessage(next: ChatMessage) {
    current = next
  }
</script>

<Message message={current} {meUserId} {menuOnClick} {onContextMenu} />
