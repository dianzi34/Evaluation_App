# API 与数据库规范总结

> 本文档用于前后端并行开发：约定 API 与 JSON 格式，并对照上届（Group 3 Proposal PDF）需求检查数据库与接口是否满足。  
> **项目时间线**：Feb 11 - Apr 23, 2026（10 周）；部署：Frontend Vercel，Backend Railway。

---

## 项目时间线与功能对照（按官方 spec）

| 周 | 目标 | 对应 API / 功能 |
|----|------|------------------|
| **Week 1** | Project Setup & Architecture | 已有：仓库、前后端、DB、JWT、Docker |
| **Week 2** | Judge Core Features | 已有：login、分配海报、评价表单、草稿/提交、只读回顾 |
| **Week 3** | Organizer Backend | CSV 上传、**Manual add/edit/delete**、**Search and filter** |
| **Week 4** | Auto-Assignment | generate、preview（GET assignments）、confirm、**regenerate**、stats |
| **Week 5** | Monitoring & Leaderboard | progress（红/黄/绿）、**每 5 秒轮询**、leaderboard、按 category |
| **Week 6** | Deploy + Testing | 部署、导入测试数据、可用性测试 |
| **Week 7** | Optimization | PWA、性能、错误处理（无新 API） |
| **Week 8** | Documentation | README、API 文档、Demo 视频 |
| **Week 9** | Production Prep | 真实数据导入、**生成/打印 QR 码海报**、发放链接与说明 |
| **Week 10** | Roadshow | 现场支持、**数据备份与导出结果** |

---

## API 是否已全？还缺哪些？

**结论**：按官方 Core Features + 时间线，**现有路由**可覆盖大部分需求，但需：  
1）**实现 8 个占位端点**；  
2）**新增** 编辑/删除（Week 3 必须）、搜索筛选（Week 3）、导出（Week 10）、以及可选 QR 与 regenerate 相关约定。

### 已存在且已实现的 API（9 个）— 无需新增

| 模块 | 方法 | 路径 | 说明 |
|------|------|------|------|
| Auth | POST | `/api/auth/login` | 登录 |
| Judge | GET | `/api/judge/posters` | 我分配到的海报列表 |
| Judge | GET | `/api/judge/evaluations/{poster_id}` | 某海报我的评价（含草稿/已提交） |
| Judge | POST | `/api/judge/evaluations/{poster_id}/draft` | 保存草稿 |
| Judge | POST | `/api/judge/evaluations/{poster_id}/submit` | 提交评价 |
| Organizer | GET | `/api/organizer/posters` | 所有海报 |
| Organizer | POST | `/api/organizer/posters` | 新建海报 |
| Organizer | GET | `/api/organizer/judges` | 所有评委 |
| Organizer | POST | `/api/organizer/judges` | 新建评委 |

### 已存在但仅占位、需实现逻辑的 API（4 个，同学 B/C）

| 方法 | 路径 | 功能 |
|------|------|------|
| POST | `/api/organizer/posters/upload` | CSV 批量导入海报 |
| POST | `/api/organizer/judges/upload` | CSV 批量导入评委 |
| GET | `/api/organizer/progress` | 实时进度（每海报已评/未评，红黄绿） |
| GET | `/api/organizer/leaderboard` | 排行榜（60% external + 40% student，可按 category） |

分配相关 6 个接口（GET/POST generate/confirm/stats、手动 POST、DELETE）**已由同学 A 实现**。

### 按时间线必须新增的 API（Week 3：Manual add/edit/delete + Search）

**Week 3 明确要求**：Manual add/edit/delete、Search and filter。

| 方法 | 路径 | 功能 |
|------|------|------|
| PATCH | `/api/organizer/posters/{poster_id}` | 编辑海报（title、category、student_name） |
| DELETE | `/api/organizer/posters/{poster_id}` | 删除海报 |
| PATCH | `/api/organizer/judges/{judge_id}` | 编辑评委（name、password、judge_type、account_status、judge_role） |
| DELETE | `/api/organizer/judges/{judge_id}` | 删除评委 |

**Search and filter**（不一定要新路由，用 Query 参数即可）：

| 方法 | 路径 | Query 参数 | 说明 |
|------|------|------------|------|
| GET | `/api/organizer/posters` | `search=`, `category=` | 按关键词（title/student_name）、按 category 筛选 |
| GET | `/api/organizer/judges` | `search=`, `judge_type=` | 按关键词（name/email）、按 external/student 筛选 |

### 按时间线建议新增的 API（Week 4 / Week 9 / Week 10）

| 方法 | 路径 | 功能 | 对应周 |
|------|------|------|--------|
| POST | `/api/organizer/assignments/regenerate` 或复用 `generate` | 重新生成分配（先清空再生成，或 overwrite）；Week 4「Confirm and regenerate options」 | Week 4 |
| GET | `/api/organizer/export/evaluations` | 导出全部评价为 CSV（数据备份、结果导出） | Week 10 |
| GET | `/api/organizer/export/leaderboard` | 导出排行榜为 CSV | Week 10 |
| GET | `/api/organizer/posters/{poster_id}/qr` | 返回海报 QR 码图片或可打印 URL（Week 9「Generate and print QR code posters」）；若前端用 `qr_code` 自己生成则可不做 | Week 9 可选 |

### 可选优化 API（非必须）

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/judge/evaluations` | 一次返回当前评委的所有评价，便于「Review submitted evaluations」列表；也可前端按分配海报逐个调 `GET .../evaluations/{poster_id}`。 |

### 前端行为约定（无新 API）

- **Week 5**：Completion Status 每 **5 秒** 自动刷新 → 前端轮询 `GET /api/organizer/progress`，间隔 5s。
- **PWA**：前端配置与 build，无需后端新接口。

---

**总结**：  
- **已实现**：同学 A 的 6 个 assignment 接口（GET/POST generate/confirm/stats、手动 POST、DELETE）。  
- **占位需实现**：CSV 上传×2、progress、leaderboard（同学 B/C 周末完成）。  
- **必须新增**：4 个（PATCH/DELETE posters、PATCH/DELETE judges）；GET posters/judges 增加 `search`、`category`、`judge_type` 等 Query。  
- **建议新增**：导出（evaluations、leaderboard CSV）；regenerate 可复用 `POST .../assignments/generate` 或单独 `regenerate`；QR 可按需单端点或前端生成。

### 完整 API 清单（按时间线）

| 方法 | 路径 | 状态 | 对应周 |
|------|------|------|--------|
| POST | `/api/auth/login` | ✅ 已实现 | W1 |
| POST | `/api/checkin` | ❌ 需新增（公开端点，无需 Bearer） | W9 |
| GET | `/api/auth/qr-login` | ❌ 需新增（二维码扫码自动登录） | W9 |
| POST | `/api/organizer/judges/{id}/activate` | ❌ 需新增（激活 backup 评委） | W9 |
| GET | `/api/judge/posters` | ✅ 已实现 | W2 |
| GET | `/api/judge/evaluations/{poster_id}` | ✅ 已实现 | W2 |
| POST | `/api/judge/evaluations/{poster_id}/draft` | ✅ 已实现 | W2 |
| POST | `/api/judge/evaluations/{poster_id}/submit` | ✅ 已实现 | W2 |
| GET | `/api/organizer/posters` | ✅ 已实现（需加 Query: search, category） | W2/W3 |
| POST | `/api/organizer/posters` | ✅ 已实现 | W2 |
| **PATCH** | **`/api/organizer/posters/{poster_id}`** | ❌ 需新增 | W3 |
| **DELETE** | **`/api/organizer/posters/{poster_id}`** | ❌ 需新增 | W3 |
| POST | `/api/organizer/posters/upload` | 🔲 占位需实现 | W3 |
| GET | `/api/organizer/judges` | ✅ 已实现（需加 Query: search, judge_type；响应含 judge_type） | W2/W3 |
| POST | `/api/organizer/judges` | ✅ 已实现（建议请求/响应含 judge_type） | W2 |
| **PATCH** | **`/api/organizer/judges/{judge_id}`** | ❌ 需新增 | W3 |
| **DELETE** | **`/api/organizer/judges/{judge_id}`** | ❌ 需新增 | W3 |
| POST | `/api/organizer/judges/upload` | 🔲 占位需实现（同学 B） | W3 |
| GET | `/api/organizer/assignments` | ✅ 已实现（同学 A） | W4 |
| POST | `/api/organizer/assignments` | ✅ 已实现（同学 A，手动添加） | W4 |
| POST | `/api/organizer/assignments/generate` | ✅ 已实现（同学 A） | W4 |
| POST | `/api/organizer/assignments/confirm` | ✅ 已实现（同学 A） | W4 |
| GET | `/api/organizer/assignments/stats` | ✅ 已实现（同学 A） | W4 |
| DELETE | `/api/organizer/assignments/{assignment_id}` | ✅ 已实现（同学 A，手动移除） | W4 |
| GET | `/api/organizer/progress` | 🔲 占位需实现（同学 C） | W5 |
| GET | `/api/organizer/leaderboard` | 🔲 占位需实现（同学 C） | W5 |
| **GET** | **`/api/organizer/export/evaluations`** | ❌ 需新增 | W10 |
| **GET** | **`/api/organizer/export/leaderboard`** | ❌ 需新增 | W10 |
| GET | `/api/organizer/posters/{poster_id}/qr` | 可选（或前端用 qr_code 生成） | W9 |

---

## 一、当前同学已完成的实现概览

### 1.1 后端（FastAPI）

| 模块 | 完成度 | 说明 |
|------|--------|------|
| **认证** | 100% | 登录、JWT、角色校验 |
| **Judge API** | 100% | 分配海报列表、获取/保存草稿、提交评价 |
| **Organizer API** | 分配模块已完成，其余待 B/C 合并 | 同学 A：6 个 assignment 接口已实现；同学 B：posters/judges 上传、PATCH/DELETE poster；同学 C：progress、leaderboard、PATCH/DELETE judge |

**已实现端点（15 个）**  
- `POST /api/auth/login`  
- `GET /api/judge/posters`、`GET /api/judge/evaluations/{poster_id}`、`POST .../draft`、`POST .../submit`  
- `GET /api/organizer/posters`、`POST /api/organizer/posters`  
- `GET /api/organizer/judges`、`POST /api/organizer/judges`  
- `GET /api/organizer/assignments`、`POST /api/organizer/assignments`（手动）、`POST .../assignments/generate`、`POST .../assignments/confirm`、`GET .../assignments/stats`、`DELETE /api/organizer/assignments/{id}`  

**仅占位、待 B/C 实现的端点（6 个）**  
- `POST /api/organizer/posters/upload`、`POST /api/organizer/judges/upload`  
- `GET /api/organizer/progress`、`GET /api/organizer/leaderboard`  
- `PATCH/DELETE /api/organizer/posters/{id}`、`PATCH/DELETE /api/organizer/judges/{id}`（需新增路由）  

### 1.2 数据库

- 表结构已设计并迁移：`users`, `posters`, `evaluations`, `assignments`, `assignment_history`, `poster_scores`  
- 测试数据已写入（organizer、judges、posters、assignments）  
- 评委类型（external/student）、评分标准（3 项 1–5 分）、唯一约束等已按文档设计  

### 1.3 前端

- 项目结构、路由、Judge/Organizer 页面骨架已有  
- 与后端 API 的对接和联调尚未完成  

---

## 二、API 总结与 JSON 约定（前后端契约）

**Base URL**: `http://localhost:8000`（开发环境）  
**前缀**: `/api`  
**认证**: `Authorization: Bearer <access_token>`

---

### 2.1 认证 Auth

> **两套登录流程并存**，现有流程完全不动：
> - **老流程**（不变）：Organizer 在后台创建账号 → 评委用邮箱 + 密码登录 `POST /api/auth/login`
> - **新流程**（新增）：评委现场扫对应类型的签到二维码（或选择身份）→ 填姓名 + 手机号 → 系统从**对应 `judge_type` 的账号池**中分配账号 → 生成个人登录二维码 → 评委扫码自动登录，见 `POST /api/checkin` + `GET /api/auth/qr-login`
>
> **账号池按 `judge_type` 分开预生成**：external 账号（`externalJudge01@showcase.local` ~ `externalJudge35@showcase.local`）与 student 账号（`studentJudge01@showcase.local` ~ `studentJudge25@showcase.local`）在创建时即绑定类型，签到时系统只在匹配类型的池中取号。

#### POST `/api/auth/login`（老流程，保留）

**Request (JSON)**
```json
{
  "email": "string (required, email format)",
  "password": "string (required)"
}
```

**Response 200**
```json
{
  "access_token": "string",
  "token_type": "bearer",
  "user_id": 1,
  "role": "judge | organizer"
}
```

**Error**
- 401: `{"detail": "Incorrect email or password"}`
- 403: `{"detail": "Inactive user"}`

---

#### POST `/api/checkin`（新流程：现场签到，**无需 Bearer Token**）

评委到场后扫签到二维码（或在签到页选择身份）进入此流程。系统根据 `judge_type` 从**对应类型的账号池**（`account_status='available'` 且 `judge_type` 匹配 且 `judge_role='regular'`）中分配账号，写入姓名与手机号，并生成含 JWT 的登录二维码链接。

**现场签到入口建议（二选一）**：
- **方案 A（双入口二维码）**：签到台摆两个二维码——External Judge 扫左边、Student Judge 扫右边，二维码 URL 已编码 `type=external` / `type=student`，前端读取后自动填入 `judge_type`，无需评委手动选择。
- **方案 B（单入口 + 下拉）**：签到页显示下拉选择「External Judge / Student Judge」，由评委自行选择后提交。

**Request (JSON)**
```json
{
  "name": "string (required)",
  "phone": "string (required, max 20 chars)",
  "judge_type": "external | student (required)"
}
```

**Response 200**
```json
{
  "message": "Check-in successful",
  "user_id": 5,
  "judge_type": "external",
  "qr_login_url": "https://<frontend>/qr-login?token=<jwt>"
}
```
- `qr_login_url`：前端将此 URL 编码为二维码展示给评委扫码，token 内含 `user_id` 与 `token_version`。

**Error**
- 409: `{"detail": "No available external accounts in pool"}` 或 `"No available student accounts in pool"`（对应类型账号池已耗尽）
- 422: 参数校验失败（含 `judge_type` 不合法）

**后端实现要点**：
1. 从 `users` 中取一条 `account_status='available'`、`judge_type=<传入值>`、`judge_role='regular'` 的记录（加行锁防并发重复分配）
2. 更新该用户：`checkin_phone=phone`、`name=name`、`account_status='assigned'`、`is_available_for_event=True`、`token_version += 1`
3. 生成 JWT（payload 含 `user_id`、`token_version`、`role='judge'`），编入 URL 返回

---

#### GET `/api/auth/qr-login`（新流程：二维码扫码自动登录，**无需 Bearer Token**）

评委扫描登录二维码后，前端携带 token 参数访问此端点，验证后直接完成登录。

**Query**
- `token`: JWT 字符串（从二维码 URL 中取得）

**Response 200**
```json
{
  "access_token": "string",
  "token_type": "bearer",
  "user_id": 5,
  "role": "judge"
}
```

**Error**
- 401: `{"detail": "Invalid or expired QR token"}`（token 签名错误、已过期，或 `token_version` 不匹配——说明二维码已被重新生成，旧二维码失效）

**后端实现要点**：
1. 解码 JWT，取出 `user_id` 与 `token_version`
2. 查询 `users` 表，校验 `token_version` 与数据库一致（防旧二维码重放）
3. 校验通过后生成标准 access_token 返回，前端存入 Zustand 并跳转打分页

---

### 2.2 Judge 端（需 Bearer Token，且 role=judge）

#### GET `/api/judge/posters`

**Response 200**  
```json
[
  {
    "id": 1,
    "title": "string",
    "category": "AI | Web Development | Mobile App | Data Science | Cybersecurity | Game Development | UX/UI Design | Other",
    "student_name": "string",
    "qr_code": "string (uuid)",
    "created_at": "ISO 8601 datetime"
  }
]
```

#### GET `/api/judge/evaluations/{poster_id}`

**Response 200**  
- 有评价：返回 Evaluation 对象（见下）  
- 无评价：`null`  

#### POST `/api/judge/evaluations/{poster_id}/draft`

**Request (JSON)**  
```json
{
  "criteria1": 1,
  "criteria2": 1,
  "criteria3": 1,
  "comments": "string | null",
  "criteria_details": {} | null
}
```  
- `criteria1/2/3`: 1–5 整数，必填  
- `comments`、`criteria_details` 可选  

**Response 200**  
```json
{ "message": "Draft saved" }
```

#### POST `/api/judge/evaluations/{poster_id}/submit`

**Request (JSON)**  
同 draft（同上）  

**Response 200**  
返回完整 Evaluation 对象（见下）。提交后不可再改。

**Evaluation 对象（响应用）**  
```json
{
  "id": 1,
  "poster_id": 1,
  "judge_id": 1,
  "criteria1": 3,
  "criteria2": 4,
  "criteria3": 5,
  "criteria_details": {} | null,
  "comments": "string | null",
  "submitted_at": "ISO 8601 datetime | null",
  "created_at": "ISO 8601 datetime",
  "updated_at": "ISO 8601 datetime"
}
```  
- `submitted_at === null` 表示草稿；非 null 表示已提交。

---

### 2.3 Organizer 端（需 Bearer Token，且 role=organizer）

#### GET `/api/organizer/posters`

**Query（Week 3 Search and filter）**  
- `search`: 可选，关键词，匹配 `title` 或 `student_name`。  
- `category`: 可选，与 Poster 的 category 枚举一致，只返回该分类。

**Response 200**  
同 Judge 的 Poster 数组（见上）。

#### POST `/api/organizer/posters`

**Request (JSON)**  
```json
{
  "title": "string",
  "category": "AI | Web Development | ... | Other",
  "student_name": "string"
}
```  
- 后端可自动生成 `qr_code`，无需前端传。

**Response 200**  
单个 Poster 对象（含 `id`, `qr_code`, `created_at` 等）。

#### POST `/api/organizer/posters/upload`（待实现）

**Request**  
- `multipart/form-data`，字段名如 `file`，CSV 文件。

**Response 约定建议**  
```json
{
  "imported": 10,
  "errors": [
    { "row": 2, "message": "Invalid category" }
  ]
}
```

#### GET `/api/organizer/judges`

支持按 `judge_type` 筛选，可分别查看 external 和 student 各自的签到情况（`account_status` 分布）和账号分配状态，便于 Organizer 在现场实时掌握两类评委的到场进度。

**Query（Week 3 Search and filter）**
- `search`: 可选，关键词，匹配 `name` 或 `email`。
- `judge_type`: 可选，`external` | `student`，只返回该类型评委。
- `judge_role`: 可选，`regular` | `backup`，只返回该角色评委。
- `account_status`: 可选，`available` | `standby` | `assigned` | `disabled`。

**Response 200**
```json
[
  {
    "id": 1,
    "email": "string",
    "name": "string",
    "role": "judge",
    "judge_type": "external" | "student" | null,
    "judge_role": "regular" | "backup",
    "account_status": "available" | "standby" | "assigned" | "disabled",
    "checkin_phone": "string | null",
    "is_active": true,
    "is_available_for_event": false,
    "created_at": "ISO 8601 datetime"
  }
]
```

#### POST `/api/organizer/judges`（建议扩展）

**当前 Request (JSON)**  
```json
{
  "email": "string",
  "name": "string",
  "password": "string",
  "role": "judge"
}
```  
**建议**：增加 `judge_type: "external" | "student"`（必填当 role=judge），以便自动分配与排行榜使用。

**Response 200**  
User 对象（建议同上增加 `judge_type`）。

#### POST `/api/organizer/judges/upload`（待实现）

**Request**  
- `multipart/form-data`，CSV 文件。

**Response 约定建议**  
同 posters/upload：`{ "imported": n, "errors": [...] }`。

#### GET `/api/organizer/assignments`（已实现）

**Query**（可选）  
- `poster_id`：按海报筛选  
- `judge_id`：按评委筛选  

**Response 200**  
```json
[
  {
    "id": 1,
    "poster_id": 1,
    "judge_id": 1,
    "is_confirmed": false,
    "assignment_type": "auto | manual",
    "created_at": "ISO 8601 datetime",
    "poster": { "id": 1, "title": "...", "category": "...", "student_name": "..." },
    "judge": { "id": 1, "name": "...", "email": "...", "judge_type": "external" | "student" }
  }
]
```  
便于前端展示「谁评哪张海报」。

#### POST `/api/organizer/assignments/generate`（已实现，自动分配）

**行为**：先清空全部分配，再按每海报 3 external + 2 student 贪心均衡生成。

**Request (JSON)**（可选，当前后端固定 3+2）  
```json
{
  "judges_per_poster": 6,
  "external_per_poster": null,
  "student_per_poster": null
}
```  
- 若为 null，可由后端按「公平性」自行分配（如尽量均衡 external/student 比例）。

**Response 200**  
```json
{
  "generated": 30,
  "message": "Successfully assigned 5 judges (3 external, 2 student) to each of 6 posters"
}
```  
前端可再调 `GET /assignments` 拉取列表。

#### POST `/api/organizer/assignments/confirm`（已实现）

**Request**  
可选 body `{}` 或 `{ "assignment_ids": [1,2,...] }`（若支持部分确认）。

**Response 200**  
```json
{ "message": "All assignments confirmed", "confirmed_count": 30 }
```

#### POST `/api/organizer/assignments`（已实现，手动添加）

**Request (JSON)**  
```json
{ "poster_id": 1, "judge_id": 5 }
```

**Response 200**  
单个 Assignment 对象（含 `id`, `poster_id`, `judge_id`, `is_confirmed`, `assignment_type`: `"manual"`）。

#### DELETE `/api/organizer/assignments/{assignment_id}`（已实现）

**Response**：204 No Content。不删除该分配对应的 evaluation。

#### GET `/api/organizer/assignments/stats`（已实现）

**Response 200**  
```json
{
  "total_posters": 6,
  "total_judges": 8,
  "external_judges": 4,
  "student_judges": 4,
  "assignments_made": 30,
  "avg_judges_per_poster": 5.0,
  "avg_posters_per_judge": 3.75
}
```

#### GET `/api/organizer/progress`（待实现）

**Query**  
- 可选：`category=...` 按分类筛选。

**Response 约定建议**  
按海报维度展示完成度（红/黄/绿）：  
```json
[
  {
    "poster_id": 1,
    "poster_title": "...",
    "assigned_judges": 6,
    "submitted_count": 3,
    "status": "red | yellow | green"
  }
]
```  
- 可约定：green = 全部提交，yellow = 部分提交，red = 未提交。

#### GET `/api/organizer/leaderboard`（待实现）

**Query**  
- `category`: 可选，与 Poster 的 category 一致；上届有「Research and Innovation」与「Discovery」两个榜单，见下数据库对照。

**计分公式（按 judge_type 分组）**：
1. 单评委加权分 = `criteria1 × 30% + criteria2 × 40% + criteria3 × 30%`
2. External 平均分 = 所有 `judge_type='external'` 且已提交评价的加权分平均值
3. Student 平均分 = 所有 `judge_type='student'` 且已提交评价的加权分平均值
4. **总分 = External 平均分 × 60% + Student 平均分 × 40%**

只统计 `submitted_at IS NOT NULL` 的评价；draft 不计入。未满额时按已提交数量计算，并标注 `status: "in_progress"`。

**Response 约定建议**
```json
[
  {
    "rank": 1,
    "poster_id": 1,
    "title": "...",
    "category": "...",
    "student_name": "...",
    "overall_score": 4.25,
    "external_avg_score": 4.5,
    "student_avg_score": 3.8,
    "evaluation_count": 5,
    "status": "completed | in_progress"
  }
]
```
按 `overall_score` 降序。

---

#### 编辑/删除（Week 3 必须）

**PATCH `/api/organizer/posters/{poster_id}`**  
**Request (JSON)**：同 PosterUpdate，字段可选，只传要改的。  
```json
{
  "title": "string | null",
  "category": "string | null",
  "student_name": "string | null"
}
```  
**Response 200**：更新后的 Poster 对象。

**DELETE `/api/organizer/posters/{poster_id}`**  
**Response**：204 No Content 或 200 + `{"message": "Deleted"}`。删除时需考虑是否级联删除 assignments、evaluations（建议禁止删除已有评价的海报，或仅软删除）。

**PATCH `/api/organizer/judges/{judge_id}`**
**Request (JSON)**：只传要改的字段。
```json
{
  "name": "string | null",
  "password": "string | null",
  "judge_type": "external | student | null",
  "judge_role": "regular | backup | null",
  "account_status": "available | standby | assigned | disabled | null",
  "is_active": "boolean | null"
}
```
**Response 200**：更新后的 User 对象（含新字段 `judge_role`、`account_status`、`checkin_phone`）。

**POST `/api/organizer/judges/{judge_id}/activate`**（新增，激活 backup 评委）
将 `judge_role='backup'` 且 `account_status='standby'` 的评委激活，生成新的登录二维码供其签到。Backup 评委在预录入时已绑定 `judge_type`，激活时无需重新指定类型，系统直接按原有 `judge_type` 生成二维码。

激活后，该评委进入**对应类型的手动分配池**：
- `judge_type='external'` 的 backup → 用于补 external 缺口（手动 `POST /api/organizer/assignments` 指定该评委）
- `judge_type='student'` 的 backup → 用于补 student 缺口

**Request**：无需 body（或可选传 `{}`)

**Response 200**
```json
{
  "message": "Backup judge activated",
  "user_id": 12,
  "judge_type": "external",
  "qr_login_url": "https://<frontend>/qr-login?token=<jwt>"
}
```
**后端实现要点**：
1. 校验 `judge_role='backup'`，否则返回 400
2. 更新：`account_status='assigned'`、`is_available_for_event=True`、`token_version += 1`（`judge_type` 保持原值不变）
3. 生成 JWT 编入 URL 返回；旧二维码自动失效（token_version 已递增）

**Error**
- 400: `{"detail": "Judge is not a backup or is already active"}`
- 404: `{"detail": "Judge not found"}`

**DELETE `/api/organizer/judges/{judge_id}`**  
**Response**：204 或 200。删除评委时需处理其 assignments/evaluations（如一并删除分配、保留历史评价或禁止删除已评分的评委）。

---

#### 导出（Week 10 数据备份与导出结果）

**GET `/api/organizer/export/evaluations`**  
返回所有已提交评价的 CSV 文件（或 CSV 的 blob/stream）。  
**Query**：可选 `category=`, `poster_id=` 等缩小范围。  
**Response**：`Content-Type: text/csv`，或 JSON 中带 `url`/`data` 由前端生成下载。

**GET `/api/organizer/export/leaderboard`**  
返回排行榜数据的 CSV。  
**Query**：可选 `category=`。  
**Response**：同上。

---

#### QR 码（Week 9 可选）

**GET `/api/organizer/posters/{poster_id}/qr`**  
返回该海报的 QR 码图片（如 PNG）或可打印页面 URL。  
- 若后端只存 `qr_code` 字符串，可由前端用库根据 `qr_code` 或 `poster_id` 生成图片，则此端点可不做。

---

### 2.4 通用约定

- **时间**：统一 ISO 8601，如 `2026-02-22T12:00:00Z` 或带时区。  
- **错误**：FastAPI 默认 `{"detail": "string"}`，可约定 4xx/5xx 均含 `detail`。  
- **空数组**：未实现接口暂时返回 `[]` 或占位对象，前端可按「空状态」处理，待后端实现后无需改 JSON 结构。

---

## 三、数据库字段与上届需求对照

依据 **Group 3 Proposal Poster Evaluation & Award App (1).pdf**（去年设计文档）与会议记录（04/1 评分标准、0327 反馈等）整理。

### 3.1 上届需求要点

- **角色**：Faculty Organizers、External Judge、Student Judge、Student Presenter。  
- **评委类型**：External / Student，且**权重不同**（60% external + 40% student）。  
- **评分**：3 项标准，1–5 分  
  - Criteria#1: Significance & Innovation  
  - Criteria#2: Execution & Rigor  
  - Criteria#3: Presentation & Collaboration  
- **总分公式**（04/1 会议）：  
  - 每类评委内部：criteria1×30% + criteria2×40% + criteria3×30%。  
  - Total = 60% × (external 加权平均) + 40% × (student 加权平均)。  
- **排行榜**：**两个**——「Research and Innovation Leaderboard」与「Discovery Leaderboard」（即按海报类型分榜）。  
- **测试数据**：Poster 有 Type1(Research and Innovation) / Type2(Discovery)；评委有分配关系；3 个 CSV 模板：posters、judges、judge-poster assignment。

### 3.2 当前数据库与上届对照

| 需求项 | 上届/文档要求 | 当前 DB/API | 结论 |
|--------|----------------|-------------|------|
| 评委类型 | External / Student | `users.judge_type` (enum: external, student) | ✅ 已支持 |
| 评分三项 1–5 | C1/C2/C3，1–5 | `evaluations.criteria1/2/3` (Integer) | ✅ 已支持 |
| 评分细则/备注 | 可选 criteria_details、comments | `evaluations.criteria_details` (JSON)、`comments` | ✅ 已支持 |
| 一评委一海报一评价 | 防重复 | `evaluations` 唯一约束 (poster_id, judge_id) | ✅ 已支持 |
| 分配关系 | 评委–海报多对多 | `assignments` (poster_id, judge_id)，唯一约束 | ✅ 已支持 |
| 分配来源 | 自动/手动 | `assignments.assignment_type` ('auto'/'manual') | ✅ 已支持 |
| 总分 60% external + 40% student | 加权汇总 | `poster_scores.external_avg_score`, `student_avg_score`, `overall_score` | ✅ 已支持 |
| 排行榜按「类型」分两个 | Research and Innovation / Discovery 两榜 | `posters.category` 当前为多枚举（AI, Web Dev, …），**无** Research/Discovery 二元分组 | ⚠️ 需约定 |
| 组织者可见全部评委/海报/分数 | 权限与可见性 | 当前无「学生展示者」角色；组织者 API 可查全部 | ✅ 基本满足（若不做 presenter 端则够用） |
| CSV 导入 | posters、judges、assignment 三个模板 | 无对应表结构问题；API 未实现 | ⚠️ 待实现 API |
| 评委创建时指定类型 | 创建 judge 需填 external/student | DB 有 `judge_type`；**UserCreate/响应未含 judge_type** | ⚠️ Schema 需补 |

### 3.3 需要决定或补齐的点

1. **两个排行榜与 poster 类型**  
   - 上届：Type1 = Research and Innovation，Type2 = Discovery，**两套榜单**。  
   - 当前：category 为多选（AI, Web Development, …）。  
   - **建议**（二选一或组合）：  
     - **方案 A**：在 `posters` 增加 `leaderboard_type` 或 `poster_type`（例如 enum: `research_innovation` / `discovery`），leaderboard 接口按此字段过滤；category 仍可保留为细分。  
     - **方案 B**：保持仅 category，约定某几个 category 映射到「Research and Innovation」、其余映射到「Discovery」，leaderboard 接口用 `?leaderboard=research_innovation|discovery` 或 `?category=...`。  
   - 前后端约定好「两榜」的筛选维度即可。

2. **评委创建与列表的 judge_type**  
   - 后端：`UserCreate` 增加 `judge_type: "external" | "student"`（role=judge 时必填）；  
   - 响应：GET judges、POST judges 的 User 对象中增加 `judge_type`。  
   - 这样自动分配与排行榜计算才能按 external/student 正确加权。

3. **总分公式与 poster_scores**  
   - 文档：先按 30%/40%/30% 算单评委加权分，再按 60% external + 40% student 汇总。  
   - 当前 `poster_scores` 仅有 `external_avg_score`、`student_avg_score`、`overall_score`，未显式存「按 30/40/30 的加权分」。  
   - 若计算时在内存/服务里按公式算再写入 `overall_score` 即可满足需求；若需审计或复算，可在 `poster_scores` 增加字段（如 `external_weighted_avg`, `student_weighted_avg`），非必须。

4. **CSV 模板**  
   - 上届提到 3 个 CSV：posters、judges、judge-poster assignment。  
   - 当前表结构足够；只需在实现 upload 与 assignment generate 时约定 CSV 列名与格式（可与前端约定表头，便于导入前校验）。

---

## 四、建议的下一步（不动代码，仅规划）

1. **前后端对齐本文档**  
   - 以「二、API 总结与 JSON 约定」为契约；未实现接口按「约定建议」实现，避免返参不一致。

2. **确定两榜与 poster 类型**  
   - 选方案 A（新字段）或 B（category 映射），并在 API 的 leaderboard 与 category 相关接口中写进文档。

3. **补全 Schema**  
   - User 响应与 UserCreate 增加 `judge_type`；  
   - 新增 Assignment 的 response schema（及可选 request schema for generate/confirm）。

4. **实现顺序建议**  
   - 先实现 `GET/POST assignments` 与 `POST assignments/generate`（自动分配），再 `progress`、`leaderboard`，最后 CSV 导入。  

这样前后端可以按同一份 API/JSON 约定并行开发，数据库在补全 `judge_type` 暴露与（可选）poster 类型/两榜字段后，即可满足上届需求。
