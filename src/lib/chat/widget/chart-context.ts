import { getContext, setContext, type Component } from 'svelte'
import type { ChartBlock } from './types'

// The cards never import the chart themselves: it brings chart.js, and most clients draw no charts.

export type WidgetChart = Component<{ block: ChartBlock, locale?: string }>

const CHART_KEY = Symbol('apartx-widget-chart')

/**
 * Plugs the renderer of `chart` blocks (`ChartBlock` of `apartx-ui/chat/widget-chart`) into every card below. Called
 * while the host's component above the chat is created; without it a card shows the block's `alt`.
 */
export function setWidgetChart(component: WidgetChart): void {
  setContext(CHART_KEY, component)
}

export function getWidgetChartOptional(): WidgetChart | null {
  return getContext<WidgetChart>(CHART_KEY) ?? null
}
