import { useState } from 'react'
import type { MouseEvent } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { ENTRY_ID } from '../preferences.ts'
import { NS } from './locales.ts'

// DSH 0.3 moved the native row to the display group, retaining the original row contract.
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'settings.general.group.display.item': SlotMap['settings.general.item']
  }
}
const WORK_STEP_SLOTS = ['settings.general.item', 'settings.general.group.display.item'] as const
const SETTINGS_SECTION = 'settings.section'
const WORK_STEPS = 'transcript-view'

function WorkStepsSettings({ t }: PropsLocale<typeof NS>) {
  const [openFailed, setOpenFailed] = useState(false)
  const openOutputAppearance = (event: MouseEvent<HTMLButtonElement>): void => {
    // Select the existing section via the Settings dialog's native navigation.
    const navigation = event.currentTarget.closest('[role="dialog"]')?.querySelector('nav')
    const entry = [...(navigation?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
      .find(button => !button.disabled && button.textContent?.trim() === t('section'))
    if (entry === undefined) {
      setOpenFailed(true)
      return
    }
    entry.focus({ preventScroll: true })
    entry.click()
  }

  return <div className="dsh-output-work-steps">
    <div>
      <span>{t('managedWorkSteps')}</span>
      <p className="dsh-output-description" role="status">
        {t(openFailed ? 'openOutputAppearanceFallback' : 'workStepsManagedByOutputAppearance')}
      </p>
    </div>
    <Button type="button" variant="ghost" size="sm" onClick={openOutputAppearance}>
      {t('openOutputAppearance')}
    </Button>
  </div>
}

/** Shadow only the host's existing process preferences, for the lifetime of our Chat seats. */
export function installWorkStepsSettings(ctx: Context): () => void {
  const slots = ctx.slots
  if (typeof slots.entries !== 'function' || typeof slots.subscribe !== 'function') return () => {}
  const disposers = WORK_STEP_SLOTS.map(slot => slots.inject(slot, () => {
    let unregister: (() => void) | undefined
    const sync = (): void => {
      const workSteps = slots.entries(slot).filter(entry => entry.options.id === WORK_STEPS)
      const native = workSteps.find(entry => (entry.options.priority ?? 0) === 0)
      const hasOutputAppearance = slots.entries(SETTINGS_SECTION).some(entry => entry.options.id === ENTRY_ID)
      if (!native || !hasOutputAppearance) {
        const remove = unregister
        unregister = undefined
        remove?.()
        return
      }
      if (unregister || workSteps.some(entry => (entry.options.priority ?? 0) < 0)) return
      unregister = slots.register({
        name: slot, id: WORK_STEPS, order: native.options.order ?? 0, priority: -10, locale: NS,
      }, WorkStepsSettings)
    }
    const unwatch = slots.subscribe(slot, sync)
    const unwatchSection = slots.subscribe(SETTINGS_SECTION, sync)
    sync()
    return () => {
      unwatch()
      unwatchSection()
      unregister?.()
    }
  }))
  return () => { for (const dispose of disposers) dispose() }
}
