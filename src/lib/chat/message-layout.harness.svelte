<script lang="ts">
  let { message }: { message?: { _id?: string } } = $props();
</script>

<span data-testid="probe-body">{message?._id}</span>
