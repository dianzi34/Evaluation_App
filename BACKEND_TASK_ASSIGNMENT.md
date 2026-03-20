# 后端 API 分工说明

> 共 **14 个 Organizer API**（同学 A 含手动分配 2 个），均在 `backend/app/api/organizer.py`。另见文末「全局与 Judge 端」补充。

**已确认业务规则**（实现时请遵守）：
- 每张海报 **5 个评委**（3 external + 2 student）
- 排行榜只统计 **已 submit** 的评价，draft 不计入；支持 **Completed / In Progress** 两种状态，In Progress 也参与排序但需标注
- 评委 **允许无限次 resubmit**，直到 admin 关闭评分窗口；关闭后任何人不可再改
- Confirm 后仍允许 organizer **手动增/删** 某海报的评委（应对缺席、漏评）

---

## 同学 A：分配模块（6 个）

负责评委-海报的分配关系管理，包含**核心自动分配算法**与**手动分配**。

### 1. GET `/api/organizer/assignments`
**功能**：获取所有分配关系列表  
**状态**：占位（已有路由，需填充逻辑）  
**实现要点**：
- 查询 `assignments` 表，关联 `posters` 和 `users` 表
- 返回时带上 poster 信息（id, title, category）和 judge 信息（id, name, email, judge_type）
- 可选：支持 Query 参数筛选（如 `?poster_id=1` 或 `?judge_id=2`）

**返回示例**：
```json
[
  {
    "id": 1,
    "poster_id": 1,
    "judge_id": 1,
    "is_confirmed": false,
    "assignment_type": "auto",
    "poster": { "id": 1, "title": "AI Project", "category": "AI" },
    "judge": { "id": 1, "name": "John", "email": "john@example.com", "judge_type": "external" }
  }
]
```

---

### 2. POST `/api/organizer/assignments/generate` ⭐核心
**功能**：自动分配评委给海报
**状态**：占位（已有路由，需填充逻辑）
**实现要点**：
- **约束 1**：每张海报 **5 个评委**（**3 external + 2 student**，固定比例）
- **约束 2**：维护**两个独立分配池**，各自均衡，互不干扰：
  - **External 池**：`judge_role='regular'` 且 `account_status='assigned'` 且 `judge_type='external'`，每张海报从此池取 **3 人**
  - **Student 池**：`judge_role='regular'` 且 `account_status='assigned'` 且 `judge_type='student'`，每张海报从此池取 **2 人**
  - 两个池各自贪心均衡（从当前已分配海报数最少的评委里选）
- **约束 3**：backup 评委（`judge_role='backup'`）不进入自动分配池，只能手动补位
- 写入 `assignments` 表，`assignment_type = 'auto'`
- 若已有分配，可选择「清空重新生成」或「报错提示」

**请求示例**（可选）：
```json
{
  "external_per_poster": 3,
  "student_per_poster": 2
}
```

**返回示例**：
```json
{
  "generated": 150,
  "message": "Successfully assigned 5 judges (3 external, 2 student) to each of 30 posters"
}
```

---

### 3. POST `/api/organizer/assignments/confirm`
**功能**：确认分配（锁定当前分配）  
**状态**：占位（已有路由，需填充逻辑）  
**实现要点**：
- 将 `assignments` 表中所有记录的 `is_confirmed` 设为 `True`
- 可选：写入 `assignment_history` 表记录操作日志

**返回示例**：
```json
{ "message": "All assignments confirmed", "confirmed_count": 30 }
```

---

### 4. GET `/api/organizer/assignments/stats`
**功能**：获取分配统计信息  
**状态**：占位（已有路由，需填充逻辑）  
**实现要点**：
- 统计：海报总数、评委总数（含 external/student 分布）、已创建的分配数、平均每海报评委数、平均每评委海报数

**返回示例**：
```json
{
  "total_posters": 6,
  "total_judges": 40,
  "external_judges": 21,
  "student_judges": 19,
  "assignments_made": 30,
  "avg_judges_per_poster": 5.0,
  "avg_posters_per_judge": 3.75
}
```

---

### 5. POST `/api/organizer/assignments` 🆕 手动分配
**功能**：手动为某海报增加一名评委（应对漏评、替补）  
**状态**：需新增路由  
**实现要点**：
- 请求体：`poster_id`, `judge_id`
- 校验：该 judge 未已被分配至该 poster（避免重复）
- 写入 `assignments` 表，`assignment_type = 'manual'`
- 可选：写入 `assignment_history` 记录

**返回**：新创建的 Assignment 对象

---

### 6. DELETE `/api/organizer/assignments/{assignment_id}` 🆕 手动移除
**功能**：手动移除某条分配（评委缺席、回避时用）  
**状态**：需新增路由  
**实现要点**：
- 若该评委已提交评价，是否允许删除由产品决定（建议允许删除分配，已提交的 evaluation 保留用于排名）
- 删除后需同步更新或不影响 leaderboard 计算（leaderboard 按 evaluations 表算）

**返回**：204 No Content 或 `{"message": "Deleted"}`

---

## 同学 B：CSV 导入 + 海报编辑删除（4 个）

负责批量数据导入和海报的增删改。导入后的海报/评委将用于**自动分配**（A）与**排行榜**（C），格式需与当前约定一致。

### 1. POST `/api/organizer/posters/upload`
**功能**：CSV 批量导入海报  
**状态**：占位（已有路由，需填充逻辑）  
**实现要点**：
- 接收 CSV 文件（`multipart/form-data`）
- 解析 CSV，预期列：`title`, `category`, `student_name`
- 校验：**category 必须与 DB 的 PosterCategory 枚举一致**（含 AI、Web Development、Research/Capstone 等若已加入枚举），title 不能为空
- 逐行写入 `posters` 表，自动生成 `qr_code`
- 返回成功数和错误列表

**CSV 示例**：
```csv
title,category,student_name
AI Chatbot,AI,Alice
Web Dashboard,Web Development,Bob
```

**返回示例**：
```json
{
  "imported": 5,
  "errors": [
    { "row": 3, "message": "Invalid category: Unknown" }
  ]
}
```

---

### 2. POST `/api/organizer/judges/upload`
**功能**：CSV 批量导入评委（由 Organizer 填写，非评委本人）  
**状态**：占位（已有路由，需填充逻辑）  
**实现要点**：
- 接收 CSV 文件
- 预期列：**`email`**（发给该评委的**登录账号**，临时邮箱或用户名均可，唯一）、**`name`**、**`judge_type`**（`external` / `student`，必填，由 organizer 填）
- **不要求评委填 NEU 邮箱**；密码统一写死：导入时**一律使用默认密码 `1234`**（hash 后写入），CSV 可不含 password 列
- 校验：`email`/登录名唯一（表内 + 库内不重复）、judge_type 必须是 `external` 或 `student`
- 写入 `users` 表，`role = 'judge'`，**必须写入 `judge_type`**（供分配 3 外+2 学 与 60%/40% 计分）

**CSV 示例**：
```csv
email,name,judge_type
external_judge_1@showcase.local,John Doe,external
student_judge_1@showcase.local,Jane Smith,student
```

**返回示例**：
```json
{
  "imported": 8,
  "errors": []
}
```

---

### 3. PATCH `/api/organizer/posters/{poster_id}` 🆕
**功能**：编辑海报信息  
**状态**：需新增路由  
**实现要点**：
- 接收部分字段（只传要改的）：`title`, `category`, `student_name`
- 查询 poster，若不存在返回 404
- 更新字段，返回更新后的 poster

**请求示例**：
```json
{
  "title": "New Title"
}
```

**返回**：更新后的 Poster 对象

---

### 4. DELETE `/api/organizer/posters/{poster_id}` 🆕
**功能**：删除海报  
**状态**：需新增路由  
**实现要点**：
- 查询 poster，若不存在返回 404
- **若该海报已有已提交的评价（evaluations）**：建议禁止删除并返回 409，或要求前端二次确认后再删（避免影响排行榜与历史数据）
- 删除时需同时删除相关的 **assignments**
- 返回 204 No Content 或 `{"message": "Deleted"}`

---

## 同学 C：监控 + 排行榜 + 评委编辑删除（4 个）

负责进度监控、排行榜计算和评委管理。

### 1. GET `/api/organizer/progress`
**功能**：获取评价进度（实时监控用）  
**状态**：占位（已有路由，需填充逻辑）  
**实现要点**：
- 只统计 **已 submit** 的评价（draft 不计）
- 对每张海报：分配评委数、已提交数；状态：
  - `green`：全部提交（submitted_count == assigned_count）
  - `yellow`：部分提交（0 < submitted_count < assigned_count）
  - `red`：无提交（submitted_count == 0）
- 可选：支持 `?category=AI` 按分类筛选

**返回示例**：
```json
[
  {
    "poster_id": 1,
    "poster_title": "AI Chatbot",
    "category": "AI",
    "assigned_judges": 5,
    "submitted_count": 4,
    "status": "yellow"
  },
  {
    "poster_id": 2,
    "poster_title": "Web App",
    "category": "Web Development",
    "assigned_judges": 5,
    "submitted_count": 5,
    "status": "green"
  }
]
```

---

### 2. GET `/api/organizer/leaderboard`
**功能**：获取排行榜（动态、按总分排名）
**状态**：占位（已有路由，需填充逻辑）
**实现要点**：
- **只统计已 submit 的 evaluation**（`submitted_at IS NOT NULL`），draft 不计入
- **评分公式**（按 `judge_type` 分组计算，共 4 步）：
  1. 单评委加权分 = `criteria1×30% + criteria2×40% + criteria3×30%`（对应 Significance / Execution / Presentation）
  2. **External 平均分** = 该 poster 所有 `judge_type='external'` 且已提交评价的加权分平均值
  3. **Student 平均分** = 该 poster 所有 `judge_type='student'` 且已提交评价的加权分平均值
  4. **总分 = External 平均分 × 60% + Student 平均分 × 40%**
- 未满额（external 不足 3 人 或 student 不足 2 人）时：按已提交的该类评委平均算，标注 **`status: "in_progress"`**；两类均满额则为 **`status: "completed"`**
- **In Progress 也参与排序**，仅通过 `status` 字段区分展示
- 按总分降序；可选 `?category=AI`；可选写入 `poster_scores` 缓存

**返回示例**：
```json
[
  {
    "rank": 1,
    "poster_id": 3,
    "title": "Best Project",
    "category": "AI",
    "student_name": "Alice",
    "overall_score": 4.52,
    "external_avg_score": 4.6,
    "student_avg_score": 4.4,
    "evaluation_count": 5,
    "status": "completed"
  },
  {
    "rank": 2,
    "poster_id": 1,
    "title": "Good Project",
    "category": "Web Development",
    "student_name": "Bob",
    "overall_score": 4.21,
    "external_avg_score": 4.3,
    "student_avg_score": 4.1,
    "evaluation_count": 4,
    "status": "in_progress"
  }
]
```

---

### 3. PATCH `/api/organizer/judges/{judge_id}` 🆕
**功能**：编辑评委信息  
**状态**：需新增路由  
**实现要点**：
- 接收部分字段：`name`, `judge_type`, `is_active`, `password`（可选）
- 若修改 password，需重新 hash
- 返回更新后的 User 对象

**请求示例**：
```json
{
  "name": "New Name",
  "judge_type": "student"
}
```

---

### 4. DELETE `/api/organizer/judges/{judge_id}` 🆕
**功能**：删除评委
**状态**：需新增路由
**实现要点**：
- 查询 judge，若不存在返回 404
- **建议**：若该评委已有评价，禁止删除或仅设 `is_active = False`（软删除）
- 删除时需同时删除相关的 assignments
- 返回 204 或 `{"message": "Deleted"}`

---

### 5. POST `/api/organizer/judges/{judge_id}/activate` 🆕 激活 Backup 评委
**功能**：激活 backup 评委，生成登录二维码，按类型补位
**状态**：需新增路由
**实现要点**：
- 校验目标 judge 的 `judge_role='backup'`，否则返回 400
- Backup 评委在预录入时已绑定 `judge_type`，激活时**不需要重新指定类型**，直接按原有 `judge_type` 处理
- 激活操作：`account_status='assigned'`、`is_available_for_event=True`、`token_version += 1`
- 生成 JWT 编入登录 URL 返回；旧二维码因 `token_version` 递增自动失效
- 激活后该评委进入**对应类型的手动分配池**，由 Organizer 通过 `POST /api/organizer/assignments` 手动补位：
  - `judge_type='external'` → 补 external 缺口（某海报已有的 external 不足 3 人时使用）
  - `judge_type='student'` → 补 student 缺口（某海报已有的 student 不足 2 人时使用）

**返回示例**：
```json
{
  "message": "Backup judge activated",
  "user_id": 12,
  "judge_type": "external",
  "qr_login_url": "https://<frontend>/qr-login?token=<jwt>"
}
```

**Error**：
- 400: `{"detail": "Judge is not a backup or is already active"}`
- 404: `{"detail": "Judge not found"}`

---

## 补充说明

### 需要新增/修改的 Schema

**`backend/app/schemas/user.py`**：
- `UserCreate` 增加：
  - `judge_type: Literal["external", "student"] | None = None`
  - `judge_role: Literal["regular", "backup"] = "regular"`
  - `account_status: Literal["available", "standby", "assigned", "disabled"] = "available"`
- `User` 响应增加：
  - `judge_type: str | None = None`
  - `judge_role: str = "regular"`
  - `account_status: str = "available"`
  - `checkin_phone: str | None = None`

**可选新增 `backend/app/schemas/assignment.py`**：
- `AssignmentResponse`：包含 poster 和 judge 的嵌套信息（judge 对象需含 `judge_type`，用于前端区分显示）

### 代码位置

- 所有 API：`backend/app/api/organizer.py`
- Models：`backend/app/models/`（需迁移新增字段：`judge_role`、`account_status`、`token_version`、`checkin_phone`）
- Schemas：`backend/app/schemas/`（按上述补充）

### 测试数据

实际评委规模：external ~25 人（目前 21 人已报名），student ~20 人，共约 45 人。

**账号池初始化建议**：预生成 60 个账号（35 external + 25 student），命名规范：
- External：`externalJudge01@showcase.local` ～ `externalJudge35@showcase.local`
- Student：`studentJudge01@showcase.local` ～ `studentJudge25@showcase.local`
- 初始状态：`account_status='available'`、`judge_role='regular'`、`is_available_for_event=False`

数据库里已有旧测试数据（8 个评委、6 张海报、24 条分配），新增字段迁移后需重新 seed 或适配旧数据。

---

## 全局与 Judge 端（需与 organizer 联调）

以下由后端整体约定，实现时可分配给同一人或与前端协调。

### 评分窗口（比赛截止）

- **需求**：Admin 关闭评分窗口后，任何人不得再保存 draft、submit 或 resubmit。
- **实现建议**：
  - 新增全局配置（如表 `settings` 或环境/DB 中单条配置）：`evaluation_open: bool`，默认 `True`。
  - **Organizer**：提供 `PATCH /api/organizer/settings/evaluation-window`（或类似）置为关闭；或简单用一个 GET + PATCH 读/写「评分是否开放」。
  - **Judge API**（`backend/app/api/judge.py`）：在 `draft`、`submit` 前校验 `evaluation_open === true`，否则返回 403 并提示「评分已结束」。

### Resubmit（评委提交后修改）

- **需求**：评委可无限次 resubmit（更新已提交的评价），直到评分窗口关闭。
- **实现**：Judge 端 `POST .../submit` 若该 (poster_id, judge_id) 已有 `submitted_at` 非空，则视为 resubmit，更新内容并刷新 `submitted_at`（或 `updated_at`）；同样受上述「评分窗口」校验约束。

### 评委未完成任务（提醒系统用）

- **需求**：前端弹窗提醒「还有未完成的任务」，需知道未提交数量与列表。
- **实现**：在 **Judge API** 新增 `GET /api/judge/tasks/summary`（或 `/api/judge/my-summary`）：
  - 返回：`assigned_count`（当前被分配的海报数）、`submitted_count`（已提交数）、`pending_poster_ids` 或 `pending_list`（未提交的海报 id/简要信息）。
  - 前端轮询此接口，当 `submitted_count < assigned_count` 时弹窗并引导至未完成列表。

---

## 联调建议

### 阶段一：已有功能联调（当前优先）

1. **同学 B**：确认 PATCH/DELETE posters 与 judges 已通；CSV 上传校验 `judge_type` 必填
2. **同学 A**：验证 `generate` 按两个独立池（external 取 3、student 取 2）正确分配；测试手动补位 `POST /assignments`
3. **同学 C**：leaderboard 计分按 `judge_type` 分组（先算 external avg、再算 student avg）；返回含 `status: completed | in_progress`；progress 红/黄/绿只计 `submitted_at IS NOT NULL`
4. **全局**：评分窗口开关 → Judge 端 draft/submit 403 提示 → resubmit 覆盖 → `GET /judge/tasks/summary` 轮询，整体走通后前后端回归
5. 每完成一个 API，在 `http://localhost:8000/docs` 验证入参与响应结构

### 阶段二：现场签到新流程（Week 9 前完成）

6. **DB 迁移优先**：补写 Alembic 迁移脚本（`judge_role`、`account_status`、`token_version`、`checkin_phone`），`alembic upgrade head` 通过后再开发新端点
7. **账号池 seed**：运行 `seed_account_pool.py`（或更新 `create_test_data.py`），生成 60 个初始账号，验证 `account_status='available'`、`judge_type` 分布正确（35 external + 25 student）
8. **`POST /api/checkin`**（无需 Bearer）：按 `judge_type` 加行锁取号 → 更新状态 → 生成 JWT（含 `token_version`）→ 返回 QR URL；并发测试：同时两人签到同类型不能拿到同一账号
9. **`GET /api/auth/qr-login`**（无需 Bearer）：解码 JWT → 校验 `token_version` 与 DB 一致 → 返回标准 access_token；用旧 token（token_version 不匹配）测试应返回 401
10. **`POST /api/organizer/judges/{id}/activate`**：激活 backup → `token_version += 1` → 返回新 QR URL；验证旧 QR 已失效
11. **前端对接**：`CheckinPage` 提交后展示二维码 → `QrLoginPage` 扫码自动登录跳转打分页；`api/auth.ts` 的 checkin/qr-login 调用不挂 Bearer 拦截器

### 阶段三：PWA 离线（Week 7）

12. **前端**：Vite PWA 插件配置 Service Worker；草稿写入 IndexedDB；网络恢复后按队列依次调 `POST .../draft` 或 `POST .../submit`；若 `evaluation_open=False` 则提示「评分已关闭，本地数据无法同步」

---
