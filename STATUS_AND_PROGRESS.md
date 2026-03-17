# 项目整体检查与前后端进度总结

> 检查时间：基于当前代码库静态检查与部分运行假设。  
> 规范依据：`API_AND_DB_SPEC.md`、`BACKEND_TASK_ASSIGNMENT.md`。

---

## 一、已修复的问题

在本次检查中已修复以下问题：

1. **后端 `get_password_hash` 未在模块顶格导入**  
   - **位置**：`backend/app/api/organizer.py`  
   - **问题**：`create_judge`（约 203 行）和 `upload_judges_csv`（约 288 行）中使用了 `get_password_hash`，但仅在 `update_judge` 内部有局部 import，导致创建评委与 CSV 导入时报 `NameError`。  
   - **修复**：在文件顶部增加 `from app.core.security import get_password_hash`，并删除 `update_judge` 内的重复 import。

2. **前端分配页：统计字段与后端不一致**  
   - **位置**：`frontend/src/pages/organizer/OrganizerAssignments.tsx`  
   - **问题**：页面使用 `stats.judges_per_poster`，而后端与 `AssignmentStats` 接口为 `avg_judges_per_poster`、`avg_posters_per_judge`，导致显示为 `undefined`。  
   - **修复**：改为展示 `stats.avg_judges_per_poster` 与 `stats.avg_posters_per_judge`。

3. **前端分配页：Generate 后预览列表错误**  
   - **位置**：同上  
   - **问题**：后端 `POST /assignments/generate` 返回 `{ generated, message }`，前端却把该对象赋给 `generatedAssignments` 并当作 `Assignment[]` 做 `map`，导致预览异常或报错。  
   - **修复**：Generate 成功后改为 `refetch` assignments，用同一份 `assignments` 数据展示列表；移除对 `generatedAssignments` 的依赖，预览与确认后均使用 `assignments`。

4. **评委端评分窗口关闭时的提示**  
   - **位置**：`frontend/src/pages/judge/JudgeEvaluation.tsx`  
   - **问题**：评分窗口关闭后提交会得到 403，前端未做专门提示。  
   - **修复**：在 `submitMutation` 的 `onError` 中识别 403 或 `detail === 'Scoring window is closed'`，使用 `useIonToast` 提示「评分已结束」；并顺带在提交成功后 invalidate `judge-tasks-summary`。

---

## 二、后端进度总览

### 2.1 已实现并符合规范的 API

| 模块 | 端点 | 说明 |
|------|------|------|
| Auth | `POST /api/auth/login` | 登录、JWT、角色返回 |
| Judge | `GET /api/judge/posters` | 当前评委分配的海报列表 |
| Judge | `GET /api/judge/evaluations/{poster_id}` | 获取/回顾单条评价 |
| Judge | `POST /api/judge/evaluations/{poster_id}/draft` | 保存草稿（受评分窗口约束） |
| Judge | `POST /api/judge/evaluations/{poster_id}/submit` | 提交/重交（受评分窗口约束） |
| Judge | `GET /api/judge/me` | 评委信息与签到状态 |
| Judge | `POST /api/judge/checkin` | 评委签到 |
| Judge | `GET /api/judge/tasks/summary` | 未完成任务统计与列表 |
| Organizer | `GET/POST /api/organizer/posters` | 海报列表（含 search、category）+ 新建 |
| Organizer | `PATCH/DELETE /api/organizer/posters/{id}` | 编辑/删除海报 |
| Organizer | `POST /api/organizer/posters/upload` | CSV 批量导入海报 |
| Organizer | `GET/POST /api/organizer/judges` | 评委列表（含 search、judge_type）+ 新建 |
| Organizer | `PATCH/DELETE /api/organizer/judges/{id}` | 编辑/删除评委（含 is_available_for_event） |
| Organizer | `POST /api/organizer/judges/upload` | CSV 批量导入评委 |
| Organizer | `GET/POST/DELETE /api/organizer/assignments` | 分配列表、手动添加、删除 |
| Organizer | `POST /api/organizer/assignments/generate` | 自动分配（仅已签到评委，3 外+2 学） |
| Organizer | `POST /api/organizer/assignments/confirm` | 确认分配 |
| Organizer | `GET /api/organizer/assignments/stats` | 分配统计 |
| Organizer | `GET /api/organizer/progress` | 进度（红/黄/绿，仅已提交） |
| Organizer | `GET /api/organizer/leaderboard` | 排行榜（60% 外+40% 学，completed/in_progress） |
| Organizer | `GET/PATCH /api/organizer/settings/evaluation-window` | 评分窗口开关 |
| Organizer | `GET /api/organizer/export/evaluations` | 导出评价 CSV |
| Organizer | `GET /api/organizer/export/leaderboard` | 导出排行榜 CSV |

### 2.2 数据库与模型

- **表**：`users`（含 `judge_type`、`is_available_for_event`）、`posters`、`evaluations`、`assignments`、`assignment_history`、`poster_scores`、`event_settings`（单行 `evaluation_open`）。
- **业务规则**：自动分配仅从已签到评委中选；评分窗口关闭后 draft/submit 返回 403；允许 resubmit 直至窗口关闭；排行榜与进度只计已提交评价。

### 2.3 与文档的差异/可选项

- **API 文档**：若尚未在 OpenAPI 中补充 `GET /judge/me`、`GET /judge/tasks/summary`、`GET/PATCH settings/evaluation-window`，建议在 `API_AND_DB_SPEC.md` 或 Swagger 中补全。
- **Regenerate**：当前为「清空后重新 generate」；若需单独的「regenerate」语义，可再增加路由或复用现有 generate（已满足多数场景）。

---

## 三、前端进度总览

### 3.1 已实现页面与功能

| 页面/功能 | 路由 | 状态 | 备注 |
|-----------|------|------|------|
| 登录 | `/login` | ✅ | 角色跳转 judge/organizer |
| Judge 工作台 | `/judge/dashboard` | ✅ | 签到卡片、未完成任务卡片、分配海报列表 |
| Judge 评分 | `/judge/evaluation/:posterId` | ✅ | 三项 1–5、评论、草稿本地存储、提交（含 403 提示） |
| Judge 回顾 | `/judge/review/:posterId` | ✅ | 只读已提交评价 |
| Organizer 仪表盘 | `/organizer/dashboard` | ✅ | 入口：Posters / Judges / Assignments / Progress / Leaderboard |
| 海报管理 | `/organizer/posters` | ✅ | 列表、搜索/筛选、增删改、CSV 上传 |
| 评委管理 | `/organizer/judges` | ✅ | 列表、搜索/类型筛选、增删改、CSV 上传、**签到状态（已签到/未签到）** |
| 分配管理 | `/organizer/assignments` | ✅ | 统计、生成→预览→确认、评分窗口开关、手动增删分配 |
| 进度 | `/organizer/progress` | ✅ | 每 5 秒轮询、按 category 筛选、红/黄/绿 |
| 排行榜 | `/organizer/leaderboard` | ✅ | 按 category 筛选、排名与分数展示 |

### 3.2 前端与 API 的对接情况

- Judge：`judgeApi` 已对接 me、checkin、posters、evaluations、draft、submit、tasks/summary；403 与错误提示已处理。
- Organizer：`organizerApi` 已对接 posters、judges、assignments、generate、confirm、stats、progress、leaderboard、evaluation-window、export；分配生成后改为 refetch 列表，统计字段与后端一致。
- 路由与权限：`ProtectedRoute` 按角色控制 judge/organizer 访问。

### 3.3 可选优化（非必须）

- **Progress**：前端类型 `ProgressStatus` 未包含 `category`，若需在列表中展示分类可补上（后端已返回）。
- **Leaderboard**：若后端返回 `status: completed | in_progress`，前端可增加对应标签或样式。
- **评委端草稿**：当前草稿仅存于 Zustand，未与后端 draft 同步；若需跨设备/刷新保留，可增加「保存草稿」按钮调用 `POST .../draft`，并在 403 时做提示。

---

## 四、整体监督与规范符合情况

| 规范项 | 状态 |
|--------|------|
| 每海报 5 评委（3 外+2 学） | ✅ 自动分配逻辑满足 |
| 仅已签到评委参与自动分配 | ✅ `is_available_for_event == True` |
| 迟到评委由管理员手动分配 | ✅ 支持 `POST /assignments` |
| 排行榜 60% external + 40% student | ✅ 后端公式与 poster_scores 一致 |
| 只统计已提交评价（draft 不计） | ✅ progress、leaderboard、export 均按 submitted_at |
| Resubmit 至评分窗口关闭 | ✅ submit 允许覆盖并刷新 submitted_at |
| 评分窗口关闭后禁止 draft/submit | ✅ event_settings + 403 + 前端提示 |
| 评委未完成任务提醒 | ✅ GET /judge/tasks/summary + 工作台卡片 |
| Organizer 可见评委签到状态 | ✅ GET judges 含 is_available_for_event，列表展示 |
| Progress 每 5 秒刷新 | ✅ refetchInterval: 5000 |
| Week 3 增删改与搜索筛选 | ✅ 前后端均已实现 |
| Week 10 导出 | ✅ 导出评价与排行榜 CSV |

---

## 五、建议的后续步骤（可选）

1. **联调与回归**：用测试账号完整走通：登录 → 评委签到 → 分配生成/确认 → 评委评分/重交 → 关闭评分窗口 → 进度/排行榜/导出。
2. **文档**：在 `API_AND_DB_SPEC.md` 中补充 Judge me、tasks/summary、evaluation-window、以及（若未写）export 的请求/响应示例。
3. **测试数据**：确认 `create_test_data.py` 或种子数据中评委的 `judge_type`、海报的 `category` 与前端筛选枚举一致（含 Research/Capstone 等若已加入）。
4. **PWA / 部署**：按时间线做 PWA 配置与 Vercel/Railway 部署，无需新增 API。

---

**总结**：后端核心 API、评分窗口、签到、任务摘要、导出均已实现且与文档一致；前端各页与接口已对接，本次修复了 organizer 的 `get_password_hash`、分配页统计与预览逻辑、以及评委端 403 提示。当前代码库可支撑完整的评委流程与 Organizer 管理/监控/导出流程。
