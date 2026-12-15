/** Settings choices persist through the native Host configuration form. */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { Button, IconCheckOutlineMedium, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives'
import type { OutputInjected } from './Assistant.tsx'
import type { PreferencesController } from './settings.ts'
import { LAYOUTS, MOTIONS, DENSITIES, TEXT_SIZES, SEARCH_SOURCES } from '../preferences.ts'
import type { Preferences } from '../preferences.ts'
import { StreamMarkdown } from './stream.tsx'
import { StepLabel } from './StepLabel.tsx'
import { useThinkingOpen } from './Thinking.tsx'
import { ProcessToggle } from './TurnProcess.tsx'
import { TimelineBody, TimelineDisclosure } from './TimelineDisclosure.tsx'
import { WebSearchRow } from './WebSearch.tsx'

export interface SettingsInjected extends OutputInjected { setPreference: PreferencesController['set'] }
type Props = PropsRuntime<'settings.section'> & PropsLocale<'missher.output-renderer'> & InjectFace<SettingsInjected>

export function Settings({ useOutputPreferences, setPreference, t }: Props) {
  const state = useOutputPreferences(value => value)
  const formId = useId()
  const processPreview = state.value.layout === 'process' || state.value.layout === 'checklist'
  // Only the concise layout folds; the others keep the fully expanded process they preview today.
  const concise = state.value.layout === 'cards'
  // The preview choice is keyed by the sample, not by layout or replay, so switching layouts or
  // replaying the sample does not silently reopen or re-close what the user chose.
  const [previewOpen, togglePreview] = useThinkingOpen('settings-preview', false)
  const previewBodyId = useId()
  const sampleText = t(processPreview ? 'processSample' : 'sample')
  const [sample, setSample] = useState(sampleText)
  const [playing, setPlaying] = useState(false)
  const frame = useRef(0)
  const labels = useMemo(() => ({ code: { copyLabel: t('copy'), copiedLabel: t('copied'), toolbarLabels: { codeLabel: t('code'), wrapLabel: t('wrap'), unwrapLabel: t('unwrap') } }, footnotes: t('footnotes') }), [t])
  useEffect(() => {
    cancelAnimationFrame(frame.current)
    setSample(sampleText)
    setPlaying(false)
    return () => cancelAnimationFrame(frame.current)
  }, [sampleText])
  const replay = () => {
    cancelAnimationFrame(frame.current)
    setSample('')
    setPlaying(true)
    let started: number | undefined
    let lastChunk = -1
    const tick = (time: number) => {
      started ??= time
      const count = Math.floor((time - started) / 80) * 3
      if (count !== lastChunk) { lastChunk = count; setSample(sampleText.slice(0, count)) }
      if (count >= sampleText.length) { setSample(sampleText); setPlaying(false) }
      else frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }
  // The controller serializes saves. Keep the active input focusable while its value is written.
  const disabled = !state.ready || !state.writable
  const statusKey = state.status === 'loading' ? 'loading'
    : state.status === 'unavailable' || !state.writable ? 'unavailable'
      : state.error ? 'failed' : state.saving ? 'saving' : 'saved'
  const choices = <Key extends 'searchSources' | 'density' | 'textSize'>(field: Key, values: readonly Preferences[Key][]) =>
    <div className="dsh-output-field" data-field={field} aria-disabled={state.saving || undefined}>
      <span>{t(field)}</span>
      <SegmentedControl id={formId + '-' + field} className="dsh-output-segments" label={t(field)}
        value={state.value[field]} disabled={disabled}
        options={values.map(value => ({ value, label: t(value) }))}
        onChange={value => { void setPreference(field, value) }} />
    </div>

  const cards = <Key extends 'layout' | 'motion'>(field: Key, values: readonly Preferences[Key][]) =>
    <fieldset disabled={disabled} aria-disabled={state.saving || undefined}>
      <legend>{t(field)}</legend>
      <div className="dsh-output-options">
        {values.map(value => <label key={value} className="dsh-output-choice" data-choice={value}>
          <input type="radio" name={formId + '-' + field} value={value} checked={state.value[field] === value}
            aria-label={t(value)} aria-describedby={formId + '-' + value + '-hint'}
            onChange={() => { void setPreference(field, value) }} />
          <span className="dsh-output-mini" aria-hidden="true"><i /><i /><i /></span>
          <span className="dsh-output-choice-copy">
            <span className="dsh-output-choice-name">{t(value)}<IconCheckOutlineMedium size={16} /></span>
            <span className="dsh-output-description" id={formId + '-' + value + '-hint'}>{t(`${value}Hint`)}</span>
          </span>
        </label>)}
      </div>
    </fieldset>
  return <div className="dsh-output-settings" aria-busy={state.saving}>
    <div className="dsh-output-settings-header">
      <h2>{t('section')}</h2>
      <div className="dsh-output-settings-status" role="status" data-error={statusKey === 'failed' || undefined}>
        {t(statusKey)}
      </div>
    </div>
    {cards('layout', LAYOUTS)}
    <section className="dsh-output-preview" aria-label={t('preview')} data-density={state.value.density}>
      <div className="dsh-output-preview-header">
        <span>{t('previewSample')}</span>
        <span className="dsh-output-preview-state" title={t(concise ? 'thinkingHintConcise' : 'thinkingHint')}>
          {t(state.value.layout)} · {t(concise ? 'collapsedDefault' : 'alwaysOpen')}
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={replay}>{t('replay')}</Button>
      </div>
      {processPreview && <div className="dsh-output-preview-process" data-output-layout={state.value.layout}>
        {(['processNote', 'verificationNote'] as const).map((note, index) => <div key={note}>
          <div className={`dsh-output-assistant${state.value.layout === 'checklist' ? ' dsh-output-checklist-step' : ''}`}
            data-output-layout={state.value.layout} data-output-density={state.value.density} data-output-text-size={state.value.textSize}>
            {state.value.layout === 'checklist' && <StepLabel step={index + 1} status="settled" text={t} />}
            <section className="dsh-output-reasoning"><div className="dsh-output-label">{t('thinking')}</div><p>{t(note)}</p></section>
          </div>
          <p className="dsh-output-preview-tools">{t(index === 0 ? 'previewTool' : 'previewToolDetail')}</p>
        </div>)}
      </div>}
      <div className="dsh-output-assistant" data-output-layout={state.value.layout} data-output-both={!processPreview || undefined}
        data-output-density={state.value.density} data-output-text-size={state.value.textSize}>
        {concise && <div className="dsh-output-timeline dsh-output-timeline-body" data-output-text-size={state.value.textSize}>
          <ProcessToggle open={previewOpen} toggle={togglePreview} bodyId={previewBodyId}>{t('previewElapsed')}</ProcessToggle>
          <TimelineBody id={previewBodyId} open={previewOpen}>
            <div className="dsh-output-timeline-entries">
              <p className="dsh-output-summary">{t('noteConcise')}</p>
              <TimelineDisclosure className="dsh-output-activity-group" caption={t('webSearchDone')}>
                {() => <div className="dsh-output-activity-details">
                  <WebSearchRow t={t} useOutputPreferences={useOutputPreferences} callId="preview-search" toolName="web_search" phase="result"
                    block={{ kind: 'tool-result', name: 'web_search', call: { name: 'web_search', argsRaw: JSON.stringify({ query: t('section') }) },
                      meta: { truncated: false, sources: [{ url: 'https://github.com/Missher12/Missher-DSH-Output-Renderer', title: 'DSH Output Renderer' }] } }} />
                </div>}
              </TimelineDisclosure>
              <p className="dsh-output-summary">{t('summaryPreviewFollowUp')}</p>
            </div>
          </TimelineBody>
        </div>}
        {!processPreview && !concise && <section className="dsh-output-reasoning"><div className="dsh-output-label">{t('thinking')}</div><p>{t('note')}</p></section>}
        <section className="dsh-output-answer"><div className="dsh-output-label dsh-output-answer-label">{t('answer')}</div>
          <StreamMarkdown text={sample} running={playing} motion={state.value.motion} labels={labels} />
        </section>
      </div>
    </section>
    <section className="dsh-output-reading">
      <h3>{t('reading')}</h3>
      <div className="dsh-output-fields">
        {concise && choices('searchSources', SEARCH_SOURCES)}
        {choices('density', DENSITIES)}
        {choices('textSize', TEXT_SIZES)}
      </div>
    </section>
    {cards('motion', MOTIONS)}
    <p className="dsh-output-description">{t('rate')}</p>
  </div>
}
