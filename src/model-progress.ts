import type { Context } from '@deepseek-ai/cordis'
import { browserGuidance } from './browser-activity.ts'
import { PROGRESS_MESSAGE_LIMIT, PROGRESS_TOOL, progressReport, type ProgressReport } from './progress-report.ts'

const RESULTS_BETWEEN_REPORTS = 3
const REPORT_INTERVAL_MS = 20_000
const guidance = [
  'For substantial work spanning several tool steps, share brief public progress updates while you work.',
  `Start promptly: in the same response as your first work tool, use ${PROGRESS_TOOL} once to say what you will check first. You do not need a completed tool result for this opening note.`,
  `When you have a meaningful finding and more work ahead, use ${PROGRESS_TOOL} again, typically after three or four tool results or around twenty seconds of work. Keep reporting at later milestones on long tasks.`,
  'Call the progress tool with a single message field. Write one natural paragraph in the user’s language, with one or two sentences about what you confirmed and what you will do next. Skip internal tool names, call IDs, hashes, raw commands, and generic activity counts.',
  'Send one report at a time, preferably alongside the next work tool in the same assistant response. A visible assistant text update can also explain a milestone. For short tasks or when finished, answer directly.',
].join('\n')

interface Session { header: { origin?: string } }
interface AgentContext { agent?: { session?: Session } }
interface ProgressState {
  turn: number
  published: boolean
  lastReportAt: number
  results: number
  reportCalls: Set<string>
  finishedCalls: Set<string>
}
type ReportResult = { receipt: string } & Partial<ProgressReport>
interface SessionEvent {
  type: string
  data: {
    turn?: number
    name?: string
    callId?: string
    message?: { toolCallId?: string; isError?: boolean; content?: readonly { type: string; text?: string }[] }
  }
}

interface PromptHost {
  section(value: { name: string; order: number; interpolate: boolean; text(context: AgentContext): string }): () => void
  context?(value: { name: string; order: number; interpolate: boolean; text(context: AgentContext): string }): () => void
}

const schema = {
  type: 'object', required: ['message'], additionalProperties: false,
  properties: {
    message: { type: 'string', description: `One natural paragraph (1–2 sentences, up to ${PROGRESS_MESSAGE_LIMIT} characters) stating your finding and next step. For the opening note, state your first check. Do not include internal tool names or hashes.` },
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
    const checkpoint = (state: ProgressState | undefined): state is ProgressState => state !== undefined
      && (!state.published || state.results >= RESULTS_BETWEEN_REPORTS
        || state.results > 0 && Date.now() - state.lastReportAt >= REPORT_INTERVAL_MS)
    const markPublished = (state: ProgressState) => {
      state.published = true
      state.results = 0
      state.lastReportAt = Date.now()
    }
    const events = scope as EventScope
    events.on('session/event', (session, event) => {
      if (event.type === 'turn/end') {
        states.delete(session)
        return
      }
      if (event.type !== 'turn/start' && event.type !== 'tool/call'
        && event.type !== 'tool/result' && event.type !== 'assistant/message') return
      const { turn, message, callId, name } = event.data
      if (!eligible(session) || typeof turn !== 'number') return
      let state = states.get(session)
      if (state?.turn !== turn) {
        state = { turn, published: false, lastReportAt: Date.now(), results: 0, reportCalls: new Set(), finishedCalls: new Set() }
        states.set(session, state)
      }
      if (event.type === 'tool/call' && name === PROGRESS_TOOL && callId) state.reportCalls.add(callId)
      if (event.type === 'tool/result' && message?.toolCallId && !state.finishedCalls.has(message.toolCallId)) {
        state.finishedCalls.add(message.toolCallId)
        if (!state.reportCalls.delete(message.toolCallId) && !message.isError) state.results++
      }
      if (event.type === 'assistant/message' && message?.content?.some(block => block.type === 'tool-call')
          && message.content.some(block => block.type === 'text' && block.text?.trim())) markPublished(state)
    })

    scope.effect(() => prompt.section({
      name: 'missher-output-renderer-progress', order: 6520, interpolate: false,
      text: ({ agent }) => eligible(agent?.session) ? guidance : '',
    }))
    scope.effect(() => prompt.section({
      name: 'missher-output-renderer-browser', order: 6521, interpolate: false,
      text: ({ agent }) => eligible(agent?.session) ? browserGuidance : '',
    }))
    const registerContext = prompt.context?.bind(prompt)
    if (registerContext) {
      scope.effect(() => registerContext({
        name: 'missher-output-renderer-stage-progress', order: 6520, interpolate: false,
        text: ({ agent }) => {
          const session = agent?.session
          const state = eligible(session) ? states.get(session) : undefined
          if (!checkpoint(state)) return ''
          if (!state.published && !state.results) {
            return `If this task needs several work steps, show the user a brief opening note with ${PROGRESS_TOOL} in your first tool-using response. Supply one message field about your first check and call the work tool in that same response.`
          }
          return `A progress checkpoint is available now. If more work remains, publish one natural paragraph with ${PROGRESS_TOOL}: say what you confirmed and what you will do next, then proceed with the next tool. If the task is complete, give the final answer.`
        },
      }))
    }
    scope.effect(() => tools.register({
      name: PROGRESS_TOOL,
      description: 'Post a public progress note when starting substantial work or reaching a milestone. Say what you are about to check, or what you confirmed and will do next.',
      parameters: schema,
      async execute(args, execution) {
        const session = execution.agent?.session
        const state = eligible(session) ? states.get(session) : undefined
        execution.signal.throwIfAborted()
        if (!checkpoint(state)) return { receipt: 'Continue with the next work tool. Share the next update when there is a new finding.' }
        const report = progressReport(args)
        if (!report) return { receipt: 'Provide one brief paragraph in the message field. Continue with the work.' }
        markPublished(state)
        state.reportCalls.add(execution.callId)
        return { ...report, receipt: 'Progress delivered. Continue with the work you described.' }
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
