# Deliveries

每条需求在 `clarify` 阶段复制 Pack 的 `templates/multi-repo-delivery.yaml` 到本目录，文件名与 OpenSpec 变更名相同，如 `order-export.yaml`。变更名只能是小写字母、数字和短横线，需求编号写在文件内的 `requirement_id` 字段。

```bash
spec validate-delivery deliveries/order-export.yaml
```

该文件放在 `openspec/changes/` 之外，变更归档后仍保留，用于恢复、对账和复盘。
