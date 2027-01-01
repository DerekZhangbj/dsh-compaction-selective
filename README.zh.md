# dsh-compaction-selective

**[English](README.md)** | 简体中文

## 30 秒看懂

|  | 自带压缩 | 本插件 |
|---|---|---|
| **压缩哪一段** | 永远是**最老**的一段 | **你点名的那些已结束轮次** |
| **谁决定** | 引擎自己 | 你——或模型按你的指令，但执行前弹确认卡 |
| **何时能压** | 按它自己的触发时机，或 `/compact`（不收参数） | 空闲态随时：输入框面板、`+` 菜单、或模型工具 |
| **底线** | — | **决定权交回给你，没确认就不折** |

> 一句话：自带压缩问的是「我可以整理一下吗」，本插件问的是「你想扔掉哪一段」。

---

**精准上下文管理**：由你指定压缩哪几轮，而不是只能等系统砍最老的。

上下文越长，模型越容易跑偏、每次请求也越贵。DSH 自带的压缩只会把**最老的一段**折起来
（`/compact` 也不收参数），而你想扔的常常是**最近**插进来的那段——一次排障、一段走不通的问答、一堆工具输出。
这个插件补的就是那个入口：**由你说压缩哪几轮**，把这段折成一条摘要。

本插件是社区作品，基于 DeepSeek Harness 构建，**非官方、未获官方背书**。

---

## 截图

**1 · `+` 菜单 → 指令 → 选择性压缩** —— 插件也出现在 DSH 所有指令所在的地方。

![`+` 菜单里的「选择性压缩」](docs/images/menu-zh.png)

**2 · 输入框面板** —— 会话概况、最近 1/2/3/5 轮的 token 预估、任意轮号区间、以及轮次表。
执行是两段确认：第一下先向宿主**预演实际范围**（与执行同一个 planFold：实际轮号、节点数、token 估算——例如输入 256-272 若实际会从 252 开始，会直接显示 252-272）；确认无误后第二下才执行；选中后 5 秒不动作会自动取消。

![选择性压缩面板：快捷轮数、区间输入与轮次表](docs/images/panel-zh.png)

**3 · 确认卡（工具路径）** —— 写明范围、节点数与预计释放量；**在你点「确认压缩」之前，什么都不会改**。

![压缩前的确认卡](docs/images/approval-zh.png)

*截图已脱敏：除被演示的界面本身，其余会话文字都做了高斯模糊。*

*界面语言**跟随宿主**（English / 中文）；宿主报不出语言时保持中文。截图是在**中文宿主**下拍的。*

---

## 它能做什么

1. **指定一段「已结束」的轮次** —— 「最近两轮」，或明确的区间（例如 `34-35`）。
2. **先预览再确认** —— 工具路径会弹确认卡，列出具体轮次、表面节点数、预计释放的 token；
   人类同意之前不改任何东西。
3. **折成一条摘要** —— 使用「局部压缩」模板（保留决策、文件路径、API 端点、未决问题；丢掉逐句流水账），
   然后原位替换可见表面。

原文**永不删除**：被折的轮次仍在会话日志里，摘要可展开。

## 功能矩阵

| 入口 | Web（CLI） | 桌面端（Electron） |
|---|---|---|
| 模型工具 `compact_turns` + 确认卡 | ✅ | ✅ |
| 输入框按钮 / 面板（概况、轮次表） | ✅ | ✅ |
| `+` 菜单 → 指令 → 选择性压缩 | ✅ | ✅（不支持时自动隐藏） |
| 「局部压缩」摘要模板 | ✅ | ✅ |
| **面板/菜单里的「空闲态压缩」** | ✅（DSH 0.4.0-rc.1 起内置；0.2.3–0.3.x 需要本地补丁） | ✅（DSH 0.4.0-rc.1 起内置） |

最后一行曾是**上游 API 缺口**：DSH 提供了 `compactNow`（空闲态，但区间由它自己挑）和 `compactRegion`（能收显式区间，但要求有打开的轮次）。**DSH 0.4.0-rc.1 补上了它**：`BasicCompactionEngine` 现在自带 `compactRange(start, end, agent, options, signal)` 与 `routedBudgets(session)`，Web 与桌面端都能直接「空闲态折指定区间」，不再需要补丁。0.2.3 – 0.3.x 的 CLI 安装仍可用 `patches/apply-compaction-patch.ps1` 打补丁，桌面端在那些版本不支持；**不支持时会禁用按钮并提示改用对话指令**，不会让人点了才报错。

## 安装

**从 npm 装**（已发布版本；注意包装上后仍需在 profile 里作为 bundle 启用）：

```text
cd ~/.dsh/profiles/<profile>
npm add dsh-compaction-selective@0.1.19
# 然后在该 profile 的 package.json 里把 "dsh-compaction-selective" 加进 dsh.profile.bundles
```

**从仓库装**（`link:`，适合改代码或跟 `main`）：
```text
# 1. 把包 link 进 DSH profile（~/.dsh/profiles/<profile>/package.json）
"dependencies": { "dsh-compaction-selective": "link:<本仓库路径>" }

# 2. 作为 bundle 启用
"dsh": { "profile": { "bundles": [ "...", "dsh-compaction-selective" ] } }

# 3. 在 profile 的 node_modules 里建联接
#    Windows:  cmd /c mklink /J <profile>\node_modules\dsh-compaction-selective <本仓库路径>
#    POSIX:    ln -s <本仓库路径> <profile>/node_modules/dsh-compaction-selective
```

重启 DSH。插件会出现在「插件」页，它的设置在自己的详情页里；浏览器端需要刷新一次才能加载客户端 bundle。

## 配置

设置存在 `~/.dsh/compaction-selective.json`（插件自有 JSON，从插件详情页修改）。
生效配置 = 内置默认 < bundle 行的 `config:` < 设置文件。

| 键 | 默认 | 含义 |
|---|---|---|
| `enabled` | `true` | 总开关 |
| `minShadowedTokens` | `3000` | 选区下限。低于它会被官方「摘要必须更小」校验拒绝，所以提前拦截 |
| `maxSurfaceShare` | `0.6` | 单次最多压缩可见表面的比例 |
| `approvalTimeoutMs` | `180000` | 确认卡等待时间，超时视为未确认 |
| `maxPerTurn` | `1` | 同一轮内最多压缩几次 |
| `foldSummary` | `true` | 使用「局部压缩」摘要模板（关掉则保留出厂模板） |

## 护栏（刻意为之，不要削弱）

- **必须人工确认**才执行（确认卡；取消或超时都不改动任何内容）。
- **只压已结束的轮次**，进行中的那一轮会被拒绝。
- **永不触碰节点 0（系统提示）**。
- **绝不猜会话**：判定不出时让你自己选。
- 面板动作有**两段确认 + 5 秒自动取消**。

## 兼容性

**支持范围：DSH `0.4.0-rc.1` —— 声明 `engines.dsh: ">=0.4.0-rc.1 <0.5.0-0"`。**

| 版本 | 状态 |
|---|---|
| `0.4.0-rc.1` | 实机验证（2026-12-27）：上游 `BasicCompactionEngine.compactRange` + `routedBudgets()` 驱动 Web **与桌面端**的空闲态压缩（无需本地补丁；`app.asar` 里两者都在）——Web（面板）与桌面端（面板 **和** `+` 菜单）均实测压缩成功；156 项离线断言在随附包上通过 |

声明区间：`engines.dsh: ">=0.4.0-rc.1 <0.5.0-0"`（仅 DSH 0.4 线）、`engines.node: "^24.22.3 || >=26.13.1"`（与 DSH 0.4.0-rc.1 相同）、三个可选的 `@deepseek-ai/*` 对等依赖同为 `>=0.4.0-rc.1 <0.5.0-0`。DSH 0.2.1 起有 `engines.dsh` 闸门，优先级高于 `peerDependencies`；不满足会**拦截安装**（上游提供 `dsh plugin allow-version` 做精确豁免）。

较早的版本：`0.1.18` 在 DSH `0.3.0-rc.4` 上也可用（离线套件；CLI 上做空闲态折叠需本地 `compactRange` 补丁），更早的版本在 `0.2.x` 上验证过。这些核心**不在 `0.1.19+` 的声明范围内**——需要它们请留在 `0.1.18`。

插件依赖的是有代码依据、但尚未冻结成公开 API 的契约（槽位契约、`dsh.bundle.patch`、`dsh.client`，以及 0.4 上具体的 `BasicCompactionEngine.compactRange` / `routedBudgets`，它们在 0.4.0-rc.1 的 d.ts 里仍标 `private`）。它会持续维护并跟随 DSH。**DSH 升级后**：跑 `npm test`；在 0.4.0-rc.1+ 上**不要**重跑 `patches/apply-compaction-patch.ps1`（补丁已过时、锚点不再匹配）。

缺失 API 的上游需求帖：[deepseek-ai/deepseek-harness#discussions/12813](https://github.com/deepseek-ai/deepseek-harness/discussions/12813)。

## 测试

```bash
npm test            # 156 项内核断言 + 17 项执行态 + 9 项自动取消 + 表单树校验 + 槽位握手
```

## 署名

- 两个 16×16 SVG 图标取自 `@deepseek-ai/dsh-client-ui-primitives`（MIT，DeepSeek Harness），见 [NOTICE](./NOTICE)。
- `@deepseek-ai/dsh*` 包**不随本仓库分发**；由宿主提供（`peerDependencies`，均为 optional）。

## 卸载

从 `dsh.profile.bundles` 与 `dependencies` 里删掉包名，删除联接，重启。
如果打过本地补丁，用补丁脚本写下的 `*.bak-*` 备份恢复。

## 许可

MIT —— 见 [LICENSE](./LICENSE)。

---

**关键词**：选择性压缩 · 压缩上下文 · 上下文管理 · DeepSeek Harness 插件 · 指定区间压缩 ·
selective compaction · context compaction
