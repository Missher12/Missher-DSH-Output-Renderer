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

// src/index.ts
var Config = z.object({
  layout: z.union([...LAYOUTS, ...LEGACY_LAYOUTS]).default(DEFAULTS.layout).volatile(),
  searchSources: z.union([...SEARCH_SOURCES]).default(DEFAULTS.searchSources).volatile(),
  summaryMode: z.union([...SUMMARY_MODES]).default(DEFAULTS.summaryMode).volatile(),
  motion: z.union([...MOTIONS]).default(DEFAULTS.motion).volatile(),
  density: z.union([...DENSITIES]).default(DEFAULTS.density).volatile(),
  textSize: z.union([...TEXT_SIZES]).default(DEFAULTS.textSize).volatile()
});
function apply(ctx) {
  ctx.inject(["settings"], (scope) => {
    if (typeof scope.settings.configure !== "function") {
      console.error(`[${PACKAGE_ID}] host settings service does not expose configure(); "${ENTRY_ID}" keeps Host defaults.`);
      return;
    }
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber));
  });
}
export {
  Config,
  apply
};
