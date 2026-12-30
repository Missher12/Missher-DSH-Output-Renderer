window.__ModuleLoader__.load({id:"@missher/dsh-output-renderer",factory:(require)=>{var module={exports:{}};var exports=module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.ts
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// ../../../../../../../../../.cache/output-renderer-sdk-0.2.0-rc.2/node_modules/.pnpm/@deepseek-ai+dsh-util-workspace-path@0.2.0-rc.2_@deepseek-ai+cordis@4.0.4/node_modules/@deepseek-ai/dsh-util-workspace-path/lib/index.js
function isWindowsStylePath(value) {
  return /^[A-Za-z]:[/\\]/.test(value) || value.startsWith("\\\\");
}
function isAbsoluteWorkspacePath(path) {
  return path.startsWith("/") || isWindowsStylePath(path);
}
function resolveWorkspacePath(cwd, path) {
  if (isAbsoluteWorkspacePath(path)) return path;
  if (cwd === void 0 || cwd === "") return path;
  const separator = isWindowsStylePath(cwd) && cwd.includes("\\") ? "\\" : "/";
  return `${cwd.replace(/[/\\]+$/, "")}${separator}${path.replace(/^[/\\]+/, "")}`;
}
function fileMediaUrl(base, path) {
  if (!/^https?:/u.test(base) && !base.startsWith("dsh-app://app/") || !isAbsoluteWorkspacePath(path) || /^[/\\]{2}/u.test(path) || /[\u0000-\u001f\u007f]/u.test(path)) return void 0;
  return new URL(`api/file?path=${encodeURIComponent(path)}`, base).href;
}

// src/preferences.ts
var LAYOUTS = ["reader", "cards", "process", "checklist"];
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
function preferences(value) {
  if (value === null || typeof value !== "object") return { ...DEFAULTS };
  const record2 = value;
  return {
    layout: LAYOUTS.includes(record2.layout) ? record2.layout : DEFAULTS.layout,
    searchSources: SEARCH_SOURCES.includes(record2.searchSources) ? record2.searchSources : DEFAULTS.searchSources,
    summaryMode: SUMMARY_MODES.includes(record2.summaryMode) ? record2.summaryMode : DEFAULTS.summaryMode,
    motion: MOTIONS.includes(record2.motion) ? record2.motion : DEFAULTS.motion,
    density: DENSITIES.includes(record2.density) ? record2.density : DEFAULTS.density,
    textSize: TEXT_SIZES.includes(record2.textSize) ? record2.textSize : DEFAULTS.textSize
  };
}

// src/client/settings.ts
var import_dsh_client_store = require("@deepseek-ai/dsh-client-store");
function availability(snapshot) {
  const { status, writable, mode } = snapshot;
  return { status, ready: status === "ready", writable: writable && (mode === void 0 || mode === "host") };
}
function createPreferences(form) {
  const initial = form.getSnapshot();
  const store = (0, import_dsh_client_store.createSnapshotStore)({
    value: preferences(initial.value),
    saving: false,
    error: false,
    ...availability(initial)
  });
  let disposed = false;
  const sync = () => {
    if (disposed) return;
    const snap = form.getSnapshot();
    const current = store.getSnapshot();
    store.set({ ...current, ...availability(snap), value: current.saving ? current.value : preferences(snap.value) });
  };
  const unsubscribe = form.subscribe(sync);
  return {
    store,
    async set(key, value) {
      const before = store.getSnapshot();
      if (disposed || before.saving || !before.ready || !before.writable) return;
      store.set({ ...before, value: { ...before.value, [key]: value }, saving: true, error: false });
      let accepted = false;
      try {
        accepted = await form.set(key, value);
      } catch (_error) {
      }
      if (disposed) return;
      const snap = form.getSnapshot();
      store.set({ value: preferences(snap.value), saving: false, error: !accepted, ...availability(snap) });
    },
    dispose() {
      disposed = true;
      unsubscribe();
    }
  };
}

// src/client/Assistant.tsx
var import_react3 = require("react");
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/stream.tsx
var import_react = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/frame-text.ts
var FrameText = class {
  constructor(initial, clock, publish) {
    this.clock = clock;
    this.publish = publish;
    this.target = initial;
    this.shown = initial;
  }
  clock;
  publish;
  target;
  shown;
  boundaries = [];
  openStart = 0;
  frame;
  lastTime;
  debtStart;
  disposed = false;
  running = false;
  motion = "fade";
  reduced = false;
  segmented = false;
  segmenter;
  update(text, running, motion, reduced = false) {
    if (this.disposed) return;
    const appended = text.slice(0, this.target.length) === this.target;
    const changed = text !== this.target;
    this.target = text;
    this.running = running;
    this.motion = motion;
    this.reduced = reduced;
    if (!running || reduced || !appended) {
      this.flush();
      return;
    }
    if (motion !== "smooth") this.clearSegments();
    else if (text !== this.shown && (changed || !this.segmented)) this.segment(text, appended && this.segmented);
    if (this.target !== this.shown && this.frame === void 0) this.frame = this.clock.request(this.tick);
  }
  /** Flush when a page is hidden, a turn stops, or its source is replaced. */
  flush() {
    if (this.frame !== void 0) this.clock.cancel(this.frame);
    this.frame = void 0;
    this.lastTime = void 0;
    this.debtStart = void 0;
    this.clearSegments();
    this.emit(this.target);
  }
  dispose() {
    this.disposed = true;
    if (this.frame !== void 0) this.clock.cancel(this.frame);
    this.frame = void 0;
    this.clearSegments();
  }
  emit(text) {
    if (text === this.shown || this.disposed) return;
    this.shown = text;
    this.publish(text);
  }
  segment(text, appended) {
    this.segmenter ??= new Intl.Segmenter(void 0, { granularity: "grapheme" });
    const start = appended ? this.openStart : 0;
    if (appended) {
      while ((this.boundaries.at(-1) ?? 0) > start) this.boundaries.pop();
    } else this.boundaries = [];
    const tail = text.charCodeAt(text.length - 1);
    const suffix = tail >= 55296 && tail <= 56319 ? text.slice(start, -1) : text.slice(start);
    let last = start;
    for (const part of this.segmenter.segment(suffix)) {
      last = start + part.index;
      this.boundaries.push(last + part.segment.length);
    }
    this.openStart = last;
    this.segmented = true;
  }
  clearSegments() {
    if (!this.segmented) return;
    this.boundaries = [];
    this.openStart = 0;
    this.segmented = false;
  }
  tick = (now) => {
    this.frame = void 0;
    if (this.disposed) return;
    if (!this.running || this.reduced || this.motion === "fade") {
      this.flush();
      return;
    }
    const available = this.openStart;
    if (available <= this.shown.length) {
      this.lastTime = void 0;
      this.debtStart = void 0;
      return;
    }
    this.debtStart ??= now;
    const dt = this.lastTime === void 0 ? 0 : Math.max(0, now - this.lastTime);
    this.lastTime = now;
    const remainingTime = Math.max(1, 96 - (now - this.debtStart));
    const desired = remainingTime <= dt ? available : this.shown.length + Math.max(1, Math.ceil((available - this.shown.length) * dt / remainingTime));
    let low = 0;
    let high = this.boundaries.length;
    while (low < high) {
      const mid = low + high >>> 1;
      if (this.boundaries[mid] < desired) low = mid + 1;
      else high = mid;
    }
    const end = Math.min(available, this.boundaries[low] ?? available);
    if (end < available) this.frame = this.clock.request(this.tick);
    else {
      this.lastTime = void 0;
      this.debtStart = void 0;
    }
    this.emit(this.target.slice(0, end));
  };
};

// src/client/stream.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function useReducedMotion(running) {
  const query = (0, import_react.useMemo)(() => running ? window.matchMedia("(prefers-reduced-motion: reduce)") : null, [running]);
  const [reduced, setReduced] = (0, import_react.useState)(() => query?.matches ?? false);
  (0, import_react.useLayoutEffect)(() => {
    if (!query) return;
    const change = () => setReduced(query.matches);
    change();
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, [query]);
  return reduced;
}
function readableNodes(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  let item;
  while (item = walker.nextNode()) {
    if (item.parentElement?.closest('[data-code-block-banner],button,[role="button"],[aria-hidden="true"]')) continue;
    if (item.parentElement?.closest("p,li,h1,h2,h3,h4,h5,h6,pre code,td,th")) nodes.push(item);
  }
  return nodes;
}
function backgroundAt(node) {
  let current = node;
  while (current) {
    const color = getComputedStyle(current).backgroundColor;
    if (color !== "rgba(0, 0, 0, 0)" && color !== "transparent") return color;
    current = current.parentElement;
  }
  return getComputedStyle(document.documentElement).getPropertyValue("--dsw-alias-bg-base").trim() || "Canvas";
}
var FADE_SHADE_LIMIT = 96;
function StreamMarkdown({ text, running, motion, labels, mentions, pathImages, compact = false }) {
  const reduced = useReducedMotion(running);
  const fading = running && !reduced && motion === "fade";
  const [shown, setShown] = (0, import_react.useState)(text);
  const controller = (0, import_react.useRef)(null);
  const content = (0, import_react.useRef)(null);
  const overlay = (0, import_react.useRef)(null);
  const previous = (0, import_react.useRef)(running ? "" : null);
  const active = (0, import_react.useRef)(/* @__PURE__ */ new Map());
  const clearFade = (0, import_react.useCallback)(() => {
    const shades = [...active.current];
    active.current.clear();
    for (const [animation, shade] of shades) {
      shade.remove();
      animation.cancel();
    }
    overlay.current?.replaceChildren();
  }, []);
  (0, import_react.useLayoutEffect)(() => {
    const buffer = new FrameText(text, {
      request: (callback) => requestAnimationFrame(callback),
      cancel: (id) => cancelAnimationFrame(id)
    }, setShown);
    controller.current = buffer;
    return () => {
      buffer.dispose();
      controller.current = null;
    };
  }, []);
  (0, import_react.useLayoutEffect)(() => {
    if (!running || reduced) return;
    const visibility = () => {
      if (!document.hidden) {
        if (fading && content.current) {
          previous.current = readableNodes(content.current).map((node) => node.data).join("");
        }
        return;
      }
      previous.current = null;
      clearFade();
      controller.current?.flush();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, [running, reduced, fading, clearFade]);
  (0, import_react.useLayoutEffect)(() => {
    controller.current?.update(text, running, motion, reduced || document.hidden);
  }, [text, running, motion, reduced]);
  (0, import_react.useLayoutEffect)(() => {
    const body = content.current;
    const layer = overlay.current;
    if (!body || !layer) return;
    if (!fading || document.hidden) {
      previous.current = null;
      clearFade();
      return;
    }
    const nodes = readableNodes(body);
    const next = nodes.map((node) => node.data).join("");
    const old = previous.current;
    previous.current = next;
    if (old === null || next === old) return;
    if (!next.startsWith(old)) {
      clearFade();
      return;
    }
    if (typeof layer.animate !== "function") return;
    const from = Math.max(old.length, next.length - 640);
    const rect = layer.getBoundingClientRect();
    let offset = 0;
    let count = 0;
    for (const node of nodes) {
      const end = offset + node.length;
      if (end > from) {
        const background = backgroundAt(node.parentElement ?? body);
        const range = document.createRange();
        range.setStart(node, Math.max(0, from - offset));
        range.setEnd(node, node.length);
        for (const part of range.getClientRects()) {
          if (part.width <= 0 || part.height <= 0 || count++ >= 64) break;
          const shade = document.createElement("span");
          Object.assign(shade.style, {
            position: "absolute",
            left: `${part.left - rect.left}px`,
            top: `${part.top - rect.top}px`,
            width: `${part.width}px`,
            height: `${part.height}px`,
            background
          });
          layer.append(shade);
          const animation = shade.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 200, easing: "ease-out", fill: "forwards" });
          const clear = () => {
            if (active.current.get(animation) !== shade) return;
            active.current.delete(animation);
            shade.remove();
          };
          active.current.set(animation, shade);
          animation.onfinish = clear;
          animation.oncancel = clear;
          while (active.current.size > FADE_SHADE_LIMIT) {
            const oldest = active.current.entries().next().value;
            if (oldest === void 0) break;
            active.current.delete(oldest[0]);
            oldest[1].remove();
            oldest[0].cancel();
          }
        }
        range.detach();
      }
      offset = end;
      if (count >= 64) break;
    }
  }, [shown, fading, clearFade]);
  (0, import_react.useLayoutEffect)(() => {
    const body = content.current;
    if (!fading || !body) return;
    if (typeof ResizeObserver === "undefined") return clearFade;
    let width = body.getBoundingClientRect().width;
    const resize = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      if (next === void 0 || next === width) return;
      width = next;
      clearFade();
    });
    resize.observe(body);
    return () => {
      resize.disconnect();
      clearFade();
    };
  }, [fading, clearFade]);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-output-stream", "data-output-motion": motion, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { ref: content, "data-output-text": true, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      import_dsh_client_ui_primitives.MarkdownText,
      {
        text: running && !reduced ? shown : text,
        streaming: running,
        labels,
        fileMentions: mentions,
        pathImages,
        variant: compact ? "compact" : "body"
      }
    ) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { ref: overlay, className: "dsh-output-fade-layer", "aria-hidden": "true" })
  ] });
}

// src/client/StepLabel.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
function StepLabel({ step, status, text }) {
  const labels = { running: "stepRunning", settled: "stepSettled", interrupted: "stopped" };
  const marks = { running: "\xB7", settled: "\u2713", interrupted: "\u2212" };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsh-output-step-heading", "data-output-step-status": status, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsh-output-step-mark", "aria-hidden": "true", children: marks[status] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
      text("step"),
      " ",
      step
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsh-output-step-state", children: text(labels[status]) })
  ] });
}

// src/client/SessionImageGallery.tsx
function SessionImageGallery({ images, renderMessageImages, loadImage, renderFactorySlot, fallback }) {
  if (typeof renderMessageImages === "function") return renderMessageImages({ images, align: "start" });
  if (typeof renderFactorySlot !== "function" || typeof loadImage !== "function") return fallback;
  return renderFactorySlot("conversation.images.content", { images, loadImage, align: "start" }, { fallback });
}

// src/client/Thinking.tsx
var import_react2 = require("react");
var import_jsx_runtime3 = require("react/jsx-runtime");
var STATE_KEYS = {
  running: "thinkingRunning",
  settled: "thinkingSettled",
  interrupted: "thinkingInterrupted"
};
function useThinkingOpen(identity, initiallyOpen = false) {
  const [state, setState] = (0, import_react2.useState)({ identity, open: initiallyOpen });
  const open = state.identity === identity ? state.open : initiallyOpen;
  const toggle = (0, import_react2.useCallback)(() => {
    setState((current) => ({ identity, open: !(current.identity === identity ? current.open : initiallyOpen) }));
  }, [identity, initiallyOpen]);
  return [open, toggle];
}
function ThinkingDisclosure({ id, status, text, open, onToggle, children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "dsh-output-thinking", "data-output-thinking-status": status, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", className: "dsh-output-thinking-toggle", "aria-expanded": open, "aria-controls": id, onClick: onToggle, children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsh-output-thinking-arrow", "aria-hidden": "true" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsh-output-thinking-state", children: text(STATE_KEYS[status]) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { id, className: "dsh-output-thinking-body", hidden: !open, children })
  ] });
}

// src/client/turn-continuations.ts
var CONTINUATION_NODE = "output-renderer-continuation";
function startAt(id) {
  return { id: String(id), role: "start" };
}
function questionStart(event) {
  return event.data.name === "ask_user_question" ? startAt(event.seq) : null;
}
function questionAnswer(event) {
  if (event.surfaceOp === "replace" || event.data.message?.isError) return null;
  const content = event.data.message?.content;
  const text = content?.[0]?.text;
  return content?.length === 1 && content[0]?.type === "text" && text?.trimStart().startsWith("{") && text.includes('"answers"') ? startAt(event.seq) : null;
}
function assistantStep(event) {
  const { turn, step, chunk } = event.data;
  if (turn === void 0 || step === void 0 || step <= 1 || event.surfaceOp === "replace") return null;
  if (event.type === "assistant/live-chunk" && !(chunk?.type === "block-start" && chunk.index === 0)) return null;
  return startAt("assistant:" + turn + ":" + step);
}
var continuationDefinition = {
  kind: CONTINUATION_NODE,
  target: "chat",
  match: {
    "user/message": (event) => event.surfaceOp !== "replace" && event.data.source?.kind === "user" ? startAt(event.seq) : null,
    "tool/call": questionStart,
    "tool/ptc-dispatch-start": questionStart,
    "tool/ptc-dispatch": questionStart,
    "tool/result": questionAnswer,
    "assistant/live-chunk": assistantStep,
    "assistant/message": assistantStep
  },
  start: (_context, match, reader) => {
    if (!match.event.type.startsWith("assistant/")) return match.event.seq;
    const reply = reader.previous("user-question-reply")?.matches[0];
    const location = match.location;
    if (location.kind !== "step" || reply?.location.kind !== "step" || reply.location.turn.turn !== location.turn.turn || reply.location.step.step !== location.step.step) return null;
    return reply.event.seq;
  },
  update: (context) => context.state,
  buildViewNode: (context) => {
    const start = context.start;
    const location = start?.location;
    if (context.state == null || !start || !location || location.kind !== "step" && location.kind !== "turn") return null;
    if (start.event.type === "user/message" && location.kind === "step" && location.step.step === 1) return null;
    return {
      key: context.key,
      id: context.id,
      kind: CONTINUATION_NODE,
      target: "chat",
      anchorSeq: context.state + 0.01,
      location,
      groupTree: "turn",
      visibility: "visible",
      data: { turn: location.turn.turn, continuationId: context.id }
    };
  }
};
function registerTurnContinuations(ctx, store, registerSeat) {
  const conversation = typeof ctx.get === "function" ? ctx.get("uiConversation") : void 0;
  const events = conversation?.events;
  if (typeof events?.register !== "function") return [];
  const disposeSeat = registerSeat();
  let disposeDefinition;
  const syncLayout = () => {
    if (store.getSnapshot().value.layout === "cards") {
      disposeDefinition ??= events.register(continuationDefinition);
    } else if (disposeDefinition) {
      disposeDefinition();
      disposeDefinition = void 0;
    }
  };
  syncLayout();
  const stop = store.subscribe(syncLayout);
  return [() => {
    stop();
    disposeDefinition?.();
  }, disposeSeat];
}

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
function reportedProgress(value) {
  if (value.isError) return;
  const recorded = value.meta;
  const progress = recorded?.stageProgress;
  return progressReport(progress)?.message;
}

// src/browser-activity.ts
var BROWSER_RECEIPT_PREFIX = "DSH_BROWSER ";
var browserGuidance = [
  "When already using the Ego Browser skill, run each browser step with a foreground Bash call beginning with ego-browser nodejs. Set its description to a short, user-facing action in the user\u2019s language.",
  'Once the first useful page is ready, publish a preview before continuing a long browser batch. Take a screenshot of the active task page and print its returned path using console.log("DSH_BROWSER " + JSON.stringify({ preview: await page.screenshot() })). Then call read_image on that exact path. Refresh the preview when the page changes meaningfully.',
  'Use the normal browser finish step in a separate call. After finish succeeds, print console.log("DSH_BROWSER " + JSON.stringify({ finished: true, summary: "REPLACE WITH WHAT YOU VERIFIED OR ACCOMPLISHED" })). Write the summary in the user\u2019s language.'
].join("\n");

// src/client/browser-receipt.ts
var BROWSER_COMMAND = /^(?:ego-browser(?:\.exe)?|["'][^"'\r\n]*[/\\]ego-browser(?:\.exe)?["'])[ \t]+nodejs(?=\s|<|$)/iu;
function isBrowserCommand(name, command) {
  return (name === "bash" || name === "pwsh") && !!command && BROWSER_COMMAND.test(command.trimStart());
}
function isScreenshotPath(path) {
  return typeof path === "string" && /\.(?:png|jpe?g|webp)$/iu.test(path) && !/[\u0000-\u001f]/u.test(path) && isAbsoluteWorkspacePath(path);
}
function declaredScreenshotPaths(command) {
  const [header, ...lines] = command.trimStart().split(/\r?\n/u);
  const delimiter = /<<-?[ \t]*(['"]?)([$\w-]+)\1[ \t]*$/u.exec(header ?? "")?.[2];
  if (!delimiter) return [];
  const end = lines.findIndex((line) => line.trimStart() === delimiter);
  if (end < 0) return [];
  const script = lines.slice(0, end).join("\n").replace(
    /"(?:\\[^\r\n]|[^"\\\r\n])*"|'(?:\\[^\r\n]|[^'\\\r\n])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60|\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\r\n]*/gu,
    (token) => token.startsWith("/") || token.charCodeAt(0) === 96 ? token.replace(/[^\r\n]/gu, " ") : token
  );
  const stringValue = (literal) => {
    if (literal[0] === "'") return literal.includes("\\") ? void 0 : literal.slice(1, -1);
    try {
      return JSON.parse(literal);
    } catch {
      return void 0;
    }
  };
  const constants = /* @__PURE__ */ new Map();
  for (const match of script.matchAll(
    /^[ \t]*const[ \t]+([$A-Z_a-z][$\w]*)[ \t]*=[ \t]*("(?:\\[^\r\n]|[^"\\\r\n])*"|'[^'\r\n]*')[ \t]*;?[ \t]*$/gmu
  )) {
    const name = match[1];
    const value = stringValue(match[2]);
    constants.set(name, constants.has(name) || value === void 0 ? void 0 : { value, offset: match.index });
  }
  const destinations = [];
  for (const match of script.matchAll(
    /^[ \t]*(?:(?:const|let)[ \t]+[$A-Z_a-z][$\w]*[ \t]*=[ \t]*)?await[ \t]+[$A-Z_a-z][$\w]*\.screenshot\s*\(\s*\{\s*path\s*:\s*(?:([$A-Z_a-z][$\w]*)\s*\+\s*)?("(?:\\[^\r\n]|[^"\\\r\n])*"|'[^'\r\n]*')[ \t]*(?=[,}])/gmu
  )) {
    const [, name, literal] = match;
    const prefix = name ? constants.get(name) : void 0;
    if (name && (!prefix || prefix.offset >= match.index)) continue;
    const suffix = stringValue(literal);
    const path = suffix === void 0 ? void 0 : (prefix?.value ?? "") + suffix;
    if (isScreenshotPath(path)) destinations.push(path);
  }
  return destinations;
}
function browserScreenshotOutput(command, output) {
  return /\.screenshot\s*\(/u.test(command) ? output : void 0;
}
function hasBrowserScreenshotPath(output, path) {
  if (!output || !isScreenshotPath(path)) return false;
  return output.includes(JSON.stringify(path)) || output.includes("'" + path + "'") || output.split(/\r?\n/u).some((line) => line.trim() === path || line.trimEnd().endsWith(" " + path));
}
function readBrowserReceipt(output, command) {
  const receipt = {};
  if (/^\s*await\s+[$\w]+\.finish\s*\(/mu.test(command)) receipt.finished = true;
  let cursor = 0;
  for (; ; ) {
    const start = output.indexOf(BROWSER_RECEIPT_PREFIX, cursor);
    if (start === -1) break;
    cursor = start + BROWSER_RECEIPT_PREFIX.length;
    if (start > 0 && output[start - 1] !== "\n") continue;
    const newline = output.indexOf("\n", cursor);
    const end = newline === -1 ? output.length : newline - Number(output[newline - 1] === "\r");
    if (end - start > 4096) continue;
    try {
      const value = JSON.parse(output.slice(cursor, end));
      const path = value?.preview;
      if (isScreenshotPath(path)) receipt.preview = path;
      if (value?.finished === true) {
        receipt.finished = true;
        if (typeof value.summary === "string") {
          receipt.summary = value.summary.replace(/\s+/gu, " ").trim().slice(0, 160) || void 0;
        }
      }
    } catch {
    }
  }
  return receipt;
}

// src/client/read-image.ts
var IMAGE_ENVELOPE = /^<path>[^\n]*<\/path>\n<type>image<\/type>\n<content>\n[\s\S]*\n<\/content>$/u;
function imageResultText(content, hasImages) {
  const lines = [];
  for (const part of content ?? []) {
    if (typeof part !== "object" || part === null || !("type" in part) || part.type !== "text" || !("text" in part) || typeof part.text !== "string") continue;
    if (hasImages && IMAGE_ENVELOPE.test(part.text)) continue;
    lines.push(part.text);
  }
  return lines.join("\n").trim();
}
function isAttachment(value) {
  if (typeof value !== "object" || value === null) return false;
  const { attachmentId, mediaType, width, height, bytes, name } = value;
  return typeof attachmentId === "string" && !!attachmentId && (mediaType === "image/png" || mediaType === "image/jpeg" || mediaType === "image/webp" || mediaType === "image/gif") && [width, height, bytes].every((size) => typeof size === "number" && Number.isInteger(size) && size > 0) && (name === void 0 || typeof name === "string");
}
function readImageAttachments(result) {
  const meta = result.meta;
  if (result.isError || result.error?.code === "interrupted" || meta?.stopped === true || !Array.isArray(result.content)) return [];
  const attachments = [];
  for (const part of result.content) {
    if (typeof part !== "object" || part === null || !("type" in part) || part.type !== "image" || !("attachment" in part)) continue;
    if (isAttachment(part.attachment)) attachments.push(part.attachment);
  }
  return attachments;
}
function imageCountLabel(count, t) {
  return t(count === 1 ? "imageCountOne" : "imageCount").replace("{count}", String(count));
}

// src/client/session-activity.ts
var activities = /* @__PURE__ */ new Map([
  ["session_list", { op: "list", action: "activityListSessions", icon: "session" }],
  ["session_read", { op: "read", action: "activityReadSession", icon: "read" }],
  ["session_send", { op: "send", action: "activitySendSession", icon: "send" }],
  ["session_wait", { op: "wait", action: "activityWaitSession", icon: "wait" }]
]);
function sessionActivity(name) {
  return activities.get(name);
}
function record(value) {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) return value;
}
function waitLabel(reason) {
  switch (reason) {
    case "idle":
      return "sessionWaitIdle";
    case "input-required":
      return "sessionWaitInput";
    case "timeout":
      return "sessionWaitTimeout";
  }
}
function receiptLabel(op, status) {
  switch (op) {
    case "list":
      return status === "listed" ? "sessionListed" : void 0;
    case "read":
      return status === "read" ? "sessionRead" : void 0;
    case "send":
      if (status === "accepted") return "sessionSent";
      if (status === "not-accepted") return "sessionSendRefused";
      return;
    case "wait":
      return waitLabel(status);
  }
}
function historicResult(call) {
  const block = call.content?.[0];
  if (call.content?.length !== 1 || block?.type !== "text" || typeof block.text !== "string" || block.text.length > 6e4) return;
  try {
    return record(JSON.parse(block.text));
  } catch {
    return void 0;
  }
}
function sessionResultLabel(op, call) {
  const receipt = record(record(call.meta)?.sessionBridge);
  if (receipt?.v === 1 && receipt.op === op) {
    const label = receiptLabel(op, receipt.status);
    if (label) return label;
  }
  const value = historicResult(call);
  if (!value) return;
  if (op === "list") {
    if (typeof value.self === "string" && Array.isArray(value.sessions) && typeof value.truncated === "boolean") return "sessionListed";
    return;
  }
  if (typeof value.session_id !== "string" || !value.session_id) return;
  switch (op) {
    case "read":
      if (Array.isArray(value.turns) && Number.isSafeInteger(value.total_turns) && typeof value.truncated === "boolean") return "sessionRead";
      return;
    case "send":
      if (typeof value.delivered === "boolean") return value.delivered ? "sessionSent" : "sessionSendRefused";
      return;
    case "wait":
      return waitLabel(value.reason);
  }
}

// src/client/websearch.ts
var OUTPUT_LIMIT = 4e3;
var ERROR_LIMIT = 240;
function readWebSearch(phase, block) {
  const isChild = block.parentCallId !== void 0;
  const query = phase === "preparing" ? "" : readQuery(block, phase);
  if (phase !== "result") {
    return { phase, query, sources: [], truncated: false, valid: false, isError: false, isChild, output: "" };
  }
  const isError = block.isError === true;
  const meta = isError ? void 0 : readMeta(block.meta);
  const errorDetail = isError ? readError(block) : void 0;
  return {
    phase,
    query,
    sources: meta?.sources ?? [],
    truncated: meta !== void 0 && meta.truncated,
    valid: meta !== void 0,
    isError,
    isChild,
    ...errorDetail === void 0 ? {} : { errorDetail },
    output: isChild || meta === void 0 ? flattenContent(block.content) : ""
  };
}
function readQuery(block, phase) {
  const raw = phase === "start" ? block.argsRaw : block.call?.argsRaw;
  if (typeof raw !== "string" || raw === "") return "";
  let value;
  try {
    value = JSON.parse(raw);
  } catch (_error) {
    return "";
  }
  if (!isRecord(value)) return "";
  if (Array.isArray(value.queries)) {
    const queries = value.queries.filter((query) => typeof query === "string" && query.trim() !== "");
    if (queries.length > 0) return queries.map((query) => query.trim()).join(" \xB7 ");
  }
  return typeof value.query === "string" && value.query.trim() !== "" ? value.query.trim() : "";
}
function readMeta(value) {
  if (!isRecord(value) || typeof value.truncated !== "boolean") return void 0;
  if (value.answer !== void 0 && typeof value.answer !== "string") return void 0;
  const sources = readSources(value.sources);
  return sources === void 0 ? void 0 : { sources, truncated: value.truncated };
}
function readSources(value) {
  if (!Array.isArray(value)) return void 0;
  const sources = [];
  for (const source of value) {
    if (!isRecord(source) || typeof source.url !== "string") return void 0;
    if (source.title !== void 0 && typeof source.title !== "string") return void 0;
    if (source.snippet !== void 0 && typeof source.snippet !== "string") return void 0;
    if (source.publishedAt !== void 0 && typeof source.publishedAt !== "string") return void 0;
    sources.push(readSource(
      source.url,
      optionalText(source.title),
      optionalText(source.snippet),
      optionalText(source.publishedAt)
    ));
  }
  return sources;
}
function readSource(url, title, snippet, publishedAt) {
  const parsed = parseURL(url);
  const href = parsed?.protocol === "http:" || parsed?.protocol === "https:" ? url : void 0;
  const domain = parsed?.hostname.replace(/^www\./iu, "") ?? "";
  const letter = firstCharacter(domain || title || url);
  return {
    url,
    ...href === void 0 ? {} : { href },
    ...title === void 0 ? {} : { title },
    ...snippet === void 0 ? {} : { snippet },
    ...publishedAt === void 0 ? {} : { publishedAt },
    domain,
    letter,
    hue: hueOf(domain || url)
  };
}
function optionalText(value) {
  return typeof value === "string" ? value.trim() || void 0 : void 0;
}
function readError(block) {
  const reason = optionalText(block.error?.reason);
  if (reason === void 0) return void 0;
  return reason.length > ERROR_LIMIT ? `${reason.slice(0, ERROR_LIMIT)}\u2026` : reason;
}
function flattenContent(content) {
  if (content === void 0) return "";
  let output = "";
  let separator = "";
  for (const block of content) {
    let text;
    if (isRecord(block) && block.type === "text" && typeof block.text === "string") text = block.text;
    else {
      try {
        text = JSON.stringify(block, null, 2) ?? "";
      } catch (_error) {
        continue;
      }
    }
    const remaining = OUTPUT_LIMIT - output.length;
    const addition = separator + text.slice(0, remaining + 1);
    output += addition.slice(0, remaining);
    if (addition.length > remaining) return `${output}\u2026`;
    separator = "\n";
  }
  return output;
}
function parseURL(value) {
  try {
    return new URL(value);
  } catch {
    return void 0;
  }
}
function firstCharacter(value) {
  const codePoint = value.trim().codePointAt(0);
  return codePoint === void 0 ? "?" : String.fromCodePoint(codePoint).toUpperCase();
}
function hueOf(value) {
  let hue = 0;
  for (let index = 0; index < value.length; index++) hue = (hue * 31 + value.charCodeAt(index)) % 360;
  return hue;
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// src/client/stage-summary.ts
var IMAGE_STRIP_MIN = 4;
function keepInCollapsedTimeline(entry) {
  return entry.kind === "browser" || entry.kind === "image" && "kind" in entry.call && readImageAttachments(entry.call).length > 0;
}
function publicProgress(assistant) {
  const text = assistant?.blocks.flatMap((block) => block.kind === "text" && block.text.trim() ? [block.text.trim()] : []).join("\n\n");
  return text || void 0;
}
function toolPhase(call) {
  return "kind" in call ? "result" : call.phase;
}
function toolFailed(call) {
  return "kind" in call && (call.isError || call.error?.code === "interrupted" || call.meta?.stopped === true);
}
function activityFamily(name) {
  switch (name) {
    case "read":
      return "read";
    case "grep":
    case "glob":
      return "find";
    case "bash":
    case "pwsh":
      return "command";
    case "edit":
    case "write":
    case "apply_patch":
      return "edit";
    case "web_search":
      return "web";
    case "web_fetch":
      return "browse";
    default:
      return sessionActivity(name) ? "session" : "other";
  }
}
function activityIcon(name) {
  return sessionActivity(name)?.icon ?? activityFamily(name);
}
var familyActions = {
  read: "activityReadFile",
  find: "activitySearchFiles",
  command: "activityRunCommand",
  edit: "activityEditFile",
  web: "activitySearchWeb",
  browse: "activityReadWeb",
  other: "activityCallTool",
  session: "activityCallTool"
};
function argument(call, ...keys) {
  for (const key of keys) {
    const value = call.args?.textPrefix?.(key, 512);
    if (value?.trim()) return value.trim();
  }
}
function toolAction(call) {
  if (call.name === "read_image") return "activityViewImage";
  if (call.name === "ask_user_question") return "activityAskQuestion";
  return sessionActivity(call.name)?.action ?? familyActions[activityFamily(call.name)];
}
function toolDetail(call) {
  if (call.name === "read_image") return argument(call, "file_path", "path");
  switch (activityFamily(call.name)) {
    case "read":
    case "edit":
      return argument(call, "file_path", "path");
    case "find":
      return argument(call, "pattern", "path");
    case "command":
      return argument(call, "description", "command");
    case "web": {
      const queries = call.args?.value?.("queries");
      if (Array.isArray(queries)) return queries.filter((query) => typeof query === "string").join(" \xB7 ");
      return argument(call, "query");
    }
    case "browse":
      return argument(call, "url");
    case "session":
      return void 0;
    case "other":
      return call.name || void 0;
  }
}
function toolCommand(call) {
  const value = call.args?.value?.("command");
  return typeof value === "string" ? value : argument(call, "command");
}
function singleLine(value) {
  return value?.replace(/\s+/gu, " ").trim() || void 0;
}
function fileName(path) {
  return path.split(/[\\/]/u).filter(Boolean).at(-1) ?? path;
}
function toolDetailLabel(call, t) {
  const phase = toolPhase(call);
  const action = t(toolAction(call));
  const session = sessionActivity(call.name);
  if (session) {
    if ("kind" in call) {
      const label = sessionResultLabel(session.op, call);
      return label ? t(label) : `${t("activityCallTool")} ${call.name}`;
    }
    return t(phase === "preparing" ? "activityPreparing" : "activityRunning").replace("{action}", action);
  }
  const family = activityFamily(call.name);
  const detail = singleLine(toolDetail(call));
  if (family === "command") return singleLine(toolCommand(call)) ?? detail ?? action;
  if (family === "web" || family === "find") {
    const query = detail ?? (family === "web" ? singleLine(readWebSearch(phase, call).query) : void 0);
    return query ? t("activityDetailSearch").replace("{target}", () => query) : action;
  }
  if (detail && (family === "read" || family === "edit")) {
    const target = fileName(detail);
    if (phase === "result") {
      const key = family === "read" ? "activityDetailRead" : call.name === "write" ? "activityDetailWrite" : "activityDetailEdit";
      return t(key).replace("{target}", () => target);
    }
    return `${t("activityRunning").replace("{action}", action)} ${target}`;
  }
  return detail ? `${action} ${detail}` : action;
}
var groupLabels = {
  read: ["groupReadOne", "groupRead"],
  find: ["groupFindOne", "groupFind"],
  command: ["groupCommandOne", "groupCommand"],
  edit: ["groupEditOne", "groupEdit"],
  web: ["webSearchDone", "groupWeb"],
  browse: ["groupBrowseOne", "groupBrowse"],
  other: ["groupOtherOne", "groupOther"],
  session: ["groupSession", "groupSession"]
};
function activityGroupLabel(calls, t) {
  const counts = /* @__PURE__ */ new Map();
  let firstSessionLabel;
  for (const call of calls) {
    if (!("kind" in call)) continue;
    const family = activityFamily(call.name);
    const session = sessionActivity(call.name);
    if (session && !counts.has(family)) firstSessionLabel = sessionResultLabel(session.op, call);
    counts.set(family, (counts.get(family) ?? 0) + 1);
  }
  if (!counts.size) return t("activityRunning").replace("{action}", t(toolAction(calls[0])));
  return [...counts].map(([family, count]) => {
    const label = family === "session" && count === 1 ? firstSessionLabel : void 0;
    return t(label ?? groupLabels[family][count === 1 ? 0 : 1]).replace("{count}", String(count));
  }).join(t("summaryActionSeparator"));
}
function textParts(content) {
  return (content ?? []).flatMap((part) => typeof part === "object" && part !== null && "type" in part && part.type === "text" && "text" in part && typeof part.text === "string" ? [part.text] : []).join("\n\n");
}
function toolResultText(call) {
  return "kind" in call ? call.error?.reason || textParts(call.content) : "";
}
function containsQuestion(call) {
  return call.name === "ask_user_question" || (call.subCalls?.some(containsQuestion) ?? false);
}
var projectableKinds = /* @__PURE__ */ new Set(["assistant-step", "tool-call", "context", "model-retry"]);
function isNativeInteraction(node) {
  if (node?.visibility !== "visible") return false;
  return node.kind === "steering" || node.kind === "question-reply" || node.kind === "tool-call" && containsQuestion(node.data.root);
}
function hasPendingQuestion(call) {
  return call.name === "ask_user_question" && toolPhase(call) !== "result" || (call.subCalls?.some(hasPendingQuestion) ?? false);
}
function splitTurnTimeline(nodes, keys, updates) {
  const ordered = keys.map((key) => nodes.get(key));
  const firstOutput = ordered.findIndex((node) => node?.kind === "turn-process") + 1;
  const boundary = ordered.findIndex((node, index) => index >= firstOutput && isNativeInteraction(node));
  if (boundary === -1) return;
  const prefix = { keys: [], data: /* @__PURE__ */ new Set(), boundaryKey: keys[boundary] };
  const continuations = /* @__PURE__ */ new Map();
  let current = prefix;
  let followingBoundary = prefix.boundaryKey;
  let activeAnchor;
  let waitingForQuestion = false;
  for (const [index, node] of ordered.entries()) {
    if (node === void 0) continue;
    const key = keys[index];
    if (index >= boundary && isNativeInteraction(node)) {
      current = void 0;
      followingBoundary = key;
      activeAnchor = void 0;
      waitingForQuestion = node.kind === "tool-call" && hasPendingQuestion(node.data.root);
      continue;
    }
    if (index > boundary && node.kind === CONTINUATION_NODE && current === void 0 && node.visibility === "visible") {
      current = { keys: [], data: /* @__PURE__ */ new Set(), boundaryKey: followingBoundary };
      const { continuationId } = node.data;
      continuations.set(continuationId, current);
      activeAnchor = continuationId;
      continue;
    }
    if (updates?.has(key)) {
      (current ?? prefix).keys.push(key);
    } else if (current && projectableKinds.has(node.kind)) {
      current.keys.push(key);
      current.data.add(node.data);
    }
  }
  return { ...prefix, continuations, activeAnchor: waitingForQuestion ? void 0 : activeAnchor };
}
function assistantEntry(assistant, closingStep, liveTail) {
  if (assistant.step === closingStep) return;
  const id = `step:${assistant.step}`;
  const text = publicProgress(assistant);
  const rich = assistant.blocks.some((block) => block.kind !== "text" && block.kind !== "reasoning" && block.kind !== "tool-call");
  if (rich || liveTail && text && !assistant.blocks.some((block) => block.kind === "tool-call")) {
    return { kind: "response", id, assistant };
  }
  if (text) return { kind: "note", id, text, running: assistant.status === "running" };
}
function thinkingEntry(assistant) {
  const reasoning = assistant.blocks.flatMap((block) => block.kind === "reasoning" && block.text.trim() ? [block.text] : []);
  if (reasoning.length) return { id: `step:${assistant.step}`, label: "thinking", text: reasoning.join("\n\n") };
}
function addTool(events, call) {
  if (containsQuestion(call)) return;
  const result = "kind" in call;
  const position = { time: result ? call.callTime ?? call.time : call.time, seq: result ? call.seq : 0 };
  const id = `tool:${call.callId}`;
  if (call.name === PROGRESS_TOOL) {
    const text = result ? reportedProgress(call) : void 0;
    if (text) events.push({ ...position, entry: { kind: "note", id, text } });
  } else if (call.name === "read_image") {
    events.push({ ...position, entry: { kind: "image", id, call } });
  } else if (toolFailed(call)) {
    events.push({ ...position, entry: { kind: "error", id, call } });
  } else {
    events.push({ ...position, entry: call });
  }
  for (const child of call.subCalls ?? []) addTool(events, child);
}
function projectTimeline(tools, assistants, contexts, retries, closingStep, live, browserEnd) {
  const events = [];
  const system = [];
  for (const context of contexts) {
    const producer = context.producer;
    system.push({ time: context.time, entry: {
      id: `context:${context.seq}`,
      label: "context",
      name: producer?.name,
      text: textParts(context.content)
    } });
  }
  for (const assistant of assistants) {
    const reasoning = thinkingEntry(assistant);
    if (reasoning) system.push({ time: assistant.time, entry: reasoning });
    const entry = assistantEntry(assistant, closingStep, live && assistant === assistants.at(-1));
    if (entry) events.push({ time: assistant.time, seq: assistant.finalNode?.seq ?? -1, entry });
  }
  for (const { root } of tools) addTool(events, root);
  for (const { current } of retries) {
    const { time, seq } = current;
    events.push({ time, seq, entry: { kind: "retry", id: `retry:${seq}` } });
  }
  events.sort((a, b) => a.time - b.time || a.seq - b.seq);
  const entries = [];
  let browser;
  let captureOrder = 0;
  const captures = /* @__PURE__ */ new Map();
  const shown = /* @__PURE__ */ new Map();
  let printedCapture;
  const pendingImages = [];
  let previews = [];
  function finishImages() {
    if (!pendingImages.length) return;
    if (previews.length >= IMAGE_STRIP_MIN) entries.push({ ...pendingImages[0], strip: previews });
    else entries.push(...pendingImages);
    pendingImages.length = 0;
    previews = [];
  }
  for (const { entry } of events) {
    if (!("id" in entry && entry.kind === "image")) finishImages();
    const call = "id" in entry ? entry.kind === "error" ? entry.call : void 0 : entry;
    const command = call && (call.name === "bash" || call.name === "pwsh") ? toolCommand(call) : void 0;
    if (call && command && isBrowserCommand(call.name, command)) {
      const action = singleLine(argument(call, "description"));
      if (!browser || browser.state === "finished" || browser.state === "stopped") {
        browser = { kind: "browser", id: "browser:" + call.callId, callId: call.callId, state: "running" };
        entries.push(browser);
      }
      const previousAction = browser.action;
      browser.state = "running";
      browser.callId = call.callId;
      if (action) browser.action = action;
      if ("kind" in call) {
        const output = textParts(call.content).trimEnd();
        if (call.error?.code === "interrupted" || /\n?\[stopped: [^\n]+\]$/u.test(output) || call.meta?.stopped === true) {
          browser.state = "stopped";
        } else if (toolFailed(call) || /^\[(?:exit code: (?!0\])[^\n]+|timed out after [^\n]+|killed by signal: [^\n]+)\]$/mu.test(output)) {
          browser.state = "failed";
        } else {
          const script = call.args?.text?.("command") ?? command;
          const receipt = readBrowserReceipt(output, script);
          const paths = declaredScreenshotPaths(script);
          if (receipt.preview) paths.push(receipt.preview);
          for (const path of paths) captures.set(path, { owner: browser, order: ++captureOrder });
          const screenshotOutput = browserScreenshotOutput(script, output);
          if (screenshotOutput) {
            printedCapture = { output: screenshotOutput, owner: browser, order: ++captureOrder };
          }
          if (receipt.finished) {
            browser.state = "finished";
            browser.action = receipt.summary ?? previousAction ?? action;
          }
        }
      }
      continue;
    }
    if ("id" in entry && entry.kind === "image" && (captures.size || printedCapture)) {
      const requested = argument(entry.call, "file_path", "path");
      const canonical = "kind" in entry.call ? entry.call.meta?.path : void 0;
      const paths = [typeof canonical === "string" ? canonical : void 0, requested];
      const declared = paths.find((path) => path !== void 0 && captures.has(path));
      const printed = printedCapture && paths.some((path) => hasBrowserScreenshotPath(printedCapture?.output, path)) ? printedCapture : void 0;
      const capture = declared === void 0 ? printed : captures.get(declared);
      if (capture) {
        finishImages();
        if (!("kind" in entry.call)) continue;
        const preview = readImageAttachments(entry.call).at(-1);
        if (preview) {
          if (capture.order >= (shown.get(capture.owner) ?? 0)) {
            capture.owner.preview = preview;
            shown.set(capture.owner, capture.order);
          }
          if (declared !== void 0) captures.delete(declared);
          if (printed?.owner === capture.owner) printedCapture = void 0;
          continue;
        }
      }
    }
    if ("id" in entry && entry.kind === "image") {
      const { call: call2 } = entry;
      if ("kind" in call2 && !call2.error?.reason) {
        const images = readImageAttachments(call2);
        if (images.length && !imageResultText(call2.content, true)) {
          pendingImages.push(entry);
          previews.push(...images);
          continue;
        }
      }
      finishImages();
    }
    if ("id" in entry) {
      entries.push(entry);
    } else {
      const previous = entries.at(-1);
      if (previous?.kind === "group") previous.calls.push(entry);
      else entries.push({ kind: "group", id: `group:${previous?.id ?? "start"}`, calls: [entry] });
    }
  }
  finishImages();
  if (browser?.state === "running" && (!live || browserEnd)) browser.state = browserEnd ?? "finished";
  return { entries, system: system.sort((a, b) => a.time - b.time).map(({ entry }) => entry) };
}
function settledToolTree(call) {
  return "kind" in call && (call.subCalls?.every(settledToolTree) ?? true);
}
function replaceRow(rows, index, row) {
  if (row === void 0 || rows[index] === row) return rows;
  const next = rows.slice();
  next[index] = row;
  return next;
}
function createTimelineProjector() {
  let cache;
  return (...input) => {
    const [tools, assistants, contexts, retries, closingStep, live, browserEnd] = input;
    const tail = assistants.at(-1);
    if (live && tail && cache) {
      const [oldTools, oldSteps, oldContexts, oldRetries, oldClosingStep, , oldBrowserEnd] = cache.input;
      const oldTail = oldSteps.at(-1);
      if (tools === oldTools && contexts === oldContexts && retries === oldRetries && closingStep === oldClosingStep && browserEnd === oldBrowserEnd && tail.step === oldTail?.step && tail.time === oldTail.time && tail.finalNode?.seq === oldTail.finalNode?.seq && assistants.length === oldSteps.length && assistants.every((step, index) => index === assistants.length - 1 || step === oldSteps[index])) {
        const { outputIndex, thinkingIndex, timeline: timeline2 } = cache;
        let output = assistantEntry(tail, closingStep, true);
        let thinking = thinkingEntry(tail);
        if (Boolean(output) === outputIndex >= 0 && Boolean(thinking) === thinkingIndex >= 0) {
          const oldOutput = timeline2.entries[outputIndex];
          const oldThinking = timeline2.system[thinkingIndex];
          if (output?.kind === "note" && oldOutput?.kind === "note" && output.text === oldOutput.text && output.running === oldOutput.running) output = oldOutput;
          if (thinking?.text === oldThinking?.text) thinking = oldThinking;
          cache.input = input;
          return cache.timeline = {
            entries: replaceRow(timeline2.entries, outputIndex, output),
            system: replaceRow(timeline2.system, thinkingIndex, thinking)
          };
        }
      }
    }
    const timeline = projectTimeline(...input);
    cache = void 0;
    if (live && tail && tools.every(({ root }) => settledToolTree(root)) && assistants.every((step, index) => index === assistants.length - 1 || step.step !== tail.step)) {
      const id = `step:${tail.step}`;
      cache = {
        input,
        timeline,
        outputIndex: timeline.entries.findIndex((entry) => entry.id === id),
        thinkingIndex: timeline.system.findIndex((entry) => entry.id === id)
      };
    }
    return timeline;
  };
}
function reasoningTitle(assistant) {
  if (assistant?.status !== "running") return;
  const reasoning = assistant.blocks.findLast((block) => block.kind === "reasoning")?.text;
  if (typeof reasoning !== "string") return;
  return reasoning.slice(-4096).split(/\r?\n/u).map(
    (line) => /^[\t ]*\*\*([^*]{1,80})\*\*[：:]?[\t ]*$/u.exec(line)?.[1]?.trim()
  ).findLast((title) => !!title);
}
function activeTimelineTitle(timeline, assistant, t) {
  const last = timeline.entries.at(-1);
  if (last?.kind === "group") {
    const current = last.calls.findLast((call) => toolPhase(call) !== "result") ?? last.calls.at(-1);
    const session = sessionActivity(current.name);
    if (session && "kind" in current) return;
    const icon = activityIcon(current.name);
    const action = t(toolPhase(current) === "preparing" ? "activityPreparing" : "activityRunning").replace("{action}", t(toolAction(current)));
    const detail = toolDetail(current)?.split(/\r?\n/u, 1)[0]?.trim();
    const label = detail && (icon === "read" || icon === "edit") ? fileName(detail) : detail;
    return { icon, groupId: last.id, text: label ? `${action} \xB7 ${label}` : session ? action : reasoningTitle(assistant) ?? action };
  }
  if (last?.kind === "image" && toolPhase(last.call) !== "result") return;
  if (last?.kind === "response" && assistant?.blocks.at(-1)?.kind === "text") return;
  if (timeline.entries.some((entry) => entry.kind === "browser" && entry.state === "running")) return;
  return { icon: "other", text: reasoningTitle(assistant) ?? t("thinkingRunning") };
}
function turnAnswerStep(answerStep, last) {
  if (answerStep != null) return answerStep;
  return last?.blocks.some((block) => block.kind === "text" ? block.text.trim() : block.kind !== "tool-call" && block.kind !== "reasoning") ? last.step : null;
}

// src/client/Assistant.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
var Assistant = (0, import_react3.memo)(function Assistant2({
  node,
  groupPart,
  sessionId,
  useTurnData,
  openFile,
  renderMessageImages,
  renderFactorySlot,
  loadImage,
  fileMentions,
  resolveFilePath,
  useContextMenu,
  useOutputPreferences,
  outputText,
  t,
  inTimeline
}) {
  const { motion, layout, density, textSize } = useOutputPreferences((state) => state.value);
  const getTriggerProps = useContextMenu?.().getTriggerProps;
  const getFileTriggerProps = (0, import_react3.useMemo)(() => getTriggerProps && resolveFilePath && sessionId ? (path) => getTriggerProps(() => ({
    kind: "file",
    value: { sessionId, path: resolveFilePath(path) }
  })) : void 0, [getTriggerProps, resolveFilePath, sessionId]);
  const data = node.data;
  const running = data.status === "running";
  const streamingIndex = running ? data.blocks.length - 1 : -1;
  const concise = layout === "cards";
  const reasoningLast = data.blocks[data.blocks.length - 1]?.kind === "reasoning";
  const reasoningActive = running && reasoningLast;
  const [thinkingOpen, toggleThinking] = useThinkingOpen(`${sessionId}:${data.turn}:${data.step}`, false);
  const thinkingBodyId = `dsh-output-thinking-${sessionId}-${data.turn}-${data.step}`.replace(/[^A-Za-z0-9_-]/gu, "-");
  const turn = node.location.kind === "turn" || node.location.kind === "step" ? node.location.turn : void 0;
  const tail = useTurnData("turn-tail");
  const turnProcess = useTurnData("turn-process");
  const finalStep = turn?.steps.at(-1)?.data.get("assistant-step");
  const finalAnswer = turn?.status === "closed" && turnAnswerStep(turnProcess?.answerStep, finalStep) === data.step;
  const owner = (0, import_react3.useMemo)(() => {
    if (turn?.status !== "closed" || !data.finalNode || tail?.closing?.finalNode.seq !== data.finalNode.seq) return void 0;
    return { turn, seq: data.finalNode.seq, openFile };
  }, [turn, data.finalNode, tail, openFile]);
  const mentions = (0, import_react3.useMemo)(
    () => owner && typeof fileMentions === "function" ? fileMentions(owner, getFileTriggerProps) : void 0,
    [owner, fileMentions, getFileTriggerProps]
  );
  const labels = (0, import_react3.useMemo)(() => ({
    code: {
      copyLabel: t("copy"),
      copiedLabel: t("copied"),
      toolbarLabels: { codeLabel: t("codeBlock.title"), wrapLabel: t("codeBlock.wrap"), unwrapLabel: t("codeBlock.unwrap") }
    },
    footnotes: t("markdown.footnotes")
  }), [t]);
  const pathImages = (0, import_react3.useMemo)(() => ({ resolve(value) {
    let path;
    try {
      path = decodeURIComponent(value.split(/[?#]/u)[0] ?? "");
    } catch (_error) {
      return void 0;
    }
    return fileMediaUrl(document.baseURI, path);
  } }), []);
  const reasoning = [];
  const response = [];
  for (let index = 0; index < data.blocks.length; index++) {
    const block = data.blocks[index];
    if (block.kind === "tool-call" || groupPart === "reasoning" && block.kind !== "reasoning" || groupPart === "response" && block.kind === "reasoning") continue;
    if (block.kind === "reasoning") {
      if (!block.text.trim()) continue;
      reasoning.push(/* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        StreamMarkdown,
        {
          text: block.text,
          running: index === streamingIndex,
          motion,
          labels,
          compact: true
        },
        index
      ));
    } else if (block.kind === "text") {
      if (!block.text.trim()) continue;
      response.push(/* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        StreamMarkdown,
        {
          text: block.text,
          running: index === streamingIndex,
          motion,
          labels,
          mentions,
          pathImages
        },
        index
      ));
    } else if (block.kind === "image") {
      const first = index;
      const images = [{ attachment: block.attachment }];
      while (data.blocks[index + 1]?.kind === "image") {
        const next = data.blocks[++index];
        if (next.kind === "image") images.push({ attachment: next.attachment });
      }
      response.push(/* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        SessionImageGallery,
        {
          images,
          renderMessageImages,
          renderFactorySlot,
          loadImage,
          fallback: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dsh-output-stopped", children: outputText("imagesUnavailable") })
        },
        first
      ));
    } else {
      response.push(/* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        import_dsh_client_ui_primitives2.JsonBlock,
        {
          label: t("message.unknownBlock"),
          payload: block.block,
          truncatedLabel: (total) => t("json.truncated", { total })
        },
        index
      ));
    }
  }
  const hasReasoning = data.blocks.some((block) => block.kind === "reasoning" && block.text.trim());
  const hasResponse = data.blocks.some((block) => block.kind === "text" ? block.text.trim() : block.kind !== "reasoning" && block.kind !== "tool-call");
  const conclusion = concise && data.status === "settled" && response.length > 0 && finalAnswer;
  const visibleAnswer = concise && data.status === "interrupted" && finalAnswer && response.length > 0;
  const rowOwnsStop = concise && hasReasoning && data.status === "interrupted" && reasoningLast;
  const reasoningSeatOwnsStop = hasReasoning && !hasResponse;
  const seatOwnsStop = !rowOwnsStop && (groupPart === void 0 ? true : groupPart === "reasoning" ? reasoningSeatOwnsStop : !reasoningSeatOwnsStop);
  const interrupted = !inTimeline && data.status === "interrupted" && (concise ? seatOwnsStop : groupPart !== "reasoning" || !hasResponse);
  if (!reasoning.length && !response.length && !interrupted) return null;
  const checklistStep = layout === "checklist" && (reasoning.length > 0 || !hasReasoning && (response.length > 0 || interrupted));
  const showStopped = interrupted && (layout !== "checklist" || !hasReasoning && !checklistStep);
  const thinkingStatus = rowOwnsStop ? "interrupted" : reasoningActive ? "running" : "settled";
  const reasoningSection = reasoning.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("section", { className: "dsh-output-reasoning", "aria-label": outputText("thinking"), children: [
    !concise && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "dsh-output-label", children: outputText("thinking") }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { "data-reasoning-full": true, children: reasoning })
  ] });
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
    "div",
    {
      className: `dsh-output-assistant${checklistStep ? " dsh-output-checklist-step" : ""}`,
      "data-output-layout": layout,
      "data-output-part": groupPart,
      "data-output-density": density,
      "data-output-text-size": textSize,
      "data-output-both": reasoning.length > 0 && response.length > 0 || void 0,
      "data-output-running": running || void 0,
      "data-output-conclusion": conclusion || void 0,
      "data-output-visible-answer": visibleAnswer || void 0,
      children: [
        checklistStep && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(StepLabel, { step: data.step, status: data.status, text: outputText }),
        concise && reasoningSection ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
          ThinkingDisclosure,
          {
            id: thinkingBodyId,
            status: thinkingStatus,
            text: outputText,
            open: thinkingOpen,
            onToggle: toggleThinking,
            children: reasoningSection
          }
        ) : reasoningSection,
        response.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("section", { className: "dsh-output-answer", "aria-label": outputText("answer"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "dsh-output-label dsh-output-answer-label", children: outputText("answer") }),
          response
        ] }),
        showStopped && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dsh-output-stopped", children: outputText("stopped") })
      ]
    }
  );
});

// src/client/TurnProcess.tsx
var import_react9 = require("react");
var import_dsh_client_store2 = require("@deepseek-ai/dsh-client-store");

// src/client/ReadImage.tsx
var import_react5 = require("react");

// src/client/TimelineDisclosure.tsx
var import_react4 = require("react");
var import_jsx_runtime5 = require("react/jsx-runtime");
function TimelineBody({ id, open, children }) {
  const setBody = (0, import_react4.useCallback)((body) => {
    body?.toggleAttribute("inert", !open);
  }, [open]);
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
    "div",
    {
      ref: setBody,
      id,
      className: "dsh-output-timeline-disclosure",
      "data-open": open || void 0,
      "aria-hidden": !open || void 0,
      children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "dsh-output-timeline-disclosure-clip", children })
    }
  );
}
function TimelineChevron() {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "dsh-output-process-chevron", "aria-hidden": "true" });
}
function TimelineDisclosure({ caption, className, children }) {
  const id = (0, import_react4.useId)();
  const [open, setOpen] = (0, import_react4.useState)(false);
  const [visited, setVisited] = (0, import_react4.useState)(false);
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("button", { type: "button", className: "dsh-output-timeline-caption", "aria-expanded": open, "aria-controls": id, onClick: () => {
      setOpen(!open);
      setVisited(true);
    }, children: [
      caption,
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(TimelineChevron, {})
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(TimelineBody, { id, open, children: visited && children() })
  ] });
}

// src/client/ReadImage.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
function filePath(argsRaw) {
  if (!argsRaw) return;
  try {
    const args = JSON.parse(argsRaw);
    if (typeof args?.file_path === "string") return args.file_path;
  } catch (_error) {
  }
}
function ImageIcon({ stacked }) {
  if (stacked) return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
    "svg",
    {
      viewBox: "0 0 16 16",
      width: "16",
      height: "16",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.15",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { d: "m5 4 .4-1.3a1.6 1.6 0 0 1 1.9-1.2l6 1.5a1.6 1.6 0 0 1 1.2 1.9l-1.2 5a1.6 1.6 0 0 1-1.2 1.2" }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("g", { transform: "rotate(-10 6.5 9)", children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("rect", { x: "1.5", y: "5", width: "10", height: "8.5", rx: "1.75" }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("circle", { cx: "4.5", cy: "8", r: ".55" }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { d: "m2 12 2-1.7 1.6 1.2 2.7-2.6 3 3" })
        ] })
      ]
    }
  );
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
    "svg",
    {
      viewBox: "0 0 16 16",
      width: "14",
      height: "14",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.2",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("rect", { x: "1.5", y: "2.5", width: "13", height: "11", rx: "2" }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("circle", { cx: "5.5", cy: "6", r: "1" }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { d: "m2 11 3-2.5 2 1.5 3-3 4 4" })
      ]
    }
  );
}
function ReadImageRow({ useDisclosure, useOutputPreferences, ...props }) {
  const concise = useOutputPreferences((state) => state.value.layout === "cards");
  const nativeDisclosure = useDisclosure();
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ImageActivity, { ...props, nativeDisclosure: concise ? void 0 : nativeDisclosure });
}
function ImageActivity({
  phase,
  block,
  loadImage,
  openFile,
  inspect,
  nativeDisclosure,
  renderFactorySlot,
  renderMessageImages,
  t,
  cardMode,
  strip
}) {
  const bodyId = (0, import_react5.useId)();
  const [chosen, setChosen] = (0, import_react5.useState)();
  const timeline = nativeDisclosure === void 0;
  const settled = phase === "result";
  const meta = block.meta;
  const stopped = settled && (block.error?.code === "interrupted" || meta?.stopped === true);
  const failed = settled && block.isError === true;
  const attachments = (0, import_react5.useMemo)(() => strip ?? (settled ? readImageAttachments(block) : []), [block, settled, strip]);
  const mediaCard = !strip && timeline && cardMode !== void 0 && (!settled || attachments.length > 0);
  const compactImage = mediaCard && cardMode === "compact";
  const expanded = nativeDisclosure?.expanded ?? chosen ?? attachments.length > 0;
  const toggle = nativeDisclosure?.toggle ?? (() => setChosen(!expanded));
  const recordedPath = settled && typeof meta?.path === "string" && isAbsoluteWorkspacePath(meta.path) ? meta.path : void 0;
  const path = recordedPath ?? filePath(settled ? block.call?.argsRaw : block.argsRaw);
  const name = attachments.map((attachment) => attachment.name).filter(Boolean).join(" \xB7 ") || path?.split(/[\\/]/u).at(-1);
  const label = attachments.length > 0 ? t("imageViewed").replace("{images}", () => imageCountLabel(attachments.length, t)) : t(stopped ? "imageStopped" : failed ? "imageFailed" : settled ? "imageNoPreview" : phase === "preparing" ? "imagePreparing" : "imageRunning");
  const detail = settled ? imageResultText(block.content, attachments.length > 0) || block.error?.reason : void 0;
  const source = !timeline && settled && !failed && !stopped && path && openFile && (block.parentCallId === void 0 || isAbsoluteWorkspacePath(path)) ? { path, openFile } : void 0;
  const hasDetails = !!(attachments.length || detail || source || !timeline && settled && inspect);
  const summary = /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ImageIcon, { stacked: !!strip }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: label }),
    !timeline && name && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dsh-output-image-name", title: name, children: name })
  ] });
  const gallery = {
    loadImage,
    renderFactorySlot,
    renderMessageImages,
    fallback: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dsh-output-image-detail", children: t("imagesUnavailable") })
  };
  const content = /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-output-image-body", children: [
    attachments.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "div",
      {
        className: "dsh-output-image-gallery",
        "data-output-media-preview": mediaCard || void 0,
        "data-output-compact-preview": compactImage || void 0,
        children: strip ? strip.map((attachment, index) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
          "div",
          {
            className: "dsh-output-image-thumb",
            style: { aspectRatio: Math.max(0.6, Math.min(1.55, attachment.width / attachment.height)) },
            children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(SessionImageGallery, { ...gallery, images: [{ attachment }] })
          },
          attachment.attachmentId + ":" + index
        )) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(SessionImageGallery, { ...gallery, images: attachments.map((attachment) => ({ attachment })) })
      }
    ),
    detail && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dsh-output-image-detail", children: detail }),
    !timeline && (source || inspect) && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-output-image-actions", children: [
      source && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", title: source.path, onClick: () => source.openFile(source.path), children: t("imageOpenFile") }),
      inspect && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", onClick: inspect, children: t("imageInspect") })
    ] })
  ] });
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
    "div",
    {
      className: "dsh-output-image-read",
      "data-output-timeline-image": timeline || void 0,
      "data-tool": "read_image",
      "data-output-image-strip": strip ? strip.length : void 0,
      "data-output-media-card": mediaCard || void 0,
      "data-output-media-compact": compactImage || void 0,
      "data-state": stopped ? "stopped" : failed ? "error" : settled ? "ok" : phase === "preparing" ? "preparing" : "running",
      children: [
        hasDetails ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
          "button",
          {
            className: "dsh-output-image-caption",
            type: "button",
            title: name,
            "aria-controls": bodyId,
            "aria-expanded": expanded,
            onClick: toggle,
            children: [
              summary,
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(TimelineChevron, {})
            ]
          }
        ) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dsh-output-image-caption", title: name, children: summary }),
        hasDetails && (timeline ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(TimelineBody, { id: bodyId, open: expanded, children: content }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { id: bodyId, hidden: !expanded, children: expanded && content }))
      ]
    }
  );
}

// src/client/LiveTurnProgress.tsx
var import_react6 = require("react");

// src/client/assets/running-whale@2x.png
var running_whale_2x_default = "data:image/png;base64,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";

// src/client/LiveTurnProgress.tsx
var import_jsx_runtime7 = require("react/jsx-runtime");
var WHALE_AT_REST = "M8.844 13.742C8.967 12.328 8.45 10.4 8.45 9.65C8.45 8.94 8.88 8.43 9.6 8.43C11.285 8.43 12.106 8.281 12.685 8.104C13.71 7.791 14.585 6.768 15.055 5.945C15.137 5.803 14.99 5.641 14.829 5.671C13.829 5.86 12.828 5.376 11.827 4.978C10.659 4.514 9.491 4.707 8.935 4.876C8.805 4.915 8.658 4.819 8.636 4.686C8.468 3.643 7.405 2.615 5.498 2.238C4.54 2.048 3.748 1.574 3.347 1.202C3.252 1.113 3.088 1.125 3.03 1.242C2.628 2.059 2.168 3.82 5.248 6.115C5.82 6.494 6.31 6.785 6.574 7.637C6.72 8.104 6.157 9.168 6.061 9.368C5.157 11.27 5.089 12.19 4.926 13.742";
function duration(ms, t) {
  const total = Math.max(0, Math.floor(ms / 1e3));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = total % 60;
  return [
    hours > 0 ? `${hours}${t("duration.hourUnit")}` : "",
    total >= 60 ? `${minutes}${t("duration.minuteUnit")}` : "",
    `${seconds}${t("duration.secondUnit")}`
  ].join("").trim();
}
function LiveClock({ start, t }) {
  const [now, setNow] = (0, import_react6.useState)(Date.now);
  (0, import_react6.useEffect)(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 1e3);
    return () => window.clearInterval(clock);
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("time", { className: "dsh-output-live-clock", dateTime: `PT${Math.max(0, Math.floor((now - start) / 1e3))}S`, children: duration(now - start, t) });
}
function LiveTurnProgress({ start, text, t }) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "dsh-output-live-indicator", "data-output-live": true, children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "dsh-output-live-whale", "aria-hidden": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "dsh-output-live-whale-motion", style: { maskImage: `url("${running_whale_2x_default}")` } }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("svg", { width: "100%", height: "100%", viewBox: "0 0 16 16", fill: "none", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("path", { d: WHALE_AT_REST, stroke: "currentColor" }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "dsh-output-live-label", children: [
      text("activityLive"),
      start !== void 0 ? ` \xB7 ${text("processElapsed")}` : ""
    ] }),
    start !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(LiveClock, { start, t }, start)
  ] });
}

// src/client/TurnStageSummaries.tsx
var import_react7 = require("react");

// src/client/ReportedProgress.tsx
var import_dsh_client_ui_primitives3 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime8 = require("react/jsx-runtime");
function ProgressMarkdown({ text, t, running = false }) {
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_dsh_client_ui_primitives3.MarkdownText, { text, streaming: running, variant: "compact", labels: {
    code: {
      copyLabel: t("copy"),
      copiedLabel: t("copied"),
      toolbarLabels: { codeLabel: t("code"), wrapLabel: t("wrap"), unwrapLabel: t("unwrap") }
    },
    footnotes: t("footnotes")
  } });
}
function ReportedProgress({ phase, block, outputText }) {
  const text = phase === "result" ? reportedProgress(block) : void 0;
  return text ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "dsh-output-summary", children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(ProgressMarkdown, { text, t: outputText }) }) : null;
}

// src/client/TurnStageSummaries.tsx
var import_jsx_runtime9 = require("react/jsx-runtime");
var ACTIVITY_INTERVAL_MS = 900;
var THINKING_DELAY_MS = 420;
function useActivityNote({ text, icon }) {
  const [note, setNote] = (0, import_react7.useState)({ text, icon });
  const pending = (0, import_react7.useRef)(note);
  const lastPublished = (0, import_react7.useRef)(Date.now());
  const timeout = (0, import_react7.useRef)();
  (0, import_react7.useEffect)(() => {
    pending.current = { text, icon };
    if (timeout.current !== void 0 || text === note.text && icon === note.icon) return;
    timeout.current = window.setTimeout(() => {
      timeout.current = void 0;
      if (pending.current.text === note.text && pending.current.icon === note.icon) return;
      lastPublished.current = Date.now();
      setNote(pending.current);
    }, Math.max(0, ACTIVITY_INTERVAL_MS - (Date.now() - lastPublished.current)));
  }, [text, icon, note]);
  (0, import_react7.useEffect)(() => () => {
    window.clearTimeout(timeout.current);
    timeout.current = void 0;
  }, []);
  return note;
}
var icons = {
  read: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("rect", { x: "3", y: "2", width: "10", height: "12", rx: "1.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { d: "M6 5.5h4m-4 3h4m-4 3h2" })
  ] }),
  find: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("circle", { cx: "6.7", cy: "6.7", r: "3.7" }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { d: "m9.5 9.5 3.4 3.4" })
  ] }),
  command: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("rect", { x: "1.5", y: "2.5", width: "13", height: "11", rx: "2" }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { d: "m5 6 2 2-2 2m3.5 0H11" })
  ] }),
  edit: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { d: "M3 10.5 10.5 3a1.8 1.8 0 0 1 2.5 2.5L5.5 13l-3 .5.5-3ZM9.5 4l2.5 2.5" }),
  web: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("circle", { cx: "8", cy: "8", r: "5.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { d: "M2.5 8h11M8 2.5c3.3 3.1 3.3 7.9 0 11-3.3-3.1-3.3-7.9 0-11Z" })
  ] }),
  browse: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("rect", { x: "1.8", y: "3", width: "12.4", height: "10", rx: "1.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { d: "M2 6h12" })
  ] }),
  session: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("rect", { x: "2", y: "3", width: "12", height: "10", rx: "2" }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { d: "M5 6.5h6m-6 3h4" })
  ] }),
  send: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { d: "M13.5 7.5a5.5 5 0 0 1-5.5 5c-.5 0-1 0-1.5-.2L3 13.5l.8-2.9A4.6 4.6 0 0 1 2.5 7.5a5.5 5 0 0 1 11 0Z" }),
  wait: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("circle", { cx: "8", cy: "8", r: "5.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { d: "M8 4.7V8l2 1.4" })
  ] }),
  other: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { d: "m8 2 1.4 4.4L14 8l-4.6 1.6L8 14 6.4 9.6 2 8l4.4-1.6L8 2Z" }),
  error: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("circle", { cx: "8", cy: "8", r: "5.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { d: "M8 5v3.7m0 2.3h.01" })
  ] })
};
function ActivityIcon({ icon }) {
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
    "svg",
    {
      viewBox: "0 0 16 16",
      width: "14",
      height: "14",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.2",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      "data-output-activity-icon": icon,
      children: icons[icon]
    }
  );
}
function LiveCaption({ activity }) {
  const note = useActivityNote(activity);
  const label = (0, import_react7.useRef)(null);
  (0, import_react7.useLayoutEffect)(() => {
    const element = label.current;
    if (!element) return;
    const measure = () => element.toggleAttribute("data-overflow", element.scrollWidth > element.clientWidth);
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [note.text]);
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(ActivityIcon, { icon: note.icon }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { ref: label, className: "dsh-output-live-title", "data-output-live-title": true, title: note.text, children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: note.text }, note.text) })
  ] });
}
function ToolDetail({ call, text, inspectCall }) {
  const icon = activityIcon(call.name);
  const label = toolDetailLabel(call, text);
  const content = /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(ActivityIcon, { icon: icon === "web" ? "find" : icon }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: label })
  ] });
  return inspectCall ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", className: "dsh-output-activity-detail", onClick: () => inspectCall(call.callId), children: content }) : /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dsh-output-activity-detail", title: label, children: content });
}
var TimelineItem = (0, import_react7.memo)(function TimelineItem2({ entry, activity, text, renderImage, renderResponse, renderBrowserPreview, inspectCall }) {
  switch (entry.kind) {
    case "note":
      return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dsh-output-summary", "data-output-stage-note": true, children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(ProgressMarkdown, { text: entry.text, t: text, running: entry.running }) });
    case "response":
      return renderResponse(entry.assistant);
    case "image":
      return renderImage(entry.call, entry.strip);
    case "browser": {
      const status = text(entry.state === "running" ? "browserRunning" : entry.state === "finished" ? "browserFinished" : entry.state === "failed" ? "browserFailed" : "browserStopped");
      return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
        "article",
        {
          className: "dsh-output-browser",
          "data-output-browser-state": entry.state,
          "data-output-media-card": true,
          "data-output-media-compact": entry.state !== "running" || void 0,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("header", { className: "dsh-output-browser-header", children: [
              /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(ActivityIcon, { icon: entry.state === "failed" ? "error" : "browse" }),
              /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-output-browser-label", children: [
                /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("span", { className: "dsh-output-browser-status", role: "status", children: [
                  entry.action && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "dsh-output-browser-action", title: entry.action, children: entry.action }),
                  /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "dsh-output-browser-provider", children: status })
                ] }),
                inspectCall && (entry.state === "failed" || entry.state === "stopped") && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { className: "dsh-output-browser-details", type: "button", onClick: () => inspectCall(entry.callId), children: text("imageInspect") })
              ] })
            ] }),
            entry.preview && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
              "div",
              {
                className: "dsh-output-browser-preview",
                "data-output-media-preview": true,
                "data-output-compact-preview": entry.state !== "running" || void 0,
                children: renderBrowserPreview?.(entry.preview) ?? text("imagesUnavailable")
              }
            )
          ]
        }
      );
    }
    case "group": {
      const icon = activityIcon(entry.calls[0].name);
      return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(TimelineDisclosure, { className: "dsh-output-activity-group", caption: activity ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(LiveCaption, { activity }) : /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(ActivityIcon, { icon }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "dsh-output-activity-summary", children: activityGroupLabel(entry.calls, text) })
      ] }), children: () => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dsh-output-activity-details", children: entry.calls.map((call) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        ToolDetail,
        {
          call,
          text,
          inspectCall
        },
        call.callId
      )) }) });
    }
    case "error": {
      const detail = toolResultText(entry.call);
      const stopped = toolFailed(entry.call) && (entry.call.error?.code === "interrupted" || entry.call.meta?.stopped === true);
      const label = text(stopped ? "stopped" : "activityFailed").replace("{action}", text(toolAction(entry.call)));
      const caption = /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(ActivityIcon, { icon: "error" }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: label })
      ] });
      return detail ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(TimelineDisclosure, { className: "dsh-output-activity-error", caption, children: () => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dsh-output-activity-details dsh-output-activity-result", children: detail }) }) : /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dsh-output-timeline-caption", children: caption });
    }
    case "retry":
      return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-output-timeline-caption", children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(ActivityIcon, { icon: "error" }),
        text("activityRetry")
      ] });
  }
});
function TurnStageSummaries({ timeline, closed, mediaOnly, activity, ...props }) {
  const { text } = props;
  const thinking = activity !== void 0 && !activity.groupId;
  const delayThinking = thinking && timeline.entries.length > 0;
  const [thinkingReady, setThinkingReady] = (0, import_react7.useState)(false);
  (0, import_react7.useEffect)(() => {
    if (!delayThinking) {
      setThinkingReady(false);
      return;
    }
    const timeout = window.setTimeout(() => setThinkingReady(true), THINKING_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [delayThinking]);
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-output-timeline-entries", children: [
    timeline.entries.filter((entry) => !mediaOnly || keepInCollapsedTimeline(entry)).map((entry) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { "data-output-entry": entry.kind, "data-output-keep-visible": keepInCollapsedTimeline(entry) || void 0, children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(TimelineItem, { entry, activity: entry.id === activity?.groupId ? activity : void 0, ...props }) }, entry.id)),
    thinking && (!delayThinking || thinkingReady) && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
      "div",
      {
        className: "dsh-output-timeline-caption",
        "data-output-entry": "activity",
        role: "status",
        children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(LiveCaption, { activity })
      }
    ),
    closed && !mediaOnly && timeline.system.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
      TimelineDisclosure,
      {
        className: "dsh-output-system-drawer",
        caption: text("systemDetails").replace("{count}", String(timeline.system.length)),
        children: () => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dsh-output-activity-details", children: timeline.system.map((entry) => {
          const label = entry.label === "prompt" ? "systemPromptUpdate" : entry.label === "context" ? "systemContext" : "thinking";
          return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(TimelineDisclosure, { caption: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("span", { children: [
            text(label),
            entry.name && " \xB7 " + entry.name
          ] }), children: () => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dsh-output-system-text", children: entry.text }) }, entry.id);
        }) })
      }
    )
  ] });
}

// src/client/prompt-updates.ts
var import_react8 = require("react");
function usePromptUpdates(nodes, keys) {
  const store = (0, import_react8.useMemo)(() => {
    const sources = keys.filter((key) => nodes.get(key)?.kind === "system-prompt").map((key) => ({ key, source: nodes.source(key) }));
    let current = /* @__PURE__ */ new Map();
    return {
      subscribe(listener) {
        const dispose = sources.map(({ source }) => source.subscribe(listener));
        return () => dispose.forEach((stop) => stop());
      },
      getSnapshot() {
        if (!sources.length) return current;
        const next = /* @__PURE__ */ new Map();
        for (const { key, source } of sources) {
          const node = source.getSnapshot();
          if (node?.kind === "system-prompt" && node.visibility === "visible" && node.data.update && node.data.message) {
            next.set(key, node.data.message);
          }
        }
        if (next.size !== current.size || [...next].some(([key, message]) => current.get(key) !== message)) current = next;
        return current;
      }
    };
  }, [nodes, keys]);
  return (0, import_react8.useSyncExternalStore)(store.subscribe, store.getSnapshot);
}
function withPromptUpdates(timeline, nodes, keys, updates, translate) {
  const t = translate;
  if (!updates.size) return timeline;
  const positions = /* @__PURE__ */ new Map();
  const system = timeline.system.slice();
  for (const [index, key] of keys.entries()) {
    const node = nodes.get(key);
    if (node?.kind === "context") positions.set("context:" + node.data.seq, index);
    if (node?.kind === "assistant-step") positions.set("step:" + node.data.step, index);
    const message = updates.get(key);
    if (!message) continue;
    const names = message.changes.map((change) => change.name);
    const name = names.length > 2 ? t("message.systemPromptSections", { count: names.length }) : names.join(", ");
    const parts = [
      message.reset && t("message.systemPromptReset"),
      ...message.notices,
      ...message.changes.flatMap((change) => [
        t("message.systemSection." + change.change, { name: change.name }),
        ...change.notices,
        change.text
      ])
    ];
    const id = "prompt:" + key;
    positions.set(id, index);
    system.push({ id, label: "prompt", name, text: parts.filter(Boolean).join("\n") });
  }
  const order = (entry) => positions.get(entry.id) ?? Infinity;
  return { ...timeline, system: system.sort((a, b) => order(a) - order(b)) };
}

// src/client/TurnProcess.tsx
var import_jsx_runtime10 = require("react/jsx-runtime");
var EMPTY_KEYS = [];
function chatSeatKey(key) {
  const escaped = key.replace(/[^a-z0-9_-]/giu, (char) => "\\" + char.codePointAt(0).toString(16) + " ");
  return `[data-chat-node-key="${escaped}"]`;
}
function projectedSeatStyles(turn, timelineId, prefix, kind = "turn-process", updates) {
  const seat = `[data-chat-turn="${turn}"]`;
  const control = `${seat}[data-chat-flow-kind="${kind}"]`;
  const flow = `html[data-dsh-output-renderer="cards"] :is([data-slot="conversation.chat.flow"], [data-chat-flow]):has(> ${control} [data-output-timeline="${timelineId}"])`;
  const group = `${flow} > ${seat}[data-chat-group-key]`;
  const source = ':is([data-chat-flow-kind="assistant-step"], [data-chat-flow-kind="tool-call"], [data-chat-flow-kind="context"], [data-chat-flow-kind="model-retry"])';
  const answer = ".dsh-output-assistant:is([data-output-conclusion], [data-output-visible-answer])";
  const keep = `${answer}, [data-tool="ask_user_question"]`;
  const owned = prefix?.keys.length ? `:is(${prefix.keys.map(chatSeatKey).join(", ")})` : "";
  const prompts = updates?.size ? [...updates.keys()].map(chatSeatKey).join(", ") : "";
  const managed = owned || (prompts ? `:is(${source}, ${prompts})` : source);
  const member = `${seat}${managed}:not(:has(${keep}))`;
  const deduplicate = prefix?.keys.length === 0 ? "" : `
${flow} > ${member},
${group} ${member},
${group}:has(${managed}):not(:has([data-chat-flow-kind]:not(${managed}), ${keep})) { display: none !important; }
`;
  const sourceHidden = prefix?.keys.length === 0 ? "" : `, ${member}`;
  const groupRow = `${seat}[data-chat-node-key]:not([hidden], :empty, :has(> [data-slot="conversation.chat.node"]:empty)${sourceHidden})`;
  const groupContent = `${group} [data-step-process-content]`;
  const nativeBoundary = prefix ? `${group} ${seat}${chatSeatKey(prefix.boundaryKey)},
` : "";
  return `
${deduplicate}
${flow} > ${control} ~ ${seat}:not([data-chat-flow-kind="turn-tail"]),
${group} > [data-step-process-body] { --dsh-chat-flow-gap: 10px !important; }
${nativeBoundary}${groupContent} > ${groupRow} { margin-block-start: 0; }
${groupContent} > ${groupRow} ~ ${groupRow} { margin-block-start: var(--dsh-chat-flow-gap); }
${flow} ${seat}[data-chat-flow-kind="assistant-step"] ${answer} :is(.dsh-output-thinking, .dsh-output-stopped) {
  display: none;
}
`;
}
function ProcessToggle({ children, open, toggle, bodyId, buttonRef }) {
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
    "button",
    {
      ref: buttonRef,
      type: "button",
      className: "dsh-output-process-caption",
      "data-output-process-toggle": true,
      "aria-expanded": open,
      "aria-controls": bodyId,
      onClick: toggle,
      children: [
        children,
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(TimelineChevron, {})
      ]
    }
  );
}
function newReplaySource() {
  return (0, import_dsh_client_store2.createSnapshotStore)(void 0, { flush: "sync" });
}
var replays = /* @__PURE__ */ new WeakMap();
function replaySource(nodes, turn) {
  let turns = replays.get(nodes);
  if (!turns) replays.set(nodes, turns = /* @__PURE__ */ new Map());
  let source = turns.get(turn);
  if (!source) turns.set(turn, source = newReplaySource());
  return source;
}
function hasProcess(timeline) {
  return timeline.entries.some((entry) => !keepInCollapsedTimeline(entry)) || timeline.system.length > 0;
}
function hasMedia(timeline) {
  return timeline.entries.some(keepInCollapsedTimeline);
}
function subset(values, slice) {
  return slice ? values.filter((value) => slice.data.has(value)) : values;
}
function ContinuationTimeline({ view, turn, continuationId }) {
  const nodes = view.useChat((snapshot) => snapshot.nodes);
  const source = replaySource(nodes, turn);
  const replay = (0, import_react9.useSyncExternalStore)(source.subscribe, source.getSnapshot);
  const segment = replay?.segments.get(continuationId);
  const body = (0, import_react9.useRef)(null);
  (0, import_react9.useLayoutEffect)(() => {
    const focused = document.activeElement;
    if (replay?.closed && !replay.open && body.current?.contains(focused) && !focused?.closest("[data-output-keep-visible]")) replay.focusElapsed();
  }, [replay?.closed, replay?.open, replay?.focusElapsed]);
  if (!replay || !segment) return null;
  const media = hasMedia(segment.timeline);
  const visible = replay.closed ? media || replay.open && hasProcess(segment.timeline) : segment.timeline.entries.length > 0 || segment.activity !== void 0;
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
    "section",
    {
      className: "dsh-output-timeline",
      "data-output-timeline": segment.id,
      "data-output-continuation": true,
      "data-output-empty": !visible || void 0,
      "data-output-text-size": replay.textSize,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("style", { children: projectedSeatStyles(turn, segment.id, segment.slice, CONTINUATION_NODE) }),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "dsh-output-timeline-body", ref: body, children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(TimelineBody, { id: segment.id, open: !replay.closed || replay.open || media, children: (!replay.closed || replay.visited || media) && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
          TurnStageSummaries,
          {
            ...replay.renderers,
            timeline: segment.timeline,
            activity: segment.activity,
            closed: replay.closed,
            mediaOnly: replay.closed && !replay.open && media,
            text: view.outputText,
            inspectCall: view.inspectCall
          }
        ) }) })
      ]
    }
  );
}
function TurnTimeline({ turn, view: props }) {
  const { node, useChat, outputText, useOutputPreferences, renderFactorySlot, loadImage, renderMessageImages, t } = props;
  const { textSize } = useOutputPreferences((state) => state.value);
  const nodes = useChat((snapshot) => snapshot.nodes);
  const id = node.data.turn;
  const keys = useChat((snapshot) => snapshot.locations?.getTurn(id) ?? EMPTY_KEYS);
  const tools = nodes.turnDataSource(id, "tool-call");
  const assistants = nodes.turnDataSource(id, "assistant-step");
  const contexts = nodes.turnDataSource(id, "context");
  const retries = nodes.turnDataSource(id, "model-retry");
  const calls = (0, import_react9.useSyncExternalStore)(tools.subscribe, tools.getSnapshot);
  const steps = (0, import_react9.useSyncExternalStore)(assistants.subscribe, assistants.getSnapshot);
  const contextRows = (0, import_react9.useSyncExternalStore)(contexts.subscribe, contexts.getSnapshot);
  const retryRows = (0, import_react9.useSyncExternalStore)(retries.subscribe, retries.getSnapshot);
  const closed = turn.status === "closed";
  const reason = turn.end?.data.reason.kind;
  const stopped = reason === "aborted" || reason === "interrupted";
  const answerStep = node.kind === "turn-process" ? node.data.answerStep : null;
  const closingStep = closed ? turnAnswerStep(answerStep, steps.at(-1)) : null;
  const updates = usePromptUpdates(nodes, keys);
  const prefix = (0, import_react9.useMemo)(
    () => splitTurnTimeline(nodes, keys, updates),
    [nodes, keys, calls, steps, contextRows, retryRows, updates]
  );
  const browserEnd = reason === "error" ? "failed" : stopped ? "stopped" : void 0;
  const project = (0, import_react9.useMemo)(createTimelineProjector, []);
  const firstSteps = (0, import_react9.useMemo)(() => subset(steps, prefix), [steps, prefix]);
  const projected = (0, import_react9.useMemo)(() => project(
    subset(calls, prefix),
    firstSteps,
    subset(contextRows, prefix),
    subset(retryRows, prefix),
    closingStep,
    !closed && !prefix,
    browserEnd ?? (!closed && prefix ? "stopped" : void 0)
  ), [project, calls, firstSteps, contextRows, retryRows, closingStep, closed, prefix, browserEnd]);
  const timeline = (0, import_react9.useMemo)(() => closed ? withPromptUpdates(projected, nodes, prefix?.keys ?? keys, updates, t) : projected, [closed, projected, nodes, prefix, keys, updates, t]);
  const activity = !closed && !prefix ? activeTimelineTitle(timeline, firstSteps.at(-1), outputText) : void 0;
  const [replayOpen, setReplayOpen] = (0, import_react9.useState)(false);
  const [mounted, setMounted] = (0, import_react9.useState)(!closed);
  const bodyId = (0, import_react9.useId)();
  const button = (0, import_react9.useRef)(null);
  const body = (0, import_react9.useRef)(null);
  const focusElapsed = (0, import_react9.useCallback)(() => button.current?.focus({ preventScroll: true }), []);
  (0, import_react9.useLayoutEffect)(() => {
    const focused = document.activeElement;
    if (closed && !replayOpen && body.current?.contains(focused) && !focused?.closest("[data-output-keep-visible]")) focusElapsed();
  }, [closed, replayOpen, focusElapsed]);
  const css = (0, import_react9.useMemo)(
    () => projectedSeatStyles(id, bodyId, prefix, "turn-process", prefix ? void 0 : updates),
    [id, bodyId, prefix, updates]
  );
  const start = turn.start?.time;
  const media = hasMedia(timeline);
  const elapsed = start === void 0 || turn.end === void 0 ? void 0 : Math.max(1e3, turn.end.time - start);
  const label = elapsed === void 0 ? outputText("processDetails") : `${outputText("processElapsed")} ${duration(elapsed, t)}`;
  const endStatus = stopped ? outputText("stopped") : reason === "error" ? outputText("processFailed") : void 0;
  const caption = endStatus ? `${label} \xB7 ${endStatus}` : label;
  const renderers = (0, import_react9.useMemo)(() => {
    const gallery = { loadImage, renderFactorySlot, renderMessageImages };
    return {
      renderBrowserPreview: (attachment) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
        SessionImageGallery,
        {
          ...gallery,
          images: [{ attachment }],
          fallback: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "dsh-output-image-detail", children: outputText("imagesUnavailable") })
        }
      ),
      renderImage: (call, strip) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
        ImageActivity,
        {
          ...gallery,
          strip,
          callId: call.callId,
          t: outputText,
          cardMode: closed ? "compact" : "expanded",
          toolName: call.name,
          phase: toolPhase(call),
          block: call
        }
      ),
      renderResponse: (assistant) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
        Assistant,
        {
          ...props,
          inTimeline: true,
          groupPart: "response",
          node: { ...node, kind: "assistant-step", data: assistant }
        }
      )
    };
  }, [props, node, closed, loadImage, outputText, renderFactorySlot, renderMessageImages]);
  const segments = (0, import_react9.useMemo)(() => {
    const sections = /* @__PURE__ */ new Map();
    for (const [key, slice] of prefix?.continuations ?? []) {
      const live = !closed && prefix?.activeAnchor === key;
      const assistants2 = subset(steps, slice);
      const segment = projectTimeline(
        subset(calls, slice),
        assistants2,
        subset(contextRows, slice),
        subset(retryRows, slice),
        closingStep,
        live,
        browserEnd ?? (!closed && !live ? "stopped" : void 0)
      );
      sections.set(key, {
        id: bodyId + "-" + (sections.size + 1),
        slice,
        timeline: closed ? withPromptUpdates(segment, nodes, slice.keys, updates, t) : segment,
        activity: live ? activeTimelineTitle(segment, assistants2.at(-1), outputText) : void 0
      });
    }
    return sections;
  }, [prefix, bodyId, calls, steps, contextRows, retryRows, closingStep, closed, browserEnd, outputText, nodes, updates, t]);
  const source = segments.size > 0 ? replaySource(nodes, id) : void 0;
  (0, import_react9.useLayoutEffect)(() => () => source?.set(void 0), [source]);
  (0, import_react9.useLayoutEffect)(() => {
    source?.set({ segments, closed, open: replayOpen, visited: mounted, textSize, renderers, focusElapsed });
  }, [source, segments, closed, replayOpen, mounted, textSize, renderers, focusElapsed]);
  const canReplay = hasProcess(timeline) || [...segments.values()].some((segment) => hasProcess(segment.timeline));
  const controls = [bodyId, ...[...segments.values()].map((segment) => segment.id)].join(" ");
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("section", { className: "dsh-output-timeline", "data-output-timeline": bodyId, "data-output-text-size": textSize, children: [
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("style", { children: css }),
    closed && (canReplay ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(ProcessToggle, { buttonRef: button, bodyId: controls, open: replayOpen, toggle: () => {
      setMounted(true);
      setReplayOpen(!replayOpen);
    }, children: caption }) : elapsed !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "dsh-output-process-caption", children: caption })),
    !closed && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(LiveTurnProgress, { start, text: outputText, t }),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "dsh-output-timeline-body", ref: body, children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(TimelineBody, { id: bodyId, open: !closed || replayOpen || media, children: (!closed || mounted || media) && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      TurnStageSummaries,
      {
        ...renderers,
        timeline,
        activity,
        closed,
        mediaOnly: closed && !replayOpen && media,
        text: outputText,
        inspectCall: props.inspectCall
      }
    ) }) })
  ] });
}
var TurnProcess = (0, import_react9.memo)(function TurnProcess2(props) {
  const layout = props.useOutputPreferences((state) => state.value.layout);
  const { location } = props.node;
  const turn = location.kind === "turn" || location.kind === "step" ? location.turn : void 0;
  if (layout !== "cards" || !turn) return null;
  return props.node.kind === CONTINUATION_NODE ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
    ContinuationTimeline,
    {
      continuationId: props.node.data.continuationId,
      view: props,
      turn: turn.turn
    },
    props.node.data.continuationId
  ) : /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(TurnTimeline, { view: props, turn }, `${props.sessionId}:${props.node.data.turn}`);
});

// src/client/WebSearch.tsx
var import_react10 = require("react");
var import_jsx_runtime11 = require("react/jsx-runtime");
var CARD_LIMIT = 3;
var OUTPUT_RENDER_LIMIT = 4e3;
var statusLabels = {
  preparing: "webSearchPreparing",
  searching: "webSearchSearching",
  empty: "webSearchEmpty",
  error: "webSearchFailed",
  fallback: "webSearchFallback"
};
function WebSearchRow({ useOutputPreferences, ...props }) {
  const mode = useOutputPreferences((state) => state.value.layout === "cards" ? state.value.searchSources : null);
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(SearchDisclosure, { ...props, mode }, `${props.callId}:${mode ?? "standard"}`);
}
function SearchDisclosure({ phase, block, t, mode }) {
  const model = (0, import_react10.useMemo)(() => readWebSearch(phase, block), [phase, block]);
  const [userOpen, setUserOpen] = (0, import_react10.useState)(null);
  const [expanded, setExpanded] = (0, import_react10.useState)(false);
  const focusIntent = (0, import_react10.useRef)(null);
  const bodyId = (0, import_react10.useId)();
  const moreRef = (0, import_react10.useRef)(null);
  const collapseRef = (0, import_react10.useRef)(null);
  const status = statusOf(model);
  const rich = mode !== "hidden" && !model.isChild && model.valid && !model.isError;
  const hasSources = rich && model.sources.length > 0;
  const open = userOpen ?? (mode === "auto" && hasSources);
  const visible = expanded ? model.sources : model.sources.slice(0, CARD_LIMIT);
  const remaining = model.sources.length - CARD_LIMIT;
  const more = rich && !expanded && remaining > 0;
  const truncated = rich && model.truncated;
  const showsFooter = rich && model.sources.length > 0 && (expanded || truncated);
  (0, import_react10.useEffect)(() => {
    if (focusIntent.current === "more") moreRef.current?.focus();
    else if (focusIntent.current === "collapse") collapseRef.current?.focus();
    focusIntent.current = null;
  }, [expanded]);
  const toggle = () => {
    if (open) setExpanded(false);
    setUserOpen(!open);
  };
  const expandAll = () => {
    focusIntent.current = "collapse";
    setExpanded(true);
  };
  const collapseAll = () => {
    focusIntent.current = "more";
    setExpanded(false);
  };
  const label = status === "done" ? completeLabel(model.sources.length, mode, t) : t(statusLabels[status]);
  const stack = rich && model.sources.length > 0 ? model.sources.slice(0, 4) : [];
  const extra = rich && model.sources.length > 4 ? model.sources.length - 4 : 0;
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
    "section",
    {
      className: "dsh-output-websearch",
      "data-websearch-status": status,
      "data-websearch-phase": phase,
      "data-concise": mode !== null || void 0,
      "aria-label": t("webSearchLabel"),
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
          "button",
          {
            type: "button",
            className: "dsh-output-websearch-pill",
            "aria-expanded": open,
            "aria-controls": bodyId,
            onClick: toggle,
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-globe", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", children: [
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("circle", { cx: "12", cy: "12", r: "9" }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("path", { d: "M3 12h18" }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("path", { d: "M12 3c2.5 2.6 3.7 5.6 3.7 9S14.5 18.4 12 21c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z" })
              ] }) }),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "dsh-output-websearch-copy", children: [
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-label", "aria-live": "polite", children: label }),
                open || model.query === "" ? null : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-query", children: `\u201C${model.query}\u201D` })
              ] }),
              stack.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "dsh-output-websearch-stack", "aria-hidden": "true", children: [
                stack.map((source, index) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Favicon, { source }, `${source.url}:${index}`)),
                extra === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-extra", children: `+${extra}` })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Chevron, {})
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { id: bodyId, className: "dsh-output-websearch-body", hidden: !open, children: [
          open && model.query && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-websearch-query-full", children: `\u201C${model.query}\u201D` }),
          model.isError ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-websearch-error", children: model.errorDetail ?? t("webSearchFailedDetail") }) : mode === "hidden" && phase === "result" ? null : model.isChild ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Fallback, { model, text: t("webSearchNoDetails") }) : phase === "preparing" ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-websearch-muted", children: t("webSearchPreparingHint") }) : phase === "start" ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Skeleton, {}) : !model.valid ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Fallback, { model, text: t("webSearchNoDetails") }) : model.sources.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-websearch-muted", children: t("webSearchEmptyDetail") }) : /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-websearch-grid", children: [
              visible.map((source, index) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Card, { source, index, t }, `${source.url}:${index}`)),
              more ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                MoreSources,
                {
                  sources: model.sources.slice(CARD_LIMIT, CARD_LIMIT + 3),
                  remaining,
                  buttonRef: moreRef,
                  onClick: expandAll,
                  t
                }
              ) : null
            ] }),
            showsFooter ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-websearch-footer", children: [
              truncated ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-truncated", children: t("webSearchTruncated") }) : null,
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-spacer" }),
              expanded ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  ref: collapseRef,
                  type: "button",
                  className: "dsh-output-websearch-action",
                  onClick: collapseAll,
                  children: t("webSearchCollapse")
                }
              ) : null
            ] }) : null
          ] })
        ] })
      ]
    }
  );
}
function statusOf(model) {
  if (model.isError) return "error";
  if (model.isChild) return "fallback";
  if (model.phase === "preparing") return "preparing";
  if (model.phase === "start") return "searching";
  if (!model.valid) return "fallback";
  return model.sources.length === 0 ? "empty" : "done";
}
function completeLabel(count, mode, t) {
  if (mode !== null) return t("webSearchDone");
  if (count === 1) return t("webSearchSearchedOne");
  return t("webSearchSearched").replace("{count}", String(count));
}
function Card({ source, index, t }) {
  const title = source.title ?? (source.domain || t("webSearchUntitled"));
  const content = /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-card-title", children: title }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "dsh-output-websearch-card-foot", children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Favicon, { source }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-site", children: source.domain || t("webSearchUntitled") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-index", children: index + 1 })
    ] })
  ] });
  return source.href === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-websearch-card", "data-websearch-source": index, children: content }) : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
    "a",
    {
      className: "dsh-output-websearch-card",
      "data-websearch-source": index,
      href: source.href,
      target: "_blank",
      rel: "noreferrer noopener",
      "aria-label": `${title} \u2014 ${source.domain || t("webSearchUntitled")}`,
      children: content
    }
  );
}
function Favicon({ source, small = false }) {
  const style = { "--websearch-hue": source.hue };
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
    "span",
    {
      className: `dsh-output-websearch-fav${small ? " dsh-output-websearch-fav-small" : ""}`,
      style,
      "aria-hidden": "true",
      children: source.letter
    }
  );
}
function MoreSources({ sources, remaining, buttonRef, onClick, t }) {
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("button", { ref: buttonRef, type: "button", className: "dsh-output-websearch-more", onClick, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-more-favs", "aria-hidden": "true", children: sources.map((source, index) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Favicon, { source, small: true }, `${source.url}:${index}`)) }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { children: remaining === 1 ? t("webSearchMoreOne") : t("webSearchMore").replace("{count}", String(remaining)) }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("webSearchShowAll") })
  ] });
}
function Skeleton() {
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-websearch-grid", "aria-hidden": "true", children: [0, 1, 2].map((index) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-websearch-skeleton", children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-bone dsh-output-websearch-bone-wide" }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-bone" }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-bone dsh-output-websearch-bone-short" }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-websearch-bone dsh-output-websearch-bone-foot" })
  ] }, index)) });
}
function Fallback({ model, text }) {
  const output = model.output.slice(0, OUTPUT_RENDER_LIMIT);
  return output === "" ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-websearch-muted", children: text }) : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("pre", { className: "dsh-output-websearch-output", children: output });
}
function Chevron() {
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
    "svg",
    {
      className: "dsh-output-websearch-chevron",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("path", { d: "m6 9 6 6 6-6" })
    }
  );
}

// src/client/Settings.tsx
var import_react11 = require("react");
var import_dsh_client_ui_primitives4 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime12 = require("react/jsx-runtime");
function Settings({ useOutputPreferences, setPreference, t }) {
  const state = useOutputPreferences((value) => value);
  const formId = (0, import_react11.useId)();
  const processPreview = state.value.layout === "process" || state.value.layout === "checklist";
  const concise = state.value.layout === "cards";
  const [previewOpen, togglePreview] = useThinkingOpen("settings-preview", false);
  const previewBodyId = (0, import_react11.useId)();
  const sampleText = t(processPreview ? "processSample" : "sample");
  const [sample, setSample] = (0, import_react11.useState)(sampleText);
  const [playing, setPlaying] = (0, import_react11.useState)(false);
  const frame = (0, import_react11.useRef)(0);
  const labels = (0, import_react11.useMemo)(() => ({ code: { copyLabel: t("copy"), copiedLabel: t("copied"), toolbarLabels: { codeLabel: t("code"), wrapLabel: t("wrap"), unwrapLabel: t("unwrap") } }, footnotes: t("footnotes") }), [t]);
  (0, import_react11.useEffect)(() => {
    cancelAnimationFrame(frame.current);
    setSample(sampleText);
    setPlaying(false);
    return () => cancelAnimationFrame(frame.current);
  }, [sampleText]);
  const replay = () => {
    cancelAnimationFrame(frame.current);
    setSample("");
    setPlaying(true);
    let started;
    let lastChunk = -1;
    const tick = (time) => {
      started ??= time;
      const count = Math.floor((time - started) / 80) * 3;
      if (count !== lastChunk) {
        lastChunk = count;
        setSample(sampleText.slice(0, count));
      }
      if (count >= sampleText.length) {
        setSample(sampleText);
        setPlaying(false);
      } else frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };
  const disabled = !state.ready || !state.writable;
  const statusKey = state.status === "loading" ? "loading" : state.status === "unavailable" || !state.writable ? "unavailable" : state.error ? "failed" : state.saving ? "saving" : "saved";
  const choices = (field, values) => /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "dsh-output-field", "data-field": field, "aria-disabled": state.saving || void 0, children: [
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { children: t(field) }),
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      import_dsh_client_ui_primitives4.SegmentedControl,
      {
        id: formId + "-" + field,
        className: "dsh-output-segments",
        label: t(field),
        value: state.value[field],
        disabled,
        options: values.map((value) => ({ value, label: t(value) })),
        onChange: (value) => {
          void setPreference(field, value);
        }
      }
    )
  ] });
  const cards = (field, values) => /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("fieldset", { disabled, "aria-disabled": state.saving || void 0, children: [
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("legend", { children: t(field) }),
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "dsh-output-options", children: values.map((value) => /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("label", { className: "dsh-output-choice", "data-choice": value, children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
        "input",
        {
          type: "radio",
          name: formId + "-" + field,
          value,
          checked: state.value[field] === value,
          "aria-label": t(value),
          "aria-describedby": formId + "-" + value + "-hint",
          onChange: () => {
            void setPreference(field, value);
          }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "dsh-output-mini", "aria-hidden": "true", children: [
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("i", {}),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("i", {}),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("i", {})
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "dsh-output-choice-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "dsh-output-choice-name", children: [
          t(value),
          /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(import_dsh_client_ui_primitives4.IconCheckOutlineMedium, { size: 16 })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "dsh-output-description", id: formId + "-" + value + "-hint", children: t(`${value}Hint`) })
      ] })
    ] }, value)) })
  ] });
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "dsh-output-settings", "aria-busy": state.saving, children: [
    /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "dsh-output-settings-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("h2", { children: t("section") }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "dsh-output-settings-status", role: "status", "data-error": statusKey === "failed" || void 0, children: t(statusKey) })
    ] }),
    cards("layout", LAYOUTS),
    /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("section", { className: "dsh-output-preview", "aria-label": t("preview"), "data-density": state.value.density, children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "dsh-output-preview-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { children: t("previewSample") }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "dsh-output-preview-state", title: t(concise ? "thinkingHintConcise" : "thinkingHint"), children: [
          t(state.value.layout),
          " \xB7 ",
          t(concise ? "collapsedDefault" : "alwaysOpen")
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(import_dsh_client_ui_primitives4.Button, { type: "button", variant: "ghost", size: "sm", onClick: replay, children: t("replay") })
      ] }),
      processPreview && /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "dsh-output-preview-process", "data-output-layout": state.value.layout, children: ["processNote", "verificationNote"].map((note, index) => /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
          "div",
          {
            className: `dsh-output-assistant${state.value.layout === "checklist" ? " dsh-output-checklist-step" : ""}`,
            "data-output-layout": state.value.layout,
            "data-output-density": state.value.density,
            "data-output-text-size": state.value.textSize,
            children: [
              state.value.layout === "checklist" && /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(StepLabel, { step: index + 1, status: "settled", text: t }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("section", { className: "dsh-output-reasoning", children: [
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "dsh-output-label", children: t("thinking") }),
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { children: t(note) })
              ] })
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { className: "dsh-output-preview-tools", children: t(index === 0 ? "previewTool" : "previewToolDetail") })
      ] }, note)) }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
        "div",
        {
          className: "dsh-output-assistant",
          "data-output-layout": state.value.layout,
          "data-output-both": !processPreview || void 0,
          "data-output-density": state.value.density,
          "data-output-text-size": state.value.textSize,
          children: [
            concise && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "dsh-output-timeline dsh-output-timeline-body", "data-output-text-size": state.value.textSize, children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(ProcessToggle, { open: previewOpen, toggle: togglePreview, bodyId: previewBodyId, children: t("previewElapsed") }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(TimelineBody, { id: previewBodyId, open: previewOpen, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "dsh-output-timeline-entries", children: [
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { className: "dsh-output-summary", children: t("noteConcise") }),
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(TimelineDisclosure, { className: "dsh-output-activity-group", caption: t("webSearchDone"), children: () => /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "dsh-output-activity-details", children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                  WebSearchRow,
                  {
                    t,
                    useOutputPreferences,
                    callId: "preview-search",
                    toolName: "web_search",
                    phase: "result",
                    block: {
                      kind: "tool-result",
                      name: "web_search",
                      call: { name: "web_search", argsRaw: JSON.stringify({ query: t("section") }) },
                      meta: { truncated: false, sources: [{ url: "https://github.com/Missher12/Missher-DSH-Output-Renderer", title: "DSH Output Renderer" }] }
                    }
                  }
                ) }) }),
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { className: "dsh-output-summary", children: t("summaryPreviewFollowUp") })
              ] }) })
            ] }),
            !processPreview && !concise && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("section", { className: "dsh-output-reasoning", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "dsh-output-label", children: t("thinking") }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { children: t("note") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("section", { className: "dsh-output-answer", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "dsh-output-label dsh-output-answer-label", children: t("answer") }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(StreamMarkdown, { text: sample, running: playing, motion: state.value.motion, labels })
            ] })
          ]
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("section", { className: "dsh-output-reading", children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("h3", { children: t("reading") }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "dsh-output-fields", children: [
        concise && choices("searchSources", SEARCH_SOURCES),
        choices("density", DENSITIES),
        choices("textSize", TEXT_SIZES)
      ] })
    ] }),
    cards("motion", MOTIONS),
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { className: "dsh-output-description", children: t("rate") })
  ] });
}

// src/client/WorkStepsSettings.tsx
var import_react12 = require("react");
var import_dsh_client_ui_primitives5 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/locales.ts
var NS = "missher.output-renderer";
var en = {
  section: "Output appearance",
  searchSources: "Search sources",
  manual: "Manual",
  auto: "Auto",
  hidden: "Hide",
  layout: "Response layout",
  motion: "Streaming effect",
  reading: "Reading preferences",
  reader: "Clear reading",
  cards: "Concise chat",
  process: "Detailed steps",
  checklist: "Task checklist",
  readerHint: "Full text with quiet tool details",
  cardsHint: "Follow progress and review it later",
  processHint: "All steps, then a separate answer",
  checklistHint: "Numbered steps with status",
  step: "Step",
  stepRunning: "Generating",
  stepSettled: "Output complete",
  density: "Content spacing",
  comfortable: "Roomy",
  tight: "Compact",
  textSize: "Body text size",
  standard: "14 px",
  large: "16 px",
  thinkingHint: "View all steps and inspect tools separately.",
  alwaysOpen: "Always expanded",
  thinkingHintConcise: "Click the elapsed time to review the steps.",
  collapsedDefault: "Collapsed by default",
  smooth: "Frame sync",
  fade: "Fade in",
  smoothHint: "Reveal text in sync with the display",
  fadeHint: "Fade in only the new text",
  note: "I\u2019ll compare the light and dark screenshots.",
  noteConcise: "I\u2019ll check the contrast of the labels first.",
  previewElapsed: "Took 2 seconds",
  processNote: "Compare the text against both backgrounds.",
  verificationNote: "Check the thumbnail layout in a narrow window.",
  previewTool: "Viewed 2 images",
  previewToolDetail: "Checked window width",
  processSample: "Both themes are readable. Thumbnails wrap in narrow windows.",
  rate: "The display and app determine the refresh rate. Motion follows your system settings.",
  saving: "Saving\u2026",
  saved: "Saved",
  loading: "Loading settings\u2026",
  unavailable: "Settings cannot be saved on this connection.",
  failed: "Could not save. The previous setting has been restored.",
  thinking: "Thinking",
  answer: "Response",
  stopped: "Stopped",
  preview: "Preview",
  replay: "Replay output",
  processElapsed: "Took",
  processDetails: "Activity",
  webSearchDone: "Searched the web",
  activityPreparing: "Preparing \xB7 {action}",
  activityRunning: "In progress \xB7 {action}",
  activityFailed: "Could not finish \xB7 {action}",
  activityReadFile: "Read file",
  activitySearchFiles: "Search files",
  activitySearchWeb: "Search the web",
  activityReadWeb: "Read webpage",
  activityRunCommand: "Run command",
  activityEditFile: "Edit file",
  activityCallTool: "Call tool",
  activityListSessions: "Check session status",
  activityReadSession: "Read session",
  activitySendSession: "Send a session message",
  activityWaitSession: "Wait for session",
  sessionListed: "Checked session status",
  sessionRead: "Read the session",
  sessionSent: "Sent a session message",
  sessionSendRefused: "Could not send the session message",
  sessionWaitIdle: "Waited for session \xB7 Idle",
  sessionWaitInput: "Waited for session \xB7 Needs input",
  sessionWaitTimeout: "Waited for session \xB7 Timed out",
  groupSession: "Cross-session activity",
  activityDetailRead: "Read {target}",
  activityDetailWrite: "Wrote {target}",
  activityDetailEdit: "Edited {target}",
  activityDetailSearch: 'Search "{target}"',
  activityViewImage: "View image",
  imageViewed: "Viewed {images}",
  imageCountOne: "1 image",
  imageCount: "{count} images",
  imagePreparing: "Preparing to view image",
  imageRunning: "Viewing image\u2026",
  imageNoPreview: "No image returned",
  imageStopped: "Image viewing stopped",
  imageFailed: "Could not read image",
  imageOpenFile: "Open source file",
  imageInspect: "Tool details",
  browserRunning: "Using Ego Browser",
  browserFinished: "Ego Browser \xB7 Finished",
  browserFailed: "Ego Browser \xB7 Failed",
  browserStopped: "Ego Browser \xB7 Stopped",
  groupReadOne: "Read a file",
  groupRead: "Read {count} files",
  groupFindOne: "Searched files",
  groupFind: "Searched files {count} times",
  groupCommandOne: "Ran a command",
  groupCommand: "Ran {count} commands",
  groupEditOne: "Updated a file",
  groupEdit: "Updated files {count} times",
  groupWeb: "Searched the web {count} times",
  groupBrowseOne: "Opened a webpage",
  groupBrowse: "Opened {count} webpages",
  groupOtherOne: "Used a tool",
  groupOther: "Used tools {count} times",
  summaryActionSeparator: ", ",
  systemDetails: "Show {count} system and reasoning entries",
  systemContext: "Injected context",
  systemPromptUpdate: "System prompt update",
  activityAskQuestion: "Ask a question",
  activityRetry: "Retried the model request",
  activityLive: "Deep exploration",
  summaryPreviewFollowUp: "The labels are clear. I\u2019ll check narrow windows next.",
  processFailed: "Failed",
  managedWorkSteps: "Work details",
  workStepsManagedByOutputAppearance: "Managed in Output appearance",
  openOutputAppearance: "Open output appearance",
  openOutputAppearanceFallback: "Open Output appearance from the settings sidebar.",
  webSearchLabel: "Web search sources",
  webSearchPreparing: "Preparing web search",
  webSearchPreparingHint: "Waiting for the search arguments\u2026",
  webSearchSearching: "Searching the web\u2026",
  webSearchSearched: "Found {count} sources",
  webSearchSearchedOne: "Found 1 source",
  webSearchFailed: "Search failed",
  webSearchFailedDetail: "The search service is temporarily unavailable. Try again later.",
  webSearchEmpty: "Search complete \xB7 no sources found",
  webSearchEmptyDetail: "No sources to show.",
  webSearchFallback: "Web search",
  webSearchNoDetails: "No result details.",
  webSearchTruncated: "Results truncated",
  webSearchMore: "{count} more sources",
  webSearchMoreOne: "1 more source",
  webSearchShowAll: "Show all",
  webSearchCollapse: "Collapse",
  webSearchUntitled: "Untitled source",
  previewSample: "Sample reply",
  thinkingRunning: "Thinking\u2026",
  thinkingSettled: "Thought",
  thinkingInterrupted: "Thinking interrupted",
  imagesUnavailable: "Image preview is unavailable in this host version.",
  sample: "Both themes are easy to read. In narrow windows, thumbnails wrap in the order you viewed them.",
  copy: "Copy",
  copied: "Copied",
  code: "Code",
  wrap: "Wrap",
  unwrap: "Unwrap",
  footnotes: "Footnotes"
};
var zh = {
  section: "\u8F93\u51FA\u5916\u89C2",
  searchSources: "\u641C\u7D22\u6765\u6E90",
  manual: "\u70B9\u51FB\u67E5\u770B",
  auto: "\u641C\u5B8C\u5C55\u5F00",
  hidden: "\u9690\u85CF\u94FE\u63A5",
  layout: "\u56DE\u590D\u5E03\u5C40",
  motion: "\u6D41\u5F0F\u8F93\u51FA\u6548\u679C",
  reading: "\u9605\u8BFB\u504F\u597D",
  reader: "\u6E05\u6670\u9605\u8BFB",
  cards: "\u7B80\u6D01\u5BF9\u8BDD",
  process: "\u6DF1\u60F3\u7B80\u7B54",
  checklist: "\u4EFB\u52A1\u6E05\u5355",
  readerHint: "\u7B80\u6D01\u6B63\u6587\uFF0C\u8F7B\u91CF\u5DE5\u5177\u8BB0\u5F55",
  cardsHint: "\u5B9E\u65F6\u770B\u8FC7\u7A0B\uFF0C\u5B8C\u6210\u540E\u56DE\u770B",
  processHint: "\u5B8C\u6574\u5C55\u5F00\u8FC7\u7A0B\uFF0C\u6B63\u6587\u6536\u5C3E",
  checklistHint: "\u6309\u6B65\u9AA4\u7F16\u53F7\uFF0C\u663E\u793A\u72B6\u6001",
  step: "\u6B65\u9AA4",
  stepRunning: "\u8F93\u51FA\u4E2D",
  stepSettled: "\u8F93\u51FA\u5B8C\u6210",
  density: "\u5185\u5BB9\u95F4\u8DDD",
  comfortable: "\u8212\u9002",
  tight: "\u7D27\u51D1",
  textSize: "\u6B63\u6587\u5927\u5C0F",
  standard: "14 px",
  large: "16 px",
  thinkingHint: "\u5B8C\u6574\u663E\u793A\u601D\u8003\u8FC7\u7A0B\uFF0C\u53EF\u5355\u72EC\u67E5\u770B\u5DE5\u5177\u8BB0\u5F55\u3002",
  alwaysOpen: "\u59CB\u7EC8\u5C55\u5F00",
  thinkingHintConcise: "\u70B9\u51FB\u7528\u65F6\uFF0C\u6309\u987A\u5E8F\u56DE\u770B\u8FC7\u7A0B\u3002",
  collapsedDefault: "\u9ED8\u8BA4\u6536\u8D77",
  smooth: "\u5237\u65B0\u7387\u540C\u6B65",
  fade: "\u65B0\u589E\u6587\u5B57\u6DE1\u5165",
  smoothHint: "\u8DDF\u968F\u5C4F\u5E55\u5237\u65B0\u8282\u594F\u663E\u793A\u6587\u5B57",
  fadeHint: "\u53EA\u8BA9\u65B0\u51FA\u73B0\u7684\u6587\u5B57\u6E10\u663E",
  note: "\u6211\u4F1A\u5BF9\u6BD4\u6D45\u8272\u548C\u6DF1\u8272\u622A\u56FE\uFF0C\u68C0\u67E5\u6587\u5B57\u662F\u5426\u6E05\u695A\u3002",
  noteConcise: "\u6211\u5148\u68C0\u67E5\u4E24\u79CD\u4E3B\u9898\u4E0B\u7684\u6807\u7B7E\u5BF9\u6BD4\u5EA6\u3002",
  previewElapsed: "\u7528\u65F6 2 \u79D2",
  processNote: "\u5BF9\u6BD4\u4E24\u79CD\u80CC\u666F\u4E0B\u7684\u6587\u5B57\uFF0C\u68C0\u67E5\u9605\u8BFB\u6548\u679C\u3002",
  verificationNote: "\u7F29\u7A84\u7A97\u53E3\uFF0C\u68C0\u67E5\u7F29\u7565\u56FE\u662F\u5426\u6309\u987A\u5E8F\u6362\u884C\u3002",
  previewTool: "\u5DF2\u67E5\u770B 2 \u5F20\u56FE\u50CF",
  previewToolDetail: "\u5DF2\u68C0\u67E5\u7A97\u53E3\u5BBD\u5EA6",
  processSample: "\u4E24\u79CD\u4E3B\u9898\u4E0B\u7684\u6587\u5B57\u90FD\u6E05\u6670\uFF0C\u7A84\u7A97\u53E3\u91CC\u7684\u7F29\u7565\u56FE\u4F1A\u81EA\u52A8\u6362\u884C\u3002",
  rate: "\u5237\u65B0\u7387\u53D6\u51B3\u4E8E\u5C4F\u5E55\u548C\u5BBF\u4E3B\u3002\u52A8\u6548\u9075\u5FAA\u7CFB\u7EDF\u7684\u201C\u51CF\u5C11\u52A8\u6001\u6548\u679C\u201D\u8BBE\u7F6E\u3002",
  saving: "\u6B63\u5728\u4FDD\u5B58\u2026",
  saved: "\u5DF2\u4FDD\u5B58",
  loading: "\u6B63\u5728\u8BFB\u53D6\u8BBE\u7F6E\u2026",
  unavailable: "\u5F53\u524D\u8FDE\u63A5\u65E0\u6CD5\u4FDD\u5B58\u8BBE\u7F6E\u3002",
  failed: "\u4FDD\u5B58\u5931\u8D25\uFF0C\u5DF2\u6062\u590D\u6B64\u524D\u7684\u8BBE\u7F6E\u3002",
  thinking: "\u601D\u8003\u8FC7\u7A0B",
  answer: "\u56DE\u590D",
  stopped: "\u5DF2\u505C\u6B62",
  preview: "\u6548\u679C\u9884\u89C8",
  replay: "\u91CD\u64AD\u8F93\u51FA",
  processElapsed: "\u7528\u65F6",
  processDetails: "\u8FC7\u7A0B",
  webSearchDone: "\u5DF2\u641C\u7D22\u7F51\u9875",
  activityPreparing: "\u51C6\u5907{action}",
  activityRunning: "\u6B63\u5728{action}",
  activityFailed: "{action}\u672A\u5B8C\u6210",
  activityReadFile: "\u8BFB\u53D6\u6587\u4EF6",
  activitySearchFiles: "\u641C\u7D22\u6587\u4EF6",
  activitySearchWeb: "\u641C\u7D22\u7F51\u9875",
  activityReadWeb: "\u8BFB\u53D6\u7F51\u9875",
  activityRunCommand: "\u8FD0\u884C\u547D\u4EE4",
  activityEditFile: "\u4FEE\u6539\u6587\u4EF6",
  activityCallTool: "\u8C03\u7528\u5DE5\u5177",
  activityListSessions: "\u67E5\u770B\u4F1A\u8BDD\u72B6\u6001",
  activityReadSession: "\u8BFB\u53D6\u4F1A\u8BDD",
  activitySendSession: "\u5411\u4F1A\u8BDD\u53D1\u9001\u6D88\u606F",
  activityWaitSession: "\u7B49\u5F85\u4F1A\u8BDD",
  sessionListed: "\u5DF2\u67E5\u770B\u4F1A\u8BDD\u72B6\u6001",
  sessionRead: "\u5DF2\u8BFB\u53D6\u4F1A\u8BDD",
  sessionSent: "\u5DF2\u5411\u4F1A\u8BDD\u53D1\u9001\u6D88\u606F",
  sessionSendRefused: "\u672A\u80FD\u53D1\u9001\u4F1A\u8BDD\u6D88\u606F",
  sessionWaitIdle: "\u5DF2\u7B49\u5F85\u4F1A\u8BDD \xB7 \u5DF2\u7A7A\u95F2",
  sessionWaitInput: "\u5DF2\u7B49\u5F85\u4F1A\u8BDD \xB7 \u9700\u8981\u8F93\u5165",
  sessionWaitTimeout: "\u5DF2\u7B49\u5F85\u4F1A\u8BDD \xB7 \u7B49\u5F85\u8D85\u65F6",
  groupSession: "\u8DE8\u4F1A\u8BDD\u534F\u4F5C",
  activityDetailRead: "\u5DF2\u8BFB\u53D6 {target}",
  activityDetailWrite: "\u5DF2\u5199\u5165 {target}",
  activityDetailEdit: "\u5DF2\u4FEE\u6539 {target}",
  activityDetailSearch: '\u641C\u7D22 "{target}"',
  activityViewImage: "\u67E5\u770B\u56FE\u7247",
  imageViewed: "\u5DF2\u67E5\u770B {images}",
  imageCountOne: "1 \u5F20\u56FE\u50CF",
  imageCount: "{count} \u5F20\u56FE\u50CF",
  imagePreparing: "\u51C6\u5907\u67E5\u770B\u56FE\u7247",
  imageRunning: "\u6B63\u5728\u67E5\u770B\u56FE\u7247\u2026",
  imageNoPreview: "\u6CA1\u6709\u8FD4\u56DE\u56FE\u7247",
  imageStopped: "\u5DF2\u505C\u6B62\u67E5\u770B\u56FE\u7247",
  imageFailed: "\u56FE\u7247\u8BFB\u53D6\u5931\u8D25",
  imageOpenFile: "\u6253\u5F00\u6E90\u6587\u4EF6",
  imageInspect: "\u5DE5\u5177\u8BE6\u60C5",
  browserRunning: "\u6B63\u5728\u4F7F\u7528 Ego Browser",
  browserFinished: "Ego Browser \xB7 \u5DF2\u7ED3\u675F",
  browserFailed: "Ego Browser \xB7 \u64CD\u4F5C\u5931\u8D25",
  browserStopped: "Ego Browser \xB7 \u5DF2\u505C\u6B62",
  groupReadOne: "\u5DF2\u8BFB\u53D6 1 \u4E2A\u6587\u4EF6",
  groupRead: "\u5DF2\u8BFB\u53D6 {count} \u4E2A\u6587\u4EF6",
  groupFindOne: "\u5DF2\u641C\u7D22\u6587\u4EF6",
  groupFind: "\u641C\u7D22\u4E86 {count} \u6B21\u6587\u4EF6",
  groupCommandOne: "\u8FD0\u884C\u4E86\u547D\u4EE4",
  groupCommand: "\u8FD0\u884C\u4E86 {count} \u6B21\u547D\u4EE4",
  groupEditOne: "\u4FEE\u6539\u4E86\u6587\u4EF6",
  groupEdit: "\u4FEE\u6539\u4E86 {count} \u6B21\u6587\u4EF6",
  groupWeb: "\u641C\u7D22\u4E86 {count} \u6B21\u7F51\u9875",
  groupBrowseOne: "\u5DF2\u6253\u5F00\u7F51\u9875",
  groupBrowse: "\u6253\u5F00\u4E86 {count} \u4E2A\u7F51\u9875",
  groupOtherOne: "\u8C03\u7528\u4E86\u5DE5\u5177",
  groupOther: "\u8C03\u7528\u4E86 {count} \u6B21\u5DE5\u5177",
  summaryActionSeparator: "\uFF0C",
  systemDetails: "\u67E5\u770B\u5DF2\u6298\u53E0\u7684 {count} \u6761\u7CFB\u7EDF\u4E0A\u4E0B\u6587\u4E0E\u539F\u59CB\u601D\u8003",
  systemContext: "\u4E0A\u4E0B\u6587\u6CE8\u5165",
  systemPromptUpdate: "\u7CFB\u7EDF\u63D0\u793A\u8BCD\u66F4\u65B0",
  activityAskQuestion: "\u63D0\u51FA\u95EE\u9898",
  activityRetry: "\u5DF2\u91CD\u8BD5\u6A21\u578B\u8BF7\u6C42",
  activityLive: "\u6DF1\u5EA6\u6C42\u7D22\u4E2D",
  summaryPreviewFollowUp: "\u4E24\u79CD\u4E3B\u9898\u4E0B\u7684\u6807\u7B7E\u90FD\u6E05\u695A\u3002\u63A5\u4E0B\u6765\u68C0\u67E5\u7A84\u7A97\u53E3\u3002",
  processFailed: "\u8FD0\u884C\u5931\u8D25",
  managedWorkSteps: "\u5DE5\u4F5C\u6B65\u9AA4",
  workStepsManagedByOutputAppearance: "\u7531\u8F93\u51FA\u5916\u89C2\u7BA1\u7406",
  openOutputAppearance: "\u6253\u5F00\u8F93\u51FA\u5916\u89C2",
  openOutputAppearanceFallback: "\u8BF7\u4ECE\u8BBE\u7F6E\u4FA7\u680F\u6253\u5F00\u8F93\u51FA\u5916\u89C2\u3002",
  webSearchLabel: "Web \u641C\u7D22\u6765\u6E90",
  webSearchPreparing: "\u6B63\u5728\u51C6\u5907\u641C\u7D22",
  webSearchPreparingHint: "\u7B49\u5F85\u641C\u7D22\u53C2\u6570\u2026",
  webSearchSearching: "\u6B63\u5728\u641C\u7D22\u7F51\u9875\u2026",
  webSearchSearched: "\u627E\u5230 {count} \u4E2A\u6765\u6E90",
  webSearchSearchedOne: "\u627E\u5230 1 \u4E2A\u6765\u6E90",
  webSearchFailed: "\u641C\u7D22\u5931\u8D25",
  webSearchFailedDetail: "\u641C\u7D22\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002",
  webSearchEmpty: "\u641C\u7D22\u5B8C\u6210 \xB7 \u6CA1\u6709\u627E\u5230\u6765\u6E90",
  webSearchEmptyDetail: "\u6CA1\u6709\u53EF\u5C55\u793A\u7684\u6765\u6E90\u3002",
  webSearchFallback: "Web \u641C\u7D22",
  webSearchNoDetails: "\u6CA1\u6709\u53EF\u663E\u793A\u7684\u7ED3\u679C\u3002",
  webSearchTruncated: "\u7ED3\u679C\u5DF2\u622A\u65AD",
  webSearchMore: "\u8FD8\u6709 {count} \u4E2A\u6765\u6E90",
  webSearchMoreOne: "\u8FD8\u6709 1 \u4E2A\u6765\u6E90",
  webSearchShowAll: "\u67E5\u770B\u5168\u90E8",
  webSearchCollapse: "\u6536\u8D77",
  webSearchUntitled: "\u672A\u547D\u540D\u6765\u6E90",
  previewSample: "\u56DE\u590D\u793A\u4F8B",
  thinkingRunning: "\u6B63\u5728\u601D\u8003",
  thinkingSettled: "\u5DF2\u601D\u8003",
  thinkingInterrupted: "\u601D\u8003\u4E2D\u65AD",
  imagesUnavailable: "\u5F53\u524D\u5BBF\u4E3B\u7248\u672C\u4E0D\u63D0\u4F9B\u56FE\u7247\u9884\u89C8\u3002",
  sample: "\u6D45\u8272\u548C\u6DF1\u8272\u4E3B\u9898\u4E0B\u7684\u6587\u5B57\u90FD\u6E05\u6670\u3002\u7A97\u53E3\u53D8\u7A84\u65F6\uFF0C\u7F29\u7565\u56FE\u4F1A\u6309\u67E5\u770B\u987A\u5E8F\u81EA\u52A8\u6362\u884C\u3002",
  copy: "\u590D\u5236",
  copied: "\u5DF2\u590D\u5236",
  code: "\u4EE3\u7801",
  wrap: "\u81EA\u52A8\u6362\u884C",
  unwrap: "\u53D6\u6D88\u6362\u884C",
  footnotes: "\u811A\u6CE8"
};

// src/client/WorkStepsSettings.tsx
var import_jsx_runtime13 = require("react/jsx-runtime");
var WORK_STEP_SLOTS = ["settings.general.item", "settings.general.group.display.item"];
var SETTINGS_SECTION = "settings.section";
var WORK_STEPS = "transcript-view";
function WorkStepsSettings({ t }) {
  const [openFailed, setOpenFailed] = (0, import_react12.useState)(false);
  const openOutputAppearance = (event) => {
    const navigation = event.currentTarget.closest('[role="dialog"]')?.querySelector("nav");
    const entry = [...navigation?.querySelectorAll("button") ?? []].find((button) => !button.disabled && button.textContent?.trim() === t("section"));
    if (entry === void 0) {
      setOpenFailed(true);
      return;
    }
    entry.focus({ preventScroll: true });
    entry.click();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "dsh-output-work-steps", children: [
    /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { children: t("managedWorkSteps") }),
      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: "dsh-output-description", role: "status", children: t(openFailed ? "openOutputAppearanceFallback" : "workStepsManagedByOutputAppearance") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(import_dsh_client_ui_primitives5.Button, { type: "button", variant: "ghost", size: "sm", onClick: openOutputAppearance, children: t("openOutputAppearance") })
  ] });
}
function installWorkStepsSettings(ctx) {
  const slots = ctx.slots;
  if (typeof slots.entries !== "function" || typeof slots.subscribe !== "function") return () => {
  };
  const disposers = WORK_STEP_SLOTS.map((slot) => slots.inject(slot, () => {
    let unregister;
    const sync = () => {
      const workSteps = slots.entries(slot).filter((entry) => entry.options.id === WORK_STEPS);
      const native = workSteps.find((entry) => (entry.options.priority ?? 0) === 0);
      const hasOutputAppearance = slots.entries(SETTINGS_SECTION).some((entry) => entry.options.id === ENTRY_ID);
      if (!native || !hasOutputAppearance) {
        const remove = unregister;
        unregister = void 0;
        remove?.();
        return;
      }
      if (unregister || workSteps.some((entry) => (entry.options.priority ?? 0) < 0)) return;
      unregister = slots.register({
        name: slot,
        id: WORK_STEPS,
        order: native.options.order ?? 0,
        priority: -10,
        locale: NS
      }, WorkStepsSettings);
    };
    const unwatch = slots.subscribe(slot, sync);
    const unwatchSection = slots.subscribe(SETTINGS_SECTION, sync);
    sync();
    return () => {
      unwatch();
      unwatchSection();
      unregister?.();
    };
  }));
  return () => {
    for (const dispose of disposers) dispose();
  };
}

// src/client/styles.css
var styles_default = `/* Output typography stays inside this renderer; theme tokens keep both themes readable. */
.dsh-output-assistant { --output-size: 14px; --output-leading: 1.7; --output-space: 16px; --output-section-gap: 20px; min-width: 0; display: flex; flex-direction: column; gap: var(--output-section-gap); color: var(--dsw-alias-label-primary); font-size: var(--output-size); line-height: var(--output-leading); }
.dsh-output-assistant[data-output-density="tight"] { --output-leading: 1.5; --output-space: 8px; --output-section-gap: 12px; }
.dsh-output-assistant[data-output-text-size="large"] { --output-size: 16px; }
.dsh-output-assistant > section { min-width: 0; }
.dsh-output-label { margin-bottom: 8px; font-size: var(--dsh-content-font-size-secondary, 13px); line-height: 1.5; color: var(--dsw-alias-label-secondary); font-weight: 500; }
.dsh-output-reasoning { padding-left: 16px; border-left: 0.5px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); }
.dsh-output-reasoning [data-reasoning-full] { display: grid; gap: var(--output-space); }
/* Concise chat folds the reasoning behind a lightweight status row. The row and the body are
   shared by the live seat and the settings preview, so both fold identically. Concise chat adds no
   card box, shadow, or repeated answer label; the other layouts keep their own chrome. */
.dsh-output-thinking { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dsh-output-thinking-toggle { align-self: flex-start; display: flex; align-items: center; gap: 6px; max-width: 100%; min-width: 0; margin: 0; padding: 2px 4px 2px 0; border: 0; border-radius: var(--dsw-radius-xs); background: none; color: var(--dsw-alias-label-secondary); font: inherit; font-size: var(--dsh-content-font-size-secondary, 13px); line-height: 1.5; text-align: left; cursor: pointer; }
.dsh-output-thinking-toggle:hover { color: var(--dsw-alias-label-primary); }
.dsh-output-thinking-toggle:focus-visible { outline: 2px solid var(--dsw-alias-link); outline-offset: 2px; }
.dsh-output-thinking-arrow { flex: none; width: 0; height: 0; border-left: 4px solid currentColor; border-top: 3.5px solid transparent; border-bottom: 3.5px solid transparent; transition: transform .12s ease; }
.dsh-output-thinking-toggle[aria-expanded="true"] .dsh-output-thinking-arrow { transform: rotate(90deg); }
.dsh-output-thinking-state { min-width: 0; overflow-wrap: break-word; }
/* This body is plugin-owned, never a host row: keep it hidden against any host or global display rule. */
.dsh-output-assistant .dsh-output-thinking-body[hidden] { display: none !important; }
.dsh-output-thinking-body > .dsh-output-reasoning { padding-left: 0; border-left: 0; }
.dsh-output-answer { display: flex; flex-direction: column; gap: var(--output-space); }
.dsh-output-answer-label { display: none; margin-bottom: 0; }
.dsh-output-assistant [data-output-text] > div { font-size: var(--output-size); line-height: var(--output-leading); }
.dsh-output-reasoning [data-output-text] > div { font-size: calc(var(--output-size) - 1px); color: var(--dsw-alias-label-secondary); }
.dsh-output-assistant [data-output-text] > div > :is(p, ul, ol, blockquote) { margin-block: var(--output-space); }
.dsh-output-answer [data-output-text] > div > :is(h1,h2,h3,h4,h5,h6) { margin-block: calc(var(--output-space) * 1.5) calc(var(--output-space) * .625); line-height: 1.45; font-weight: 600; }
.dsh-output-answer [data-output-text] > div > h1 { font-size: 1.5em; }
.dsh-output-answer [data-output-text] > div > h2 { font-size: 1.3em; }
.dsh-output-answer [data-output-text] > div > h3 { font-size: 1.15em; }
.dsh-output-answer [data-output-text] > div > :is(h4,h5,h6) { font-size: 1em; }
.dsh-output-assistant [data-output-text] > div > :first-child { margin-top: 0; }
.dsh-output-assistant [data-output-text] > div > :last-child { margin-bottom: 0; }
.dsh-output-stream { position: relative; min-width: 0; }
.dsh-output-fade-layer { position: absolute; inset: 0; pointer-events: none; user-select: none; overflow: clip; contain: layout style; }
.dsh-output-stopped { align-self: flex-start; padding: 0 6px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dsh-output-assistant[data-output-layout="process"] .dsh-output-reasoning { border-left-width: 2px; }
.dsh-output-assistant[data-output-layout="process"] .dsh-output-answer { border-top: 0.5px solid var(--dsw-alias-border-l2); padding-top: var(--output-space); }
.dsh-output-assistant[data-output-layout="process"] .dsh-output-answer-label,
.dsh-output-assistant[data-output-layout="checklist"] .dsh-output-answer-label { display: block; margin-bottom: 0; }
.dsh-output-assistant[data-output-layout="checklist"] .dsh-output-answer { padding: var(--output-space); border-radius: var(--dsw-radius-md); background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, var(--dsw-alias-bg-layer-1)); }
.dsh-output-checklist-step { position: relative; padding-left: 30px; gap: 8px; }
.dsh-output-checklist-step .dsh-output-reasoning { padding-left: 0; border: 0; }
.dsh-output-checklist-step .dsh-output-reasoning > .dsh-output-label { display: none; }
.dsh-output-step-heading { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; font-size: var(--output-size); font-weight: 500; line-height: 1.5; }
.dsh-output-step-mark { position: absolute; top: 2px; left: 0; display: grid; place-items: center; width: 18px; height: 18px; border-radius: var(--dsw-radius-xs); font-size: 12px; line-height: 1; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.dsh-output-step-state { color: var(--dsw-alias-label-secondary); font-size: var(--dsh-content-font-size-secondary, 13px); font-weight: 400; }
.dsh-output-step-heading[data-output-step-status="running"] .dsh-output-step-mark { color: var(--dsw-alias-link); }
.dsh-output-step-heading[data-output-step-status="interrupted"] .dsh-output-step-mark { color: var(--dsw-alias-label-secondary); }

/* Version-pinned Chat seats retain their identities, scroll anchors and tool handlers. */
html[data-dsh-output-renderer] [data-chat-node-key][data-turn-process-hidden],
html[data-dsh-output-renderer] [data-chat-group-key][hidden] { display: block !important; content-visibility: visible !important; }
html[data-dsh-output-renderer] [data-chat-flow-kind="turn-process"] { display: none !important; }
/* Concise chat uses the Turn control in place of the native per-step summaries. */
html[data-dsh-output-renderer="cards"] [data-chat-flow-kind="turn-process"]:has([data-output-timeline]) { display: block !important; content-visibility: visible !important; }
/* DSH 0.4 reserves a zero-height seat for its empty live controller. Our
   controller already contains the streaming reply and must participate in flow. */
html[data-dsh-output-renderer="cards"] [data-chat-flow-kind="turn-process"][data-chat-empty]:has([data-output-timeline] [data-output-live]) {
  height: auto;
  margin-block-start: var(--dsh-chat-flow-gap, 10px);
}
html[data-dsh-output-renderer] [data-chat-group-key]:has(.dsh-output-reasoning) > div:first-child,
html[data-dsh-output-renderer="cards"] [data-chat-group-key][data-step-process] > div:first-child:not([data-step-process-body]) { display: none !important; }
html[data-dsh-output-renderer] [data-chat-group-key]:has(.dsh-output-reasoning) > [data-step-process-body],
html[data-dsh-output-renderer="cards"] [data-chat-group-key][data-step-process] > [data-step-process-body] { display: block !important; content-visibility: visible !important; max-height: none; overflow: visible; mask-image: none; scrollbar-gutter: auto; }
html[data-dsh-output-renderer="cards"] :is([data-slot="conversation.chat.flow"], [data-chat-flow]):has(> [data-chat-flow-kind="turn-process"] [data-output-live]) > [data-chat-running] {
  display: none;
}

.dsh-output-timeline {
  --output-timeline-gap: 10px;
  --output-compact-preview-width: 56px;
  --output-timeline-muted: color-mix(in srgb, var(--dsw-alias-label-primary) 48%, transparent);
  --output-timeline-rule: color-mix(in srgb, var(--dsw-alias-label-primary) 11%, transparent);
  --output-size: 14px;
  min-inline-size: 0;
  color: var(--dsw-alias-label-primary);
}
.dsh-output-timeline,
.dsh-output-timeline .dsh-output-assistant,
html[data-dsh-output-renderer="cards"] .dsh-output-summary { --output-leading: 1.55; }
.dsh-output-timeline[data-output-text-size="large"] { --output-size: 16px; }
.dsh-output-timeline-entries { display: grid; row-gap: var(--output-timeline-gap); min-width: 0; }
.dsh-output-timeline-entries > * { min-width: 0; }
.dsh-output-timeline-body .dsh-output-timeline-entries:not(:empty) { margin-block-start: var(--output-timeline-gap); }
/* Keep a continuation in flow until its disclosure finishes collapsing. */
[data-chat-flow-kind="output-renderer-continuation"]:has([data-output-continuation]) {
  transition: display .19s allow-discrete;
}
[data-chat-flow-kind="output-renderer-continuation"]:not(:has([data-output-continuation]:not([data-output-empty]))) {
  display: none !important;
}
[data-output-continuation] .dsh-output-timeline-body .dsh-output-timeline-entries:not(:empty) {
  margin-block-start: 0;
}

[data-output-media-card] {
  display: grid;
  gap: 8px;
  box-sizing: border-box;
  inline-size: min(100%, 384px);
  padding: 8px 10px;
  border: 1px solid var(--output-timeline-rule);
  border-radius: var(--dsw-radius-lg, 10px);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.45;
}
[data-output-media-card][data-output-media-compact] {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
}
.dsh-output-browser-header, .dsh-output-browser-label {
  display: flex;
  align-items: center;
  min-inline-size: 0;
  gap: 7px;
}
.dsh-output-browser-header > svg { flex: none; color: var(--dsw-alias-label-secondary); }
.dsh-output-browser-status { display: grid; min-inline-size: 0; }
.dsh-output-browser:not([data-output-browser-state="running"]) .dsh-output-browser-status {
  display: flex;
  align-items: baseline;
  gap: 7px;
}
.dsh-output-browser-action {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-weight: 550;
}
.dsh-output-browser-provider {
  flex: none;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  white-space: nowrap;
}
.dsh-output-browser-details {
  flex: none;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  cursor: pointer;
}
.dsh-output-browser-details:hover { color: var(--dsw-alias-label-primary); }
.dsh-output-browser-preview { min-inline-size: 0; }
.dsh-output-browser:not([data-output-browser-state="running"]) .dsh-output-browser-preview {
  inline-size: var(--output-compact-preview-width);
}
.dsh-output-summary { margin: 0; min-width: 0; color: var(--dsw-alias-label-primary); font-size: var(--output-size, 14px); line-height: var(--output-leading, 1.65); overflow-wrap: anywhere; }
.dsh-output-summary > div[data-markdown-variant="compact"] { color: inherit; font-size: inherit; line-height: inherit; }
.dsh-output-summary > div > :first-child,
.dsh-output-timeline .dsh-output-assistant [data-output-text] > div > :first-child { margin-block-start: 0; }
.dsh-output-summary > div > :last-child,
.dsh-output-timeline .dsh-output-assistant [data-output-text] > div > :last-child { margin-block-end: 0; }

.dsh-output-process-caption,
.dsh-output-timeline-caption {
  gap: 7px; max-inline-size: 100%;
  padding: 0; border: 0; border-radius: var(--dsw-radius-xs);
  background: none; color: var(--output-timeline-muted, var(--dsw-alias-label-secondary));
  font: inherit; font-size: var(--dsh-content-font-size-secondary, 13px);
  text-align: start; font-variant-numeric: tabular-nums;
}
.dsh-output-timeline-caption > :not(svg, .dsh-output-process-chevron) { min-inline-size: 0; overflow-wrap: anywhere; }
.dsh-output-timeline-caption svg, .dsh-output-process-chevron { flex: none; }
:is(button.dsh-output-process-caption, button.dsh-output-timeline-caption) { cursor: pointer; transition: color .15s ease-out; }
:is(button.dsh-output-process-caption, button.dsh-output-timeline-caption, [data-output-timeline-image] button):hover {
  color: var(--dsw-alias-label-primary);
}
:is(button.dsh-output-process-caption, button.dsh-output-timeline-caption, [data-output-timeline-image] button):focus-visible {
  color: var(--dsw-alias-label-primary); outline: 2px solid var(--dsw-alias-link); outline-offset: 3px;
}
.dsh-output-process-chevron { width: 5px; height: 5px; margin-inline: 2px; border-block-end: 1px solid currentColor; border-inline-end: 1px solid currentColor; transform: rotate(-45deg); transition: transform .18s ease-out; }
[aria-expanded="true"] > .dsh-output-process-chevron { transform: translateY(-1px) rotate(45deg); }
.dsh-output-timeline-disclosure {
  display: grid; grid-template-rows: 0fr; visibility: hidden; min-width: 0;
  transition: grid-template-rows .19s ease-out, visibility 0s linear .19s;
}
.dsh-output-timeline-disclosure[data-open] { grid-template-rows: 1fr; visibility: visible; transition-delay: 0s; }
.dsh-output-timeline-disclosure-clip { min-height: 0; min-width: 0; overflow: hidden; }
.dsh-output-activity-details {
  display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0;
  margin: 6px 0 0 6px; padding-inline-start: 14px;
  border-inline-start: 1px solid var(--output-timeline-rule, var(--dsw-alias-border-l2));
  color: var(--dsw-alias-label-secondary); font-size: var(--dsh-content-font-size-secondary, 13px);
  overflow-wrap: anywhere;
}
.dsh-output-activity-detail {
  display: flex; align-items: center; gap: 7px; min-width: 0; max-width: 100%; width: 100%; min-block-size: 20px;
  padding: 0; border: 0; border-radius: var(--dsw-radius-xs); background: none;
  color: var(--output-timeline-muted, var(--dsw-alias-label-secondary)); font: inherit; line-height: 1.45; text-align: start;
}
.dsh-output-activity-detail > svg { flex: none; }
.dsh-output-activity-detail > span {
  min-width: 0; flex: 1 1 auto; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
button.dsh-output-activity-detail { cursor: pointer; }
button.dsh-output-activity-detail:is(:hover, :focus-visible) { color: var(--dsw-alias-label-primary); }
button.dsh-output-activity-detail:focus-visible { outline: 2px solid var(--dsw-alias-link); outline-offset: -1px; }
.dsh-output-activity-details > p { margin: 0; }
.dsh-output-activity-result { max-block-size: 240px; overflow: auto; white-space: pre-wrap; }
.dsh-output-system-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.dsh-output-system-drawer > button { font-size: 12px; }

.dsh-output-live-indicator { gap: 6px; min-width: 0; font-size: var(--dsh-content-font-size-secondary, 13px); }
/* Use the same light and dark status color as DSH's running row. */
:is(.dsh-output-live-whale, .dsh-output-live-label, .dsh-output-live-clock) {
  flex: none;
  color: var(--dsw-alias-label-deep-diving, var(--dsw-alias-link));
}
.dsh-output-live-whale {
  position: relative; display: inline-flex;
  inline-size: calc(14px + var(--dsh-content-font-delta, 0px));
  block-size: calc(14px + var(--dsh-content-font-delta, 0px));
  contain: strict; overflow: hidden;
}
.dsh-output-live-whale-motion { display: none; position: absolute; inset: 0; }
@supports (mask-mode: alpha) and (mask-image: url("")) {
  @media (prefers-reduced-motion: no-preference) and (forced-colors: none) {
    .dsh-output-live-whale-motion {
      display: block; background: currentColor; mask-mode: alpha;
      mask-position: center; mask-size: 100% 100%; mask-repeat: no-repeat;
      will-change: transform;
    }
    .dsh-output-live-whale > svg { display: none; }
  }
}
.dsh-output-live-clock { font-variant-numeric: tabular-nums; white-space: nowrap; }
.dsh-output-live-title { display: block; min-inline-size: 0; overflow: hidden; white-space: nowrap; }
.dsh-output-live-title[data-overflow] {
  mask-image: linear-gradient(90deg, #000 calc(100% - 1.75em), transparent);
}
.dsh-output-live-title > span { display: block; }
@media (prefers-reduced-motion: no-preference) and (forced-colors: none) {
  .dsh-output-live-title > span { animation: dsh-output-live-wipe .27s ease-out; }
  .dsh-output-activity-summary { animation: dsh-output-activity-in .18s ease-out; }
  @supports (background-clip: text) {
    .dsh-output-live-title > span {
      background-image: linear-gradient(96deg, var(--output-timeline-muted) 35%,
        color-mix(in srgb, var(--dsw-alias-label-primary) 86%, transparent) 50%, var(--output-timeline-muted) 65%);
      background-size: 230% 100%; background-clip: text; color: transparent;
      animation: dsh-output-status-shimmer 2.1s linear infinite, dsh-output-live-wipe .27s ease-out;
    }
  }
}
@keyframes dsh-output-status-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes dsh-output-live-wipe {
  from, to {
    mask-image: linear-gradient(90deg, #000 45%, transparent 53%);
    mask-size: 240% 100%; mask-repeat: no-repeat;
  }
  from { mask-position: 100% 0; opacity: .45; }
  to { mask-position: 0 0; opacity: 1; }
}
@keyframes dsh-output-activity-in { from { opacity: .48; } to { opacity: 1; } }

.dsh-output-image-read { min-width: 0; color: var(--dsw-alias-label-secondary); font-size: var(--dsh-content-font-size-secondary, 13px); }
.dsh-output-image-caption { display: inline-flex; align-items: center; gap: 7px; max-inline-size: 100%; min-block-size: 28px; padding: 3px 4px; border: 0; border-radius: var(--dsw-radius-sm, 6px); background: none; color: inherit; font: inherit; text-align: start; }
.dsh-output-image-caption svg { flex: none; }
button.dsh-output-image-caption { cursor: pointer; }
button.dsh-output-image-caption:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.dsh-output-image-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-output-image-body { margin: 2px 0 5px 10px; padding: 2px 0 1px 14px; min-width: 0; border-inline-start: 1px solid var(--dsw-alias-border-l2); }
.dsh-output-image-gallery button[data-variant="single"] { max-inline-size: min(100%, 184px); max-block-size: 108px; }
.dsh-output-image-gallery button[data-variant="single"] img { object-fit: contain; }
.dsh-output-image-detail { max-block-size: 200px; overflow: auto; overflow-wrap: anywhere; white-space: pre-wrap; }
.dsh-output-image-actions { display: flex; flex-wrap: wrap; gap: 0 10px; margin-block-start: 3px; }
.dsh-output-image-actions button { padding: 3px 0; border: 0; background: none; color: inherit; font: inherit; font-size: 12px; cursor: pointer; }
.dsh-output-image-actions button:hover { color: var(--dsw-alias-label-primary); text-decoration: underline; }
.dsh-output-image-caption:focus-visible, .dsh-output-image-actions button:focus-visible { outline: 2px solid var(--dsw-alias-link); outline-offset: -1px; }
.dsh-output-image-read[data-state="error"] .dsh-output-image-caption { color: var(--dsw-alias-state-error-primary, var(--dsw-alias-label-primary)); }
/* Match the status and caption boxes without adding an inline baseline gap. */
.dsh-output-live-indicator,
.dsh-output-process-caption,
.dsh-output-timeline-caption,
[data-output-timeline-image] .dsh-output-image-caption {
  display: flex; align-items: center; min-block-size: 20px; line-height: 1.45;
}
.dsh-output-process-caption, .dsh-output-timeline-caption,
[data-output-timeline-image] .dsh-output-image-caption { inline-size: fit-content; }
[data-output-timeline-image] .dsh-output-image-caption { color: var(--output-timeline-muted); padding: 0; }
[data-output-timeline-image] .dsh-output-image-caption:hover { background: none; }
[data-output-timeline-image] .dsh-output-image-body { margin: 6px 0 0; padding: 0 0 3px; border: 0; }
[data-output-timeline-image] .dsh-output-image-gallery :is(button, img) { border-radius: var(--dsw-radius-md, 8px); }
[data-output-timeline-image] .dsh-output-image-gallery img { animation: dsh-output-activity-in .18s ease-out; }
/* A long run uses native single-image viewers so portrait and landscape previews keep distinct widths. */
[data-output-image-strip] {
  --sz-40: 40px;
  --sp-4: 4px;
  --sp-8: 8px;
  --sp-16: 16px;
  --output-thumb-height: calc(2 * var(--sz-40) - var(--sp-4));
}
[data-output-image-strip] .dsh-output-image-caption { gap: var(--sp-8); }
[data-output-image-strip] .dsh-output-image-body {
  margin: var(--sp-8) 0 0 var(--sp-8);
  padding: 0 0 var(--sp-4) var(--sp-16);
  border-inline-start: 1px solid var(--output-timeline-rule);
}
[data-output-image-strip] .dsh-output-image-gallery { display: flex; flex-wrap: wrap; gap: var(--sp-4); }
.dsh-output-image-thumb {
  flex: none;
  min-inline-size: 0;
  max-inline-size: 100%;
  block-size: var(--output-thumb-height);
}
.dsh-output-image-thumb button[data-variant="single"] {
  box-sizing: border-box;
  width: 100% !important;
  height: var(--output-thumb-height) !important;
  min-width: 0;
  min-height: 0;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  padding: 0;
  overflow-wrap: anywhere;
}
.dsh-output-image-thumb button[data-variant="single"] img { object-fit: cover; }
[data-output-media-card] .dsh-output-image-caption {
  color: var(--dsw-alias-label-primary);
  font-weight: 550;
}
[data-output-media-card] .dsh-output-image-body { margin: 0; padding: 0; }
/* Fold the space below the caption with the preview. A zero-height grid row still has a gap. */
[data-output-timeline-image][data-output-media-card]:not([data-output-media-compact]) { row-gap: 0; }
[data-output-media-card]:not([data-output-media-compact]) .dsh-output-image-body { padding-block-start: 8px; }
[data-output-timeline-image][data-output-media-compact] {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
}
[data-output-timeline-image][data-output-media-compact] > .dsh-output-timeline-disclosure {
  min-inline-size: min(100%, var(--output-compact-preview-width));
  margin-inline-start: auto;
}
[data-output-media-preview] button[data-variant="single"] {
  width: 100% !important;
  height: auto !important;
  aspect-ratio: 16 / 9;
  min-width: 0;
  min-height: 0;
  max-inline-size: 100%;
  max-block-size: none;
  border-radius: var(--dsw-radius-md, 8px);
}
[data-output-compact-preview] button:is([data-variant="single"], [data-variant="tile"]) {
  width: var(--output-compact-preview-width) !important;
  height: auto !important;
  min-width: 0;
  min-height: 0;
  aspect-ratio: 16 / 9;
}
/* Keep the native grid row inside the preview frame, even for a tall image. */
[data-output-media-preview] button[data-variant="single"],
[data-output-compact-preview] button:is([data-variant="single"], [data-variant="tile"]) {
  grid-template-rows: minmax(0, 1fr);
}
[data-output-media-preview] button[data-variant="single"] img,
[data-output-compact-preview] button img {
  object-fit: contain;
  object-position: center !important; /* Override the host's inline crop anchor. */
}
@media (prefers-reduced-motion: reduce) {
  .dsh-output-timeline-disclosure, .dsh-output-process-chevron,
  [data-chat-flow-kind="output-renderer-continuation"]:has([data-output-continuation]),
  button.dsh-output-timeline-caption, button.dsh-output-process-caption { transition: none; }
  [data-output-timeline-image] .dsh-output-image-gallery img { animation: none; }
}
@media (prefers-contrast: more) {
  .dsh-output-timeline { --output-timeline-muted: var(--dsw-alias-label-secondary); }
}
html[data-dsh-output-renderer="process"] [data-chat-group-key]:has(.dsh-output-reasoning),
.dsh-output-preview-process[data-output-layout="process"] { padding-left: 16px; border-left: 2px solid var(--dsw-alias-border-l2); }
html[data-dsh-output-renderer="process"] [data-chat-group-key] .dsh-output-reasoning,
.dsh-output-preview-process[data-output-layout="process"] .dsh-output-reasoning { border: 0; padding-left: 0; }
html[data-dsh-output-renderer="checklist"] [data-chat-group-key] [data-chat-flow-kind="tool-call"],
.dsh-output-preview-process[data-output-layout="checklist"] .dsh-output-preview-tools { margin-left: 30px; }
html[data-dsh-output-renderer="checklist"] [data-chat-group-key] [data-chat-flow-kind="tool-call"]:not(:has(.dsh-output-websearch)),
.dsh-output-preview-process[data-output-layout="checklist"] .dsh-output-preview-tools { padding: 8px 12px; border-radius: var(--dsw-radius-sm); background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, var(--dsw-alias-bg-layer-1)); }

/* Output appearance shares the host's settings pane and its single scroll container. */
.dsh-output-settings, .dsh-output-work-steps {
  --sz-16: 16px; --sz-24: 24px; --sz-32: 32px; --sz-40: 40px;
  --sp-0: 0px; --sp-4: 4px; --sp-8: 8px; --sp-12: 12px; --sp-16: 16px; --sp-24: 24px; --sp-32: 32px;
  --r-group: 16px; --r-group-row: max(0px, calc(var(--r-group) - var(--sp-4)));
  --r-card: 16px; --r-card-inner: max(0px, calc(var(--r-card) - var(--sp-12)));
  --r-ctl: 8px;
  --r-seg: var(--sz-16); --r-seg-inner: max(0px, calc(var(--r-seg) - var(--sp-4)));
  --lh-page: var(--sz-32); --lh-group: 20px; --lh-desc: var(--sz-16);
  --output-thumb-edge: light-dark(
    color-mix(in srgb, var(--dsw-alias-label-primary) 4.5%, transparent),
    color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent));
  --lh-label: var(--sz-24); --ico-first-label: calc((var(--lh-label) - var(--sz-16)) / 2);
  --output-group-bg: color-mix(in srgb, var(--dsw-alias-bg-module-platform) 45%, var(--dsw-alias-bg-layer-1));
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  line-height: var(--lh-label);
  overflow-wrap: anywhere;
}
.dsh-output-settings { container: output-settings / inline-size; }
.dsh-output-settings :is(fieldset, legend, h2, h3) { min-width: 0; padding: 0; border: 0; margin: 0; }
.dsh-output-settings :is(fieldset, .dsh-output-reading) { margin-block-start: var(--sp-24); }
.dsh-output-settings .dsh-output-settings-header + fieldset { margin-block-start: var(--sp-16); }
.dsh-output-settings-header, .dsh-output-preview-header {
  display: flex; align-items: center; gap: var(--sp-4) var(--sp-12); flex-wrap: wrap;
}
.dsh-output-settings h2 { font-size: 20px; line-height: var(--lh-page); font-weight: 600; }
.dsh-output-settings-status { margin-inline-start: auto; }
.dsh-output-settings-status, .dsh-output-description, .dsh-output-preview-state {
  font-size: 12px; font-weight: 400; line-height: var(--lh-desc); color: var(--dsw-alias-label-tertiary);
}
.dsh-output-settings-status[data-error] { color: var(--dsw-alias-state-error-primary); }
.dsh-output-settings :is(legend, h3), .dsh-output-preview-header {
  font-size: 13px; line-height: var(--lh-group); font-weight: 600; color: var(--dsw-alias-label-secondary);
  margin-block-end: var(--sp-8);
}
.dsh-output-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-12); }
.dsh-output-choice {
  box-sizing: border-box; position: relative; display: flex; gap: var(--sp-12); align-items: flex-start;
  min-width: 0; padding: var(--sp-12); cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--r-card);
  background: var(--output-group-bg);
}
.dsh-output-choice > input {
  position: absolute; inset: 0; margin: 0; width: 100%; height: 100%; opacity: 0; cursor: inherit;
}
.dsh-output-choice:has(input:disabled) { opacity: .55; cursor: default; }
.dsh-output-choice:has(input:enabled):hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-output-choice:has(input:checked) {
  border: 1.5px solid var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-output-choice:has(input:focus-visible), .dsh-output-settings button:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-alias-link); outline-offset: 2px;
}
.dsh-output-choice-copy { flex: 1; min-width: 0; }
.dsh-output-choice-name {
  display: flex; align-items: flex-start; justify-content: space-between; gap: var(--sp-8);
  font-size: 14px; font-weight: 500; line-height: var(--lh-label);
}
.dsh-output-choice-name svg { width: var(--sz-16); height: var(--sz-16); margin-top: var(--ico-first-label); flex: none; visibility: hidden; }
.dsh-output-choice:has(input:checked) svg { visibility: visible; }
.dsh-output-description { display: block; margin: var(--sp-4) 0 0; }
.dsh-output-settings > .dsh-output-description { margin-top: var(--sp-8); }
.dsh-output-mini {
  box-sizing: border-box; display: grid; align-content: center; gap: var(--sp-4); flex: none;
  width: var(--sz-40); height: var(--sz-32); padding: var(--sp-4); margin-top: var(--ico-first-label);
  background: var(--dsw-alias-bg-module-platform); border-radius: var(--r-card-inner);
}
.dsh-output-mini i { height: 2px; border-radius: 2px; background: var(--dsw-alias-label-caption, var(--dsw-alias-label-tertiary)); }
.dsh-output-mini i:first-child { width: 72%; background: var(--dsw-alias-label-primary); }
.dsh-output-mini i:nth-child(2) { width: 92%; }
.dsh-output-mini i:last-child { width: 60%; }
[data-choice="cards"] .dsh-output-mini i:first-child { width: 45%; }
[data-choice="cards"] .dsh-output-mini i:nth-child(2) { width: 88%; }
[data-choice="cards"] .dsh-output-mini i:last-child { width: 76%; }
[data-choice="process"] .dsh-output-mini i:first-child { width: 68%; background: var(--dsw-alias-label-caption, var(--dsw-alias-label-tertiary)); }
[data-choice="process"] .dsh-output-mini i:nth-child(2) { width: 82%; }
[data-choice="process"] .dsh-output-mini i:last-child { width: 52%; background: var(--dsw-alias-label-primary); }
[data-choice="checklist"] .dsh-output-mini i:first-child { width: 80%; }
[data-choice="checklist"] .dsh-output-mini i:nth-child(2) { width: 66%; background: var(--dsw-alias-label-primary); }
[data-choice="checklist"] .dsh-output-mini i:last-child { width: 74%; }
[data-choice="smooth"] .dsh-output-mini i { width: 100%; }
[data-choice="smooth"] .dsh-output-mini i:last-child { width: 56%; border-inline-end: 2px solid currentColor; }
[data-choice="fade"] .dsh-output-mini i { width: 92%; background: currentColor; }
[data-choice="fade"] .dsh-output-mini i:nth-child(2) { opacity: .55; }
[data-choice="fade"] .dsh-output-mini i:last-child { width: 68%; opacity: .25; }

.dsh-output-preview, .dsh-output-fields {
  background: var(--output-group-bg); border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--r-group);
}
.dsh-output-preview { margin-top: var(--sp-12); padding: var(--sp-16); }
.dsh-output-preview[data-density="tight"] { padding: var(--sp-12); }
.dsh-output-preview-header > button, .dsh-output-work-steps > button {
  margin-inline-start: auto; min-width: 0; height: var(--sz-32); padding: 0 var(--sp-12);
  display: inline-flex; align-items: center; justify-content: center; font-weight: 400;
  border: 1px solid var(--dsw-alias-border-l2);
  line-height: var(--lh-group); font-size: 13px; white-space: nowrap; border-radius: var(--r-ctl);
}
.dsh-output-preview-state { padding-inline-start: var(--sp-8); border-inline-start: 2px solid var(--dsw-alias-border-l3); }
.dsh-output-preview .dsh-output-assistant { --output-section-gap: var(--sp-12); }
.dsh-output-preview[data-density="tight"] .dsh-output-assistant { --output-section-gap: var(--sp-8); }
.dsh-output-preview .dsh-output-summary { margin: 0; }
.dsh-output-preview .dsh-output-websearch-globe {
  width: var(--sz-24); height: var(--sz-24); background: var(--dsw-alias-bg-module-platform);
  color: var(--dsw-alias-label-secondary); border: 0;
}
.dsh-output-preview .dsh-output-websearch-globe svg { width: var(--sz-16); height: var(--sz-16); }
.dsh-output-preview :is(.dsh-output-websearch-stack, .dsh-output-websearch-fav) { display: none; }
.dsh-output-preview .dsh-output-reasoning > p { margin: 0; font-size: calc(var(--output-size) - 1px); }
.dsh-output-preview-process { display: grid; gap: var(--sp-12); margin-bottom: var(--sp-16); }
.dsh-output-preview-tools { margin: var(--sp-8) 0 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.dsh-output-preview .dsh-output-checklist-step, .dsh-output-preview-process[data-output-layout="checklist"] .dsh-output-preview-tools {
  margin-left: 0; padding-inline-start: var(--sp-24);
}
.dsh-output-preview .dsh-output-step-mark { width: var(--sz-16); height: var(--sz-16); top: var(--ico-first-label); }
.dsh-output-fields { padding: var(--sp-4); }
.dsh-output-field, .dsh-output-work-steps {
  position: relative; display: flex; align-items: center; justify-content: space-between; gap: var(--sp-16);
  padding: var(--sp-8) var(--sp-12); font-weight: 500; border-radius: var(--r-group-row);
}
.dsh-output-work-steps { padding-inline: 0; }
.dsh-output-work-steps > div { min-width: 0; }
.dsh-output-field + .dsh-output-field::before {
  content: ''; position: absolute; inset: 0 var(--sp-12) auto; height: 1px; background: var(--dsw-alias-border-l1);
}
.dsh-output-field > span { min-width: 0; }
/* DSH smooths ordinary corners globally. Keep the full-height pill ends circular. */
.dsh-output-segments,
.dsh-output-segments > :is(span[aria-hidden], [role="tab"]) {
  corner-shape: round;
}
.dsh-output-field .dsh-output-segments {
  --segment-gap: var(--sp-4);
  display: inline-grid; box-sizing: border-box; gap: var(--segment-gap); padding: var(--sp-4);
  height: var(--sz-32); max-width: min(304px, 58%); min-width: 0; border-radius: var(--r-seg);
  background: var(--dsw-alias-bg-module-platform); grid-auto-columns: minmax(0, 1fr);
}
.dsh-output-segments [role="tab"] {
  display: flex; align-items: center; justify-content: center; height: var(--sz-24); padding: 0 var(--sp-12);
  min-width: 0; font-size: 13px; line-height: var(--lh-group); font-weight: 400; border-radius: var(--r-seg-inner);
}
.dsh-output-segments [role="tab"][aria-selected="true"] { font-weight: 500; }
/* Keep the host's keyboard navigation and moving indicator, with the same inset as the tabs. */
.dsh-output-segments > span[aria-hidden] {
  --dsw-elevation-soft: none;
  box-sizing: border-box; height: var(--sz-24); border-radius: var(--r-seg-inner);
  width: calc((100% - var(--sp-8) - var(--segment-gap) * (var(--dsh-segment-count) - 1)) / var(--dsh-segment-count));
  transform: translateX(calc(var(--dsh-segment-index) * (100% + var(--segment-gap))));
  border: 1px solid var(--output-thumb-edge); background: var(--dsw-alias-bg-layer-1);
}
@media (max-width: 560px) {
  .dsh-output-options { grid-template-columns: minmax(0, 1fr); }
}
@container output-settings (max-width: 440px) {
  .dsh-output-options { grid-template-columns: minmax(0, 1fr); }
  .dsh-output-field .dsh-output-segments { --segment-gap: var(--sp-0); max-width: 68%; }
  .dsh-output-segments [role="tab"] { padding: 0 var(--sp-8); font-size: 12px; }
  .dsh-output-preview-header { gap: var(--sp-4) var(--sp-8); }
}
@container output-settings (max-width: 352px) {
  .dsh-output-field { gap: var(--sp-8); }
  .dsh-output-field .dsh-output-segments { max-width: calc(100% - 5em); }
  .dsh-output-segments [role="tab"] { padding: 0 var(--sp-4); }
  .dsh-output-preview { padding: var(--sp-12); }
}
@container output-settings (max-width: 260px) {
  .dsh-output-field .dsh-output-segments { max-width: 68%; }
  .dsh-output-segments [role="tab"] { padding: 0; white-space: normal; line-height: 12px; }
  .dsh-output-preview-header > button { margin-inline-start: 0; }
}
@container output-settings (max-width: 200px) {
  .dsh-output-mini { display: none; }
  .dsh-output-field { padding-inline: 0; gap: var(--sp-4); }
  .dsh-output-field .dsh-output-segments {
    grid-auto-flow: row; height: auto; grid-auto-columns: minmax(0, 1fr); max-width: 55%; flex: 1 0 55%;
  }
  .dsh-output-segments > span[aria-hidden] { display: none; }
  .dsh-output-segments [role="tab"] { height: auto; min-height: var(--sz-24); overflow-wrap: anywhere; }
  .dsh-output-segments [aria-selected="true"] { background: var(--dsw-alias-bg-layer-1); }
}
@media (prefers-reduced-motion: reduce) { .dsh-output-fade-layer { display: none; } .dsh-output-thinking-arrow { transition: none; } }

/* Web search source card: one owned row, no host row is hidden or mutated. The pill and the
   source grid use only theme tokens so both light and dark surfaces keep native contrast. */
.dsh-output-websearch { --websearch-card-min: 160px; container-type: inline-size; width: 100%; min-width: 0; overflow: clip; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.dsh-output-websearch, .dsh-output-websearch * { box-sizing: border-box; }
.dsh-output-websearch-pill { display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; margin: 0; padding: 8px 10px; border: 0; border-radius: inherit; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.dsh-output-websearch-pill:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-output-websearch-pill:focus-visible { outline: 2px solid var(--dsw-alias-link); outline-offset: -3px; }
.dsh-output-websearch-globe { width: 26px; height: 26px; flex: none; display: grid; place-items: center; border: 1px solid color-mix(in srgb, var(--dsw-alias-link) 18%, transparent); border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-link) 12%, transparent); color: var(--dsw-alias-link); }
.dsh-output-websearch-globe svg { width: 14px; height: 14px; }
.dsh-output-websearch[data-websearch-status="searching"] .dsh-output-websearch-globe svg { animation: dsh-output-websearch-spin 1.8s linear infinite; }
.dsh-output-websearch-copy { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dsh-output-websearch-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; line-height: 1.4; font-weight: 500; }
.dsh-output-websearch-query { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.4; }
.dsh-output-websearch[data-websearch-status="searching"] .dsh-output-websearch-label { animation: dsh-output-websearch-pulse 1.4s ease-in-out infinite; }
.dsh-output-websearch-stack { display: flex; align-items: center; flex: none; padding-left: 4px; }
.dsh-output-websearch-stack .dsh-output-websearch-fav { margin-left: -6px; border: 2px solid var(--dsw-alias-bg-layer-1); }
.dsh-output-websearch-stack .dsh-output-websearch-fav:first-child { margin-left: 0; }
.dsh-output-websearch-extra { min-width: 20px; height: 20px; margin-left: 4px; padding: 0 4px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 9px; }
.dsh-output-websearch-chevron { width: 14px; height: 14px; flex: none; color: var(--dsw-alias-label-secondary); transition: transform .16s ease; }
.dsh-output-websearch-pill[aria-expanded="false"] .dsh-output-websearch-chevron { transform: rotate(-90deg); }
.dsh-output-websearch-query-full { margin: 0 0 10px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
.dsh-output-websearch-body { padding: 10px; border-top: 0.5px solid var(--dsw-alias-border-l2); }
/* The body is plugin-owned: never let a host display rule turn a closed card back into content. */
.dsh-output-websearch-body[hidden] { display: none !important; }
.dsh-output-websearch-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(var(--websearch-card-min), 1fr)); gap: 7px; }
.dsh-output-websearch-card { min-width: 0; min-height: 96px; display: flex; flex-direction: column; gap: 9px; padding: 9px 10px 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, var(--dsw-alias-bg-layer-1)); color: inherit; text-decoration: none; transition: border-color .14s ease, background .14s ease; }
a.dsh-output-websearch-card:hover { border-color: var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1)); }
a.dsh-output-websearch-card:focus-visible { outline: 2px solid var(--dsw-alias-link); outline-offset: -2px; }
.dsh-output-websearch-card-title { min-width: 0; overflow: hidden; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.5; font-weight: 500; }
.dsh-output-websearch-card-foot { display: flex; align-items: center; gap: 5px; min-width: 0; margin-top: auto; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.4; }
.dsh-output-websearch-site { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-output-websearch-index { min-width: 15px; height: 15px; flex: none; margin-left: auto; display: inline-grid; place-items: center; padding: 0 3px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 4px; color: var(--dsw-alias-label-secondary); font-size: 8.5px; font-variant-numeric: tabular-nums; }
.dsh-output-websearch-fav { width: 20px; height: 20px; flex: none; display: inline-grid; place-items: center; border-radius: 50%; background: hsl(var(--websearch-hue) 42% 38%); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .14); color: #fff; font-size: 8.5px; font-weight: 800; line-height: 1; }
.dsh-output-websearch-fav-small { width: 17px; height: 17px; font-size: 7.5px; }
.dsh-output-websearch-more { min-width: 0; min-height: 96px; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 5px; padding: 9px 10px; border: 1px dashed var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-sm); background: transparent; color: inherit; text-align: left; cursor: pointer; }
.dsh-output-websearch-more:hover { border-color: var(--dsw-alias-link); background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1)); }
.dsh-output-websearch-more:focus-visible { outline: 2px solid var(--dsw-alias-link); outline-offset: -2px; }
.dsh-output-websearch-more-favs { display: flex; padding-left: 1px; }
.dsh-output-websearch-more-favs .dsh-output-websearch-fav { margin-left: -5px; border: 2px solid var(--dsw-alias-bg-layer-1); }
.dsh-output-websearch-more-favs .dsh-output-websearch-fav:first-child { margin-left: 0; }
.dsh-output-websearch-more strong { min-width: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.4; font-weight: 500; }
.dsh-output-websearch-more > span:last-child { color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.4; }
.dsh-output-websearch-footer { display: flex; align-items: center; gap: 8px; min-width: 0; margin-top: 8px; padding: 0 1px; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.5; }
.dsh-output-websearch-spacer { flex: 1; }
.dsh-output-websearch-truncated { flex: none; padding: 1px 5px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 4px; background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-secondary); font-size: 9.5px; }
.dsh-output-websearch-action { margin: 0; padding: 1px 0; border: 0; background: none; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 10.5px; line-height: 1.5; cursor: pointer; }
.dsh-output-websearch-action:hover { color: var(--dsw-alias-label-primary); text-decoration: underline; }
.dsh-output-websearch-action:focus-visible { outline: 2px solid var(--dsw-alias-link); outline-offset: 2px; }
.dsh-output-websearch-muted, .dsh-output-websearch-error { margin: 0; padding: 3px 2px 2px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.6; }
.dsh-output-websearch-error { color: var(--dsw-alias-state-error-primary, var(--dsw-alias-label-primary)); }
.dsh-output-websearch-output { max-height: 240px; margin: 0; overflow: auto; padding: 9px 10px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-secondary); font-family: "SF Mono", ui-monospace, Menlo, Consolas, monospace; font-size: 11px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
.dsh-output-websearch-skeleton { min-height: 96px; display: flex; flex-direction: column; gap: 8px; padding: 9px 10px; overflow: hidden; position: relative; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, var(--dsw-alias-bg-layer-1)); }
.dsh-output-websearch-skeleton::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(100deg, transparent 20%, color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent) 50%, transparent 80%); transform: translateX(-100%); animation: dsh-output-websearch-sweep 1.4s ease-in-out infinite; }
.dsh-output-websearch-bone { display: block; width: 72%; height: 7px; border-radius: 4px; background: var(--dsw-alias-border-l2); }
.dsh-output-websearch-bone-wide { width: 92%; }
.dsh-output-websearch-bone-short { width: 48%; }
.dsh-output-websearch-bone-foot { width: 36%; margin-top: auto; }
@container (max-width: 560px) { .dsh-output-websearch-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (max-width: 390px) { .dsh-output-websearch-grid { grid-template-columns: minmax(0, 1fr); } .dsh-output-websearch-card, .dsh-output-websearch-more, .dsh-output-websearch-skeleton { min-height: 0; } .dsh-output-websearch-card { gap: 8px; } }
/* Concise chat presents the search as a disclosure in the conversation's text flow. */
.dsh-output-websearch[data-concise] { border: 0; border-radius: 0; background: transparent; overflow: visible; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-pill { width: fit-content; max-width: 100%; padding: 3px 4px; gap: 6px; color: var(--dsw-alias-label-secondary); border-radius: var(--dsw-radius-xs); }
.dsh-output-websearch[data-concise] .dsh-output-websearch-copy { flex-direction: row; align-items: baseline; gap: 7px; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-label { flex: 0 0 auto; font-weight: 400; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-query { font-size: inherit; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-globe { width: 16px; height: 16px; border: 0; background: none; color: inherit; }
.dsh-output-websearch[data-concise] :is(.dsh-output-websearch-stack, .dsh-output-websearch-fav) { display: none; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-body { padding: 6px 0; border: 0; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-grid { grid-template-columns: minmax(0,1fr); gap: 2px; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-card { display: grid; grid-template-columns: 2ch minmax(0,1fr); gap: 1px 8px; min-height: 0; padding: 4px; border: 0; background: transparent; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-card-title { grid-column: 2; display: block; font-size: 13px; }
.dsh-output-websearch[data-concise] a:hover .dsh-output-websearch-card-title { text-decoration: underline; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-card-foot { display: contents; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-site { grid-column: 2; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-output-websearch[data-concise] .dsh-output-websearch-index { grid-column: 1; grid-row: 1; align-self: baseline; justify-self: center; border: 0; margin: 0; padding: 0; font-size: 11px; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-more { min-height: 0; width: fit-content; flex-direction: row; align-items: center; padding: 4px; border: 0; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-more-favs { display: none; }
.dsh-output-websearch[data-concise] .dsh-output-websearch-skeleton { padding: 0; min-height: 0; border: 0; background: none; }
.dsh-output-websearch[data-concise] :is(.dsh-output-websearch-skeleton ~ .dsh-output-websearch-skeleton, .dsh-output-websearch-bone:not(:first-child)) { display: none; }
@keyframes dsh-output-websearch-spin { to { transform: rotate(360deg); } }
@keyframes dsh-output-websearch-pulse { 0%, 100% { opacity: .62; } 50% { opacity: 1; } }
@keyframes dsh-output-websearch-sweep { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) { .dsh-output-websearch-globe svg, .dsh-output-websearch-label, .dsh-output-websearch-skeleton::after { animation: none; } .dsh-output-websearch-chevron { transition: none; } }
`;

// src/client/index.ts
var ASSISTANT_SLOT = "conversation.chat.node";
var TOOL_SLOT = "tool.call.toolview";
var SETTINGS_SLOT = "settings.section";
var MARKER = "data-dsh-output-renderer";
var FORM_METHODS = ["getSnapshot", "subscribe", "set"];
var inject = ["slots", "locale", "configForms"];
function missingFormMethods(form) {
  const face = form;
  if (face === null || face === void 0) return ["configForms.get()"];
  return FORM_METHODS.filter((method) => typeof face[method] !== "function").map((method) => `configForms.get().${method}`);
}
function resolveFaces(ctx) {
  const absent = (present, name) => present ? void 0 : name;
  const missing = [
    absent(typeof ctx.slots?.inject === "function" && typeof ctx.slots?.register === "function", "slots.inject/register"),
    absent(typeof ctx.locale?.register === "function" && typeof ctx.locale?.bind === "function", "locale.register/bind"),
    absent(typeof ctx.configForms?.get === "function", "configForms.get")
  ].filter((name) => name !== void 0);
  if (missing.length > 0) return { missing, form: void 0 };
  const form = ctx.configForms.get(ENTRY_ID);
  missing.push(...missingFormMethods(form));
  return { missing, form: missing.length === 0 ? form : void 0 };
}
function installTakeover(controller) {
  const root = document.documentElement;
  const previous = root.getAttribute(MARKER);
  let installed = "";
  const update = () => {
    installed = controller.store.getSnapshot().value.layout;
    root.setAttribute(MARKER, installed);
  };
  update();
  const stop = controller.store.subscribe(update);
  return () => {
    stop();
    if (root.getAttribute(MARKER) !== installed) return;
    if (previous === null) root.removeAttribute(MARKER);
    else root.setAttribute(MARKER, previous);
  };
}
function apply(ctx) {
  const { missing, form } = resolveFaces(ctx);
  if (missing.length > 0 || form === void 0) {
    console.error(`[${PACKAGE_ID}] host is missing ${missing.join(", ")}; the output renderer stays inert.`);
    return;
  }
  const controller = createPreferences(form);
  ctx.effect(() => () => controller.dispose());
  ctx.effect(() => ctx.locale.register(NS, { en, zh }));
  const outputText = ctx.locale.bind(NS);
  ctx.effect(() => {
    const style = document.createElement("style");
    style.dataset.plugin = PACKAGE_ID;
    style.dataset.pluginCss = "output-renderer";
    style.textContent = styles_default;
    document.head.append(style);
    return () => style.remove();
  });
  const injectOutput = (sessionId) => {
    const service = typeof ctx.get === "function" ? ctx.get("chatFileMentions") : void 0;
    const sessions = typeof ctx.get === "function" ? ctx.get("sessions") : void 0;
    return {
      hooks: { outputPreferences: controller.store },
      outputText,
      ...sessionId !== void 0 ? { sessionId } : {},
      // Newer Chat owners keep this face on the native Assistant registration. A shadow
      // owns its own registration, so bind the public service to this session too.
      ...sessionId !== void 0 && typeof service?.forClosing === "function" ? { fileMentions: (owner, trigger) => trigger ? service.forClosing(owner, sessionId, trigger) : service.forClosing(owner, sessionId) } : {},
      ...sessionId !== void 0 && sessions ? { resolveFilePath: (path) => {
        const cwd = sessions.list.getSnapshot().byId[sessionId]?.cwd;
        const current = sessions.binding(sessionId)?.session.projections.faceOf("workingDirectory").getSnapshot();
        return resolveWorkspacePath(current ?? cwd, path);
      } } : {}
    };
  };
  ctx.slots.inject(ASSISTANT_SLOT, () => [
    ctx.slots.register({
      name: ASSISTANT_SLOT,
      key: "assistant-step",
      priority: -10,
      locale: "chat",
      inject: injectOutput
    }, Assistant),
    ctx.slots.register({
      name: ASSISTANT_SLOT,
      key: "turn-process",
      priority: -10,
      locale: "chat",
      inject: injectOutput
    }, TurnProcess),
    ...registerTurnContinuations(ctx, controller.store, () => ctx.slots.register({
      name: ASSISTANT_SLOT,
      key: CONTINUATION_NODE,
      priority: -10,
      locale: "chat",
      inject: injectOutput
    }, TurnProcess)),
    installTakeover(controller),
    installWorkStepsSettings(ctx)
  ]);
  ctx.slots.inject(TOOL_SLOT, () => [
    ctx.slots.register({ name: TOOL_SLOT, key: "web_search", priority: -10, locale: NS, inject: injectOutput }, WebSearchRow),
    ctx.slots.register({ name: TOOL_SLOT, key: PROGRESS_TOOL, priority: -10, inject: injectOutput }, ReportedProgress)
  ]);
  ctx.slots.inject("tool.call.images", () => ctx.slots.register({
    name: TOOL_SLOT,
    key: "read_image",
    priority: -10,
    locale: NS,
    inject: injectOutput
  }, ReadImageRow));
  ctx.slots.inject(SETTINGS_SLOT, () => ctx.slots.register({
    name: SETTINGS_SLOT,
    id: ENTRY_ID,
    order: 14,
    label: () => outputText("section"),
    locale: NS,
    inject: () => ({ ...injectOutput(), setPreference: controller.set })
  }, Settings));
}
return module.exports;}});
