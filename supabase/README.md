# Galaxy New Year · Supabase 分享后端部署清单

本项目复用已有的 Supabase 项目 `yxgmtvwrhcrcleyajaux`（配置位于 `src/config/supabase.js`），但在数据库表、事务 RPC、私有 Storage 桶与 Edge Function 命名上与 `galaxy-birthday-cake`（`tree-share-*` / `tree_share_*`）**完全隔离**。

## 独立资源清单

- 数据表：`public.newyear_share_capacity`、`public.newyear_share_quota`、`public.newyear_shares`、`public.newyear_share_sessions`、`public.newyear_share_objects`、`public.newyear_share_object_refs`、`public.newyear_share_cleanup`、`public.newyear_share_revoked_targets`
- 事务 RPC：`public.newyear_share_transaction(p_action text, p_input jsonb)`
- 私有 Storage 桶：`newyear-share-photos`（仅允许 `image/jpeg`，单文件上限 300 KiB）
- Edge Function：`newyear-share`（`verify_jwt: false`，内部校验匿名浏览器凭证与 `newyear_shares` 权限）

## 维护与部署步骤

1. **数据库与私有桶**：若需在新项目重建，在 Supabase SQL Editor 执行 [newyear-share.sql](./newyear-share.sql)。
2. **审计 Storage 策略**：确认 `storage.objects` 中没有允许 `anon`/`authenticated` 通配读写 `newyear-share-photos` 的既有策略。
3. **部署 Edge Function**：部署 `supabase/functions/newyear-share/`（`index.ts`、`handler.mjs`、`validation.mjs`），确保 **Verify JWT with legacy secret** 为关闭状态。
4. **最小线上冒烟验证**：验证 `begin -> upload -> finish -> read -> revoke`（含 4 位 `blessing.age: "2027"`），确认返回 `/newyear-share-photos/` 签名链接且清理正常后再推送 GitHub Pages。
