# dsh-patch

本仓库是本地 DeepSeek Harness（DSH）部署的配置、本地插件和 `node_modules` 补丁备份，用于在 DSH 安装或升级后恢复本地定制。

远程仓库：https://github.com/leoncjgjk/dsh-patch

## 修改总览

| 类别 | 修改内容 | 位置 |
| --- | --- | --- |
| 请求体精简 | 禁用 CUA、`harness-dev-context`、`skill-office`、推荐类插件、`plugin_manager`、插件市场工具和 `session-title-llm`；关闭 harness 身份声明并精简 persona；子智能体 `maxDepth: 0` | `profile/web/cordis.patch.yml` |
| 工具与上下文裁剪 | 默认隐藏 subagent、schedule 工具族，并 shadow 残留的 subagent runtime context | `skill-toggles/` |
| 长会话标题修复 | 用“头部少量消息 + 最近尾部消息”的窗口化输入替代 all-prompts，避免长会话标题生成超限失败 | `session-title-windowed/` |
| 执行器补丁 | `dsh-pwsh-local` 和 `dsh-bash-local` 新增独立 `maxStderrBytes`（默认 16,000 字节），同步类型声明与文档；`postinstall` 自动应用 | `patches/`、`scripts/apply-patches.mjs` |
| 部署与恢复 | 固定依赖版本、配置启动脚本与补丁钩子，保存当前 profile 快照，并保持 patch/脚本使用 LF 行尾 | `package.json`、`package-lock.json`、`profile/web/`、`.gitattributes` |

## 请求体精简效果

在保留核心编码能力的前提下，通过 `profile/web/cordis.patch.yml` 与 `skill-toggles` 移除了 CUA、subagent、schedule、plugin manager / 插件市场等非核心工具及对应提示词，并关闭了 `harness-dev-context`、`skill-office` 等非必要上下文。以本地抓取的样本请求对比：

| 指标 | 原版 | 精简后 | 变化 |
| --- | ---: | ---: | ---: |
| 请求体大小 | 约 66.9 KB | 约 28.6 KB | 减少约 57% |
| System prompt | 约 24.9 KB | 约 4.5 KB | 减少约 82% |
| 工具数量 | 33 个 | 22 个 | 减少 11 个 |

主要精简项：

- 禁用 CUA 及其工具。
- 通过 `skill-toggles` 隐藏 subagent、schedule 工具族，并 shadow 残留的 subagent runtime context。
- 禁用 `plugin_manager` 与插件市场工具。
- 关闭 `harness-dev-context`，精简 persona 与推荐类插件。

> 不同会话的对话内容不同，实际请求体大小会有所浮动；上表为同一对比样本下的结果。

## 目录结构

```text
.
├─ package.json                 # DSH 部署依赖、启动脚本、postinstall 补丁钩子
├─ package-lock.json            # 锁定依赖版本
├─ start-dsh.cmd                # 使用 .runtime 内 Node 启动 DSH Web
├─ .gitignore                   # 忽略 node_modules 和 .runtime
├─ .gitattributes               # 保证 patch 和脚本保持 LF 行尾
├─ patches/
│  ├─ dsh-pwsh-local+0.4.0-alpha.1.patch
│  ├─ dsh-bash-local+0.4.0-alpha.1.patch
│  └─ dsh-docs+0.4.0-alpha.1.patch
├─ scripts/
│  └─ apply-patches.mjs         # 幂等检测并应用 patches/*.patch
├─ profile/web/                 # 当前 profile 快照（不是自动同步）
├─ skill-toggles/               # 本地插件：隐藏子智能体/定时任务工具组
└─ session-title-windowed/      # 本地插件：长会话窗口化标题生成
```

以下内容不纳入 Git：

- `node_modules/`：由 `npm install` 生成，补丁在其中应用
- `.runtime/`：本地 Node 与 LibreOffice 运行时

## 补丁使用

### 自动应用

`package.json` 已配置：

```json
"apply-patches": "node scripts/apply-patches.mjs",
"postinstall": "node scripts/apply-patches.mjs"
```

因此执行以下任一命令后，补丁会自动应用：

```bash
npm install
npm ci
```

### 手动应用

在仓库根目录执行：

```bash
npm run apply-patches
```

脚本逻辑：

1. 依次读取 `patches/*.patch`（按文件名排序）。
2. 如果补丁已经应用（`git apply --reverse --check` 成功），输出 `already applied` 并跳过。
3. 否则先用 `git apply --check` 校验，再应用补丁。
4. 如果补丁无法干净应用，输出 `patch does not apply cleanly` 并返回非零退出码，不会强行修改文件。

脚本使用 `git apply`，因此需要本机 Git 可用；它作用于仓库根目录下的 `node_modules/@deepseek-ai/...`，该目录本身已被 `.gitignore` 忽略。

### 验证补丁是否生效

```bash
node --input-type=module -e "import { PwshLocalExecutor } from '@deepseek-ai/dsh-pwsh-local'; const c = PwshLocalExecutor.Config({}); console.log('stdout=', c.maxOutputBytes.get(), 'stderr=', c.maxStderrBytes.get())"
```

预期输出：

```text
stdout= 64000 stderr= 16000
```

也可以在仓库根目录执行 `node scripts/apply-patches.mjs`，三个补丁都会显示 `already applied`。

## 补丁修改内容

### 1. `dsh-pwsh-local+0.4.0-alpha.1.patch`

为 PowerShell 执行器增加独立的 stderr 内存捕获预算 `maxStderrBytes`，默认 `16,000` 字节。

修改文件：

- `node_modules/@deepseek-ai/dsh-pwsh-local/src/index.ts`
- `node_modules/@deepseek-ai/dsh-pwsh-local/lib/index.js`
- `node_modules/@deepseek-ai/dsh-pwsh-local/lib/types/index.d.ts`
- `node_modules/@deepseek-ai/dsh-pwsh-local/README.md`
- `node_modules/@deepseek-ai/dsh-pwsh-local/README.zh.md`

具体改动：

- `Config` 接口、schema、类型声明新增 `maxStderrBytes`。
- `assertServiceablePwshConfig()` 校验 `maxStderrBytes` 必须是正的有限数值。
- `spawnSpec()` 中 stderr 收集从 `maxOutputBytes` 改为 `maxStderrBytes`。
- 修改同时同步到 `src` 和实际加载的 `lib/index.js`（包入口是 `lib/index.js`）。
- 保留原有行为：
  - stdout 仍由 `maxOutputBytes` 控制，默认 `64,000` 字节；单次请求的 `stdoutMaxBytes` 仍可覆盖 stdout。
  - stdout 和 stderr 溢出后仍写入临时 spill 文件，受 `maxSpillBytes` 限制（默认 64 MB）。
  - 仍保留尾部输出、截断标记和 `spillPath`，不会丢失完整输出文件。

效果：stderr 最多保留尾部 16 KB，而不是默认 64 KB，减少失败命令把大量噪声带入模型上下文的机会。

### 2. `dsh-bash-local+0.4.0-alpha.1.patch`

为 POSIX Bash 执行器做与 `dsh-pwsh-local` 完全同构的修改，新增 `maxStderrBytes`，默认 `16,000` 字节。

修改文件：

- `node_modules/@deepseek-ai/dsh-bash-local/src/index.ts`
- `node_modules/@deepseek-ai/dsh-bash-local/lib/index.js`
- `node_modules/@deepseek-ai/dsh-bash-local/lib/types/index.d.ts`
- `node_modules/@deepseek-ai/dsh-bash-local/README.md`
- `node_modules/@deepseek-ai/dsh-bash-local/README.zh.md`

Windows 环境实际使用 `pwsh-sandbox`（继承 `dsh-pwsh-local` 的 `Config`）；POSIX 环境使用 `bash-sandbox`（继承 `dsh-bash-local` 的 `Config`）。两个沙箱执行器会自动获得 `maxStderrBytes`，无需额外补丁。

### 3. `dsh-docs+0.4.0-alpha.1.patch`

仅更新 `@deepseek-ai/dsh` 包内生成的配置目录文档，使文档与新增的 `maxStderrBytes` 一致：

- `node_modules/@deepseek-ai/dsh/docs/config-catalog.md`
- `node_modules/@deepseek-ai/dsh/docs/config-catalog.zh.md`

不影响运行时行为。

### 可选配置：手动调整 stderr 上限

默认 `16,000` 字节会自动生效。如果要在 profile 中覆盖，可在 `~/.dsh/profiles/web/cordis.patch.yml` 中加入对应执行器配置，例如 Windows 的 `pwsh-sandbox`：

```yaml
- id: pwsh-sandbox
  name: '@deepseek-ai/dsh-pwsh-sandbox'
  config:
    maxStderrBytes: 16000
```

POSIX 环境对应 `bash-sandbox`。

注意：Web 设置页的“终端”卡片目前只暴露 `timeoutMs` 和 `maxOutputBytes`，不包含 `maxStderrBytes`；要修改它请使用上面的 profile 配置。

## 本地插件

### `skill-toggles`

- 隐藏子智能体工具组（`subagent`、`subagent_fork`、`list_agents`、`send_message`、`wait_agent`、`list_subagent_models`）和定时任务工具组（`schedule_*`）。
- 同时 shadow 无条件注册的子智能体 runtime context。
- 配置项 `subagentTools`、`scheduleTools` 默认为 `false`，可在插件设置页切换。

### `session-title-windowed`

- 替代实验性的 all-prompts 标题提供方，避免长会话标题生成因输入超限而中止。
- 使用“头部少量消息 + 最近尾部消息”的窗口化输入，按 `maxInputBytes`（默认 16384）截断，而不是直接失败。
- 配置项：`targetWords`、`targetCjkCharacters`、`headMessages`、`maxInputBytes`、`maxOutputTokens`、`timeoutMs`。

## Profile 快照与恢复

`profile/web/` 保存了当前生效的 profile 文件快照：

- `cordis.patch.yml`
- `cordis.yml`
- `package.json`
- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`

它不会自动同步。以后通过 DSH 设置页修改 profile 后，需要重新复制到 `profile/web/` 并提交。

恢复步骤（请先停止 DSH 并备份原 profile）：

1. 将 `profile/web/*` 复制到 `%USERPROFILE%\.dsh\profiles\web\`。
2. 确认 `profile/web/package.json` 中的 `@local/*` 链接路径仍然指向本机仓库路径（默认是 `C:/AISoftware/dsh/skill-toggles` 和 `C:/AISoftware/dsh/session-title-windowed`）。
3. profile 的 `node_modules` 不入库，需要重新安装或让 DSH 重新链接 profile 依赖。
4. 确认 `node_modules` 补丁已通过 `npm run apply-patches` 应用。

## DSH 更新流程

1. 先提交当前仓库和 profile 快照，保持工作区干净。
2. 更新 `package.json` 中的 DSH 相关依赖版本并安装：

   ```bash
   npm install
   ```

3. `postinstall` 会自动尝试应用补丁：
   - 显示 `applied` / `already applied`：继续验证；
   - 显示 `patch does not apply cleanly`：说明新版本源码或 `lib` 变了，需要按新版本重做补丁。
4. 重新生成补丁的方法：
   - 用 `npm pack @deepseek-ai/dsh-pwsh-local@<版本>` 下载对应版本的原始 tarball；
   - 将原始包与当前已修改的 `node_modules/@deepseek-ai/...` 做 diff；
   - 用新版本命名生成 `patches/<包名>+<版本>.patch`，删除旧版本补丁（脚本会应用 `patches/` 下所有 `.patch`，旧补丁保留会导致失败）；
   - 重新执行 `npm run apply-patches` 并验证。
5. 启动并回归验证：

   ```bash
   start-dsh.cmd
   ```

6. 提交更新后的依赖、补丁和 profile 快照。

## 启动 DSH

```cmd
start-dsh.cmd
```

或（确保 `dsh` 在 PATH 中）：

```bash
npm run web
```

## Git 操作

仓库当前默认分支为 `main`，已配置远端：

```bash
git remote -v
# origin  https://github.com/leoncjgjk/dsh-patch.git
```

日常修改后提交并推送：

```bash
git status
git add <文件>
git commit -m "<说明>"
git push
```

认证使用本机 Git Credential Manager，仓库中不保存任何 token 或密钥。
