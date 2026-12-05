// src/index.ts
import z from "@deepseek-ai/schemastery";

// src/preferences.ts
var LAYOUTS = ["reader", "cards", "process", "checklist"];
var LEGACY_LAYOUTS = ["timeline", "split", "compact"];
var MOTIONS = ["smooth", "fade"];
var DENSITIES = ["comfortable", "tight"];
var TEXT_SIZES = ["standard", "large"];
var SEARCH_SOURCES = ["manual", "auto", "hidden"];
var SUMMARY_MODES = ["along", "latest", "recap"];
var DEFAULTS = {
  layout: "reader",
  searchSources: "manual",
  summaryMode: "along",
  motion: "fade",
  density: "comfortable",
  textSize: "standard"
};
var ENTRY_ID = "output-renderer";
var PACKAGE_ID = "@missher/dsh-output-renderer";

// src/progress-report.ts
var PROGRESS_TOOL = "report_stage_progress";
var PROGRESS_FIELD_LIMIT = 180;
function progressReport(value) {
  if (typeof value !== "object" || value === null) return;
  const { finding, next } = value;
  if (typeof finding !== "string" || typeof next !== "string") return;
  const report = { finding: finding.trim(), next: next.trim() };
  if ([report.finding, report.next].every((text) => text.length > 0 && text.length <= PROGRESS_FIELD_LIMIT)) return report;
}

// src/model-progress.ts
var RESULTS_BETWEEN_REPORTS = 3;
var REPORTS_PER_TURN = 3;
var guidance = [
  "For substantial work spanning several tool steps, share a few brief public progress updates.",
  `At each progress checkpoint, if more work remains, use ${PROGRESS_TOOL} before starting the next stage. This tool publishes a note in the chat and is safe to use in read-only tasks.`,
  "State a concrete finding or verified change based on the results you have, and what you will do next. Use the user\u2019s language and brief complete sentences.",
  "Send one report per milestone, preferably alongside the next work tool in the same assistant response. After a progress receipt or a skipped report, continue with the work tool you described.",
  "A visible assistant text update can also explain a milestone. For short tasks or when finished, answer directly. Follow the user\u2019s explicit preferences about interim updates."
].join("\n");
var schema = {
  type: "object",
  required: ["finding", "next"],
  additionalProperties: false,
  properties: {
    finding: { type: "string", description: `One concrete finding or verified change in up to ${PROGRESS_FIELD_LIMIT} characters.` },
    next: { type: "string", description: `One sentence describing the next action in up to ${PROGRESS_FIELD_LIMIT} characters.` }
  }
};
var resultSchema = {
  ...schema,
  required: ["receipt"],
  properties: { ...schema.properties, receipt: { type: "string" } }
};
function installModelProgress(ctx, enabled) {
  ctx.inject(["systemPrompt", "tools"], (scope) => {
    const prompt = scope.get("systemPrompt");
    const tools = scope.get("tools");
    if (typeof prompt?.section !== "function" || typeof tools?.register !== "function") return;
    const states = /* @__PURE__ */ new WeakMap();
    const eligible = (session) => !!session?.header && session.header.origin !== "subagent" && enabled();
    const ready = (state) => state !== void 0 && state.results >= RESULTS_BETWEEN_REPORTS && state.updates < REPORTS_PER_TURN;
    const events = scope;
    events.on("session/event", (session, event) => {
      if (event.type === "turn/end") {
        states.delete(session);
        return;
      }
      if (event.type !== "tool/call" && event.type !== "tool/result" && event.type !== "assistant/message") return;
      const { turn, message } = event.data;
      if (!eligible(session) || typeof turn !== "number") return;
      let state = states.get(session);
      if (state?.turn !== turn) {
        state = { turn, results: 0, updates: 0, reports: /* @__PURE__ */ new Set() };
        states.set(session, state);
      }
      if (event.type === "tool/call") {
        if (event.data.name === PROGRESS_TOOL && event.data.callId) state.reports.add(event.data.callId);
      } else if (event.type === "tool/result") {
        if (!message?.toolCallId || !state.reports.delete(message.toolCallId)) state.results++;
      } else if (message?.content?.some((block) => block.type === "tool-call") && message.content.some((block) => block.type === "text" && block.text?.trim())) {
        state.results = 0;
        state.updates++;
      }
    });
    scope.effect(() => prompt.section({
      name: "missher-output-renderer-progress",
      order: 6520,
      interpolate: false,
      text: ({ agent }) => eligible(agent?.session) ? guidance : ""
    }));
    const registerContext = prompt.context?.bind(prompt);
    if (registerContext) {
      scope.effect(() => registerContext({
        name: "missher-output-renderer-stage-progress",
        order: 6520,
        interpolate: false,
        text: ({ agent }) => {
          const session = agent?.session;
          const state = eligible(session) ? states.get(session) : void 0;
          if (!ready(state)) return "";
          const batch = Math.min(REPORTS_PER_TURN - state.updates, Math.floor(state.results / RESULTS_BETWEEN_REPORTS));
          return `A progress checkpoint is available now. At least ${batch * RESULTS_BETWEEN_REPORTS} work tools have finished since the last report or the start. If you need another work tool, publish a short update with ${PROGRESS_TOOL} in your next response. Say what you confirmed in the tool results and what you will do next, then continue the work. If the task is complete, give the final answer.`;
        }
      }));
    }
    scope.effect(() => tools.register({
      name: PROGRESS_TOOL,
      description: "Share a brief progress note with the user at a checkpoint. Describe a finding from completed work and what you will do next. This tool only posts a note to the conversation.",
      parameters: schema,
      async execute(args, execution) {
        const session = execution.agent?.session;
        const state = eligible(session) ? states.get(session) : void 0;
        execution.signal.throwIfAborted();
        if (!ready(state)) return { receipt: "Continue with the next work tool now. Wait for another checkpoint before calling this tool again." };
        const report = progressReport(args);
        if (!report) return { receipt: "Progress was skipped because the finding or next action was empty or too long. Continue with the work now." };
        state.results = 0;
        state.updates++;
        state.reports.add(execution.callId);
        return { ...report, receipt: state.updates < REPORTS_PER_TURN ? "Progress delivered. Continue with the work tool you named." : "Progress delivered. Continue the work and then answer. No more reports are needed in this turn." };
      },
      output: {
        schema: resultSchema,
        render: (_args, { receipt }) => [{ type: "text", text: receipt }],
        presentationMeta: (_args, result) => {
          const report = progressReport(result);
          return report ? { stageProgress: report } : {};
        }
      }
    }, { when: ({ agent }) => eligible(agent?.session) }));
  });
}

// src/index.ts
var Config = z.object({
  layout: z.union([...LAYOUTS, ...LEGACY_LAYOUTS]).default(DEFAULTS.layout).volatile(),
  searchSources: z.union([...SEARCH_SOURCES]).default(DEFAULTS.searchSources).volatile(),
  summaryMode: z.union([...SUMMARY_MODES]).default(DEFAULTS.summaryMode).volatile(),
  motion: z.union([...MOTIONS]).default(DEFAULTS.motion).volatile(),
  density: z.union([...DENSITIES]).default(DEFAULTS.density).volatile(),
  textSize: z.union([...TEXT_SIZES]).default(DEFAULTS.textSize).volatile()
});
function apply(ctx, config) {
  ctx.inject(["settings"], (scope) => {
    if (typeof scope.settings.configure !== "function") {
      console.error(`[${PACKAGE_ID}] host settings service does not expose configure(); "${ENTRY_ID}" keeps Host defaults.`);
      return;
    }
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber));
  });
  installModelProgress(ctx, () => config.layout.get() === "cards");
}
export {
  Config,
  apply
};
