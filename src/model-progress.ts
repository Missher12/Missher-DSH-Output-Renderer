import type { Context } from '@deepseek-ai/cordis'
import { PROGRESS_FIELD_LIMIT, PROGRESS_TOOL, progressReport, type ProgressReport } from './progress-report.ts'

const RESULTS_BETWEEN_REPORTS = 3
const REPORTS_PER_TURN = 3
const guidance = [
  'For substantial work spanning several tool steps, share a few brief public progress updates.',
  `At each progress checkpoint, if more work remains, use ${PROGRESS_TOOL} before starting the next stage. This tool publishes a note in the chat and is safe to use in read-only tasks.`,
  'State a concrete finding or verified change based on the results you have, and what you will do next. Use the user’s language and brief complete sentences.',
  'Send one report per milestone, preferably alongside the next work tool in the same assistant response. After a progress receipt or a skipped report, continue with the work tool you described.',
  'A visible assistant text update can also explain a milestone. For short tasks or when finished, answer directly. Follow the user’s explicit preferences about interim updates.',
].join('\n')

interface Session { header: { origin?: string } }
interface AgentContext { agent?: { session?: Session } }
interface ProgressState { turn: number; results: number; updates: number; reports: Set<string> }
type ReportResult = { receipt: string } & Partial<ProgressReport>
interface SessionEvent {
  type: string
  data: {
    turn?: number
    name?: string
    callId?: string
    message?: { toolCallId?: string; content?: readonly { type: string; text?: string }[] }
  }
}

interface PromptHost {
  section(value: { name: string; order: number; interpolate: boolean; text(context: AgentContext): string }): () => void
  context?(value: { name: string; order: number; interpolate: boolean; text(context: AgentContext): string }): () => void
}

const schema = {
  type: 'object', required: ['finding', 'next'], additionalProperties: false,
  properties: {
    finding: { type: 'string', description: `One concrete finding or verified change in up to ${PROGRESS_FIELD_LIMIT} characters.` },
    next: { type: 'string', description: `One sentence describing the next action in up to ${PROGRESS_FIELD_LIMIT} characters.` },
  },
}
const resultSchema = {
  ...schema, required: ['receipt'], properties: { ...schema.properties, receipt: { type: 'string' } },
}

interface ToolHost {
  register(tool: {
    name: string; description: string; parameters: typeof schema
    execute(args: unknown, execution: AgentContext & { callId: string; signal: AbortSignal }): Promise<ReportResult>
    output: {
      schema: typeof resultSchema
      render(args: unknown, value: ReportResult): { type: 'text'; text: string }[]
      presentationMeta(args: unknown, value: ReportResult): { stageProgress?: ProgressReport }
    }
  }, options: { when(context: AgentContext): boolean }): () => void
}

type EventScope = Context & { on(name: 'session/event', listen: (session: Session, event: SessionEvent) => void): () => void }

/** The model authors each report. The tool only records it in the current turn's timeline. */
export function installModelProgress(ctx: Context, enabled: () => boolean): void {
  ctx.inject(['systemPrompt', 'tools'], scope => {
    const prompt = scope.get('systemPrompt') as PromptHost | undefined
    const tools = scope.get('tools') as ToolHost | undefined
    if (typeof prompt?.section !== 'function' || typeof tools?.register !== 'function') return

    const states = new WeakMap<Session, ProgressState>()
    const eligible = (session: Session | undefined): session is Session => !!session?.header
      && session.header.origin !== 'subagent' && enabled()
    const ready = (state: ProgressState | undefined): state is ProgressState => state !== undefined
      && state.results >= RESULTS_BETWEEN_REPORTS && state.updates < REPORTS_PER_TURN
    const events = scope as EventScope
    events.on('session/event', (session, event) => {
      if (event.type === 'turn/end') {
        states.delete(session)
        return
      }
      if (event.type !== 'tool/call' && event.type !== 'tool/result' && event.type !== 'assistant/message') return
      const { turn, message } = event.data
      if (!eligible(session) || typeof turn !== 'number') return
      let state = states.get(session)
      if (state?.turn !== turn) {
        state = { turn, results: 0, updates: 0, reports: new Set() }
        states.set(session, state)
      }
      if (event.type === 'tool/call') {
        if (event.data.name === PROGRESS_TOOL && event.data.callId) state.reports.add(event.data.callId)
      } else if (event.type === 'tool/result') {
        if (!message?.toolCallId || !state.reports.delete(message.toolCallId)) state.results++
      } else if (message?.content?.some(block => block.type === 'tool-call')
          && message.content.some(block => block.type === 'text' && block.text?.trim())) {
        state.results = 0
        state.updates++
      }
    })

    scope.effect(() => prompt.section({
      name: 'missher-output-renderer-progress', order: 6520, interpolate: false,
      text: ({ agent }) => eligible(agent?.session) ? guidance : '',
    }))
    const registerContext = prompt.context?.bind(prompt)
    if (registerContext) {
      scope.effect(() => registerContext({
        name: 'missher-output-renderer-stage-progress', order: 6520, interpolate: false,
        text: ({ agent }) => {
          const session = agent?.session
          const state = eligible(session) ? states.get(session) : undefined
          if (!ready(state)) return ''
          const batch = Math.min(REPORTS_PER_TURN - state.updates, Math.floor(state.results / RESULTS_BETWEEN_REPORTS))
          return `A progress checkpoint is available now. At least ${batch * RESULTS_BETWEEN_REPORTS} work tools have finished since the last report or the start. If you need another work tool, publish a short update with ${PROGRESS_TOOL} in your next response. Say what you confirmed in the tool results and what you will do next, then continue the work. If the task is complete, give the final answer.`
        },
      }))
    }
    scope.effect(() => tools.register({
      name: PROGRESS_TOOL,
      description: 'Share a brief progress note with the user at a checkpoint. Describe a finding from completed work and what you will do next. This tool only posts a note to the conversation.',
      parameters: schema,
      async execute(args, execution) {
        const session = execution.agent?.session
        const state = eligible(session) ? states.get(session) : undefined
        execution.signal.throwIfAborted()
        if (!ready(state)) return { receipt: 'Continue with the next work tool now. Wait for another checkpoint before calling this tool again.' }
        const report = progressReport(args)
        if (!report) return { receipt: 'Progress was skipped because the finding or next action was empty or too long. Continue with the work now.' }
        state.results = 0
        state.updates++
        state.reports.add(execution.callId)
        return { ...report, receipt: state.updates < REPORTS_PER_TURN
          ? 'Progress delivered. Continue with the work tool you named.'
          : 'Progress delivered. Continue the work and then answer. No more reports are needed in this turn.' }
      },
      output: {
        schema: resultSchema,
        render: (_args, { receipt }) => [{ type: 'text', text: receipt }],
        presentationMeta: (_args, result) => {
          const report = progressReport(result)
          return report ? { stageProgress: report } : {}
        },
      },
    }, { when: ({ agent }) => eligible(agent?.session) }))
  })
}
