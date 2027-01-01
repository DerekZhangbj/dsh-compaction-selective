# dsh-compaction-selective

**Precise context management for DeepSeek Harness** — compact *exactly* the span of finished turns
you choose, instead of letting automatic compaction start from the oldest one.

DSH's built-in compaction always folds *the oldest span*, and `/compact` accepts no arguments.
But the span you usually want to get rid of is a *recent* side branch — a debugging detour, a dead-end
Q&A, a pile of tool output. This plugin adds the missing entry point: **you say which finished turns to
compact**, and exactly that span is folded into one summary.

Built on DeepSeek Harness — an unofficial community plugin, not affiliated with or endorsed by DeepSeek.

**精准上下文管理**：上下文越长，模型越容易跑偏、每次请求也越贵；而自动压缩只会砍**最老**的一段，
偏偏你想扔的常常是**最近**那段（一次排障、一段走不通的问答、一堆工具输出）。
这个插件让你**指定压缩哪几轮**——工具调用、输入框面板、`+` 菜单三个入口，执行前必须人工确认。

**English** | [简体中文](README.zh.md)

## The 30-second version

|  | Built-in compaction | This plugin |
|---|---|---|
| **Which span** | always the **oldest** prefix | **exactly the finished turns you name** |
| **Who decides** | the engine | you — or the model on your instruction, with a confirmation card |
| **When it can run** | on its own trigger, or `/compact` (no arguments) | any time the agent is idle: composer panel, `+` menu, or the model tool |
| **Bottom line** | — | **the decision moves back to you, and nothing is folded before you confirm** |

> One sentence: built-in compaction asks *"may I tidy up?"*; this asks *"which part do you want gone?"*

---

---

## Screenshots

**1 · The `+` menu → Commands → *Selective compaction*** — the plugin also lives where every DSH command lives.

![The + menu showing the Selective compaction command](docs/images/menu.png)

**2 · The composer panel** — session overview, token estimates for the last 1/2/3/5 turns, an explicit turn range, and the turn table.
Actions use a two-step confirm: the first click previews the **actual** range from the same planner the fold uses (real turn numbers, node count, token estimate — e.g. it may tell you `256-272` actually starts at `252`), the second click runs it. The armed state auto-cancels after 5 seconds.

![The selective compaction panel with quick picks and a turn table](docs/images/panel.png)

**3 · The approval card (tool path)** — exact range, node count and estimated release; nothing changes
until a human presses *Confirm compaction*.

![The confirmation card shown before a fold](docs/images/approval.png)

*Screenshots are redacted: session text outside the UI being demonstrated is blurred.*

*The UI follows the host UI language — English or Chinese. If the host reports no language, labels stay Chinese. Screenshots were taken with the host language set to English.*

---

## What it does

1. **Pick a span of *finished* turns** — "the last two turns", or an explicit range like `34-35`.
2. **Preview and confirm** — the tool path shows a confirmation card with the exact turns, node count and
   estimated token release. Nothing changes until a human approves.
3. **Folds that span into one summary** with a fold-shaped template (keeps decisions, file paths, API
   endpoints and open questions; drops the play-by-play), then replaces the span in the visible surface.

Original events are never deleted: the span stays in the session log and the summary can be expanded.

## Feature matrix

| Entry point | Web (CLI) | Desktop app (Electron) |
|---|---|---|
| Model tool `compact_turns` + approval card | ✅ | ✅ |
| Composer button / panel (overview, turn table) | ✅ | ✅ |
| `+` menu → 指令 → 选择性压缩 | ✅ | ✅ (hidden when unsupported) |
| Fold-shaped summary template | ✅ | ✅ |
| **Idle-span compaction from panel/menu** | ✅ *(built into DSH 0.4.0-rc.1+; 0.2.3–0.3.x needs the local patch)* | ✅ *(built into DSH 0.4.0-rc.1+)* |

That last row used to be an **upstream API gap**: DSH exposed `compactNow` (idle, but the span is
chosen for you) and `compactRegion` (explicit span, but only while a turn is open). **DSH 0.4.0-rc.1
closes the gap** — `BasicCompactionEngine` now ships `compactRange(start, end, agent, options, signal)`
with `routedBudgets(session)`, so the plugin drives the idle + explicit-span fold on both Web and Desktop
with no patch. On DSH 0.2.3 – 0.3.x the CLI install still needs `patches/apply-compaction-patch.ps1` and
the desktop app there is unsupported; when unsupported, the plugin **disables the actions and tells you
to use the conversation form instead** — it never leaves you clicking into an error.

## Install

**From npm** (a released version; the package still has to be enabled as a bundle in a DSH profile):

```text
cd ~/.dsh/profiles/<profile>
npm add dsh-compaction-selective@0.1.19
# then add "dsh-compaction-selective" to dsh.profile.bundles in that profile's package.json
```

**From a checkout** (`link:` — for development or trying `main`):
```text
# 1. link the package into your DSH profile  (~/.dsh/profiles/<profile>/package.json)
"dependencies": { "dsh-compaction-selective": "link:<path-to-this-repo>" }

# 2. enable it as a bundle
"dsh": { "profile": { "bundles": [ "...", "dsh-compaction-selective" ] } }

# 3. link it into the profile's node_modules
#    Windows:  cmd /c mklink /J <profile>\node_modules\dsh-compaction-selective <path-to-this-repo>
#    POSIX:    ln -s <path-to-this-repo> <profile>/node_modules/dsh-compaction-selective
```

Restart DSH. The plugin appears under **插件 / Plugins**, its settings live on its own detail page, and
the browser needs a refresh to pick up the client bundle.

## Configuration

Settings live in `~/.dsh/compaction-selective.json` (plugin-owned JSON, edited from the plugin detail
page). Effective config = built-in defaults < `config:` on the bundle row < settings file.

| Key | Default | Meaning |
|---|---|---|
| `enabled` | `true` | Master switch |
| `minShadowedTokens` | `3000` | Selection floor. Below it the official "summary must be smaller" check rejects the fold, so we reject earlier |
| `maxSurfaceShare` | `0.6` | Max share of the visible surface one fold may cover |
| `approvalTimeoutMs` | `180000` | How long the confirmation card waits before counting as "not confirmed" |
| `maxPerTurn` | `1` | Folds allowed per turn |
| `foldSummary` | `true` | Use the fold-shaped summary template (disable to keep the stock one) |

## Guardrails (deliberate, do not weaken)

- **Human confirmation is mandatory** before any fold (approval card; cancel/timeout changes nothing).
- **Only finished turns** can be folded; the open turn is refused.
- **Node 0 (the system prompt) is never touched.**
- **Never guesses the session** — if the client cannot determine it, it asks you to pick.
- Panel actions sit behind a **two-step confirm with a 5-second auto-cancel**: the first click calls `POST /compaction-selective/plan` (read-only) and shows the actual range/node count/token estimate; the second click sends that `previewLabel` with `/fold`, and the host refuses with `PLAN_CHANGED` if the recomputed range no longer matches what you confirmed.

## Compatibility

**Supported: DSH `0.4.0-rc.1` — declared `engines.dsh: ">=0.4.0-rc.1 <0.5.0-0"`.**

| Version | Status |
|---|---|
| `0.4.0-rc.1` | verified on live installs (2026-12-27): upstream `BasicCompactionEngine.compactRange` + `routedBudgets()` drive the idle-span fold on Web **and** Desktop (no local patch; `app.asar` ships both) — real folds confirmed on Web (panel) and on Desktop (panel **and** `+` menu); 156 offline assertions pass against the shipped packages |

Declared range: `engines.dsh: ">=0.4.0-rc.1 <0.5.0-0"` (DSH 0.4 line only), `engines.node: "^24.22.3 || >=26.13.1"` (the same Node range as DSH 0.4.0-rc.1), and the three optional `@deepseek-ai/*` peer dependencies at `>=0.4.0-rc.1 <0.5.0-0`. DSH 0.2.1 introduced an `engines.dsh` gate that takes precedence over `peerDependencies`; an unsatisfied range blocks installation (upstream offers `dsh plugin allow-version` for exact-version waivers).

Earlier releases: `0.1.18` also worked on DSH `0.3.0-rc.4` (offline suite; the CLI needed the local `compactRange` patch for idle-span folding) and earlier releases were verified on `0.2.x`. Those cores are **outside the declared range** of `0.1.19+` — stay on `0.1.18` if you need them.

The plugin rides on contracts that are documented in code but not API-frozen (slot contracts, `dsh.bundle.patch`, `dsh.client`, and on 0.4 the concrete `BasicCompactionEngine.compactRange` / `routedBudgets`, which the 0.4.0-rc.1 typings still mark `private`). It is maintained and will follow DSH. After a DSH upgrade: run `npm test`; on 0.4.0-rc.1+ **do not** re-apply `patches/apply-compaction-patch.ps1` (the patch is obsolete and its anchor no longer matches).

Upstream ask for the missing API: [deepseek-ai/deepseek-harness#discussions/12813](https://github.com/deepseek-ai/deepseek-harness/discussions/12813).

## Tests

```bash
npm test            # 156 core assertions + 17 busy-render + 9 auto-cancel + config-form + slot handshake
```

## Attribution

- Two 16×16 SVG icons are taken from `@deepseek-ai/dsh-client-ui-primitives` (MIT, DeepSeek Harness).
  See [NOTICE](./NOTICE).
- `@deepseek-ai/dsh*` packages are **not** bundled; the host provides them (`peerDependencies`, all optional).

## Uninstall

Remove the package name from `dsh.profile.bundles` and the `dependencies` row, delete the link, restart.
If you applied the local patch, restore the `*.bak-*` backups written by the patcher.

## License

MIT — see [LICENSE](./LICENSE).

---

**关键词 / Keywords**：选择性压缩 · 压缩上下文 · 上下文管理 · DeepSeek Harness 插件 · DSH plugin ·
selective compaction · context compaction · context management · compact specific turns
