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

// ../../../../.cache/output-renderer-sdk-0.2.0-rc.2/node_modules/.pnpm/@deepseek-ai+dsh-util-workspace-path@0.2.0-rc.2_@deepseek-ai+cordis@4.0.4/node_modules/@deepseek-ai/dsh-util-workspace-path/lib/index.js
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
  const record = value;
  return {
    layout: LAYOUTS.includes(record.layout) ? record.layout : DEFAULTS.layout,
    searchSources: SEARCH_SOURCES.includes(record.searchSources) ? record.searchSources : DEFAULTS.searchSources,
    summaryMode: SUMMARY_MODES.includes(record.summaryMode) ? record.summaryMode : DEFAULTS.summaryMode,
    motion: MOTIONS.includes(record.motion) ? record.motion : DEFAULTS.motion,
    density: DENSITIES.includes(record.density) ? record.density : DEFAULTS.density,
    textSize: TEXT_SIZES.includes(record.textSize) ? record.textSize : DEFAULTS.textSize
  };
}

// src/client/settings.ts
var import_dsh_client_store = require("@deepseek-ai/dsh-client-store");
function declaredMode(snapshot) {
  return snapshot?.mode;
}
function acceptsWrites(snapshot) {
  const declared = declaredMode(snapshot);
  return snapshot.writable && (declared === void 0 ? true : declared === "host");
}
function createPreferences(form) {
  const initial = form.getSnapshot();
  const store = (0, import_dsh_client_store.createSnapshotStore)({
    value: preferences(initial.value),
    saving: false,
    error: false,
    status: initial.status,
    ready: initial.status === "ready",
    writable: acceptsWrites(initial)
  });
  let disposed = false;
  const sync = () => {
    if (disposed) return;
    const snap = form.getSnapshot();
    const current = store.getSnapshot();
    store.set({
      ...current,
      value: current.saving ? current.value : preferences(snap.value),
      status: snap.status,
      ready: snap.status === "ready",
      writable: acceptsWrites(snap)
    });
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
      store.set({
        value: preferences(snap.value),
        saving: false,
        error: !accepted,
        status: snap.status,
        ready: snap.status === "ready",
        writable: acceptsWrites(snap)
      });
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
    const appended = text.startsWith(this.target);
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
    let last = start;
    for (const part of this.segmenter.segment(text.slice(start))) {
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
    this.emit(this.target.slice(0, end));
    if (end < available) this.frame = this.clock.request(this.tick);
    else {
      this.lastTime = void 0;
      this.debtStart = void 0;
    }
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

// src/client/read-image.ts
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
function reportedProgress(value) {
  if (value.isError) return;
  const recorded = value.meta;
  const report = progressReport(recorded?.stageProgress);
  return report && `${report.finding} ${report.next}`;
}

// src/client/stage-summary.ts
var FIRST_BATCH_SIZE = 3;
var NEXT_BATCH_SIZE = 6;
var SUMMARY_GAP_MS = 16e3;
var FIXED_SUMMARIES_PER_STRETCH = 3;
var PUBLIC_TEXT_LIMIT = 420;
function shortened(value, limit) {
  const line = value.trim().split(/\r?\n/u, 1)[0] ?? "";
  const chars = Array.from(line.slice(0, 2 * (limit + 1)));
  return chars.length > limit ? `${chars.slice(0, limit).join("")}\u2026` : chars.join("");
}
function publicProgress(assistant) {
  if (assistant?.status !== "settled" || !assistant.blocks.some((block) => block.kind === "tool-call")) return;
  const lines = [];
  for (const block of assistant.blocks) {
    if (block.kind === "text") {
      if (block.text.trim()) lines.push(block.text.trim());
    } else if (block.kind !== "reasoning" && block.kind !== "tool-call") return;
  }
  const text = lines.join("\n\n");
  if (!text || text.length > PUBLIC_TEXT_LIMIT || /(?:https?:\/\/|\]\(|^`{3}|^[>#|])/mu.test(text)) return;
  return text;
}
function toolSummary(call) {
  const argument = (key) => call.args?.textPrefix?.(key, 512);
  const fileName = () => (argument("file_path") ?? argument("path"))?.split(/[\\/]/u).at(-1);
  switch (call.name) {
    case "read":
      return { action: "activityReadFile", detail: fileName() };
    case "read_image":
      return { action: "activityViewImage", detail: fileName() };
    case "grep":
    case "glob":
      return { action: "activitySearchFiles", detail: argument("pattern") };
    case "web_search": {
      const queries = call.args?.value?.("queries");
      const query = Array.isArray(queries) ? queries.find((value) => typeof value === "string" && value.trim() !== "") : void 0;
      return { action: "activitySearchWeb", detail: query ?? argument("query") };
    }
    case "web_fetch":
      return { action: "activityReadWeb" };
    case "bash":
    case "pwsh":
      return { action: "activityRunCommand", detail: argument("description") };
    case "edit":
    case "write":
    case "apply_patch":
      return { action: "activityEditFile", detail: fileName() };
    default:
      return { action: "activityCallTool", detail: call.name };
  }
}
function liveToolActivity(tools, assistant, t, includeFinished) {
  const current = tools.findLast(({ root }) => !("kind" in root) && root.name !== PROGRESS_TOOL)?.root;
  if (!current && assistant?.status === "running" && assistant.blocks.at(-1)?.kind === "reasoning") {
    return t("thinkingRunning");
  }
  const call = current ?? (includeFinished ? tools.findLast(({ root }) => root.name !== PROGRESS_TOOL)?.root : void 0);
  if (!call) return;
  const { action, detail } = toolSummary(call);
  if ("kind" in call && call.name === "read_image" && !call.isError && readImageAttachments(call).length === 0) return;
  const stage = "kind" in call ? call.isError ? "activityFailed" : "activityDone" : call.phase === "preparing" ? "activityPreparing" : "activityRunning";
  const label = t(stage).replace("{action}", t(action));
  return shortened(detail?.trim() ? `${label} \xB7 ${detail.trim()}` : label, 88);
}
function searchCount(call) {
  if (call.name !== "web_search" || call.isError) return;
  const meta = call.meta;
  if (Array.isArray(meta?.sources)) return meta.sources.length;
}
function failedResult(call) {
  const meta = call.meta;
  return call.isError || call.error?.code === "interrupted" || meta?.stopped === true;
}
function describeResults(calls, t) {
  const completed = calls.filter((call) => !failedResult(call));
  const failed = calls.length - completed.length;
  const sources = completed.map(searchCount).filter((count) => count !== void 0);
  const images = completed.filter((call) => call.name === "read_image").flatMap(readImageAttachments).length;
  const actions = completed.map((call) => toolSummary(call).action);
  const counts = [
    ["summaryEdits", actions.filter((action) => action === "activityEditFile").length],
    ["summaryReads", actions.filter((action) => action === "activityReadFile").length],
    ["summaryCommands", actions.filter((action) => action === "activityRunCommand").length]
  ];
  const work = images ? [t("summaryImages").replace("{images}", () => imageCountLabel(images, t))] : [];
  for (const [key, count] of counts) {
    if (count) work.push(t(key).replace("{count}", String(count)));
  }
  const summary = [];
  if (work.length) summary.push(t("summaryStage").replace("{actions}", () => work.join(t("summaryActionSeparator"))));
  if (sources.length) {
    const total = sources.reduce((sum, count) => sum + count, 0);
    summary.push(total ? t("summarySources").replace("{count}", String(total)) : t("summaryNoSources"));
  }
  if (failed) summary.push(t("summaryFailures").replace("{count}", String(failed)));
  return summary.length ? summary.join(t("summarySeparator")) : void 0;
}
function stageSummaries(tools, assistants, closed, closingStep, t) {
  const events = [];
  for (const assistant of assistants) {
    if (assistant.step === closingStep) continue;
    const text = publicProgress(assistant);
    if (text) events.push({ time: assistant.time, summary: { id: `assistant:${assistant.step}`, text } });
  }
  for (const [index, { root }] of tools.entries()) {
    if (!("kind" in root) || root.name === "ask_user_question") continue;
    if (root.name === PROGRESS_TOOL) {
      const text = reportedProgress(root);
      if (text) events.push({ time: root.time, summary: { id: `report:${root.callId}`, text } });
    } else events.push({ time: root.time, call: root, index });
  }
  events.sort((left, right) => left.time - right.time);
  const summaries = [];
  let batch = [];
  let lastMilestone = -Infinity;
  let published = 0;
  let anchor = -1;
  const flush = () => {
    const text = describeResults(batch, t);
    if (text) {
      summaries.push({ id: `tool:${batch[0].callId}`, text, afterCallId: tools[anchor].root.callId });
      lastMilestone = batch.at(-1).time;
      published++;
    }
    batch = [];
  };
  const hasRemainder = () => batch.length >= FIRST_BATCH_SIZE || batch.length >= 2 && batch.some(failedResult);
  for (const event of events) {
    if ("summary" in event) {
      if (published >= FIXED_SUMMARIES_PER_STRETCH && hasRemainder()) flush();
      summaries.push(event.summary);
      batch = [];
      published = 0;
      lastMilestone = event.time;
      continue;
    }
    batch.push(event.call);
    anchor = Math.max(anchor, event.index);
    const batchSize = published === 0 ? FIRST_BATCH_SIZE : NEXT_BATCH_SIZE;
    const batchReady = batch.length >= batchSize || batch.length >= FIRST_BATCH_SIZE && event.time - batch[0].time >= SUMMARY_GAP_MS;
    if (published < FIXED_SUMMARIES_PER_STRETCH && batchReady && event.time - lastMilestone >= SUMMARY_GAP_MS) flush();
  }
  if ((closed || published >= FIXED_SUMMARIES_PER_STRETCH) && hasRemainder()) flush();
  return summaries;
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
  t
}) {
  const { motion, layout, density, textSize, summaryMode } = useOutputPreferences((state) => state.value);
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
  const finalAnswer = turnProcess?.answerStep === data.step || turnProcess !== void 0 && turnProcess.answerStep === null && turn?.status === "closed" && data.finalNode !== void 0 && finalStep?.step === data.step;
  const closingStep = turn?.status === "closed" && finalStep?.step === data.step;
  const summaryInHeader = concise && summaryMode !== "along" && turnProcess !== void 0 && !finalAnswer && !closingStep && publicProgress(data) !== void 0;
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
  const imagesNote = /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dsh-output-stopped", children: outputText("imagesUnavailable") });
  const renderImages = (0, import_react3.useMemo)(() => {
    if (typeof renderMessageImages === "function") {
      return (images) => renderMessageImages({ images, align: "start" });
    }
    if (typeof renderFactorySlot === "function" && typeof loadImage === "function") {
      const factory = renderFactorySlot;
      const load = loadImage;
      return (images) => factory("conversation.images.content", { images, loadImage: load, align: "start" }, { fallback: imagesNote });
    }
    return void 0;
  }, [renderMessageImages, renderFactorySlot, loadImage, imagesNote]);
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
      if (!block.text.trim() || summaryInHeader) continue;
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
      response.push(/* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_react3.Fragment, { children: renderImages ? renderImages(images) : imagesNote }, first));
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
  const conclusion = concise && data.status === "settled" && hasResponse && finalAnswer;
  const visibleAnswer = concise && response.length > 0 && (running && !data.blocks.some((block) => block.kind === "tool-call") || data.status === "interrupted" && turn?.status === "closed" && finalStep?.step === data.step);
  const rowOwnsStop = concise && hasReasoning && data.status === "interrupted" && reasoningLast;
  const reasoningSeatOwnsStop = hasReasoning && !hasResponse;
  const seatOwnsStop = !rowOwnsStop && (groupPart === void 0 ? true : groupPart === "reasoning" ? reasoningSeatOwnsStop : !reasoningSeatOwnsStop);
  const interrupted = data.status === "interrupted" && (concise ? seatOwnsStop : groupPart !== "reasoning" || !hasResponse);
  if (!reasoning.length && !response.length && !interrupted) return null;
  const checklistStep = layout === "checklist" && (reasoning.length > 0 || !hasReasoning && (response.length > 0 || interrupted));
  const showStopped = interrupted && (layout !== "checklist" || !hasReasoning && !checklistStep);
  const thinkingStatus = rowOwnsStop ? "interrupted" : reasoningActive ? "running" : "settled";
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
        reasoning.length > 0 && (concise ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
          ThinkingDisclosure,
          {
            id: thinkingBodyId,
            status: thinkingStatus,
            text: outputText,
            open: thinkingOpen,
            onToggle: toggleThinking,
            children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("section", { className: "dsh-output-reasoning", "aria-label": outputText("thinking"), children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { "data-reasoning-full": true, children: reasoning }) })
          }
        ) : /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("section", { className: "dsh-output-reasoning", "aria-label": outputText("thinking"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "dsh-output-label", children: outputText("thinking") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { "data-reasoning-full": true, children: reasoning })
        ] })),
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
var import_react6 = require("react");

// src/client/LiveTurnProgress.tsx
var import_react4 = require("react");
var import_react_dom = require("react-dom");
var import_jsx_runtime5 = require("react/jsx-runtime");
function LiveTurnProgress({ children, nativeControl, folded, activity }) {
  const marker = (0, import_react4.useRef)(null);
  const content = (0, import_react4.useRef)(null);
  const [footer, setFooter] = (0, import_react4.useState)(null);
  (0, import_react4.useLayoutEffect)(() => {
    const anchor = marker.current;
    const flow = anchor?.closest('[data-slot="conversation.chat.flow"], [data-chat-flow]');
    if (!anchor || !flow) return;
    const seat = anchor.closest('[data-chat-flow-kind="turn-process"]');
    const update = () => {
      setFooter(flow.querySelector(":scope > [data-chat-running]"));
    };
    const observer = new MutationObserver(update);
    observer.observe(flow, { childList: true });
    update();
    return () => {
      observer.disconnect();
      const doc = anchor.ownerDocument;
      const liveControl = flow.querySelector(":scope > [data-chat-running] .dsh-output-native-toggle");
      if (content.current?.contains(doc.activeElement) || liveControl === doc.activeElement) queueMicrotask(() => {
        if (doc.activeElement === doc.body) {
          seat?.querySelector("[data-output-process-toggle]")?.focus({ preventScroll: true });
        }
      });
    };
  }, []);
  const indicator = footer?.querySelector(":scope > span:not([role], [aria-hidden])");
  const expanded = footer !== null && nativeControl != null && !folded;
  (0, import_react4.useLayoutEffect)(() => {
    if (!expanded || !footer) return;
    const toggle = footer.querySelector(".dsh-output-native-toggle");
    const viewport = footer.closest("[data-conversation-scroll]");
    if (!toggle || !viewport || toggle !== footer.ownerDocument.activeElement) return;
    let reveal = 0;
    const layout = window.requestAnimationFrame(() => {
      reveal = window.requestAnimationFrame(() => {
        if (toggle.getBoundingClientRect().top < viewport.getBoundingClientRect().top) {
          toggle.scrollIntoView({ block: "center", inline: "nearest" });
        }
      });
    });
    return () => {
      window.cancelAnimationFrame(layout);
      window.cancelAnimationFrame(reveal);
    };
  }, [expanded, footer]);
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      "span",
      {
        ref: marker,
        hidden: true,
        "data-output-live-folded": folded || void 0,
        "data-output-live-expanded": expanded || void 0
      }
    ),
    footer ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
      (0, import_react_dom.createPortal)(nativeControl, indicator ?? footer),
      (0, import_react_dom.createPortal)(activity, footer)
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dsh-output-live-progress", ref: content, children: [
      children,
      activity
    ] })
  ] });
}

// src/client/TurnStageSummaries.tsx
var import_react5 = require("react");
var import_react_dom2 = require("react-dom");
var import_jsx_runtime6 = require("react/jsx-runtime");
var ACTIVITY_INTERVAL_MS = 900;
var FLOW = '[data-slot="conversation.chat.flow"], [data-chat-flow]';
function useActivityNote(activity) {
  const [note, setNote] = (0, import_react5.useState)(activity);
  const pending = (0, import_react5.useRef)(activity);
  const lastPublished = (0, import_react5.useRef)(Date.now());
  const timeout = (0, import_react5.useRef)(void 0);
  (0, import_react5.useEffect)(() => {
    pending.current = activity;
    if (timeout.current !== void 0 || activity === note) return;
    timeout.current = window.setTimeout(() => {
      timeout.current = void 0;
      if (pending.current === note) return;
      lastPublished.current = Date.now();
      setNote(pending.current);
    }, Math.max(0, ACTIVITY_INTERVAL_MS - (Date.now() - lastPublished.current)));
  }, [activity, note]);
  (0, import_react5.useEffect)(() => () => {
    window.clearTimeout(timeout.current);
    timeout.current = void 0;
  }, []);
  return note;
}
function useToolSeats(marker, turn, nodes, summaries) {
  const [seats, setSeats] = (0, import_react5.useState)(/* @__PURE__ */ new Map());
  (0, import_react5.useLayoutEffect)(() => {
    const flow = marker.current?.closest(FLOW);
    if (!flow || !summaries.length) return;
    const pending = new Set(summaries.map((summary) => summary.afterCallId));
    const update = () => {
      const targets = /* @__PURE__ */ new Map();
      for (const seat of flow.querySelectorAll('[data-chat-flow-kind="tool-call"][data-chat-turn="' + turn + '"]')) {
        const node = nodes.get(seat.dataset.chatNodeKey ?? "");
        if (node?.kind !== "tool-call") continue;
        const id = node.data.root.callId;
        if (pending.has(id)) targets.set(id, seat);
      }
      setSeats((current) => current.size === targets.size && [...targets].every(([id, seat]) => current.get(id) === seat) ? current : targets);
      return targets.size === pending.size;
    };
    if (update()) return;
    const observer = new MutationObserver((records) => {
      const mountedTool = records.some((record) => [...record.addedNodes].some((node) => node instanceof Element && (node.matches('[data-chat-flow-kind="tool-call"]') || node.querySelector('[data-chat-flow-kind="tool-call"]'))));
      if (mountedTool && update()) observer.disconnect();
    });
    observer.observe(flow, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [marker, nodes, summaries, turn]);
  return seats;
}
var NO_INLINE_SUMMARIES = [];
function TurnStageSummaries({ turn, useChat, text, open, live, closingStep, mode, textSize }) {
  const nodes = useChat((snapshot) => snapshot.nodes);
  const toolSource = nodes.turnDataSource(turn, "tool-call");
  const assistantSource = nodes.turnDataSource(turn, "assistant-step");
  const tools = (0, import_react5.useSyncExternalStore)(toolSource.subscribe, toolSource.getSnapshot);
  const assistants = (0, import_react5.useSyncExternalStore)(assistantSource.subscribe, assistantSource.getSnapshot);
  const summaries = (0, import_react5.useMemo)(() => stageSummaries(tools, assistants, !live, closingStep, text), [tools, assistants, live, closingStep, text]);
  const latest = summaries.at(-1);
  const inline = (0, import_react5.useMemo)(() => mode === "along" && open ? summaries.filter((summary) => summary.afterCallId !== void 0) : NO_INLINE_SUMMARIES, [mode, open, summaries]);
  const marker = (0, import_react5.useRef)(null);
  const toolSeats = useToolSeats(marker, turn, nodes, inline);
  const activity = live ? liveToolActivity(tools, assistants.at(-1), text, !latest) : void 0;
  const note = useActivityNote(activity);
  const status = note && note === activity ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dsh-output-live-note", role: latest ? void 0 : "status", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: note }, note) }) : null;
  const paragraph = (summary, className = "dsh-output-summary") => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
    "p",
    {
      className,
      "data-output-text-size": textSize,
      "data-output-summary-source": summary.afterCallId === void 0 ? "assistant" : "tool",
      "data-output-summary-new": live && summary === latest || void 0,
      children: summary.text
    },
    summary.id
  );
  if (mode === "along" && open) {
    const missing = inline.filter((summary) => !toolSeats.get(summary.afterCallId)?.isConnected);
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { ref: marker, hidden: true }),
      inline.map((summary) => {
        const seat = toolSeats.get(summary.afterCallId);
        return seat?.isConnected ? (0, import_react_dom2.createPortal)(paragraph(summary, "dsh-output-summary dsh-output-summary-inline"), seat, summary.id) : null;
      }),
      missing.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dsh-output-summary-panel", children: missing.map((summary) => paragraph(summary)) })
    ] });
  }
  if (!latest) return status;
  const visible = mode === "recap" ? summaries : [latest];
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dsh-output-summary-panel", "data-summary-view": mode, "data-output-summary-live": live || void 0, children: visible.map((summary) => paragraph(summary)) }),
    status,
    live && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dsh-output-sr-only", role: "status", children: latest.text })
  ] });
}

// src/client/TurnProcess.tsx
var import_jsx_runtime7 = require("react/jsx-runtime");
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
function turnProcessStyles(turn) {
  const seat = `[data-chat-turn="${turn}"]`;
  const flow = ':is([data-slot="conversation.chat.flow"], [data-chat-flow])';
  const layout = `html[data-dsh-output-renderer="cards"] ${flow}`;
  const control = `${seat}[data-chat-flow-kind="turn-process"]`;
  const collapsed = ':is([data-output-process-toggle][aria-expanded="false"], [data-output-live-folded])';
  const row = `${layout}:has(> ${control} ${collapsed}) > ${seat}`;
  const group = `${row}[data-chat-group-key]`;
  const member = `:is(${row}, ${group} ${seat})`;
  const process = ':is([data-chat-flow-kind="assistant-step"], [data-chat-flow-kind="tool-call"], [data-chat-flow-kind="model-retry"], [data-chat-flow-kind="context"])';
  const answer = ".dsh-output-assistant:is([data-output-conclusion], [data-output-visible-answer]) .dsh-output-answer";
  const question = '[data-tool="ask_user_question"]:is([data-state="preparing"], [data-state="running"])';
  const otherNode = `[data-chat-flow-kind]:not(${process})`;
  const running = "[data-chat-running]:not([data-holding])";
  const live = `${layout}:has(> ${control} [data-output-live-expanded]):has(> ${running})`;
  const work = `${seat}:is(${process}, [data-chat-flow-kind="turn-process"], [data-chat-group-key])`;
  return `
${group}:not(:focus-within, :has(${answer}, ${question}, ${otherNode})),
${member}${process}:not(:focus-within, :has(${answer}, ${question})),
${member}:has(${answer}) :is(.dsh-output-thinking, .dsh-output-stopped):not(:focus-within) { display: none !important; }
${live} > ${running} { order: 1; reading-order: 1; reading-flow: source-order; }
${live} > ${work},
${live} > ${work} ~ :not([data-chat-running]) { order: 2; reading-order: 2; reading-flow: source-order; }
`;
}
function ProcessToggle({ children, open, toggle, bodyId, ariaLabel, className = "dsh-output-process-caption" }) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
    "button",
    {
      type: "button",
      className,
      "data-output-process-toggle": true,
      "aria-label": ariaLabel,
      "aria-expanded": open,
      "aria-controls": bodyId,
      onClick: (event) => {
        event.currentTarget.focus({ preventScroll: true });
        toggle();
      },
      children: [
        children,
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "dsh-output-process-chevron", "aria-hidden": "true" })
      ]
    }
  );
}
function LiveClock({ start, label, t }) {
  const [now, setNow] = (0, import_react6.useState)(Date.now);
  (0, import_react6.useEffect)(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1e3);
    return () => window.clearInterval(interval);
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(import_jsx_runtime7.Fragment, { children: [
    label,
    " ",
    duration(now - start, t)
  ] });
}
var TurnProcess = (0, import_react6.memo)(function TurnProcess2({ node, turnProcess, sessionId, useChat, useOutputPreferences, outputText, t }) {
  const { layout, summaryMode, textSize } = useOutputPreferences((state) => state.value);
  const [open, toggle] = useThinkingOpen(`${sessionId}:${node.data.turn}`);
  const turn = node.location.kind === "turn" || node.location.kind === "step" ? node.location.turn : void 0;
  if (layout !== "cards" || turn === void 0) return null;
  const start = turn.start?.time;
  const closed = turn.status === "closed";
  const reason = turn.end?.data.reason.kind;
  const stopped = reason === "aborted" || reason === "interrupted";
  const endStatus = stopped ? outputText("stopped") : reason === "error" ? outputText("processFailed") : void 0;
  const { inlineReasoning, messageCount, toolCallCount, subagentCount } = node.data;
  const hasProcess = inlineReasoning || messageCount > 0 || toolCallCount > 0 || subagentCount > 0 || turnProcess?.hasContent;
  const elapsed = start === void 0 || turn.end === void 0 ? void 0 : Math.max(1e3, turn.end.time - start);
  const recordedTime = elapsed === void 0 ? outputText("processDetails") : `${outputText("processElapsed")} ${duration(elapsed, t)}`;
  const label = !closed && start !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(LiveClock, { start, label: outputText("processRunning"), t }, start) : recordedTime;
  if (!hasProcess && (start === void 0 || endStatus !== void 0)) return null;
  const toggleProcess = () => {
    if (!open) turnProcess?.setOpen(true);
    toggle();
  };
  const control = hasProcess ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(ProcessToggle, { open, toggle: toggleProcess, children: [
    label,
    endStatus === void 0 ? null : ` \xB7 ${endStatus}`
  ] }) : /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "dsh-output-process-caption", children: label });
  const closingStep = closed ? node.data.answerStep ?? turn.steps.at(-1)?.data.get("assistant-step")?.step ?? null : null;
  const activity = hasProcess && (!closed || open) ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
    TurnStageSummaries,
    {
      turn: node.data.turn,
      useChat,
      text: outputText,
      live: !closed,
      open,
      mode: summaryMode,
      textSize,
      closingStep
    }
  ) : null;
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(import_jsx_runtime7.Fragment, { children: [
    closed ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(import_jsx_runtime7.Fragment, { children: [
      control,
      activity
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
      LiveTurnProgress,
      {
        folded: !!hasProcess && !open,
        activity,
        nativeControl: hasProcess ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
          ProcessToggle,
          {
            className: "dsh-output-native-toggle",
            ariaLabel: outputText("processDetails"),
            open,
            toggle: toggleProcess
          }
        ) : null,
        children: control
      }
    ),
    hasProcess && /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("style", { children: turnProcessStyles(node.data.turn) })
  ] });
});

// src/client/WebSearch.tsx
var import_react7 = require("react");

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
  const href = safeHttpUrl(url);
  const domain = domainOf(url);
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
  if (value === void 0) return void 0;
  if (typeof value !== "string") return void 0;
  const text = value.trim();
  return text === "" ? void 0 : text;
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
function safeHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? value : void 0;
  } catch (_error) {
    return void 0;
  }
}
function domainOf(value) {
  try {
    return new URL(value).hostname.replace(/^www\./iu, "");
  } catch (_error) {
    return "";
  }
}
function firstCharacter(value) {
  const first = Array.from(value.trim())[0];
  return first === void 0 ? "?" : first.toUpperCase();
}
function hueOf(value) {
  let hue = 0;
  for (let index = 0; index < value.length; index++) hue = (hue * 31 + value.charCodeAt(index)) % 360;
  return hue;
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// src/client/WebSearch.tsx
var import_jsx_runtime8 = require("react/jsx-runtime");
var CARD_LIMIT = 3;
var OUTPUT_RENDER_LIMIT = 4e3;
function WebSearchRow({ useOutputPreferences, ...props }) {
  const mode = useOutputPreferences((state) => state.value.layout === "cards" ? state.value.searchSources : null);
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(SearchDisclosure, { ...props, mode }, `${props.callId}:${mode ?? "standard"}`);
}
function SearchDisclosure({ phase, block, t, mode }) {
  const model = (0, import_react7.useMemo)(() => readWebSearch(phase, block), [phase, block]);
  const [userOpen, setUserOpen] = (0, import_react7.useState)(null);
  const [expanded, setExpanded] = (0, import_react7.useState)(false);
  const focusIntent = (0, import_react7.useRef)(null);
  const bodyId = (0, import_react7.useId)();
  const moreRef = (0, import_react7.useRef)(null);
  const collapseRef = (0, import_react7.useRef)(null);
  const status = statusOf(model);
  const rich = mode !== "hidden" && !model.isChild && model.valid && !model.isError;
  const hasSources = rich && model.sources.length > 0;
  const open = userOpen ?? (mode === "auto" && hasSources);
  const visible = expanded ? model.sources : model.sources.slice(0, CARD_LIMIT);
  const remaining = model.sources.length - CARD_LIMIT;
  const more = rich && !expanded && remaining > 0;
  const truncated = rich && model.truncated;
  const showsFooter = rich && model.sources.length > 0 && (expanded || truncated);
  (0, import_react7.useEffect)(() => {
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
  const label = mode !== null && status === "done" ? t("webSearchDone") : statusLabel(model, t);
  const stack = rich && model.sources.length > 0 ? model.sources.slice(0, 4) : [];
  const extra = rich && model.sources.length > 4 ? model.sources.length - 4 : 0;
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
    "section",
    {
      className: "dsh-output-websearch",
      "data-websearch-status": status,
      "data-websearch-phase": phase,
      "data-concise": mode !== null || void 0,
      "aria-label": t("webSearchLabel"),
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
          "button",
          {
            type: "button",
            className: "dsh-output-websearch-pill",
            "aria-expanded": open,
            "aria-controls": bodyId,
            onClick: toggle,
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-globe", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", children: [
                /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("circle", { cx: "12", cy: "12", r: "9" }),
                /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("path", { d: "M3 12h18" }),
                /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("path", { d: "M12 3c2.5 2.6 3.7 5.6 3.7 9S14.5 18.4 12 21c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z" })
              ] }) }),
              /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { className: "dsh-output-websearch-copy", children: [
                /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-label", "aria-live": "polite", children: label }),
                open || model.query === "" ? null : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-query", children: `\u201C${model.query}\u201D` })
              ] }),
              stack.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { className: "dsh-output-websearch-stack", "aria-hidden": "true", children: [
                stack.map((source, index) => /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Favicon, { source }, `${source.url}:${index}`)),
                extra === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-extra", children: `+${extra}` })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Chevron, {})
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { id: bodyId, className: "dsh-output-websearch-body", hidden: !open, children: [
          open && model.query && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "dsh-output-websearch-query-full", children: `\u201C${model.query}\u201D` }),
          model.isError ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "dsh-output-websearch-error", children: model.errorDetail ?? t("webSearchFailedDetail") }) : mode === "hidden" && phase === "result" ? null : model.isChild ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Fallback, { model, text: t("webSearchNoDetails") }) : phase === "preparing" ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "dsh-output-websearch-muted", children: t("webSearchPreparingHint") }) : phase === "start" ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Skeleton, {}) : !model.valid ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Fallback, { model, text: t("webSearchNoDetails") }) : model.sources.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "dsh-output-websearch-muted", children: t("webSearchEmptyDetail") }) : /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dsh-output-websearch-grid", children: [
              visible.map((source, index) => /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Card, { source, index, t }, `${source.url}:${index}`)),
              more ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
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
            showsFooter ? /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dsh-output-websearch-footer", children: [
              truncated ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-truncated", children: t("webSearchTruncated") }) : null,
              /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-spacer" }),
              expanded ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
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
function statusLabel(model, t) {
  if (model.isError) return t("webSearchFailed");
  if (model.isChild) return t("webSearchFallback");
  if (model.phase === "preparing") return t("webSearchPreparing");
  if (model.phase === "start") return t("webSearchSearching");
  if (!model.valid) return t("webSearchFallback");
  if (model.sources.length === 0) return t("webSearchEmpty");
  if (model.sources.length === 1) return t("webSearchSearchedOne");
  return t("webSearchSearched", { count: model.sources.length });
}
function Card({ source, index, t }) {
  const title = source.title ?? (source.domain || t("webSearchUntitled"));
  const content = /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-card-title", children: title }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { className: "dsh-output-websearch-card-foot", children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Favicon, { source }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-site", children: source.domain || t("webSearchUntitled") }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-index", children: index + 1 })
    ] })
  ] });
  return source.href === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "dsh-output-websearch-card", "data-websearch-source": index, children: content }) : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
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
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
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
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("button", { ref: buttonRef, type: "button", className: "dsh-output-websearch-more", onClick, children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-more-favs", "aria-hidden": "true", children: sources.map((source, index) => /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Favicon, { source, small: true }, `${source.url}:${index}`)) }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("strong", { children: remaining === 1 ? t("webSearchMoreOne") : t("webSearchMore", { count: remaining }) }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { children: t("webSearchShowAll") })
  ] });
}
function Skeleton() {
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "dsh-output-websearch-grid", "aria-hidden": "true", children: [0, 1, 2].map((index) => /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dsh-output-websearch-skeleton", children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-bone dsh-output-websearch-bone-wide" }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-bone" }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-bone dsh-output-websearch-bone-short" }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsh-output-websearch-bone dsh-output-websearch-bone-foot" })
  ] }, index)) });
}
function Fallback({ model, text }) {
  const output = model.output.slice(0, OUTPUT_RENDER_LIMIT);
  return output === "" ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "dsh-output-websearch-muted", children: text }) : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("pre", { className: "dsh-output-websearch-output", children: output });
}
function Chevron() {
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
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
      children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("path", { d: "m6 9 6 6 6-6" })
    }
  );
}

// src/client/ReadImage.tsx
var import_react8 = require("react");
var import_dsh_client_ui_primitives3 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime9 = require("react/jsx-runtime");
var IMAGE_ENVELOPE = /^<path>[^\n]*<\/path>\n<type>image<\/type>\n<content>\n[\s\S]*\n<\/content>$/u;
function resultText(content, hasImages) {
  const lines = [];
  for (const part of content ?? []) {
    if (typeof part !== "object" || part === null || !("type" in part) || part.type !== "text" || !("text" in part) || typeof part.text !== "string") continue;
    if (hasImages && IMAGE_ENVELOPE.test(part.text)) continue;
    lines.push(part.text);
  }
  return lines.join("\n").trim();
}
function filePath(argsRaw) {
  if (!argsRaw) return;
  try {
    const args = JSON.parse(argsRaw);
    if (typeof args?.file_path === "string") return args.file_path;
  } catch (_error) {
  }
}
function ReadImageRow({ phase, block, loadImage, openFile, inspect, useDisclosure, renderFactorySlot, t }) {
  const { expanded, toggle } = useDisclosure();
  const bodyId = (0, import_react8.useId)();
  const settled = phase === "result";
  const meta = block.meta;
  const stopped = settled && block.error?.code === "interrupted";
  const failed = settled && (block.isError === true || meta?.stopped === true);
  const attachments = (0, import_react8.useMemo)(() => settled && !failed && !stopped ? readImageAttachments(block) : [], [block, settled, failed, stopped]);
  const images = (0, import_react8.useMemo)(() => attachments.map((attachment) => ({ attachment })), [attachments]);
  const recordedPath = settled && typeof meta?.path === "string" && isAbsoluteWorkspacePath(meta.path) ? meta.path : void 0;
  const path = recordedPath ?? filePath(settled ? block.call?.argsRaw : block.argsRaw);
  const name = path?.split(/[\\/]/u).at(-1) || attachments[0]?.name;
  const label = attachments.length > 0 ? t("imageViewed").replace("{images}", () => imageCountLabel(attachments.length, t)) : t(stopped ? "imageStopped" : failed ? "imageFailed" : settled ? "imageNoPreview" : phase === "preparing" ? "imagePreparing" : "imageRunning");
  const detail = settled ? resultText(block.content, attachments.length > 0) || block.error?.reason : void 0;
  const source = settled && !failed && !stopped && path && openFile && (block.parentCallId === void 0 || isAbsoluteWorkspacePath(path)) ? { path, openFile } : void 0;
  const hasDetails = !!(attachments.length || detail || source || settled && inspect);
  const summary = /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(import_dsh_client_ui_primitives3.IconBrowseOutlineRegular, { size: 14, "aria-hidden": "true" }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: label }),
    name && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "dsh-output-image-name", title: name, children: name })
  ] });
  const unavailable = /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "dsh-output-image-detail", children: t("imagesUnavailable") });
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-output-image-read", "data-tool": "read_image", "data-state": stopped ? "stopped" : failed ? "error" : settled ? "ok" : phase === "preparing" ? "preparing" : "running", children: [
    hasDetails ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
      "button",
      {
        className: "dsh-output-image-caption",
        type: "button",
        "aria-controls": bodyId,
        "aria-expanded": expanded,
        onClick: toggle,
        children: [
          summary,
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(import_dsh_client_ui_primitives3.IconChevronDownOutlineRegular, { size: 12, "aria-hidden": "true" })
        ]
      }
    ) : /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dsh-output-image-caption", children: summary }),
    hasDetails && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { id: bodyId, className: "dsh-output-image-body", hidden: !expanded, children: expanded && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
      images.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dsh-output-image-gallery", children: typeof renderFactorySlot === "function" && typeof loadImage === "function" ? renderFactorySlot("conversation.images.content", { images, loadImage, align: "start" }, { fallback: unavailable }) : unavailable }),
      detail && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dsh-output-image-detail", children: detail }),
      (source || inspect) && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-output-image-actions", children: [
        source && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", title: source.path, onClick: () => source.openFile(source.path), children: t("imageOpenFile") }),
        inspect && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", onClick: inspect, children: t("imageInspect") })
      ] })
    ] }) })
  ] });
}

// src/client/ReportedProgress.tsx
var import_jsx_runtime10 = require("react/jsx-runtime");
function ReportedProgress({ phase, block, useOutputPreferences }) {
  const { layout, summaryMode, textSize } = useOutputPreferences((state) => state.value);
  const text = phase === "result" ? reportedProgress(block) : void 0;
  if (!text || layout === "cards" && summaryMode !== "along") return null;
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: "dsh-output-summary", "data-output-summary-source": "assistant", "data-output-text-size": textSize, children: text });
}

// src/client/Settings.tsx
var import_react9 = require("react");
var import_dsh_client_ui_primitives4 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime11 = require("react/jsx-runtime");
function Settings({ useOutputPreferences, setPreference, t }) {
  const state = useOutputPreferences((value) => value);
  const processPreview = state.value.layout === "process" || state.value.layout === "checklist";
  const concise = state.value.layout === "cards";
  const summaryMode = state.value.summaryMode;
  const [previewOpen, togglePreview] = useThinkingOpen("settings-preview", false);
  const previewBodyId = (0, import_react9.useId)();
  const sampleText = t(processPreview ? "processSample" : "sample");
  const [sample, setSample] = (0, import_react9.useState)(sampleText);
  const [playing, setPlaying] = (0, import_react9.useState)(false);
  const frame = (0, import_react9.useRef)(0);
  const labels = (0, import_react9.useMemo)(() => ({ code: { copyLabel: t("copy"), copiedLabel: t("copied"), toolbarLabels: { codeLabel: t("code"), wrapLabel: t("wrap"), unwrapLabel: t("unwrap") } }, footnotes: t("footnotes") }), [t]);
  (0, import_react9.useEffect)(() => {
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
  const disabled = state.saving || !state.ready || !state.writable;
  const statusKey = state.status === "loading" ? "loading" : state.status === "unavailable" || !state.writable ? "unavailable" : state.error ? "failed" : state.saving ? "saving" : "saved";
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-settings", children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-settings-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("h2", { children: t("section") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-settings-status", role: "status", "data-error": statusKey === "failed" || void 0, children: t(statusKey) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-intro", children: t("intro") }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("fieldset", { disabled, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("legend", { children: t("layout") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-options", children: LAYOUTS.map((layout) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
        import_dsh_client_ui_primitives4.Button,
        {
          variant: "outline",
          "aria-pressed": state.value.layout === layout,
          disabled,
          onClick: () => {
            void setPreference("layout", layout);
          },
          className: "dsh-output-choice",
          "data-choice": layout,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "dsh-output-mini", "aria-hidden": "true", children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("i", {}),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("i", {}),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("i", {})
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "dsh-output-choice-copy", children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "dsh-output-choice-name", children: [
                t(layout),
                state.value.layout === layout && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { "aria-hidden": "true", children: " \u2713" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-description", children: t(`${layout}Hint`) })
            ] })
          ]
        },
        layout
      )) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-fields", children: [
      concise && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-field", role: "group", "aria-label": t("searchSources"), children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("searchSources") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-controls", children: SEARCH_SOURCES.map((mode) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
          import_dsh_client_ui_primitives4.Button,
          {
            variant: "outline",
            size: "sm",
            disabled,
            "aria-pressed": state.value.searchSources === mode,
            onClick: () => {
              void setPreference("searchSources", mode);
            },
            children: t(mode)
          },
          mode
        )) })
      ] }),
      concise && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-field", role: "group", "aria-label": t("summaryMode"), children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("summaryMode") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-controls", children: SUMMARY_MODES.map((mode) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
          import_dsh_client_ui_primitives4.Button,
          {
            variant: "outline",
            size: "sm",
            disabled,
            "aria-pressed": summaryMode === mode,
            onClick: () => {
              void setPreference("summaryMode", mode);
            },
            children: t({ along: "summaryAlong", latest: "summaryLatest", recap: "summaryRecap" }[mode])
          },
          mode
        )) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("thinking") }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-description", children: t(concise ? "thinkingHintConcise" : "thinkingHint") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(import_dsh_client_ui_primitives4.Tag, { tone: "neutral", children: t(concise ? "collapsedDefault" : "alwaysOpen") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-field", role: "group", "aria-label": t("density"), children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("density") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-controls", children: DENSITIES.map((density) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
          import_dsh_client_ui_primitives4.Button,
          {
            variant: "outline",
            size: "sm",
            disabled,
            "aria-pressed": state.value.density === density,
            onClick: () => {
              void setPreference("density", density);
            },
            children: t(density)
          },
          density
        )) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-field", role: "group", "aria-label": t("textSize"), children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("textSize") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-controls", children: TEXT_SIZES.map((size) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
          import_dsh_client_ui_primitives4.Button,
          {
            variant: "outline",
            size: "sm",
            disabled,
            "aria-pressed": state.value.textSize === size,
            onClick: () => {
              void setPreference("textSize", size);
            },
            children: t(size)
          },
          size
        )) })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("fieldset", { disabled, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("legend", { children: t("motion") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-motions", children: MOTIONS.map((motion) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
        import_dsh_client_ui_primitives4.Button,
        {
          variant: "outline",
          disabled,
          "aria-pressed": state.value.motion === motion,
          onClick: () => {
            void setPreference("motion", motion);
          },
          className: "dsh-output-choice",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "dsh-output-choice-name", children: [
              t(motion),
              state.value.motion === motion && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { "aria-hidden": "true", children: " \u2713" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dsh-output-description", children: t(`${motion}Hint`) })
          ]
        },
        motion
      )) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("section", { className: "dsh-output-preview", "aria-label": t("preview"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-preview-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { children: [
          t("preview"),
          " \xB7 ",
          t("previewSample")
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(import_dsh_client_ui_primitives4.Button, { variant: "outline", size: "sm", onClick: replay, children: t("replay") })
      ] }),
      processPreview && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-preview-process", "data-output-layout": state.value.layout, children: ["processNote", "verificationNote"].map((note, index) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
          "div",
          {
            className: `dsh-output-assistant${state.value.layout === "checklist" ? " dsh-output-checklist-step" : ""}`,
            "data-output-layout": state.value.layout,
            "data-output-density": state.value.density,
            "data-output-text-size": state.value.textSize,
            children: [
              state.value.layout === "checklist" && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(StepLabel, { step: index + 1, status: "settled", text: t }),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("section", { className: "dsh-output-reasoning", children: [
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-label", children: t("thinking") }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { children: t(note) })
              ] })
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("details", { className: "dsh-output-preview-tools", children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("summary", { children: t("previewTool") }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { children: t("previewToolDetail") })
        ] })
      ] }, note)) }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
        "div",
        {
          className: "dsh-output-assistant",
          "data-output-layout": state.value.layout,
          "data-output-both": !processPreview || void 0,
          "data-output-density": state.value.density,
          "data-output-text-size": state.value.textSize,
          children: [
            concise && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(ProcessToggle, { open: previewOpen, toggle: togglePreview, bodyId: previewBodyId, children: t("previewElapsed") }),
              summaryMode === "recap" && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-summary-panel", "data-summary-view": "recap", children: [
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-summary", children: t("noteConcise") }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-summary", children: t("summaryPreviewFollowUp") })
              ] }),
              (summaryMode === "latest" || summaryMode === "along" && !previewOpen) && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-summary", children: t("summaryPreviewFollowUp") }),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dsh-output-preview-timeline", id: previewBodyId, hidden: !previewOpen, children: [
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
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
                ),
                summaryMode === "along" && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-summary", children: t("noteConcise") }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("details", { className: "dsh-output-preview-tools", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("summary", { children: t("previewTool") }),
                  /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { children: t("previewToolDetail") })
                ] }),
                summaryMode === "along" && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-summary", children: t("summaryPreviewFollowUp") })
              ] })
            ] }),
            !processPreview && !concise && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("section", { className: "dsh-output-reasoning", children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-label", children: t("thinking") }),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { children: t("note") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("section", { className: "dsh-output-answer", children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "dsh-output-label dsh-output-answer-label", children: t("answer") }),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(StreamMarkdown, { text: sample, running: playing, motion: state.value.motion, labels })
            ] })
          ]
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "dsh-output-description", children: t("rate") })
  ] });
}

// src/client/WorkStepsSettings.tsx
var import_react10 = require("react");
var import_dsh_client_ui_primitives5 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/locales.ts
var NS = "missher.output-renderer";
var en = {
  section: "Output appearance",
  searchSources: "Search sources",
  manual: "On click",
  auto: "After search",
  hidden: "Hide links",
  layout: "Response layout",
  motion: "Streaming effect",
  intro: "A clear, single column for thinking and answers.",
  reader: "Clear reading",
  cards: "Concise chat",
  process: "Deep process, simple reply",
  checklist: "Task checklist",
  readerHint: "Continuous text with quiet tool details.",
  cardsHint: "Expand the elapsed time to see each step and its search sources.",
  processHint: "Keep the full process visible, with a distinct answer at the end.",
  checklistHint: "Number recorded steps and show their output status.",
  step: "Step",
  stepRunning: "Generating",
  stepSettled: "Output complete",
  density: "Content spacing",
  comfortable: "Comfortable",
  tight: "Compact",
  textSize: "Body text size",
  standard: "Standard \xB7 14 px",
  large: "Larger \xB7 16 px",
  thinkingHint: "Full text remains readable. Tool details fold independently.",
  alwaysOpen: "Always expanded",
  thinkingHintConcise: "After a reply, expand its elapsed time to review the steps in order.",
  collapsedDefault: "Collapsed by default",
  smooth: "Frame-synchronized",
  fade: "New text fade-in",
  smoothHint: "Reveal buffered text on display frames, without a fixed frame-rate cap.",
  fadeHint: "Fade in only arriving text. Previously displayed text stays unchanged.",
  note: "Thinking stays fully visible. Code, links, images and tool actions use the built-in renderer.",
  noteConcise: "I\u2019ll check the output settings and how the saved choice is applied.",
  previewElapsed: "Took 2 seconds",
  processNote: "Check the settings page, saving request and reload path. Compare the saved value with the value shown in the form, then reproduce the issue before making changes.",
  verificationNote: "Check normal saves, delayed responses, retries and persistence after reloading. Keep the full process visible and place the answer after the work.",
  previewTool: "Tool details \xB7 example",
  previewToolDetail: "Example only: inspect settings, apply a change and check the saved value.",
  processSample: "The save-and-revert issue is fixed. The saved setting remains after reloading.",
  rate: "The display and host determine refresh rate. Text updates as it arrives. Motion follows your system preference.",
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
  processRunning: "Working \xB7 Elapsed",
  processDetails: "Activity",
  webSearchDone: "Searched the web",
  activityPreparing: "Preparing \xB7 {action}",
  activityRunning: "In progress \xB7 {action}",
  activityDone: "Completed \xB7 {action}",
  activityFailed: "Could not finish \xB7 {action}",
  activityReadFile: "Read file",
  activitySearchFiles: "Search files",
  activitySearchWeb: "Search the web",
  activityReadWeb: "Read webpage",
  activityRunCommand: "Run command",
  activityEditFile: "Edit file",
  activityCallTool: "Call tool",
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
  summaryMode: "Stage summaries",
  summaryAlong: "Follow the activity",
  summaryLatest: "Latest only",
  summaryRecap: "Keep summaries",
  summarySources: "The search returned {count} sources.",
  summaryNoSources: "The search returned no sources.",
  summaryStage: "This stage included {actions}.",
  summaryImages: "viewing {images}",
  summaryReads: "file reads ({count})",
  summaryEdits: "file edits ({count})",
  summaryCommands: "command runs ({count})",
  summaryFailures: "{count} tool operations did not complete.",
  summarySeparator: " ",
  summaryActionSeparator: ", ",
  summaryPreviewFollowUp: "The settings check is complete. I\u2019ll verify that the saved choice is restored when the page reopens.",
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
  previewSample: "Sample content",
  thinkingRunning: "Thinking\u2026",
  thinkingSettled: "Thought",
  thinkingInterrupted: "Thinking interrupted",
  imagesUnavailable: "Image preview is unavailable in this host version.",
  sample: "Every style keeps the complete answer.\n\nAdjust spacing and text size to read comfortably. New text appears smoothly; code, files and tool actions remain available.",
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
  intro: "\u5355\u5217\u9605\u8BFB\uFF0C\u8BA9\u601D\u8003\u548C\u6B63\u6587\u5404\u81EA\u6E05\u695A",
  reader: "\u6E05\u6670\u9605\u8BFB",
  cards: "\u7B80\u6D01\u5BF9\u8BDD",
  process: "\u6DF1\u60F3\u7B80\u7B54",
  checklist: "\u4EFB\u52A1\u6E05\u5355",
  readerHint: "\u7B80\u6D01\u6B63\u6587\uFF0C\u8F7B\u91CF\u5DE5\u5177\u8BB0\u5F55",
  cardsHint: "\u70B9\u51FB\u7528\u65F6\uFF0C\u9010\u6761\u67E5\u770B\u8FC7\u7A0B\u4E0E\u641C\u7D22\u6765\u6E90",
  processHint: "\u5B8C\u6574\u5C55\u5F00\u8FC7\u7A0B\uFF0C\u6B63\u6587\u72EC\u7ACB\u6536\u5C3E",
  checklistHint: "\u6309\u5B9E\u9645\u6B65\u9AA4\u7F16\u53F7\uFF0C\u663E\u793A\u8F93\u51FA\u72B6\u6001",
  step: "\u6B65\u9AA4",
  stepRunning: "\u8F93\u51FA\u4E2D",
  stepSettled: "\u8F93\u51FA\u5B8C\u6210",
  density: "\u5185\u5BB9\u95F4\u8DDD",
  comfortable: "\u8212\u9002",
  tight: "\u7D27\u51D1",
  textSize: "\u6B63\u6587\u5927\u5C0F",
  standard: "\u6807\u51C6 \xB7 14 px",
  large: "\u8F83\u5927 \xB7 16 px",
  thinkingHint: "\u5168\u6587\u663E\u793A\uFF0C\u4FDD\u7559\u5B8C\u6574\u9605\u8BFB\uFF1B\u5DE5\u5177\u6298\u53E0\u72EC\u7ACB\u63A7\u5236",
  alwaysOpen: "\u59CB\u7EC8\u5C55\u5F00",
  thinkingHintConcise: "\u56DE\u590D\u5B8C\u6210\u540E\u70B9\u51FB\u7528\u65F6\uFF0C\u6309\u987A\u5E8F\u56DE\u770B\u8FC7\u7A0B",
  collapsedDefault: "\u9ED8\u8BA4\u6536\u8D77",
  smooth: "\u5237\u65B0\u7387\u540C\u6B65",
  fade: "\u65B0\u589E\u6587\u5B57\u6DE1\u5165",
  smoothHint: "\u6309\u5C4F\u5E55\u5237\u65B0\u8282\u594F\u663E\u793A\u7F13\u51B2\u6587\u5B57\uFF0C\u4E0D\u8BBE\u56FA\u5B9A\u5E27\u7387\u4E0A\u9650\u3002",
  fadeHint: "\u4EC5\u65B0\u5230\u8FBE\u7684\u6587\u5B57\u6E10\u663E\uFF0C\u5DF2\u7ECF\u8BFB\u8FC7\u7684\u5185\u5BB9\u4FDD\u6301\u7A33\u5B9A\u3002",
  note: "\u601D\u8003\u5168\u6587\u663E\u793A\u3002\u4EE3\u7801\u3001\u94FE\u63A5\u3001\u56FE\u7247\u548C\u5DE5\u5177\u64CD\u4F5C\u6CBF\u7528\u539F\u751F\u80FD\u529B\u3002",
  noteConcise: "\u6211\u5148\u770B\u770B\u8F93\u51FA\u9009\u9879\uFF0C\u518D\u6838\u5BF9\u4FDD\u5B58\u540E\u600E\u4E48\u751F\u6548\u3002",
  previewElapsed: "\u7528\u65F6 2 \u79D2",
  processNote: "\u5148\u68C0\u67E5\u8BBE\u7F6E\u9875\u9762\u3001\u4FDD\u5B58\u8BF7\u6C42\u548C\u91CD\u65B0\u8BFB\u53D6\u914D\u7F6E\u7684\u8DEF\u5F84\u3002\u5206\u522B\u6838\u5BF9\u5DF2\u4FDD\u5B58\u7684\u503C\u4E0E\u8868\u5355\u663E\u793A\u7684\u503C\uFF0C\u590D\u73B0\u95EE\u9898\u540E\u518D\u8FDB\u884C\u4FEE\u6539\u3002",
  verificationNote: "\u9010\u9879\u68C0\u67E5\u6B63\u5E38\u4FDD\u5B58\u3001\u5EF6\u8FDF\u54CD\u5E94\u3001\u5931\u8D25\u91CD\u8BD5\u548C\u5237\u65B0\u540E\u7684\u6301\u4E45\u5316\u3002\u5B8C\u6574\u4FDD\u7559\u8FC7\u7A0B\uFF0C\u5B8C\u6210\u540E\u5728\u4E0B\u65B9\u7ED9\u51FA\u7B54\u590D\u3002",
  previewTool: "\u5DE5\u5177\u8BE6\u60C5 \xB7 \u793A\u4F8B",
  previewToolDetail: "\u4EC5\u4F9B\u9884\u89C8\uFF1A\u68C0\u67E5\u8BBE\u7F6E\u3001\u5E94\u7528\u4FEE\u6539\uFF0C\u518D\u6838\u5BF9\u4FDD\u5B58\u7ED3\u679C\u3002",
  processSample: "\u5DF2\u4FEE\u590D\u4FDD\u5B58\u540E\u56DE\u9000\u7684\u95EE\u9898\u3002\u5237\u65B0\u540E\u8BBE\u7F6E\u4ECD\u4FDD\u7559\u3002",
  rate: "\u5237\u65B0\u7387\u7531\u663E\u793A\u5668\u548C\u5BBF\u4E3B\u51B3\u5B9A\uFF0C\u6587\u5B57\u968F\u8F93\u51FA\u66F4\u65B0\u3002\u9075\u5FAA\u7CFB\u7EDF\u201C\u51CF\u5C11\u52A8\u6001\u6548\u679C\u201D\u8BBE\u7F6E\u3002",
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
  processRunning: "\u8FDB\u884C\u4E2D \xB7 \u7528\u65F6",
  processDetails: "\u8FC7\u7A0B",
  webSearchDone: "\u5DF2\u641C\u7D22\u7F51\u9875",
  activityPreparing: "\u51C6\u5907{action}",
  activityRunning: "\u6B63\u5728{action}",
  activityDone: "\u5DF2{action}",
  activityFailed: "{action}\u672A\u5B8C\u6210",
  activityReadFile: "\u8BFB\u53D6\u6587\u4EF6",
  activitySearchFiles: "\u641C\u7D22\u6587\u4EF6",
  activitySearchWeb: "\u641C\u7D22\u7F51\u9875",
  activityReadWeb: "\u8BFB\u53D6\u7F51\u9875",
  activityRunCommand: "\u8FD0\u884C\u547D\u4EE4",
  activityEditFile: "\u4FEE\u6539\u6587\u4EF6",
  activityCallTool: "\u8C03\u7528\u5DE5\u5177",
  activityViewImage: "\u67E5\u770B\u56FE\u7247",
  imageViewed: "\u5DF2\u67E5\u770B {images}",
  imageCountOne: "1 \u5F20\u56FE\u7247",
  imageCount: "{count} \u5F20\u56FE\u7247",
  imagePreparing: "\u51C6\u5907\u67E5\u770B\u56FE\u7247",
  imageRunning: "\u6B63\u5728\u67E5\u770B\u56FE\u7247\u2026",
  imageNoPreview: "\u6CA1\u6709\u8FD4\u56DE\u56FE\u7247",
  imageStopped: "\u5DF2\u505C\u6B62\u67E5\u770B\u56FE\u7247",
  imageFailed: "\u56FE\u7247\u8BFB\u53D6\u5931\u8D25",
  imageOpenFile: "\u6253\u5F00\u6E90\u6587\u4EF6",
  imageInspect: "\u5DE5\u5177\u8BE6\u60C5",
  summaryMode: "\u9636\u6BB5\u5C0F\u7ED3",
  summaryAlong: "\u968F\u8FC7\u7A0B\u51FA\u73B0",
  summaryLatest: "\u53EA\u770B\u6700\u65B0",
  summaryRecap: "\u4FDD\u7559\u5C0F\u7ED3",
  summarySources: "\u641C\u7D22\u8FD4\u56DE\u4E86 {count} \u6761\u6765\u6E90\u3002",
  summaryNoSources: "\u8FD9\u6B21\u641C\u7D22\u6CA1\u6709\u8FD4\u56DE\u6765\u6E90\u3002",
  summaryStage: "\u8FD9\u4E00\u6BB5{actions}\u3002",
  summaryImages: "\u67E5\u770B\u4E86 {images}",
  summaryReads: "\u8BFB\u53D6\u6587\u4EF6 {count} \u6B21",
  summaryEdits: "\u4FEE\u6539\u6587\u4EF6 {count} \u6B21",
  summaryCommands: "\u8FD0\u884C\u4E86 {count} \u6B21\u547D\u4EE4",
  summaryFailures: "\u6709 {count} \u6B21\u5DE5\u5177\u64CD\u4F5C\u672A\u5B8C\u6210\u3002",
  summarySeparator: "",
  summaryActionSeparator: "\uFF0C",
  summaryPreviewFollowUp: "\u8BBE\u7F6E\u9875\u9762\u5DF2\u6838\u5BF9\u3002\u63A5\u4E0B\u6765\u91CD\u5F00\u4E00\u6B21\u9875\u9762\uFF0C\u786E\u8BA4\u5B83\u80FD\u8BFB\u56DE\u4FDD\u5B58\u7684\u9009\u9879\u3002",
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
  previewSample: "\u793A\u4F8B\u5185\u5BB9",
  thinkingRunning: "\u6B63\u5728\u601D\u8003",
  thinkingSettled: "\u5DF2\u601D\u8003",
  thinkingInterrupted: "\u601D\u8003\u4E2D\u65AD",
  imagesUnavailable: "\u5F53\u524D\u5BBF\u4E3B\u7248\u672C\u4E0D\u63D0\u4F9B\u56FE\u7247\u9884\u89C8\u3002",
  sample: "\u6240\u6709\u98CE\u683C\u90FD\u4FDD\u7559\u5B8C\u6574\u56DE\u590D\u3002\n\n\u8C03\u6574\u95F4\u8DDD\u4E0E\u5B57\u53F7\uFF0C\u8BA9\u957F\u6587\u66F4\u6613\u9605\u8BFB\u3002\u65B0\u589E\u6587\u5B57\u5E73\u6ED1\u51FA\u73B0\uFF0C\u4EE3\u7801\u3001\u6587\u4EF6\u4E0E\u5DE5\u5177\u64CD\u4F5C\u4FDD\u6301\u53EF\u7528\u3002",
  copy: "\u590D\u5236",
  copied: "\u5DF2\u590D\u5236",
  code: "\u4EE3\u7801",
  wrap: "\u81EA\u52A8\u6362\u884C",
  unwrap: "\u53D6\u6D88\u6362\u884C",
  footnotes: "\u811A\u6CE8"
};

// src/client/WorkStepsSettings.tsx
var import_jsx_runtime12 = require("react/jsx-runtime");
var GENERAL_SETTINGS = "settings.general.item";
var SETTINGS_SECTION = "settings.section";
var WORK_STEPS = "transcript-view";
function WorkStepsSettings({ t }) {
  const [openFailed, setOpenFailed] = (0, import_react10.useState)(false);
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
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "dsh-output-work-steps", children: [
    /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { children: t("managedWorkSteps") }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { className: "dsh-output-description", role: "status", children: t(openFailed ? "openOutputAppearanceFallback" : "workStepsManagedByOutputAppearance") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(import_dsh_client_ui_primitives5.Button, { type: "button", variant: "outline", size: "sm", onClick: openOutputAppearance, children: t("openOutputAppearance") })
  ] });
}
function installWorkStepsSettings(ctx) {
  const slots = ctx.slots;
  if (typeof slots.entries !== "function" || typeof slots.subscribe !== "function") return () => {
  };
  return slots.inject(GENERAL_SETTINGS, () => {
    let unregister;
    const sync = () => {
      const workSteps = slots.entries(GENERAL_SETTINGS).filter((entry) => entry.options.id === WORK_STEPS);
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
        name: GENERAL_SETTINGS,
        id: WORK_STEPS,
        order: native.options.order ?? 0,
        priority: -10,
        locale: NS
      }, WorkStepsSettings);
    };
    const unwatch = slots.subscribe(GENERAL_SETTINGS, sync);
    const unwatchSection = slots.subscribe(SETTINGS_SECTION, sync);
    sync();
    return () => {
      unwatch();
      unwatchSection();
      unregister?.();
    };
  });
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
html[data-dsh-output-renderer="cards"] [data-chat-flow-kind="turn-process"]:has(.dsh-output-process-caption) { display: block !important; content-visibility: visible !important; }
html[data-dsh-output-renderer] [data-chat-group-key]:has(.dsh-output-reasoning) > div:first-child,
html[data-dsh-output-renderer="cards"] [data-chat-group-key][data-step-process] > div:first-child:not([data-step-process-body]) { display: none !important; }
html[data-dsh-output-renderer] [data-chat-group-key]:has(.dsh-output-reasoning) > [data-step-process-body],
html[data-dsh-output-renderer="cards"] [data-chat-group-key][data-step-process] > [data-step-process-body] { display: block !important; content-visibility: visible !important; max-height: none; overflow: visible; mask-image: none; scrollbar-gutter: auto; }
.dsh-output-process-caption { display: inline-flex; align-items: center; gap: 8px; padding: 3px 4px; border: 0; border-radius: var(--dsw-radius-xs); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: var(--dsh-content-font-size-secondary, 13px); line-height: 1.5; font-variant-numeric: tabular-nums; }
button.dsh-output-process-caption { cursor: pointer; }
button.dsh-output-process-caption:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
:is(button.dsh-output-process-caption, .dsh-output-native-toggle):focus-visible { outline: 2px solid var(--dsw-alias-link); outline-offset: 2px; }
.dsh-output-process-chevron { width: 5px; height: 5px; margin: 0 2px 0 0; border-block-end: 1px solid currentColor; border-inline-end: 1px solid currentColor; transform: rotate(-45deg); }
[data-output-process-toggle][aria-expanded="true"] .dsh-output-process-chevron { transform: translateY(-1px) rotate(45deg); }
html[data-dsh-output-renderer="cards"] [data-chat-running] > span:has(> .dsh-output-native-toggle) { position: relative; padding-inline-end: 17px; }
.dsh-output-native-toggle { display: inline-flex; align-items: center; justify-content: flex-end; min-block-size: 24px; padding: 0 3px; border: 0; border-radius: var(--dsw-radius-xs); background: transparent; color: inherit; cursor: pointer; }
[data-chat-running] > span > .dsh-output-native-toggle { position: absolute; inset: 0; }
/* Match Tab order to the opened timeline, including hosts with a display:contents flow slot. */
html[data-dsh-output-renderer="cards"] :is([data-chat-flow], [data-slot="conversation.chat.flow"]):has(> [data-chat-running]:not([data-holding]) .dsh-output-native-toggle[aria-expanded="true"]) {
  display: flex !important;
  flex-direction: column;
  reading-flow: source-order;
}
.dsh-output-live-progress { display: grid; flex: 1 1 auto; min-width: 0; gap: 3px; justify-items: start; }
.dsh-output-live-note { max-width: 100%; padding-inline: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: var(--dsh-content-font-size-secondary, 13px); }
[data-chat-running] > .dsh-output-live-note { box-sizing: border-box; padding-inline-start: 20px; }
.dsh-output-live-note > span { animation: dsh-output-live-note-in .18s ease-out; }
html[data-dsh-output-renderer="cards"] :is([data-slot="conversation.chat.flow"], [data-chat-flow]):has(.dsh-output-assistant[data-output-running][data-output-visible-answer]) .dsh-output-live-note { display: none; }
.dsh-output-summary-panel { box-sizing: border-box; width: 100%; min-width: 0; padding-inline: 4px; }
.dsh-output-summary-panel[data-output-summary-live] { padding-inline-start: 20px; }
.dsh-output-summary-panel[data-summary-view="recap"] { border-inline-start: 1px solid var(--dsw-alias-border-l2); padding-inline-start: 12px; margin-block: 4px; }
.dsh-output-summary { margin: 3px 0 7px; color: var(--dsw-alias-label-primary); font-size: var(--output-size, 14px); line-height: 1.65; overflow-wrap: anywhere; white-space: pre-line; }
.dsh-output-summary[data-output-text-size="large"] { font-size: 16px; }
.dsh-output-summary.dsh-output-summary-inline { margin: 6px 0 2px; }
.dsh-output-summary[data-output-summary-source="tool"] { color: var(--dsw-alias-label-secondary); }
.dsh-output-summary[data-output-summary-new] { animation: dsh-output-live-note-in .18s ease-out; }

.dsh-output-image-read { min-width: 0; color: var(--dsw-alias-label-secondary); font-size: var(--dsh-content-font-size-secondary, 13px); }
.dsh-output-image-caption { display: inline-flex; align-items: center; gap: 7px; max-inline-size: 100%; min-block-size: 28px; padding: 3px 4px; border: 0; border-radius: var(--dsw-radius-sm, 6px); background: none; color: inherit; font: inherit; text-align: start; }
.dsh-output-image-caption svg { flex: none; }
button.dsh-output-image-caption { cursor: pointer; }
button.dsh-output-image-caption:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.dsh-output-image-caption[aria-expanded="false"] svg:last-child { transform: rotate(-90deg); }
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
.dsh-output-sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@keyframes dsh-output-live-note-in { from { opacity: 0; transform: translateY(2px); } to { opacity: 1; transform: translateY(0); } }
@media (prefers-reduced-motion: reduce) { .dsh-output-live-note > span, .dsh-output-summary[data-output-summary-new] { animation: none; } }
.dsh-output-preview-timeline:not([hidden]) { display: grid; gap: 6px; margin: 4px 0 0 4px; padding-inline-start: 12px; border-inline-start: 1px solid var(--dsw-alias-border-l2); }
.dsh-output-preview-timeline > p { margin: 0; }
html[data-dsh-output-renderer="process"] [data-chat-group-key]:has(.dsh-output-reasoning),
.dsh-output-preview-process[data-output-layout="process"] { padding-left: 16px; border-left: 2px solid var(--dsw-alias-border-l2); }
html[data-dsh-output-renderer="process"] [data-chat-group-key] .dsh-output-reasoning,
.dsh-output-preview-process[data-output-layout="process"] .dsh-output-reasoning { border: 0; padding-left: 0; }
html[data-dsh-output-renderer="checklist"] [data-chat-group-key] [data-chat-flow-kind="tool-call"],
.dsh-output-preview-process[data-output-layout="checklist"] .dsh-output-preview-tools { margin-left: 30px; }
html[data-dsh-output-renderer="checklist"] [data-chat-group-key] [data-chat-flow-kind="tool-call"]:not(:has(.dsh-output-websearch)),
.dsh-output-preview-process[data-output-layout="checklist"] .dsh-output-preview-tools { padding: 8px 12px; border-radius: var(--dsw-radius-sm); background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, var(--dsw-alias-bg-layer-1)); }

.dsh-output-settings { color: var(--dsw-alias-label-primary); min-width: 0; padding: 0 2px 24px; container-type: inline-size; }
.dsh-output-settings-header { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; margin-bottom: 6px; }
.dsh-output-settings h2 { font-size: 18px; font-weight: 500; margin: 0; }
.dsh-output-intro { font-size: 13px; line-height: 1.7; margin: 0 0 20px; color: var(--dsw-alias-label-secondary); }
.dsh-output-settings fieldset { min-width: 0; padding: 0; border: 0; margin: 0 0 20px; }
.dsh-output-settings legend { margin-bottom: 12px; font-size: 13px; line-height: 1.5; font-weight: 500; }
.dsh-output-options { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); grid-auto-rows: 1fr; gap: 12px; }
.dsh-output-settings .dsh-output-choice { border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); box-shadow: none; min-width: 0; height: auto; align-items: stretch; justify-content: flex-start; display: flex; flex-direction: column; gap: 6px; padding: 14px; text-align: left; white-space: normal; }
.dsh-output-options .dsh-output-choice { display: grid; grid-template-columns: 48px minmax(0,1fr); align-items: center; gap: 14px; min-height: 96px; }
.dsh-output-choice-copy { min-width: 0; display: grid; gap: 4px; }
/* Keep CJK words whole while there is room: balanced or greedy breaking can otherwise split a
   short term such as "\u7F16\u53F7" across two lines inside a settings card. Narrow containers reset this
   below so a long run can never overflow a very small column. */
.dsh-output-settings .dsh-output-description { word-break: keep-all; }
.dsh-output-settings button[aria-pressed="true"] { border-color: var(--dsw-alias-link); background: color-mix(in srgb, var(--dsw-alias-link) 6%, var(--dsw-alias-bg-layer-1)); }
.dsh-output-settings button:focus-visible { outline: 2px solid var(--dsw-alias-link); outline-offset: 3px; }
.dsh-output-settings .dsh-output-choice[aria-pressed="true"] { border-color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.dsh-output-choice-name { font-size: 13px; line-height: 1.5; font-weight: 500; }
.dsh-output-description { font-size: 13px; color: var(--dsw-alias-label-secondary); line-height: 1.7; }
.dsh-output-motions { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
.dsh-output-mini { box-sizing: border-box; min-height: 32px; display: grid; align-content: center; gap: 6px; width: 100%; padding: 4px 0; }
.dsh-output-mini i { display: block; height: 3px; width: 88%; border-radius: var(--dsw-radius-xs); background: var(--dsw-alias-border-l2); }
.dsh-output-mini i:first-child { width: 55%; }
.dsh-output-mini i:last-child { width: 72%; }
/* Concise-chat sketch: one short state row, then two plain answer lines \u2014 no card fill. */
[data-choice="cards"] .dsh-output-mini { gap: 3px; }
[data-choice="cards"] .dsh-output-mini i { height: 3px; background: var(--dsw-alias-border-l2); }
[data-choice="cards"] .dsh-output-mini i:first-child { width: 40%; background: var(--dsw-alias-label-secondary); }
[data-choice="cards"] .dsh-output-mini i:nth-child(2) { width: 92%; }
[data-choice="cards"] .dsh-output-mini i:last-child { width: 64%; }
[data-choice="process"] .dsh-output-mini { padding-left: 8px; border-left: 2px solid var(--dsw-alias-border-l2); }
[data-choice="process"] .dsh-output-mini i:last-child { width: 45%; background: var(--dsw-alias-label-secondary); }
[data-choice="checklist"] .dsh-output-mini { padding-left: 12px; }
[data-choice="checklist"] .dsh-output-mini i { position: relative; }
[data-choice="checklist"] .dsh-output-mini i::before { content: ''; position: absolute; left: -12px; top: -1px; width: 5px; height: 5px; border-radius: 1px; background: var(--dsw-alias-border-l2); }
.dsh-output-fields { margin: 24px 0; }
.dsh-output-fields .dsh-output-field { display: grid; grid-template-columns: minmax(min(5em, 45%), 1fr) minmax(0, auto); align-items: center; gap: 8px 16px; border: 0; margin: 0; padding: 12px 0; font-size: 13px; line-height: 1.5; }
.dsh-output-fields .dsh-output-field + .dsh-output-field { border-top: 0.5px solid var(--dsw-alias-border-l3); }
.dsh-output-field > * { min-width: 0; max-width: 100%; }
.dsh-output-field > :last-child { justify-self: end; }
.dsh-output-field .dsh-output-description { margin: 4px 0 0; }
.dsh-output-work-steps { display: grid; grid-template-columns: minmax(min(5em, 45%), 1fr) minmax(0, auto); align-items: center; gap: 8px 16px; padding-block: 8px; }
.dsh-output-work-steps .dsh-output-description { margin: 3px 0 0; overflow-wrap: anywhere; }
.dsh-output-work-steps > button { min-width: 0; height: auto; min-height: 32px; white-space: normal; }
.dsh-output-controls { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.dsh-output-settings-status { font-size: 12px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
.dsh-output-settings-status[data-error] { color: var(--dsw-alias-state-error-primary); }
.dsh-output-preview { margin: 24px 0 12px; }
.dsh-output-preview-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px; font-size: 13px; }
.dsh-output-preview .dsh-output-reasoning > p { margin: 0; font-size: calc(var(--output-size) - 1px); }
.dsh-output-preview-process { display: grid; gap: 20px; margin-bottom: 24px; }
.dsh-output-preview-tools { margin-top: 10px; font-size: 13px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
.dsh-output-preview-tools summary { cursor: pointer; }
.dsh-output-preview-tools p { margin: 8px 0 0; }
@container (max-width: 460px) {
  .dsh-output-options, .dsh-output-motions { grid-template-columns: minmax(0,1fr); }
  /* A single narrow column must be free to break anywhere; whole CJK words would overflow it. */
  .dsh-output-settings .dsh-output-description { word-break: normal; }
}
@container (max-width: 320px) {
  .dsh-output-fields .dsh-output-field { column-gap: 8px; }
  .dsh-output-options .dsh-output-choice { grid-template-columns: 36px minmax(0,1fr); gap: 10px; padding: 12px; }
  .dsh-output-preview-header { flex-wrap: wrap; }
}
/* Below this width the decorative thumbnail, its gap and the card padding leave the copy under
   ~8 CJK characters \u2014 the state measured at a 101 px settings column inside a 390 px viewport.
   The thumbnail stacks above the copy instead of holding a text column, and every padding this
   plugin owns is reduced. Nothing is clipped and no host rule is overridden outside this container. */
@container (max-width: 200px) {
  .dsh-output-settings-header { gap: 4px 8px; }
  .dsh-output-settings-header > * { min-width: 0; }
  .dsh-output-settings h2, .dsh-output-settings-status { overflow-wrap: break-word; }
  .dsh-output-settings .dsh-output-choice { min-height: 0; padding: 10px; }
  .dsh-output-options .dsh-output-choice { grid-template-columns: minmax(0,1fr); gap: 8px; }
  .dsh-output-mini { min-height: 24px; padding: 2px 0; }
  .dsh-output-choice-copy { gap: 2px; }
  .dsh-output-choice-name, .dsh-output-description { overflow-wrap: break-word; }
  .dsh-output-fields .dsh-output-field { padding: 10px 0; overflow-wrap: anywhere; }
  /* The status capsule is \`nowrap\` by host design; in this column it must wrap to stay readable. */
  .dsh-output-fields .dsh-output-field > :last-child { max-width: 100%; min-width: 0; white-space: normal; }
  .dsh-output-controls { gap: 6px; }
  /* A wrapped label must grow its control instead of overflowing the fixed control height. */
  .dsh-output-controls > * { height: auto; min-height: 28px; max-width: 100%; min-width: 0; white-space: normal; }
  .dsh-output-preview-header { gap: 6px; margin-bottom: 12px; }
  .dsh-output-preview-header > * { max-width: 100%; min-width: 0; }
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
    locale: NS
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
