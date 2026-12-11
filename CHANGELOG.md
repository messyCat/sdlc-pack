# Changelog

## 0.1.0

- 建立 feature-development 工作流，覆盖澄清、规格、评审、逐仓开发、PR、CI、跨仓联验、整体验收、按序合并与归档。
- 建立多仓交付清单模板，逐仓记录 base/head/PR/CI/merge SHA 与事件。
- 建立 `spec` CLI，锁定 OpenSpec 2.3.0，提供 init、prepare、check、archive。
- `spec init` 生成项目规格仓库骨架：`project.yaml`、`decisions/`、`deliveries/` 与交付清单模板副本。
- 新增 `spec workspace` 命令，统一业务仓库位置与每需求独立工作树。
- 新增 `spec workspace init`，一次生成项目容器、规格仓库骨架和容器标记。
- 新增 `spec workspace doctor [--strict]`，校验容器标记、目录布局、未登记仓库和未克隆仓库。
- 单仓与多仓使用同一布局，单仓只在 `project.yaml` 登记一个仓库。
- 建立 `sdlc-feature` OpenSpec Schema 源文件与自定义 design 模板。
- 建立 Mac mini self-hosted runner 的业务仓库 CI 模板。
