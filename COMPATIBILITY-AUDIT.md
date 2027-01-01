# 兼容性审计：0.2.0-rc.2 → dsh-v0.2.1-rc.2（含 v0.2.1 线内部增量）

> 审计方式：**源码级**比对（本地 0.2.0-rc.2 读安装产物；上游从公开仓库读源码）。全程只读，未安装、未改动。
> 审计日期：2026-10-16（第一轮 alpha.4）、2026-10-19（第二轮 rc.2 增量）。
> 标签与 commit：`dsh-v0.2.1-rc.2` = `687f282`、`rc.1`、`alpha.5` = `1517a4d`、`alpha.4` = `86a4022`
> （`.3` = 2fbf435、`.2` = d743267、`.1` = 5badb15）；本地对照版本 `dsh-v0.2.0-rc.2` = `639ed0153`。
> 上游**没有 CHANGELOG.md**，但有 **GitHub release notes**（rc.2 那份只有新功能、无 breaking，见文末）。

## 结论

| 问题 | 结论 |
|---|---|
| 能否声明兼容 0.2.1-alpha1..4 | **有条件能** —— 我们依赖的接口几乎全部存活，只有 **1 处硬破坏**（见下），且该处只有"诊断降级"后果 |
| 本地补丁还需不需要 | **需要**。上游 alpha.4 的 `CompactionEngine` 仍只有 `compactIfNeeded` / `compactNow` / `compactRegion` 三个抽象方法，**没有**空闲态折指定区间的公开入口；`/compact` 仍是无参数 |
| 建议的依赖声明 | 用上游**新增的专用闸门字段** `"engines": { "dsh": ">=0.2.0-rc.2 <0.3.0" }`；它存在时**单独生效并忽略 peers**。peers 同步收紧，不再用 `"*"` |
| 必须改的代码 | ① `serviceForAgent(ctx, agent, 'compaction')` → `ctx.agentPresets?.serviceFor(agent, 'compaction')`（后者在本机 rc.2 与**整条 0.2.1 线**都有）② 删掉 `popupSelect` 里被忽略的 `title` 字段 ③ 补 `engines.dsh` 声明 —— **三项已于 2026-10-19 落地**（主套件 124 项 + 3 个 harness 全绿） |

## 逐条对照

| 接口 | rc.2（本地） | alpha.4（上游） | 判断 |
|---|---|---|---|
| `compactRegion(start,end,agent,signal?)` | `owner:"current-turn"` / `stability:"whole-surface"` | `override async compactRegion(...)`，同参数同语义 | 一致 |
| `compactNow(agent,signal,sourceCommandId?)` | `owner:null` / `selected-span` / `runMaintenance` + flush | 逐行同语义 | 一致 |
| `selectCompactableRange(...)` | 只选前缀 | 同名同参，仍是内部函数 | 一致 |
| **空闲态 + 指定区间** | 无（靠本地补丁的 `compactRange`） | **仍无**（`compactIfNeeded`/`compactNow`/`compactRegion` 三个抽象） | **补丁仍必需** |
| `conversation.input.left` | `kind:"list"` / `scope:"session"` / `ownerProps:[]` | 契约同 | 一致 |
| `plugins.bundle.config` | `kind:"keyed"` / `scope:"root"` / 必填 `key` | 同（`slot-contract.ts`） | 一致 |
| keyed 分发 + `configured = ledger.bundles.has(pkg.name)` | 按 `entry.options.key` | 重构进 `config-ledger.ts`，**语义不变** | 一致 |
| `CommandContribution` / `commandUi.register` | `label?()` / `icon?` / `ui: popupSelect\|action` | 与本地**逐字相同** | 无变化 |
| bundle 形态（`dsh.bundle.patch` + 包内 `cordis.patch.yml`） | 参与组合 | 仍 `readBundlePatches('dsh', profile)` → `composeEntries` | 仍成立（字面键名半确认） |
| 客户端半边发现（`dsh.client` + `exports['./client']`） | `platform`/`immediately` | `parseDshClient` 仍校验 `platform`；`<id>/client` 子路径仍被识别 | 仍成立 |
| `ctx.tools.register` / `defineTool`（含强制 `output`） | 已提供 `output` | 仍强制 `output` | 一致 |
| `ctx.webServer.register({kind:'prefix'})` | 支持 | 仍支持（另新增 upgrade/fallback 面） | 一致 |
| `ctx.agents.roots()/get(id)` | 有 | 有 | 一致 |
| `sessionProjections.stateOf(session,'turnOutline')` | 有 | 有（上游自用同一 API） | 一致 |
| `tokenMeter.measure(session)` | 有 | 有 | 一致 |
| `internal/service` 事件 | 发射 | 仍在（vendor/cordis） | 一致 |
| `agent/pre-step` / `ctx.effect` | 在用 | 上游同样在用 | 一致 |
| **`serviceForAgent(ctx, agent, name)`** | 包根导出 | **不再从包根导出**；能力改为实例方法 `serviceFor(agent,name)`（rc.2 已有），根帮助函数改名 `serviceForMount` 且未 re-export | **破坏**（能力未丢，改用实例方法即可） |
| 计时器限制（`DYNAMIC_CLIENT_REDIRECTS`） | 只作用于动态求值包 | 仍只作用于动态求值；预构建 bundle 走 `factory(require)` | 一致 |
| **`engines.dsh` 兼容闸门** | 无 | **新增**：`engines.dsh` 存在则单独判定（忽略 peers）；不满足会**拦截安装**，可用 `dsh plugin allow-version` 精确豁免 | **新增，直接关系本插件安装** |

附：新增槽位 `plugins.add.actions`、`plugins.tab`（纯附加，不影响我们）。

## 未确认（发布前若要写进 README，需先补）

1. **alpha.1 / .2 / .3 未逐版本核对** —— 只实测 alpha.4。上面那处"移除导出型"破坏理论上可能出现在更早的 alpha。
   补法：对 4 个 tag 各取 `packages/preset/agent-preset-registry/src/index.ts`，看导出列表即可。
2. `dsh.bundle.patch` 的**字面键名**未打开实现确认（已知 bundle patch 仍参与组合）。
3. `slots.register` 的 entry-level `inject` 未读到正式声明（用上游真实注册调用反证仍被支持）。
4. `{ global: true }` 监听器选项语义未在 vendor 源码核对（事件本体已确认存在）。
5. alpha.4 的 app 组合是否仍装载 `dsh-compaction-basic`、preset 内 `isolate:{compaction:true}` 的挂法未核对。
6. 上游该 tag 无 CHANGELOG / 无 releases，因此**没有官方兼容性声明可引用** —— 版本矩阵只能基于本审计。

## 第二轮：v0.2.1 线内部增量（alpha.4 → rc.2）= **零破坏**

结论：**适配 rc.2**。窗口内三个关键契约文件与 alpha.4 **逐字节相同**（diff=0），本窗口没有新增破坏。

| 接口 | alpha.4 | rc.2 | 判断 |
|---|---|---|---|
| `CompactionEngine` 抽象面 | `compactIfNeeded` / `compactNow` / `compactRegion` | 同（`compaction/src/index.ts` 8736B，diff=0） | 未变 |
| **空闲态 + 指定区间** | 无 | **仍无**（无 `compactRange`；`compactRegion` 无选项参数；`/compact` 仍 `USAGE='Usage: /compact (no arguments)'`） | **补丁不可删**。可用公开签名：`compactRegion(start, end, agent, signal?)` |
| `conversation.input.left` | list / session / ownerProps 空 | `slots.ts` 26711B，diff=0 | 未变 |
| `plugins.bundle.config` | keyed / root / 必填 key | `slot-contract.ts` 8676B，diff=0 | 未变 |
| `settings.general.item` | list / root | diff=0（仍在） | 未变（可作过渡） |
| `CommandContribution` | — | `contract.ts` 6118B，diff=0 | 逐字相同 |
| `engines.dsh` 闸门 | 有 | `plugin-compatibility.ts` **diff=0**；豁免命令仍是 `allow-version`/`revoke-version`/`version-exemptions` | 规则未变 |
| `readBundlePatches('dsh', profile)` | 有 | diff=0 | 未变 |
| `parseDshClient` | — | `manifest.ts` 22987B，diff=0；`platform` 仍必填、`<id>/client` 仍识别 | 未变 |
| `defineTool` / `tools.register` | — | 仅 6 行差异（`SDK_RENDERERS` 增 `programFormat`），注册面未变 | 未变 |
| 新增槽位 | — | `conversation.input.model.label`（single/session/inline） | 纯附加，不冲突 |

### 纠正上一轮的一处归属

`serviceForAgent` 从包根消失**不是 alpha.4 引入的**，而是 **v0.2.0-rc.2 → alpha.1 之间**就发生了：

| tag | 包根是否导出 `serviceForAgent` |
|---|---|
| `dsh-v0.2.0-rc.2`（本地基线） | **是** |
| `alpha.1` / `.2` / `.3` / `.4` / `.5` / `rc.1` / `rc.2` | **否**（6 个 tag 一路未回补） |

⇒ 迁移目标 `ctx.agentPresets.serviceFor(agent, name)` 在整个 0.2.1 线都可用；而**不改它**的后果是
「preset 隔离下的实例定位降级」，从 alpha.1 起就存在。

### 官方 release notes（原判断"无 releases"已过时）

- `rc.2`：只有两条新功能（模型更新 + Search/Fetch 开关），**无 breaking**。
- `alpha.5`：4 项修复 + 新增 `conversation.input.model.label` 槽位。
- `rc.1`：累积式清单，提到 `engines.dsh` 优先判定、移除各包 `./invariant` 导出、移除 `both` 展示模式、
  azure provider 改名等 —— 其中 invariant/both 在 alpha.4 的源码里已完成，**不在本窗口**；本插件也不使用它们。

## 发布时的声明口径（建议）

- `verified on`：**0.2.0-rc.2** 与 **0.2.1-rc.2**（两版都实机跑过；rc.2 上验证了"加载 + 125/10/9 全绿 + 客户端路径真折叠"）。
  精确口径：**客户端路径（空闲态折指定区间）已在 rc.2 端到端验证**；**工具路径**结构未变但尚未在 rc.2 实跑。
- `audited against`：**0.2.1-alpha.1 … rc.2**（源码级，6 个 tag；其中 alpha.4→rc.2 窗口为零破坏）。
- `engines.dsh`：`>=0.2.0-rc.2 <0.3.0`（并在 README 注明：更宽的豁免可用上游的 `allow-version`）。

## 实机记录：升级到 0.2.1-rc.2（2026-10-19 02:07）

| 检查项 | 结果 |
|---|---|
| `dsh --version` | **0.2.1-rc.2** |
| `engines.dsh` 闸门 | 放行（插件正常加载） |
| 核心补丁 | **升级后已重打**：profile 与 CLI 树两处均含 `compactRange(...)`（mtime 01:22） |
| 组合 | `- id: compaction-selective` **恰好 1 行** |
| 实例捕获 + 摘要模板 | 正常（日志已到「第 13 个 compaction 实例」） |
| 测试基线 | **125 / 10 / 9 / 树校验全过**（比升级前 124 多 1 项：新增“preset 缺失应走服务面”的断言） |
| `preset` 模块导出 | 三个副本都**没有** `serviceForAgent`（与审计一致）→ 定位改走 `ctx.agentPresets.serviceFor`；该缺失**不再报 warn**（措辞改为「preset=服务面」，级别 info） |

**真折叠验证（2026-10-19，用户执行）**：在会话「奇瑞-春节营销案例PPT分析」通过面板折了一次，
日志实况：

```
[compaction-selective] 可选依赖：tools=ok；llm=ok；preset=服务面（模块导出在 0.2.1 起已移除，改用 ctx.agentPresets.serviceFor）
[compaction-selective] 捕获到第 1 个 compaction 实例
[compaction-selective] 已为第 1 个 compaction 实例装上局部压缩摘要模板
[compaction-selective] 客户端压缩：compacted — 已压缩 turn 2-3（49 条表面节点，约释放 28837 token）
```

⇒ **客户端路径在 0.2.1-rc.2 上端到端可用**（空闲态折指定区间 = 本地补丁的 `compactRange` 生效）。
**工具路径**（模型调 `compact_turns` + 审批卡）在 rc.2 上尚未实跑：它走上游 `compactRegion`
（审计里 diff=0）且被 125 项离线断言覆盖，但严格说属于「结构未变、未实机验证」。



## 桌面端（Electron）适配记录（2026-11-09，核心 **0.2.2-rc.1**）

**根因不是"桌面端不支持插件"，而是两层：**

1. **桌面端用另一个 profile**：`~/.dsh/profiles/desktop`（web 端是 `profiles/web`）。插件原先只装在 web，所以桌面端根本没装它。
   → 已修：给 `profiles/desktop/package.json` 加 `link:` 依赖 + `dsh.profile.bundles` 加包名，并建目录联接。备份：`dsh-plugins\profile-desktop-package.json.bak-20261109-173155`。
2. **桌面端的核心打包在 `app.asar` 里**（`resources\app.asar` 203 MB，二进制里命中 `dsh-compaction-basic` 于偏移 829694；`runtime\` 下**没有**可读副本）
   ⇒ **本地补丁无处可落**，所以"空闲态折指定区间"这一项在桌面端仍缺失。

**实机状态（桌面端 `/compaction-selective/state`，HTTP 200）**：

| 项 | 值 | 含义 |
|---|---|---|
| 摘要模板 | `fold` | 我们的局部压缩模板已装上 |
| 压缩通道 | `仅限轮内（补丁缺失）` | `app.asar` 里的核心没有 `compactRange` |
| 定位 | `how=service` / `service=hit` | **服务面路径（ctx.agentPresets.serviceFor）在 0.2.2-rc.1 上真的在用** |
| `patched` | `False` | 同上 |

**结论**：桌面端可用 —— 工具路径（`compact_turns` + 审批卡，走官方 `compactRegion`）、客户端按钮/面板/＋菜单、
摘要模板都正常；**只有"面板里空闲态折指定区间"需要核心补丁，目前无解**（除非改 `app.asar`）。

**这也是向上游要 API 的最强论据**：桌面端用户**根本无法**像 CLI 那样打补丁，官方入口是唯一可持续方案。

**顺带**：`engines.dsh: ">=0.2.0-rc.2 <0.3.0"` 放行了 0.2.2-rc.1；该版本**未做源码级审计**，但这次实机证据（加载 + 服务面命中 + 模板安装 + API 200）已覆盖主要路径。


## 0.3.0-rc.4 升级检查（2026-12-18）

- 运行版本 `dsh --version` = **0.3.0-rc.4**；桌面端 exe 0.3.0.0 / asar mtime 12-17 20:00，升级也已到位。
- **已改（真破坏）**：`ctx.agents.roots()` 在 0.2.1-rc.3 起被移除（升级指南 `v0.2.1-rc.3/subagent-runtime-ownership`）。插件此前三处用 `typeof ctx.agents?.roots === 'function'` 静默降级 → “活跃会话清单”为空、无 sessionId 时永远报“当前没有活跃会话”。现改用 `ctx.agents.list()` 并过滤 `agent.session.header.origin !== 'subagent'`，旧版回退 `roots()`（新增 4 条断言）。
- **已改（仅测试）**：`@deepseek-ai/dsh-tools/lib/types/json-schema.js` 子路径在 0.2.2-rc.2 被移除（`package-export-cleanup`）；`validateJsonSchemaValue` 改从包根导入（旧版回退深层路径）。
- **弃用但可用**：`sessionProjections.stateOf(session, 'turnOutline')` 0.3 起标 deprecated（首次读会 warn），仍工作；turnOutline 的宿主包现为 `dsh-session-turn-outline`。
- **无破坏**：`defineTool`、`dsh-llm` 导出、`userQuestions.askTimed`、`tokenMeter.measure`、`agentPresets.serviceFor` 均在。`webServer` 路由现在默认需要鉴权（浏览器同源 cookie 正常；裸 token 查询 401 属预期）。
- **桌面端仍未“完整适配”**：0.3.0-rc.4 的 `CompactionEngine` 仍只有 `compactIfNeeded` / `compactNow` / `compactRegion`（后者要求 open turn，`owner: "current-turn"`）；`/compact` 仍 no arguments。asar 中 `compactRange` 命中 0 次 → 本地补丁无法落盘。桌面端依旧是“工具路径可用、面板折叠禁用并解释原因”。
- 测试：升级前 137 通过 / 1 失败（validate 导入）→ 修复后 147 → 补 rootAgents 断言后 **151 通过 / 0 失败**。

## 0.1.17 — 路由准入（awesome-dsh-plugin 披露意见，2026-12-19）

awesome-dsh-plugin 合并条目后在 `f8935b0c53` 中给描述补了「注：注册了未接入 DSH 路由准入的 HTTP 路由」，原因是条目声明的 `engines.dsh` 下界仍在路由准入之前（0.2.2-rc.2 起 `WebServer.register` 才有 `auth`，默认 `required`；更早的版本没有这个字段，路由是匿名的）。

- `lib/host-api.js`：`webServer.register` 显式写 `auth: 'required'`（不再依赖新版本的默认值）。
- `package.json`：`engines.dsh` → `>=0.2.3 <0.4.0-0`，排除没有路由准入的旧版本。
- 测试：新增断言「路由显式声明 auth: required」→ 152 通过 / 0 失败。
- 随后向上游目录提交更新，请求移除那条提示。

## 0.4.0-rc.1 升级检查（2026-12-27）

- 运行版本 `dsh --version` = **0.4.0-rc.1**；桌面端 exe 0.4.0.0 / asar mtime 12-27 00:14，也已升级。
- **起点**：上次实测 `0.3.0-rc.4` → 目标 `0.4.0-rc.1`。读的升级指南：`v0.3.0-rc.4/*`（compaction-basic-retain-keys、compaction-summary-output-room、Starting an Agent with a single factory method、agent/request-finish、Read working directories from a Session、Mount the tool registry directly 等）、`v0.4.0-alpha.1/*`（compaction-pressure-trigger、agentCarrier→scopeTarget、Cordis 关联服务键改 `:`、EventOptions 对象等）、`v0.4.0-alpha.2/*`（Create Agents through ctx.agents、Load client-commands before ui-commands、Input trigger service and menu、scroll 标记、timer → std:timer 等）、`v0.4.0-alpha.3/*`（LLM map entries 移到 `dsh-llm/types`）。判断与插件相关的只有 compaction-basic 的行为变化；其余不触及插件用到的面（详见下）。
- **最大变化（利好）**：`BasicCompactionEngine` 在 0.4.0-rc.1 自带 `compactRange(start, end, agent, options, signal)`（L1644）与 `routedBudgets(session)`（L1690）——**本地补丁不再需要**；旧补丁已被覆盖且 anchor 不再匹配（不要重打）。桌面端 `app.asar` 里 `compactRange` 8 处、`routedBudgets` 6 处 → **桌面端的面板/菜单空闲态压缩首次可用**。
- ⚠ 但 `compactRange` / `routedBudgets` 在 0.4.0-rc.1 的 `dsh-compaction-basic/lib/types/index.d.ts` 里标 **private**，公开抽象类 `CompactionEngine` 仍只有 `compactIfNeeded` / `compactNow` / `compactRegion`（后者要求 open turn、`owner:"current-turn"`）。插件走的是实现细节：升级 0.4.x 需复查签名；上游把它转为公开 API 前仍有变更风险。
- **修的问题（工作区原有的未提交 0.4 草稿基础上）**：
  - `foldSession()` 现代分支里 `ctx?.sessions?.flush` —— 插件 `inject` 没有 `sessions`，Cordis 里直接读会抛；改为 `resolveSessions(engine, ctx)`（优先 `engine.ctx.sessions`，其次 `ctx.get('sessions')`）。
  - 检测条件改为 `typeof engine.routedBudgets === 'function' && typeof engine.compactRange === 'function'`。
  - `foldPath` 文案：0.4 → `空闲态（上游内置）`；0.3 打过补丁仍 `空闲态（已打补丁）`；去掉了「用 0.4 还提示补丁缺失」的误导。`NO_PATCH` 文案改为「0.4.0-rc.1 起已内置；更早版本才需要补丁」，中英 i18n 同步。
  - 测试：新增 4 条现代分支断言（runMaintenance → compactRange、options owner/stability/routedBudgets、AbortSignal + flush 走 engine.ctx.sessions、busy → failed/BUSY）→ **156 通过 / 0 失败**（旧 152 条保留）。
- **核对过没坏的**（0.4.0-rc.1 实装包）：`agents.get/list`、`agentPresets.serviceFor`、`tokenMeter.measure(session, requestHeader?)`、`sessionProjections.stateOf(session,key)`（仍 deprecated 可用）、`userQuestions.askTimed`、`ctx.tools.register`/`defineTool`/`validateJsonSchemaValue`、`dsh-llm` 的 `BlockAssembler`/`LlmError`、`webServer.register`（`auth:'required'` 仍支持）、`Agent.runMaintenance`、`Session.requestHeader/requestContext/toolHistory`、事件 `internal/service` 与 `agent/pre-step`、客户端 `conversation.input.left` / `PopupSelectSpec` / `commandUi`。live web 宿主日志：compact_turns registered、tools=ok llm=ok preset=服务面、捕获 17 个 compaction 实例并装好 fold 模板；/state 返回 resolution.patched=true、summarizer=fold。
- **compaction-basic 行为变化（指南）**：0.3.0-rc.4 起默认 `retainTail` 不保留原始尾部、改为在检查点引用近期对话；摘要请求按摘要模型上下文窗口检查输出空间（`minSummaryTokens`）；0.4.0-alpha.1 起压力阈值不再扣输出上限、默认 `thresholdRatio 0.9` / `headroomTokens 32768`。这些是官方摘要/自动触发的策略；插件的 fold 摘要覆盖 `engine.summarize` 仍用旧的目标解析（`resolveSummarizeTarget`），不受删键 `compactionRetries` 影响（我们从未设置它）。改动折叠行为的是官方引擎，不是插件配置。
- **已于 2026-12-27 实机验证（桌面端 + web）**：桌面端 `0.4.0-rc.1` 在同一会话「吉利中国年营销IP发展脉络」（`session-30080911-9b6e-4c93-8cc9-8d054a05a92b`）上用**面板按钮**与 **`+ → 指令 → 选择性压缩`** 各完成一次压缩；会话日志（zstd 解压后）里对应两对 `compaction/start → compaction/end`：seq 4327→4331（22:27:04–22:27:22）、seq 4332→4336（22:27:48–22:27:59）。web 端 21:54:40–21:54:55 的一次为 turn 70-74（53 节点，约释放 13720 token，seq 4321→4325）。该会话日志共 4 次历史压缩（另一次 2026-11-18）。

## 0.1.19 — 声明校准 + desktop profile 对齐（2026-12-27）

- **运行版本核实**：`dsh --version` = **0.4.0-rc.1**（Node v24.22.3）；当前会话运行在桌面应用内（app.asar 0.4.0-rc.1 / exe 0.4.0.0）；web 端 3080、桌面端 59689 的日志/会话记录均显示 0.4.0-rc.1 上已真实折叠成功（web 面板 1 次；桌面面板 +  菜单各 1 次）。
- **旧声明的问题**：`engines.dsh: ">=0.2.3 <0.5.0-0"` 在 semver（includePrerelease）下实际匹配的是 **0.3.0-alpha.1 … 0.4.0-rc.1**——`0.2.3-alpha.*` 预发布因低于 0.2.3 被排除，0.2.x 从未覆盖；README 写的「0.2.3 – 0.4.0」低端是错的。而 0.4 路径依赖的 `compactRange`/`routedBudgets` 是 **0.4.0-rc.1** 才出现的具体实现，0.3.x 只能走旧的本地补丁路径（未在 0.4 世代重测）。
- **新声明（0.1.19）**：`engines.dsh: ">=0.4.0-rc.1 <0.5.0-0"`（只声明 0.4 线，下界 = 运行版本，带预发布后缀）；`engines.node: "^24.22.3 || >=26.13.1"`（对齐 DSH 0.4.0-rc.1 的 engines）；三个可选 peer（dsh-tools / dsh-llm / dsh-agent-preset-registry）从 `"*"` 收紧为 `">=0.4.0-rc.1 <0.5.0-0"`（都在 npm 上存在该版本；engines.dsh 存在时仍以 engines.dsh 单独判定）。`description` 同步为「Precise context management」定位文案。
- **影响**：0.1.19 不再放行 DSH 0.2.x/0.3.x（仍留在 0.1.18）；0.3.x 的 legacy 补丁分支保留在代码里但不再声明支持。
- **desktop profile 对齐**：把 7 个官方直接依赖（dsh-tools / dsh-llm / dsh-agent-preset-registry / dsh-mcp-client / dsh-subagent-acp / dsh-tool-str-replace-editor / dsh-tool-workspace-dependencies）及其传递依赖全部升到 0.4.0-rc.1（pnpm 11.22.0，`--save-exact`；`pnpm peers check` 无 `unmet peer @deepseek-ai/*`；`minimumReleaseAgeExclude` 由 pnpm 写入）。备份：`C:\Users\zhang\dsh-plugins\_backups\desktop-profile-20261227-223307\`（package.json、pnpm-lock.yaml、pnpm-workspace.yaml 及三个包原目录）。运行中的桌面宿主 22:25 启动，装包后若未重启，旧进程仍持旧模块；下次启动使用 0.4.0-rc.1 的 profile 包。

## 0.1.20 — 归属 bug 修复：过压 252–272（请求 256–272），2027-01-02

**现场**：运营会话 `session-1c5b3c18…` 在 2027-01-02 00:23 发生一次客户端压缩：`已压缩 turn 252-272（492 条表面节点，约释放 316690 token）`，而用户输入的是 256–272。会话日志 `compaction/summary`（seq 14615）记录 `shadowedRange {start:12805,end:13786}`、`shadowedSeqs` 492 项。

**压缩前后（重建表面，723 → 232 节点）**：
- 压缩前表面归属出的轮次：252…279（28 个）。表面最前两节点是 turn 260 期间写下的 system/message（seq 12809，系统提示）与 user/message（seq 12805，`source.kind='compact-checkpoint'` 上一次检查点）；旧归属逻辑按 seq 走 turn 窗口，把它们都标成 owner=260。此后才是 turn 252…272…279 的真实节点（turn 256 的首节点在表面 idx 99 = seq 12344）。
- 压缩后：idx0 仍是 system/message（owner 260）、idx1 = 新检查点 seq 14616（null）、idx2… = turn 273…279。于是面板“轮次”显示 [260] + [273…279]；260 是幽灵（只有 1 个节点、即系统提示，tokens≈7605）。

**根因**：`attributeTurns()` 把 turn 窗口里出现的所有表面节点都归给该轮。turn 260 内发生过检查点压缩（seq 12805）与系统提示替换（seq 12809），它们的 seq 在 turn 260 窗口里、在表面上却排在最前。用户输入 256–272 → `locateByTurns` 第一个命中是 idx0（owner 260）→ `snapBalanced` 仍 0 → `skipSystemPrefix` 越过 idx0 系统提示 → 落在 idx1（旧检查点，owner 260）→ 终点 idx492（turn 272 末节点）→ 实际替换 idx1..492（492 节点）。若从 turn 256 的真实首节点 idx99 起算应为 idx99..492（394 节点）。多压的 98 个节点 = idx1 旧检查点 1 + turn 252(29) + 253(31) + 254(15) + 255(22)。即：**多压了 252–255 四轮 + 吞掉上一份检查点**（检查点被并入新摘要属预期，但 252–255 本不在选区）。原件仍在日志中（shadowed，可回看/检索）。

**修复**（`lib/range.js` `attributeTurns`）：
- `system/message` / `developer/message` → owner `null`；
- `user/message` 且 `data.source.kind === 'compact-checkpoint'` → owner `null`（即使在 turn 窗口内创建）。
- 用真实日志压缩前状态回放验证：修复后 owners 为 252..279 连续、`locateByTurns(256,272)` → idx99（seq 12344，user/message）..idx492（seq 13786），394 节点；不再是 492。
- 新增回归用例（tests/run.mjs 组 2b）：system/developer/checkpoint 在 turn 窗口内均为 null；locateByTurns(10,11) 从真实节点开始；planFold 集成起点为真实节点而非前缀。
- **仍存在的体验缺口**：面板输入区间后、执行前的按钮只显示用户输入的 `turn 256-272`（以及快照的“已选”），不显示吸附/实际范围；实际范围只在执行后的结果里出现（这就是用户当时没法在执行前发现 252 的原因）。后续可加“预演”按钮。
- 0.1.20 已发布；运行中的 web 需重启宿主加载新 `lib/range.js`。

## 0.1.21 — 执行前预演实际范围（2027-01-02）

**动因**：0.1.20 的归属 bug 里，用户在面板输入 256–272，执行前 UI 只显示自己输入的 `turn 256-272`，实际吸附/修正后的范围（当时错误地是 252–272）只在执行后的结果消息里出现，事前无从发现。

**改动**：
- 宿主 `host-api.js`：新增 `previewFold()` 与 `POST /compaction-selective/plan` —— 与 `foldSession()` 走同一套 `resolveAgent → measure → planFold`，只读，返回 `{ ok, label, turnNumbers, nodeCount, shadowedTokens, totalTokens, skippedSystem }`（非 ok 时带 reason/message）；`foldSession()` 新增 `previewLabel` 校验：确认时重算的 `planned.label` 与预演时不同 → 拒绝 `PLAN_CHANGED`（不碰压缩引擎）；`registerRoutes` 增加 `/plan` 路由（同 prefix 路由，`auth:'required'`）；注册日志变 `{state,config,plan,fold}`。
- 客户端 `client.js`：区间按钮第一下不再直接 arm，而是调 `/plan`；成功后把 `{ label, input, nodes, tokens }` 写入新的 `planPreview` state（新增 state 追加在列表末尾：索引 13 planPreview、14 planning，旧离线测试按索引注入不受影响）并进入 armed；按钮文字依次为「压缩这段」→「正在预演…」→「再点一次执行」→「正在压缩..」。预演框（`planPreview`）显示「预演：实际将压缩 turn X–Y（N 条表面节点，约释放 M token）」；若输入区间与预演实际范围不同，追加提示「你输入的是 A；实际将压缩 turn B。请确认这个范围。」；输入改动 / 关闭 / 5 秒超时会 disarm 并作废在途预演（planSeq）。快捷按钮（recent N）arm 时也显示预演（label/tokens 来自 /state 的 suggestions，同一 planFold 生成）；第二下 /fold 带 `previewLabel`。新增文案中英同步（client EN_UI 与 i18n EN）。
- 测试：主套件新增 previewFold / DISABLED / PLAN_CHANGED / 匹配预演照常执行 5 条；busy-render 加预演框渲染 3 条；arm-timeout 加「第一下只 POST /plan、不 /fold，成功后才 armed=range」4 条。合计主套件 **167 通过**、busy-render **20**、arm-timeout **14**。
- 发布：0.1.21（tag / npm / release）。运行中的宿主需重启 + 刷新才加载新客户端与 /plan 路由。
