export { default as Button } from './Button.svelte';
export { default as SplitButton } from './SplitButton.svelte';
export { default as Icon } from './Icon.svelte';
export { default as Badge } from './Badge.svelte';
export { default as Card } from './Card.svelte';
export { default as Callout } from './Callout.svelte';
export { default as Chip } from './Chip.svelte';
export { default as Avatar } from './Avatar.svelte';
export { default as Image } from './Image.svelte';
export { default as Tabs } from './Tabs.svelte';
export { default as WorkTabs } from './WorkTabs.svelte';
export type { WorkTab } from './work-tabs';
export { default as Separator } from './Separator.svelte';
export { default as Progress } from './Progress.svelte';
export { default as Skeleton } from './Skeleton.svelte';
export { default as Loading } from './Loading.svelte';
export { default as Fab } from './Fab.svelte';
export { default as Link } from './Link.svelte';
export { default as Accordion } from './Accordion.svelte';
export { default as AccordionItem } from './AccordionItem.svelte';
export { default as PopoverJson } from './PopoverJson.svelte';
export { default as JsonTree } from './JsonTree.svelte';
export { setJsonLinkResolver, getJsonLinkResolver } from './json-link';
export type { JsonLinkResolver, JsonLinkContext } from './json-link';
export { default as Popover } from './Popover.svelte';
export { default as BottomNav } from './BottomNav.svelte';
export { default as ScrollArea } from './ScrollArea.svelte';
// Хост чужого документа (iframe + рукопожатие postMessage): хелп, виджет верификации.
export { default as EmbedFrame } from './EmbedFrame.svelte';
export { originOf } from './embed-frame';
export type { EmbedFrameStatus, EmbedFramePost } from './embed-frame';
export { default as Text } from './Text.svelte';
export { ROLES as TEXT_ROLES, TONES as TEXT_TONES } from '../utils/typography';
export type { TextRole, TextTone } from '../utils/typography';

// Navigation contract lives in `apartx-ui/navigation` (setNavigator/getNavigator).
export type { LinkNavigate } from '../../navigation/context';
