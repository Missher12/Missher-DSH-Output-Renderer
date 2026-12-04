/** Values persisted only in this Bundle's Host configuration namespace. */
export const LAYOUTS = ['reader', 'cards', 'process', 'checklist'] as const
/** Accepted by the Host so existing installations can load before the next edit. */
export const LEGACY_LAYOUTS = ['timeline', 'split', 'compact'] as const
export const MOTIONS = ['smooth', 'fade'] as const
export const DENSITIES = ['comfortable', 'tight'] as const
export const TEXT_SIZES = ['standard', 'large'] as const
export const SEARCH_SOURCES = ['manual', 'auto', 'hidden'] as const
export const SUMMARY_MODES = ['along', 'latest', 'recap'] as const
export type SearchSources = typeof SEARCH_SOURCES[number]
export type SummaryMode = typeof SUMMARY_MODES[number]
export type Layout = typeof LAYOUTS[number]
export type Motion = typeof MOTIONS[number]
export interface Preferences {
  layout: Layout
  searchSources: SearchSources
  summaryMode: SummaryMode
  motion: Motion
  density: typeof DENSITIES[number]
  textSize: typeof TEXT_SIZES[number]
}
export const DEFAULTS: Readonly<Preferences> = {
  layout: 'reader', searchSources: 'manual', summaryMode: 'along', motion: 'fade', density: 'comfortable', textSize: 'standard',
}
export const ENTRY_ID = 'output-renderer'
export const PACKAGE_ID = '@missher/dsh-output-renderer'

/** Normalize synchronized settings without rewriting the saved document.
 * @param value Persisted configuration, including legacy layouts and missing fields.
 * @returns Supported single-column preferences; retired layouts read as reader.
 */
export function preferences(value: unknown): Preferences {
  if (value === null || typeof value !== 'object') return { ...DEFAULTS }
  const record = value as Record<string, unknown>
  return {
    layout: LAYOUTS.includes(record.layout as Layout) ? record.layout as Layout : DEFAULTS.layout,
    searchSources: SEARCH_SOURCES.includes(record.searchSources as SearchSources) ? record.searchSources as SearchSources : DEFAULTS.searchSources,
    summaryMode: SUMMARY_MODES.includes(record.summaryMode as SummaryMode) ? record.summaryMode as SummaryMode : DEFAULTS.summaryMode,
    motion: MOTIONS.includes(record.motion as Motion) ? record.motion as Motion : DEFAULTS.motion,
    density: DENSITIES.includes(record.density as Preferences['density']) ? record.density as Preferences['density'] : DEFAULTS.density,
    textSize: TEXT_SIZES.includes(record.textSize as Preferences['textSize']) ? record.textSize as Preferences['textSize'] : DEFAULTS.textSize,
  }
}
