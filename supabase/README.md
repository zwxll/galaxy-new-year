# Galaxy New Year · Supabase 分享后端部署清单

本项目复用已有的 Supabase 项目 `yxgmtvwrhcrcleyajaux`（配置位于 `src/config/supabase.js`），与 `galaxy-birthday-cake` 共用同一套存储桶、数据表与 Edge Function（已升级支持 4 位新年年份，如 `2027`）。

## 复用资源清单

- 数据表：`public.tree_share_capacity`、`public.tree_share_quota`、`public.tree_shares`、`public.tree_share_sessions`、`public.tree_share_objects`、`public.tree_share_object_refs`、`public.tree_share_cleanup`、`public.tree_share_revoked_targets`
- 事务 RPC：`public.tree_share_transaction(p_action text, p_input jsonb)`
- 私有 Storage 桶：`tree-share-photos`（仅允许 `image/jpeg`，单文件上限 300 KiB）
- Edge Function：`tree-share`（`verify_jwt: false`，内部校验匿名浏览器凭证与 `tree_shares` 权限）

## 维护与部署步骤

1. **数据库与私有桶**：若需在新项目重建，在 Supabase SQL Editor 执行 [tree-share.sql](./tree-share.sql)。
2. **审计 Storage 策略**：确认 `storage.objects` 中没有允许 `anon`/`authenticated` 通配读写 `tree-share-photos` 的既有策略。
3. **部署 Edge Function**：部署 `supabase/functions/tree-share/`（`index.ts`、`handler.mjs`、`validation.mjs`），确保 **Verify JWT with legacy secret** 为关闭状态。
4. **最小线上冒烟验证**：验证 `begin -> finish -> read -> revoke`（含 4 位 `blessing.age: "2027"`），确认返回与清理正常后再推送 GitHub Pages。
