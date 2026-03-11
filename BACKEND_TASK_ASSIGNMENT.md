# 后端 API 分工说明

> 共 12 个 API，三人各 4 个。所有代码都在 `backend/app/api/organizer.py` 中实现。

---

## 同学 A：分配模块（4 个）

负责评委-海报的分配关系管理，包含项目**核心算法**。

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
- **约束 1**：每张海报分配 6 个评委
- **约束 2**：尽量保证 external / student 比例均衡（如 3+3 或按实际人数比例）
- **约束 3**：每个评委的工作量尽量均衡（评的海报数差不多）
- **算法**：贪心即可——对每张海报，从「当前已分配最少」的评委中选人
- 写入 `assignments` 表，`assignment_type = 'auto'`
- 若已有分配，可选择「清空重新生成」或「报错提示」

**请求示例**（可选）：
```json
{
  "judges_per_poster": 6
}
```

**返回示例**：
```json
{
  "generated": 36,
  "message": "Successfully assigned 6 judges to each of 6 posters"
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
{ "message": "All assignments confirmed", "confirmed_count": 36 }
```

---

### 4. GET `/api/organizer/assignments/stats`
**功能**：获取分配统计信息  
**状态**：占位（已有路由，需填充逻辑）  
**实现要点**：
- 统计：海报总数、评委总数、已创建的分配数、平均每海报评委数
- 可选：统计 external/student 分布

**返回示例**：
```json
{
  "total_posters": 6,
  "total_judges": 8,
  "external_judges": 4,
  "student_judges": 4,
  "assignments_made": 36,
  "avg_judges_per_poster": 6.0,
  "avg_posters_per_judge": 4.5
}
```

---

## 同学 B：CSV 导入 + 海报编辑删除（4 个）

负责批量数据导入和海报的增删改。

### 1. POST `/api/organizer/posters/upload`
**功能**：CSV 批量导入海报  
**状态**：占位（已有路由，需填充逻辑）  
**实现要点**：
- 接收 CSV 文件（`multipart/form-data`）
- 解析 CSV，预期列：`title`, `category`, `student_name`
- 校验：category 必须是有效枚举值，title 不能为空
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
**功能**：CSV 批量导入评委  
**状态**：占位（已有路由，需填充逻辑）  
**实现要点**：
- 接收 CSV 文件
- 预期列：`email`, `name`, `judge_type`（external/student），`password`（可选，默认 `1234`）
- 校验：email 格式、judge_type 必须是 external 或 student
- 写入 `users` 表，`role = 'judge'`，密码需 hash

**CSV 示例**：
```csv
email,name,judge_type,password
john@example.com,John Doe,external,1234
jane@example.com,Jane Smith,student,1234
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
- **建议**：若该海报已有评价（evaluations），禁止删除或提示确认
- 删除时需同时删除相关的 assignments
- 返回 204 No Content 或 `{"message": "Deleted"}`

---

## 同学 C：监控 + 排行榜 + 评委编辑删除（4 个）

负责进度监控、排行榜计算和评委管理。

### 1. GET `/api/organizer/progress`
**功能**：获取评价进度（实时监控用）  
**状态**：占位（已有路由，需填充逻辑）  
**实现要点**：
- 对每张海报，统计：分配了几个评委、已提交几份评价
- 计算状态：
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
    "assigned_judges": 6,
    "submitted_count": 4,
    "status": "yellow"
  },
  {
    "poster_id": 2,
    "poster_title": "Web App",
    "category": "Web Development",
    "assigned_judges": 6,
    "submitted_count": 6,
    "status": "green"
  }
]
```

---

### 2. GET `/api/organizer/leaderboard`
**功能**：获取排行榜（按总分排名）  
**状态**：占位（已有路由，需填充逻辑）  
**实现要点**：
- **评分公式**（按上届文档）：
  - 单评委分数 = criteria1×30% + criteria2×40% + criteria3×30%
  - external 平均分 = 所有 external judge 分数的平均
  - student 平均分 = 所有 student judge 分数的平均
  - **总分 = external 平均分×60% + student 平均分×40%**
- 按总分降序排列
- 可选：支持 `?category=AI` 按分类筛选
- 可选：结果写入 `poster_scores` 表缓存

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
    "evaluation_count": 6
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
    "evaluation_count": 6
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

## 补充说明

### 需要新增/修改的 Schema

**`backend/app/schemas/user.py`**：
- `UserCreate` 增加 `judge_type: Literal["external", "student"] | None = None`
- `User` 响应增加 `judge_type: str | None = None`

**可选新增 `backend/app/schemas/assignment.py`**：
- `AssignmentResponse`：包含 poster 和 judge 的嵌套信息

### 代码位置

- 所有 API：`backend/app/api/organizer.py`
- Models：`backend/app/models/`（已有，不用改）
- Schemas：`backend/app/schemas/`（可能需补充）

### 测试数据

数据库里已有测试数据（8 个评委、6 张海报、24 条分配），可以直接用来测试。

---

## 联调建议

1. **同学 B 先做** PATCH/DELETE（简单 CRUD），可以快速出成果
2. **同学 A** 完成 `GET /assignments` 后，再做 `generate`
3. **同学 C** 的 progress 和 leaderboard 需要有评价数据，可以用测试数据或等其他功能就绪后测试
4. 每完成一个 API，在 `http://localhost:8000/docs` 测试

---

**有问题随时问！**
