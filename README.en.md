# Missher DSH Output Renderer

![Output Renderer · 输出排版（品牌插画）](docs/images/cover-v2.png)

[简体中文](./README.md) · [Prebuilt downloads](https://github.com/Missher12/Missher-DSH-Output-Renderer/releases) · [Desktop app](https://github.com/Missher12/Missher-DeepseekHarness-Desktop) · [Issues](https://github.com/Missher12/Missher-DSH-Output-Renderer/issues)

Four assistant output layouts with full reasoning, independent tool details, and frame-synchronized or fading text for DeepSeek Harness. The package is `@missher/dsh-output-renderer`. This removable UI plugin requires an existing DSH host.

**Output Renderer 1.3.6 supports DSH 0.4.0-rc.2 and 0.4.1-alpha.1 on the Web.** In concise chat, pressing Tab now skips hidden controls after you collapse the elapsed time or system entries. To review prompt updates, expand the elapsed time and open the system entries.

We tested isolated Web hosts on Intel macOS with a local simulated model across 0.4.0-rc.1, 0.4.0-rc.2 and 0.4.1-alpha.1. Scrolling up pauses automatic following. Use the down arrow to return to the latest output.

**1.3.3** reduces repeated prefix checks as long replies arrive. For 65,536 UTF-16 units replayed in 256-unit chunks, median CPU time for frame scheduling and Markdown parsing fell by about 5–6%. Ordinary messages changed little and some ran slightly slower. The measurement excludes model latency, network time and painting.

**1.3.2** The preview now shows the selected layout and whether work steps start collapsed. Reading preferences use pill-shaped controls. Layout choices stack in narrow windows.

**1.3.1** Choose a reply layout, adjust reading preferences and replay the streaming preview in Output Appearance. The work steps entry in DSH 0.3 general settings now opens the same page.

**1.3.0** In the concise layout, viewing four or more images in a row creates a strip of equal-height thumbnails. It wraps on narrow screens. Click the heading to collapse the group or a thumbnail to open the original. One to three images keep their existing cards.

**1.2.12** fixes missing previews on some Ego Browser cards. When a script specifies a screenshot path without printing it, the card can show the image once DSH reads it. In a batch, an older image arriving late no longer replaces a newer preview.

**1.2.11** displays Session Bridge status checks, sends, waits, and reads in the same concise activity groups as adjacent tools. The active title follows the current action. Expand each group for details or reopen it from the elapsed-time control after the turn.

**1.2.10** continues the concise timeline after steering messages, questions, and answers. Open the elapsed-time control to review each segment in its original position.

- **Web search source cards**: a root `web_search` call shows a source pill that is collapsed by default; click to expand three cards plus "more sources", then expand to all. It reads only persisted `meta.sources`, adds no search backend and fetches no favicons. Hosts without `tool.call.toolview` keep the native row; `web_fetch` and PTC child calls keep the generic presentation.
- **Concise chat** uses one chronological timeline. A live clock sits above it. Adjacent tools form expandable activity groups and viewed images show thumbnails immediately. Native questions and interleaved inputs stay where they occurred. Open the elapsed-time row to review activity, with system context and reasoning in a secondary disclosure.
- **Ego Browser activity** shows the current action and the most recent screenshot attached to the conversation. When browsing ends, the card collapses into a single row in place. Click its thumbnail to open the native DSH image viewer.
- **Work details shortcut**: supported DSH versions show “Open output appearance” in General Settings. Disabling the plugin restores the native work-details controls and their saved values.

**1.0.7** limits streaming listeners to active replies and observes text width only while fade-in is enabled for an active reply. [v1.0.7 Release](https://github.com/Missher12/Missher-DSH-Output-Renderer/releases/tag/v1.0.7) · [Validation notes](./VALIDATION.md)

1.0.6 fixed the conclusion layout in DSH 0.2.2-rc.3 when the final assistant step contains tool calls. See the test scope for earlier versions in [VALIDATION.md](./VALIDATION.md).

The two screenshots below are retained from 0.1.3 and show the settings entry and process layout. The Soft cards option shown there has since been replaced.

![Output appearance settings on an official DSH 0.2.1-alpha.5 Web page (synthetic test content in an isolated profile)](https://raw.githubusercontent.com/Missher12/Missher-DSH-Output-Renderer/v0.1.3/docs/images/output-settings-alpha5.png)

The two screenshots are real Web pages of official npm DSH `0.2.1-alpha.5`. Their content is **synthetic test data produced in an isolated profile by a local deterministic adapter** — not a daily session, not real user content, and not output of an external model.

![Full process and answer on an official DSH 0.2.1-alpha.5 Web page (synthetic test content in an isolated profile)](https://raw.githubusercontent.com/Missher12/Missher-DSH-Output-Renderer/v0.1.3/docs/images/output-process-alpha5.png)

## Features

| Layout | Presentation |
| --- | --- |
| Clear reading | Continuous, single-column text with quiet tool details |
| Concise conversation | Single-column answers with a step-by-step process under the elapsed time |
| Deep process, simple reply | The full process followed by a distinct final answer |
| Task checklist | Actual assistant step numbers with running, output-complete or stopped states |

Use **Settings → Output appearance** to choose the layout, 14/16 px text, comfortable/compact spacing and streaming effect. Changes save automatically. Equal-height cards become a single column in a narrow panel; **Replay output** previews the effect.

- Concise chat groups web searches with other tool activity. Expand a group to read the query, then click the search row to open the host's tool details. The source pill supports opening on click, opening after the search and hiding links.
- Web search source cards appear only when the host declares `tool.call.toolview`; source titles and links stay plain text or safe http(s) links.
- Code, tables, images and file actions use native host components. The process layout does not summarize or truncate answers. A checklist's output-complete state does not mean that a tool or task succeeded.
- Frame-synchronized output uses `requestAnimationFrame` without a fixed 30/60 fps cap. Fade-in affects only arriving text. Reduced-motion settings are respected, and stopping, finishing or hiding the page clears buffers and animations.
- The concise layout gives the model guidance on progress updates and browser previews. Model parameters stay unchanged. Actual frame rate depends on hardware, browser load and Markdown complexity.

## Install, enable, disable and uninstall

Install from the downloaded tgz and check that the installed version matches the asset. [v1.3.6 package](https://github.com/Missher12/Missher-DSH-Output-Renderer/releases/download/v1.3.6/missher-dsh-output-renderer-1.3.6.tgz) · [SHA256](https://github.com/Missher12/Missher-DSH-Output-Renderer/releases/download/v1.3.6/SHA256SUMS)

1. Download the chosen tgz and checksum file. Verify with `shasum -a 256 -c SHA256SUMS`.
2. In the desktop app, open **Plugins → Add plugin**, enter the downloaded file's full path, then install and enable the plugin. Follow any reload prompt and open **Settings → Output appearance**.
3. Turn the plugin's enable switch off in plugin management to disable it, or on to enable it again. Disabling restores native output rendering.
4. Choose **Uninstall** on this plugin to remove it. To upgrade, use Update plugin in the current Missher desktop app and choose the new tgz. Back up the profile configuration and retain the old tgz first. If an older host lacks this action, use its supported replacement or reinstall flow and retain the configuration backup. A missing update button does not restrict the plugin to newer hosts; the host controls preference retention on uninstall.

For a Web or custom profile, use the target host's official CLI and replace the profile name and file path:

```sh
dsh plugin --profile my-web add /path/to/missher-dsh-output-renderer-1.3.6.tgz
dsh plugin --profile my-web remove @missher/dsh-output-renderer
```

The Electron-managed `desktop` profile must use desktop plugin management. A Release package needs no Node/pnpm development setup or source checkout. No separate compatibility bundle is required.

## Data and permissions

The plugin saves layout, search sources, motion, spacing and text-size preferences through the host ConfigForm under `output-renderer`. Defaults are clear reading, new-text fade-in, comfortable spacing and 14 px. Legacy `split`, `timeline` and `compact` settings are read as clear reading without rewriting stored values on read. When a host snapshot no longer carries the retired `mode` field, the host's own `writable` flag decides; when the field is present, only `host` may write and `memory` or an unknown value stays read-only.

It reads existing assistant content for display, creates no separate session database, and does not rewrite responses or attachments. It makes no model-service calls and adds no telemetry or API-credential configuration. Native host access controls and actions still handle images, files and links. Disabling or uninstalling removes plugin styles and subscriptions without deleting sessions, attachments or other plugins' settings; the host determines cleanup of this plugin's own preferences.

## Host and platform scope

| Scope | Evidence and limits |
| --- | --- |
| `1.3.6` | Verified the timer, streaming text, code blocks, tables, keyboard focus and branch follow-ups in isolated DSH 0.4.0-rc.1, 0.4.0-rc.2 and 0.4.1-alpha.1 Web hosts. Desktop checks covered 0.4.0-rc.2 on Intel macOS. All used a local simulated model. |
| `1.3.5` | Tested long conversations, light and dark themes, narrow windows, streaming code and tables, prompt updates and history reloads in an isolated DSH 0.4.0-rc.1 Web host with a local simulated model on Intel macOS. |
| `1.3.3` | Tested long replies, Chinese text, combining marks, emoji, fenced code, tool details and history on an isolated DSH 0.3.0-rc.4 Web host with a local simulated model. |
| `1.3.2` | Verified settings, keyboard navigation, light and dark themes, narrow windows and persistence on the DSH 0.3.0-rc.2 prerelease on Intel macOS. Chat checks used a simulated local model. Other platforms were not tested. |
| `1.3.1` | Verified settings on isolated official DSH `0.3.0-rc.1` and `0.3.0-rc.2` Web hosts on Intel macOS. A local simulated model drove streaming, grouped file reads and history checks on rc.2. Session panel folding was tested with synthetic activities. |
| `1.3.0` | Tested ten image reads, folding, full-size preview, history and responsive layouts in both themes on the isolated official DSH `0.3.0-rc.1` Web host on Intel macOS with a simulated local model. |
| `1.2.12` | Tested streaming, file reads, tool details and history in the concise layout on Intel macOS with the official DSH `0.3.0-rc.1` Web host in isolation and a simulated local model. See [validation notes](./VALIDATION.md). |
| `1.0.7` | 148 tests, host and client type checks, and an isolated build. Completed replies release streaming listeners and retain the full text. |
| Previous version `1.0.0` | Host/client type checks, 134 tests and an isolated build passed; no installation or real DSH page acceptance in this round. |
| Local DSH `0.2.1-rc.4` (historical) | 0.2.3: host/client type checks, 131 tests, isolated build and mock group-DOM conclusion/single-thinking/retained-search checks passed; `tool.call.toolview` and the `turn-process` projection are implemented against this version's contract. Installed in the local `desktop` profile (0.2.3); conclusion behavior was confirmed on 0.2.1; the 0.2.3 collapsed search and retained sources were not separately re-tested in the real page. |
| Installed community `0.2.1-rc.2` | 0.1.4: disclosure, in-flight choice retention, real state/interruption, native tools/images, settings preview/save/refresh/failure rollback, dark narrow layout and disable restoration on isolated synthetic data. |
| Official npm alpha.5 (`0.2.1-alpha.5`, Cordis `4.0.5` / Schemastery `3.18.5`) | 0.1.3 historical evidence: the real Loader checks passed, including and settings, service scenarios covering normal saving, a missing settings service and a missing `configure`, controlled front-end SlotRegistry lifecycles, and real-page review of all four layouts, images, native zoom/tool expansion, save-failure rollback, stop-with-partial retention, 36-turn history loading, streaming fade and scroll-away stability; the 390 px settings panel and the 1280 px word wrapping were re-checked |
| Missher community-extended rc.2 (`0.2.0-rc.2`, Cordis `4.0.4` / Schemastery `3.18.4`) | 0.1.3 historical evidence: the same real Loader/settings scenarios, controlled slot lifecycles and real-page review (identical four-layout content, refresh persistence, native image zoom, narrow width and unload) |
| Missher community alpha.2 (`0.2.1-alpha.2`) | Static comparison only; no dynamic re-run this round, so the interaction between that bundle's chat fold animation and the forced-expanded reasoning styles remains unmeasured |
| 0.2.0-rc.1 | A historical baseline for earlier versions; not a new run for any current candidate |
| Windows / current macOS | Not tested this round. Acceptance ran on an independent Linux Host with a real Web browser; the native Electron daily UI was not operated |
| Other host versions | Untested. A widened `peerDependencies` range is an admission statement, not a full compatibility guarantee |

The renderer uses `conversation.chat.node` / `assistant-step`, `settings.section`, native Markdown and file callbacks, and version-related chat DOM markers. Images prefer the Chat-provided `renderMessageImages` closure and otherwise use the host-published `conversation.images.content` Factory; when neither exists the answer shows an explicit note instead of dropping the picture. Before calling any host face it checks `slots.inject/register`, `locale.register/bind` and `configForms.get`, reports what is missing and leaves native output visible. The host supplies React, Schemastery and DSH client modules; development SDK links are excluded from the runtime package. Recheck these interfaces after host upgrades. If the settings entry is absent, check whether the plugin is enabled and inspect host loading errors.

See the test environments and verification scope by version in [VALIDATION.md](./VALIDATION.md).

## Development and attribution

The authoritative repository is [Missher-DSH-Output-Renderer](https://github.com/Missher12/Missher-DSH-Output-Renderer), which includes prebuilt lib files. For development, run `node scripts/link-harness.mjs /path/to/built-harness` with an explicitly built 0.2.0-rc.2 checkout, then use pnpm 11 to install the locked development dependencies. Follow that SDK's Node requirements. The `harness-sdk` link, workspace overrides and test adapter are excluded from the tgz.

Run `pnpm typecheck` and run tests serially with `pnpm test --maxWorkers=1`. `pnpm build` writes lib in the current copy, so use an isolated development copy. `pnpm pack:bundle` packages the prepared lib files and refuses to overwrite an existing package with the same name. Do not rebuild a directory referenced by a daily installation.

Licensed under [MIT](./LICENSE). The client includes workspace-path helpers from DeepSeek Harness; attribution and the complete upstream license are in [NOTICE.md](./NOTICE.md) and [the original MIT text](./licenses/deepseek-harness-MIT.txt). Issue reports should include host/plugin versions, reproduction steps and redacted errors, not private sessions or credentials.
