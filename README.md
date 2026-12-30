# Missher DSH Output Renderer · 输出外观

![Output Renderer · 输出排版（品牌插画）](docs/images/cover-v2.png)

[English](./README.en.md) · [下载预构建包](https://github.com/Missher12/Missher-DSH-Output-Renderer/releases) · [桌面端](https://github.com/Missher12/Missher-DeepseekHarness-Desktop) · [问题反馈](https://github.com/Missher12/Missher-DSH-Output-Renderer/issues)

为 DeepSeek Harness 提供四种助手输出布局、可展开的思考内容，以及刷新率同步或新增文字淡入效果。包名为 `@missher/dsh-output-renderer`，源码版本 **1.3.6**。这是可卸载的插件，需要已有 DSH 宿主。

**1.3.6 支持 DSH 0.4.0-rc.2 和 0.4.1-alpha.1 Web。** 在「简洁对话」中收起「用时」或系统记录后，按 Tab 会跳到下一个可见控件。要回看系统提示词更新，请展开「用时」里的系统记录。

已在 Intel macOS 的隔离 Web 宿主上使用本地模拟模型验证，覆盖 0.4.0-rc.1、0.4.0-rc.2 和 0.4.1-alpha.1。上翻时保留阅读位置，点击「回到底部」可恢复跟随。

**1.3.3** 减少了长回复分片到达时重复核对已有文字的开销。65,536 个 UTF-16 单元按每片 256 个单元回放时，流式调度与 Markdown 解析合计的 CPU 耗时中位数下降约 5%～6%。普通消息差异很小，部分样本略慢。这个数字不含模型等待、网络传输和页面绘制。

**1.3.2** 在「设置 → 输出外观」切换布局时，回复示例会显示当前布局名称和默认展开方式。搜索来源、内容间距和正文字号采用圆角分段控件。窄窗口下，布局选项会排成一列。

**1.3.1** 打开「设置 → 输出外观」，可以在同一处选择回复布局、调整阅读偏好并重播流式效果。DSH 0.3 的「通用设置 → 工作步骤」也能直接进入这个页面。

**1.3.0** 「简洁对话」中连续查看 4 张及以上图片时，缩略图会按查看顺序等高排列，窗口较窄时自动换行。点击标题收起整组，点任意缩略图查看原图。1～3 张图片沿用原来的卡片。

**1.2.12** 修复了部分 Ego Browser 操作卡片只显示动作、没有画面的问题。即使长脚本没有打印截图路径，只要脚本明确写出了保存位置，DSH 读入对应图片后就能显示预览。批量截图时，较早的图片晚到也不会覆盖新画面。

**1.2.11** 在「简洁对话」中把 Session Bridge 的查询、发送、等待和读回收进相邻工具组。等待中的标题会实时更新，展开可查看每条记录，完成后可点「用时」回看。

**1.2.10** 在中途追加消息、提问和回答之后继续使用简洁时间线。点顶部「用时」，按原顺序回看各段。

- **Web 搜索来源卡片**：宿主 `web_search` 的根调用显示来源胶囊，默认折叠；点击展开 3 张来源卡片 + “还有 N 个来源”，可继续展开全部。只使用宿主已记录的 `meta.sources`，不抓取 favicon、不新增搜索后端。宿主没有 `tool.call.toolview` 时保留原生行，`web_fetch` 与 PTC 子调用不走富卡片。
- **简洁对话**：生成中在顶部显示「深度求索中」和计时，下方依次出现阶段旁白、合并工具活动与看图缩略图。提问、回答和中途追问按宿主顺序显示。完成后点击「用时」回看过程，系统上下文与原始思考收在次级折叠区。
- **Ego Browser 操作卡片**：在简洁对话中更新当前动作和最近一张已读入会话的截图。浏览结束后，卡片在原位收成一行，点击缩略图可打开 DSH 原图预览。
- **工作步骤入口**：支持的 DSH 版本会在通用设置提供“打开输出外观”。停用插件后，DSH 恢复显示原来的工作步骤选项和已保存的值。

**1.0.7** 将流式输出的监听限制在答复生成期间。结束后立即释放监听，淡入模式才观察正文宽度。[v1.0.7 Release](https://github.com/Missher12/Missher-DSH-Output-Renderer/releases/tag/v1.0.7) · [验证记录](./VALIDATION.md)

1.0.6 修复了 DSH 0.2.2-rc.3 在最终助手步骤含工具调用时的结论显示。其他版本的验证范围见 [VALIDATION.md](./VALIDATION.md)。

下面两张图片保留自0.1.3，展示设置入口和“深想简答”布局；其中“柔和卡片”现已替换。

![官方 DSH 0.2.1-alpha.5 Web 页面上的输出外观设置（隔离 profile 中的合成测试内容）](https://raw.githubusercontent.com/Missher12/Missher-DSH-Output-Renderer/v0.1.3/docs/images/output-settings-alpha5.png)

上图与下图为官方 npm DSH `0.2.1-alpha.5` 真实 Web 页面截图，内容为**隔离 profile 中的合成测试数据**，使用本地确定性适配器产生，不是日常会话、不是真实用户内容，也不是外部模型生成。

![官方 DSH 0.2.1-alpha.5 Web 页面上的完整过程与答复（隔离 profile 中的合成测试内容）](https://raw.githubusercontent.com/Missher12/Missher-DSH-Output-Renderer/v0.1.3/docs/images/output-process-alpha5.png)

## 功能

| 布局 | 呈现方式 |
| --- | --- |
| 清晰阅读 | 连续单列正文，弱化工具区域的视觉干扰 |
| 简洁对话 | 单列回答，点击用时展开逐条过程 |
| 深想简答 | 完整展示过程，末尾答复独立收尾 |
| 任务清单 | 按实际助手步骤编号，显示输出中、输出完成或已停止 |

在 **设置 → 输出外观** 选择布局、14/16 px 字号、舒适/紧凑间距和动效，修改自动保存。四张选项卡片等高排列，窄窗口自动转为单列；可用“重播输出”查看动效。

- 简洁对话的时间线将网页搜索收进工具活动组。展开活动组可查看搜索词，点击搜索行可打开宿主工具详情。来源胶囊支持“点击查看”“搜完展开”和“隐藏链接”。
- Web 搜索来源卡片只在宿主声明 `tool.call.toolview` 时接管根 `web_search`；来源标题/链接按纯文本或 http(s) 外链处理。
- 代码、表格、图片和文件操作复用宿主组件。深想简答不自动摘要或截断正文；任务清单的“输出完成”不表示工具或任务执行成功。
- 刷新率同步使用 `requestAnimationFrame`，没有固定 30/60 fps 上限；新增文字淡入只作用于新到达的文字。遵循系统“减少动态效果”，停止、结束和后台切换会清理缓冲及动画。
- 简洁对话会向模型提供阶段汇报和浏览器预览提示。插件不调整模型参数。实际帧率受硬件、浏览器和 Markdown 复杂度影响。

## 安装、启停与卸载

下列安装流程使用下载的 tgz 文件。各设备请核对已安装版本与所下载资产。[v1.3.6 安装包](https://github.com/Missher12/Missher-DSH-Output-Renderer/releases/download/v1.3.6/missher-dsh-output-renderer-1.3.6.tgz) · [SHA256](https://github.com/Missher12/Missher-DSH-Output-Renderer/releases/download/v1.3.6/SHA256SUMS)

1. 下载所需版本的 tgz 和校验文件。可运行 `shasum -a 256 -c SHA256SUMS` 核对下载字节。
2. 桌面版进入 **插件 → 添加插件**，填入下载文件的完整路径，安装并启用本插件。按宿主提示重新加载后，进入 **设置 → 输出外观**。
3. 在插件管理中关闭本插件的启用开关即可停用；重新打开可启用。停用后恢复宿主原生输出。
4. 在插件管理中选择本插件并点击 **卸载** 可移除。升级请优先使用当前 Missher 桌面端的“更新插件”入口，选择新版 tgz；先备份 profile 配置并保留原版本 tgz。较早宿主若没有更新入口，可按该宿主支持的替换或重新安装流程操作，并保留配置备份；缺少更新按钮不表示插件只支持新宿主。卸载后的偏好保留行为由宿主管理。

Web/自建 profile 使用目标宿主的正式 CLI，替换下面的 profile 和文件路径：

```sh
dsh plugin --profile my-web add /path/to/missher-dsh-output-renderer-1.3.6.tgz
dsh plugin --profile my-web remove @missher/dsh-output-renderer
```

桌面 `desktop` profile 由 Electron 管理，请使用桌面插件界面。安装 Release 包不需要 Node/pnpm 开发环境或本地源码；不需要额外兼容包。

## 数据与权限

插件通过宿主 ConfigForm 在 `output-renderer` 命名空间保存布局、搜索来源、动效、间距和字号。默认清晰阅读、新增文字淡入、舒适间距和 14 px。旧 `split`、`timeline`、`compact` 值只读映射为清晰阅读，不在读取时覆写原值。宿主快照不再携带旧 `mode` 字段时以宿主自己的 `writable` 为准；仍然携带时只有 `host` 可写，`memory` 或未知值保持只读。

插件读取已有助手内容用于显示，不创建独立会话库、不改写回复或附件，不调用模型服务，不新增遥测或 API 凭据配置。图片、文件和链接仍使用宿主的访问控制与原生操作。停用或卸载会清理本插件样式和订阅，不删除会话、附件或其他插件设置；插件偏好本身的清理由宿主决定。

## 宿主与平台范围

| 检查范围 | 证据与限制 |
| --- | --- |
| `1.3.6` | 在 DSH 0.4.0-rc.1、0.4.0-rc.2 和 0.4.1-alpha.1 隔离 Web 宿主验证了计时、流式正文、代码块、表格、键盘焦点和分支续聊。桌面端覆盖 Intel macOS 上的 0.4.0-rc.2。均使用本地模拟模型。 |
| `1.3.5` | DSH 0.4.0-rc.1 隔离 Web 宿主，Intel macOS，本地模拟模型。验证了长会话发送、明暗主题、窄窗口、流式代码与表格、系统记录折叠和刷新回看。 |
| `1.3.3` | 在 DSH 0.3.0-rc.4 隔离 Web 宿主用本地模拟模型验证了长文本续聊、中文、组合字符、emoji、代码围栏、工具详情和历史回看。 |
| `1.3.2` | 在 Intel macOS 的 DSH 0.3.0-rc.2 预发布版中验证了设置、键盘切换、明暗主题、窄屏和保存后重载。聊天回归使用本地模拟模型，未覆盖其他平台。 |
| `1.3.1` | 在 Intel macOS 的官方 DSH `0.3.0-rc.1` 和 `0.3.0-rc.2` 隔离 Web 宿主验证了新版设置。用本地模拟模型在 rc.2 验证了流式回复、读文件分组、历史回看和会话面板展开。 |
| `1.3.0` | 在 Intel macOS 的官方 DSH `0.3.0-rc.1` 隔离 Web 宿主中，用本地模拟模型驱动宿主读取十张图片，验证分组、折叠、放大、历史回看及明暗窄屏显示。 |
| `1.2.12` | Intel macOS，官方 DSH `0.3.0-rc.1` 隔离 Web 宿主。使用本地模拟模型，实测简洁对话的流式输出、读取文件、工具详情及历史回看。范围见 [验证记录](./VALIDATION.md)。 |
| `1.0.7` | 148 项测试、双端类型检查和构建。验证已完成答复释放流式监听并保留完整正文。 |
| 历史版本 `1.0.0` | 双端类型检查、134 项测试与隔离构建通过；本轮未安装、未运行真实 DSH 页面验收。 |
| 本机 DSH `0.2.1-rc.4`（历史记录） | 0.2.3：双端类型检查、131 项测试、隔离构建和 mock 分组 DOM 的结论隐藏/单思考行/搜索胶囊保留检查通过；`tool.call.toolview` 与 `turn-process` 投影已按该版本契约实现。已安装到本机 `desktop` profile（0.2.3）；0.2.1 的结论行为已由用户确认，0.2.3 的搜索默认折叠和结论保留来源仍未在真实页面单独复测。 |
| 本机社区发行版 `0.2.1-rc.2` | 0.1.4已验：折叠与键盘操作、流中展开保持、实际状态和中断、正文/图片/原生工具、设置预览/保存/刷新/失败回退、暗色窄栏、停用恢复。浏览器使用隔离的本地合成数据。 |
| 官方 npm alpha.5（`0.2.1-alpha.5`，Cordis `4.0.5` / Schemastery `3.18.5`） | 0.1.3历史证据：已通过真实 Loader 与设置；服务场景含正常保存、缺少 settings、缺少 configure；真实前端 SlotRegistry 受控生命周期；真实 Web 页面复核四布局、图片、原生放大/工具展开、保存失败回退、停止保留、36 轮历史加载、流式淡入与滚离底部；390 px 设置面板与 1280 px 词语分行均复验 |
| Missher 社区扩展 rc.2（`0.2.0-rc.2`，Cordis `4.0.4` / Schemastery `3.18.4`） | 0.1.3历史证据：已通过同一组真实 Loader/设置场景、受控插槽生命周期与真实 Web 页面复核（四布局内容一致、刷新持久化、原生图片放大、窄屏与卸载） |
| Missher 社区 alpha.2（`0.2.1-alpha.2`） | 仅完成只读静态对照；本轮未做动态复验，该配套包的聊天折叠动画与本插件强制展开思考的样式交互仍未实测 |
| 0.2.0-rc.1 | 较早版本的历史验收基线，不代表任何当前候选重新实测 |
| Windows / 当前 macOS | 本轮未测。验收在 Linux 上的独立 Host 与真实 Web 浏览器中进行，未操作原生 Electron 日常界面 |
| 其他宿主版本 | 未实测。`peerDependencies` 的放宽只是准入声明，不是全量兼容保证 |

插件依赖 `conversation.chat.node` 的 `assistant-step`、`settings.section`、原生 Markdown 与文件回调，以及聊天 DOM 标记；图片优先使用 Chat 提供的 `renderMessageImages` 闭包，其次使用宿主发布的 `conversation.images.content` Factory，两者都不存在时在正文位置显示明确提示而不是丢图。调用宿主能力前会检查 `slots.inject/register`、`locale.register/bind` 与 `configForms.get` 是否存在，缺失时给出诊断并保持原生输出可见。React、Schemastery 及 DSH 客户端模块由宿主提供；开发 SDK 链接不会进入运行包。升级宿主后需重新核验这些接口，若设置页不出现，检查插件启用状态和宿主加载错误。

各版本的测试环境和验证范围见 [VALIDATION.md](./VALIDATION.md)。

## 开发与署名

当前独立源码仓库为 [Missher-DSH-Output-Renderer](https://github.com/Missher12/Missher-DSH-Output-Renderer)。克隆已带预构建 lib；开发 SDK 通过 `node scripts/link-harness.mjs /path/to/built-harness` 显式连接已构建的 0.2.0-rc.2 源码，随后用 pnpm 11 安装锁定开发依赖。构建环境要求以该 SDK 的 Node 要求为准。开发链接 `harness-sdk`、工作区 override 和测试适配器均不进入 tgz。

执行 `pnpm typecheck`，并以 `pnpm test --maxWorkers=1` 串行运行测试。`pnpm build` 会写当前副本的 lib，因此维护时须在隔离副本构建；`pnpm pack:bundle` 只打包已准备好的 lib，并拒绝覆盖已有同名包。不要重建日常安装链接指向的目录。

本插件使用 [MIT License](./LICENSE)，包含 DeepSeek Harness 的 workspace-path 辅助代码；原版权声明与完整许可见 [NOTICE.md](./NOTICE.md) 和 [上游 MIT 原文](./licenses/deepseek-harness-MIT.txt)。反馈请附宿主/插件版本、复现步骤和脱敏错误，不提交真实会话或凭据。
