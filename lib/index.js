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

// src/browser-activity.ts
var browserGuidance = [
  "When already using the Ego Browser skill, run each browser step with a foreground Bash call beginning with ego-browser nodejs. Set its description to a short, user-facing action in the user\u2019s language.",
  'Once the first useful page is ready, publish a preview before continuing a long browser batch. Take a screenshot of the active task page and print its returned path using console.log("DSH_BROWSER " + JSON.stringify({ preview: await page.screenshot() })). Then call read_image on that exact path. Refresh the preview when the page changes meaningfully.',
  'Use the normal browser finish step in a separate call. After finish succeeds, print console.log("DSH_BROWSER " + JSON.stringify({ finished: true, summary: "REPLACE WITH WHAT YOU VERIFIED OR ACCOMPLISHED" })). Write the summary in the user\u2019s language.'
].join("\n");

// src/progress-report.ts
var PROGRESS_TOOL = "report_stage_progress";
var PROGRESS_MESSAGE_LIMIT = 600;
function progressReport(value) {
  if (typeof value !== "object" || value === null) return;
  const input = "message" in value ? value.message : legacyMessage(value);
  if (typeof input !== "string") return;
  const message = input.trim();
  if (message && message.length <= PROGRESS_MESSAGE_LIMIT) return { message };
}
function legacyMessage(value) {
  if (typeof value !== "object" || value === null) return;
  const { finding, next } = value;
  if (typeof finding !== "string" || typeof next !== "string") return;
  const first = finding.trim();
  const second = next.trim();
  if (!first || !second) return;
  const cjk = /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u.test(first + second);
  const punctuation = /[.!?。！？；：…]$/u.test(first) ? "" : cjk ? "\u3002" : ".";
  return first + punctuation + (cjk ? "" : " ") + second;
}

// src/model-progress.ts
var RESULTS_BETWEEN_REPORTS = 3;
var REPORT_INTERVAL_MS = 2e4;
var guidance = [
  "For substantial work spanning several tool steps, share brief public progress updates while you work.",
  `Start promptly: in the same response as your first work tool, use ${PROGRESS_TOOL} once to say what you will check first. You do not need a completed tool result for this opening note.`,
  `When you have a meaningful finding and more work ahead, use ${PROGRESS_TOOL} again, typically after three or four tool results or around twenty seconds of work. Keep reporting at later milestones on long tasks.`,
  "Call the progress tool with a single message field. Write one natural paragraph in the user\u2019s language, with one or two sentences about what you confirmed and what you will do next. Skip internal tool names, call IDs, hashes, raw commands, and generic activity counts.",
  "Send one report at a time, preferably alongside the next work tool in the same assistant response. A visible assistant text update can also explain a milestone. For short tasks or when finished, answer directly."
].join("\n");
var schema = {
  type: "object",
  required: ["message"],
  additionalProperties: false,
  properties: {
    message: { type: "string", description: `One natural paragraph (1\u20132 sentences, up to ${PROGRESS_MESSAGE_LIMIT} characters) stating your finding and next step. For the opening note, state your first check. Do not include internal tool names or hashes.` }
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
    const checkpoint = (state) => state !== void 0 && (!state.published || state.results >= RESULTS_BETWEEN_REPORTS || state.results > 0 && Date.now() - state.lastReportAt >= REPORT_INTERVAL_MS);
    const markPublished = (state) => {
      state.published = true;
      state.results = 0;
      state.lastReportAt = Date.now();
    };
    const events = scope;
    events.on("session/event", (session, event) => {
      if (event.type === "turn/end") {
        states.delete(session);
        return;
      }
      if (event.type !== "turn/start" && event.type !== "tool/call" && event.type !== "tool/result" && event.type !== "assistant/message") return;
      const { turn, message, callId, name } = event.data;
      if (!eligible(session) || typeof turn !== "number") return;
      let state = states.get(session);
      if (state?.turn !== turn) {
        state = { turn, published: false, lastReportAt: Date.now(), results: 0, reportCalls: /* @__PURE__ */ new Set(), finishedCalls: /* @__PURE__ */ new Set() };
        states.set(session, state);
      }
      if (event.type === "tool/call" && name === PROGRESS_TOOL && callId) state.reportCalls.add(callId);
      if (event.type === "tool/result" && message?.toolCallId && !state.finishedCalls.has(message.toolCallId)) {
        state.finishedCalls.add(message.toolCallId);
        if (!state.reportCalls.delete(message.toolCallId) && !message.isError) state.results++;
      }
      if (event.type === "assistant/message" && message?.content?.some((block) => block.type === "tool-call") && message.content.some((block) => block.type === "text" && block.text?.trim())) markPublished(state);
    });
    scope.effect(() => prompt.section({
      name: "missher-output-renderer-progress",
      order: 6520,
      interpolate: false,
      text: ({ agent }) => eligible(agent?.session) ? guidance : ""
    }));
    scope.effect(() => prompt.section({
      name: "missher-output-renderer-browser",
      order: 6521,
      interpolate: false,
      text: ({ agent }) => eligible(agent?.session) ? browserGuidance : ""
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
          if (!checkpoint(state)) return "";
          if (!state.published && !state.results) {
            return `If this task needs several work steps, show the user a brief opening note with ${PROGRESS_TOOL} in your first tool-using response. Supply one message field about your first check and call the work tool in that same response.`;
          }
          return `A progress checkpoint is available now. If more work remains, publish one natural paragraph with ${PROGRESS_TOOL}: say what you confirmed and what you will do next, then proceed with the next tool. If the task is complete, give the final answer.`;
        }
      }));
    }
    scope.effect(() => tools.register({
      name: PROGRESS_TOOL,
      description: "Post a public progress note when starting substantial work or reaching a milestone. Say what you are about to check, or what you confirmed and will do next.",
      parameters: schema,
      async execute(args, execution) {
        const session = execution.agent?.session;
        const state = eligible(session) ? states.get(session) : void 0;
        execution.signal.throwIfAborted();
        if (!checkpoint(state)) return { receipt: "Continue with the next work tool. Share the next update when there is a new finding." };
        const report = progressReport(args);
        if (!report) return { receipt: "Provide one brief paragraph in the message field. Continue with the work." };
        markPublished(state);
        state.reportCalls.add(execution.callId);
        return { ...report, receipt: "Progress delivered. Continue with the work you described." };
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
