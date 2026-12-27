# 平台与发布笔记（维护者视角）

本文件记录三件**在代码里看不出来、但每次升级/发布都会用到**的事。都是踩过之后才写下来的。

---

## 1. 桌面端（Electron）与本地补丁（`0.4.0-rc.1` 起不再需要）

- 桌面端核心位置：`%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar`（约 237 MB）。
  `app.asar.unpacked\` 里只有原生模块，核心代码不可单独写文件 → `patches/apply-compaction-patch.ps1`
  只能作用于 CLI 安装树与 profile 副本（**仅 DSH 0.2.3 – 0.3.x 需要**）。
- **DSH 0.4.0-rc.1 起**：`@deepseek-ai/dsh-compaction-basic` 的 `BasicCompactionEngine` 自带
  `compactRange(start, end, agent, options, signal)` 与 `routedBudgets(session)`（asar 里实测各有 8 / 6 处命中），
  CLI 与桌面端都不再需要本地补丁。升级会把旧补丁覆盖掉（0.4.0-rc.1 里已无 marker）→ **不要重打补丁**。
- `host-api.js` 的 `foldSession()` 用 `typeof engine.routedBudgets === 'function'` 分流：
  - 0.4+：在 `agent.runMaintenance(...)` 里调 `engine.compactRange(start, end, agent, { owner: null, stability: 'selected-span', ...engine.routedBudgets(session), flush }, signal)`；
    `flush` 取 `engine.ctx.sessions`（引擎 ctx 注入了 sessions；插件自己的 ctx **没有** inject sessions，直接 `ctx.sessions` 会抛）。
  - 0.3.x：只有打了本地补丁的 `compactRange(start, end, agent, signal)` 就绪时才可用（`patched = true`）。
  - 都没有：`patched = false` → ＋菜单不出现可执行项、面板禁用动作按钮并提示改用对话指令（绝不让用户点了才收到 `NO_PATCH`）。
- ⚠ `compactRange` / `routedBudgets` 在 0.4.0-rc.1 的 d.ts 里仍标注 **private**（公开抽象类 `CompactionEngine` 仍只有
  `compactIfNeeded` / `compactNow` / `compactRegion`）→ 这是沿用上游实现细节，升级 0.4.x 时要复查签名（见 COMPATIBILITY-AUDIT §0.4.0-rc.1）。
- 桌面端用的是**另一个 profile**：`~/.dsh/profiles/desktop`（web 端是 `profiles/web`）。
  **插件必须分别装进两个 profile**（`link:` 依赖 + `dsh.profile.bundles` + 目录联接）。
  2026-12-27 已对齐：desktop profile 的 7 个官方直接依赖（`dsh-tools` / `dsh-llm` / `dsh-agent-preset-registry` / `dsh-mcp-client` / `dsh-subagent-acp` / `dsh-tool-str-replace-editor` / `dsh-tool-workspace-dependencies`）连同传递依赖全部用 `pnpm add --save-exact …@0.4.0-rc.1` 升到 **0.4.0-rc.1**（`pnpm-lock.yaml` / `pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 由 pnpm 同步更新），`pnpm peers check` 无残留 `unmet peer @deepseek-ai/*`。改动前的清单/lockfile 与三个包原目录备份在 `C:\Users\zhang\dsh-plugins\_backups\desktop-profile-20261227-223307\`。

- **2026-12-27 22:27 桌面端实机验证**：同一会话上用面板按钮与 `+ → 指令 → 选择性压缩` 各成功压缩一次（会话日志里两对 `compaction/start`→`compaction/end`，seq 4327→4331 与 4332→4336）。（当时 desktop profile 还挂着 0.3.0-rc.4；随后 22:33 起已对齐到 0.4.0-rc.1，见上）

> 需要在 upstream 讨论里解释时，直接引用 `docs/UPSTREAM-REPLY.md`。

## 2. `engines.dsh` 是安装闸门，不是文档

- DSH 0.2.1 起，`package.json` 的 `engines.dsh` **存在即单独判定，并忽略 `peerDependencies`**；
  判定用 `semver.satisfies(..., { includePrerelease: true })`。不满足会**拦截安装**，
  上游提供 `dsh plugin allow-version` 做精确版本豁免。
- **下边界不要写成 `>=0.2.0`**：那按 semver **不含** `0.2.0-rc.2` 这类预发布版本，
  会误拦已经验证过的环境。当前取值 `>=0.2.0-rc.2 <0.3.0` 与"支持 0.2.0 – 0.2.2"等价。
- 每次支持新版本，改的是**这一个字段** + README 的兼容矩阵（`COMPATIBILITY-AUDIT.md` 记证据与 SHA）。

## 3. 截图脱敏的正确顺序（我一开始做反了）

先决定**这张图要演示哪几步**，再把**那几步之外**的文字遮掉。反着做会遮掉要演示的内容：

| 图 | 要展示的 | 该遮的 |
|---|---|---|
| `menu.png` | "指令里能找到它" | 顶部残留的会话行 |
| `panel.png` | 概况 + 快捷轮数 + 区间 + 轮次表 | 面板外的会话背景、轮次表的**内容列**（保留轮号/用量） |
| `approval.png` | 你发指令 → 确认卡 → 三个选项 | 第三方正文、思考行；**指令气泡必须保留** |

- 做法：Pillow 按**相对坐标**遮矩形 + 高斯模糊（半径按图宽缩放），脚本思路见提交历史。
- **必须回读成品确认**，不要"应该没问题"。

## 4. 客户端的本地文案目前**只有中文**

- 面板、菜单项、设置页标签、确认卡提示全部是硬编码中文字符串（无 i18n 层）。
- 因此 README 里的截图是中文界面，英文 README 中已注明。
- 若要支持英文界面：客户端可注入 `locale` 服务（`ctx.locale`），按当前语言选字符串；
  工作量集中在 `lib/client.js` 的文案表与 `lib/index.js` 的审批卡文案。

---

## 5. 截断会话日志会丢"压缩影子"（2026-12 事故）

**症状**：会话加载报 `SessionFormatError: compaction cannot shadow the protected system head`。

**成因**：一次**失败的**手动压缩也会往日志写 `compaction/start` + `compaction/summary` +
检查点 `user/message`，提交被拒后只留下 `compaction/end`(带 error)。那条检查点消息落在表面最前面，
重建表面时就等于"压缩试图覆盖系统提示"，于是**整份日志被判损坏、会话打不开**。

**修法（帧级截断）**：日志是多帧 zstd（每次 append 一帧），把第一帧「含坏压缩记录」及之后所有帧删掉即可。
脚本：`scripts/repair-session-log.mjs`（dry-run 默认，`--apply` 才写；写前自动备份到
`dsh-plugins/_backup/<session>/pre-repair.*.zstd`，写后复验每一帧可解压、无悬挂 `compaction/start`）。

**⚠ 副作用（我踩过）**：截断后宿主会用**剩余事件重建表面**，之前"已压缩"的轮次可能**重新可见**
（本例：340 节点/43 轮 → 473 节点/60 轮）。数据没丢，只是压缩影子不再生效。
**处置**：用修好的插件把多出来的那段重新压一次即可（前提是区间里不再包含系统节点）。

**根治**：`lib/plan.js` 的 `skipSystemPrefix` 保证区间起点推过开头的 `system/message` 节点，
系统提示从结构上不可能进入选区的表面区间。
