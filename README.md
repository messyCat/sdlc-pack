# sdlc-pack

软件研发领域的 Kettu 工作流与 OpenSpec 规格资产。它管理流程、模板、门禁和校验，项目代码仍留在各自的业务仓库，项目规格留在项目 Spec 仓库。

## 组成

| 路径 | 用途 |
| --- | --- |
| `pack.yaml` | Pack 清单、兼容版本与入口 |
| `workflows/feature-development/` | Kettu 导入的 `workflow.yaml` 与说明 |
| `providers/openspec/` | 锁定 OpenSpec 版本的 `spec` CLI 实现 |
| `openspec-schemas/sdlc-feature/` | 经过验证的 Schema 与模板源文件 |
| `templates/multi-repo-delivery.yaml` | 一条需求涉及多个业务仓库时的交付清单 |
| `templates/github-actions/ci.yml` | Mac mini self-hosted runner 的业务仓库 CI |

## 安装

需要 Node.js 22.20.0 或更高版本。

```bash
git clone git@github.com:messyCat/sdlc-pack.git
cd sdlc-pack
npm install
npm install --global --install-links .
spec --version
```

安装后 `spec` 自带锁定版本的 OpenSpec，项目内无需另装全局 `openspec`。升级 OpenSpec 时修改 `package.json` 与 `pack.yaml` 中的版本，重新安装并完成回归。

`npm install --global --install-links` 安装的是副本，Pack 更新后需要重新执行一次安装，`spec` 才会使用新版本。开发阶段可以用 `npm link` 指向工作副本。

## 初始化项目 Spec 仓库

```bash
cd <project-spec-repo>
spec init
spec prepare order-export
spec check order-export
```

`spec init` 只在缺失时创建 `openspec/`，并从 Pack 复制 `sdlc-feature` Schema。若项目已有同名 Schema 且内容不同，命令会报错并要求先审阅差异。

它同时补齐项目规格仓库骨架：`project.yaml`、`decisions/`、`deliveries/` 和 `templates/multi-repo-delivery.yaml`。已存在的文件不会被覆盖。

## 校验多仓交付清单

```bash
spec validate-delivery deliveries/order-export.yaml
spec validate-delivery templates/multi-repo-delivery.yaml --structure-only
```

校验仓库依赖、合并顺序、循环依赖，以及在合并阶段检查批准记录是否覆盖全部仓库与 SHA。`--structure-only` 用于检查模板本身的依赖和顺序，不要求填写真实字段。

## 工作区

项目容器内规格仓库与业务仓库平级，`project.yaml` 的 `workspace` 定义位置：

```yaml
workspace:
  root: ..
  repos: repos
  runs: runs
  worktrees: .worktrees
```

```bash
spec workspace init catchcat              # 首次创建项目容器与规格仓库
spec workspace clone
spec workspace status
spec workspace path api
spec workspace worktree order-export api --base main
spec workspace doctor                     # 校验容器标记、目录和已登记仓库
spec workspace doctor --strict            # 未克隆的已登记仓库也按错误处理
```

`spec workspace init` 生成 `repos/`、`runs/`、`<name>-specs/` 和容器标记 `.sdlc-workspace.yaml`，并在规格仓库内执行 `spec init`。目录非空时拒绝执行。容器本身不是 Git 仓库，标记和 `project.yaml` 共同约束仓库位置。

业务仓库不进规格仓库，避免嵌套 Git 仓库污染提交。每个需求在 `runs/<change>/.worktrees/<repo-id>` 使用独立工作树，主检出保持目标分支。单仓项目同样使用这个布局，`project.yaml` 只登记一个仓库。

## 导入 Kettu

导入 `workflows/feature-development/workflow.yaml` 这个文件，填入固定 commit 的 raw URL。导入后运行一次演练，确认人工审批与返工出口可用。Pack 更新不会热加载到已有 Run，需要重新导入并批准。

## 发布规则

Pack 通过 Pull Request 发布，运行中的需求固定 Pack commit。`pack.yaml` 的版本、`package.json` 的 OpenSpec 版本和实际回归结果必须一致。

## 当前范围

首版只包含 `feature-development`。`bug-fix` 与 `technical-design` 工作流、角色 Skill、JSON 契约校验和评测样本在试点通过后补齐。在此之前，`pack.yaml` 不声明这些入口。

## 三类仓库

| 仓库 | 示例 | 何时新建 |
| --- | --- | --- |
| Pack 仓库 | `messyCat/sdlc-pack` | 新增领域工作流时 |
| 项目规格仓库 | `messyCat/catchcat-specs` | 每个新项目一个，用 `spec init` 初始化 |
| 业务代码仓库 | `messyCat/catchcat-api` | 项目代码所在仓库，一条需求可跨多个 |

新项目不要复制 Pack 仓库。`spec init` 从已安装的 Pack 生成项目规格骨架，Pack 升级通过 `spec sync-schema` 显式同步。
