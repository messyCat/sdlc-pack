# Deliveries

每条需求在 `clarify` 阶段复制 Pack 的 `templates/multi-repo-delivery.yaml` 到本目录，文件名与 OpenSpec 变更同名，如 `REQ-001.yaml`。

```bash
spec validate-delivery deliveries/REQ-001.yaml
```

该文件放在 `openspec/changes/` 之外，变更归档后仍保留，用于恢复、对账和复盘。
