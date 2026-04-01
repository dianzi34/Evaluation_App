# Organizer 前端 ↔ 后端 API 对照（简表）

> **用途**：告诉前端「某页需要什么数据、调哪个接口」。  
> **字段与类型**：以运行中的 **OpenAPI** 为准，勿与本表逐字对齐当唯一契约。  
> - 本地：`http://localhost:8000/docs`  
> - 机器可读：`http://localhost:8000/openapi.json`  
> 前端封装参考：`frontend/src/api/organizer.ts`。

---

## 通用约定

| 项 | 说明 |
|----|------|
| Base path | 浏览器里 axios 通常已带前缀 `/api`；完整路径形如 `/api/organizer/...` |
| 认证 | Organizer 登录 `POST /api/auth/login`，后续请求头 `Authorization: Bearer <access_token>` |
| 权限 | 以下 `/api/organizer/*` 均需 organizer 角色；401/403 按全局处理 |

---

## 按页面 / 功能对照

| 前端路由（参考） | 需要什么 | API | 要点 |
|------------------|----------|-----|------|
| `/organizer/posters` | 海报列表、筛选、增删改、CSV | `GET/POST /api/organizer/posters`；`PATCH/DELETE /api/organizer/posters/{id}`；`POST /api/organizer/posters/upload`（multipart `file`） | `GET` 支持 `search`、`category`；海报含 `leaderboard_track` 等字段以 OpenAPI 为准 |
| `/organizer/judges` | 评委列表、筛选、增删改、CSV | `GET/POST /api/organizer/judges`；`PATCH/DELETE /api/organizer/judges/{id}`；`POST /api/organizer/judges/upload` | `GET` 支持 `search`、`judge_type`；现场评委主路径为扫码签到领池号 |
| `/organizer/assignments` | 分配列表、统计、自动生成、确认、手动增删、评分窗口 | `GET /api/organizer/assignments`；`GET /api/organizer/assignments/stats`；`POST .../generate`；`POST .../confirm`；`POST .../assignments`（body: poster_id, judge_id）；`DELETE .../assignments/{id}`；`GET/PATCH /api/organizer/settings/evaluation-window` | **Generate** 仅包含已满足 PRD 条件的评委（如已签到、`judge_role`/`account_status` 等）；关闭评分窗口后评委端不可提交 |
| `/organizer/progress` | 每海报分配数、已提交数、红/黄/绿 | `GET /api/organizer/progress` | 可选 `?category=`；**submitted** 只统计已 submit 的评价 |
| `/organizer/leaderboard` | 双榜按分排序、评委数、资格标记 | `GET /api/organizer/leaderboard` | **必填** `track=research` 或 `discovery_seeds`。**总分**均为 external 均分×**70%** + student 均分×**30%**。**Research** 单评委加权：C1×30% + C2×40% + C3×30%。**Discovery+Seeds** 单评委：C1×50% + C3×50%（C2 不计入加权）。列表**仅按总分从高到低**；`rank` 为顺序号（前端可不展示名次）；`evaluation_count` 为已提交评委数；`is_eligible` / `status` 仍按 `min_*` |
| 导出（若页面有按钮） | 评价 CSV、排行榜 CSV | `GET /api/organizer/export/evaluations`；`GET /api/organizer/export/leaderboard?track=...` | 排行榜导出与 JSON **同一套排序与公式**；可选 `category` |

---

## Judge 评分与 `criteria2`

- **Research** 海报：`POST .../draft` / `submit` 必须带 **`criteria2`**（Execution & Rigor）。  
- **Discovery+Seeds** 海报：请求体可**只传** `criteria1`、`criteria3`；后端**不保存** C2（存 `NULL`），排行榜对该赛道也只用 C1/C3 加权。  
- 表结构仍保留 `criteria2` 列：因为 **Research 仍需要**，不能删整列。

---

## 后端已有、前端可按需再接（PRD / 现场）

以下接口在 Swagger 中可查，当前 **仓库内 organizer 页面未必已调用**，需要时再接：

| 场景 | API |
|------|-----|
| 活动人数、Phase2、gap、coverage | `PATCH /api/organizer/settings/activity`；`POST /api/organizer/phase2/trigger`；`GET /api/organizer/coverage`；gap 相关见 `settings` 下路由 |
| 站内消息（发给评委） | `POST /api/organizer/messages`；`GET /api/organizer/messages`；收据明细等见 `/docs` |

---

## 与前端类型不一致时

以 **`/docs` 或 `openapi.json`** 为准，更新 `frontend/src/api/organizer.ts` 中的 TypeScript 类型即可。

---

## 修订

| 日期 | 说明 |
|------|------|
| 2026-03-29 | 初版：Organizer 主流程 + 双榜必填 `track` + 导出说明 |
| 2026-03-29 | 移除 `POST .../judges/{id}/activate`（改由池账号签到） |
