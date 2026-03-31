# 后端 API 概览

## API 基础信息
- **Base URL**: `http://localhost:8000/api`
- **认证方式**: JWT Bearer Token
- **文档**: 访问 `http://localhost:8000/docs` 查看 Swagger UI

### 文档时效性（重要）

- **以 OpenAPI 为准**：`uvicorn` 启动后 `http://localhost:8000/docs` 中的路径、Query 参数与请求体为最新实现。
- 本文后半部分「未实现」清单**可能已过期**；Organizer 分配、进度、`GET /leaderboard`（必参 `track`）、`GET /export/evaluations`、`GET /export/leaderboard` 等已集中在 `app/api/organizer/`。更完整的进度表见仓库根目录 `STATUS_AND_PROGRESS.md`。

---

## 1. 认证 API (`/api/auth`)

### ✅ POST `/api/auth/login`
**功能**: 用户登录  
**请求体**:
```json
{
  "email": "string",
  "password": "string"
}
```
**响应**:
```json
{
  "access_token": "string",
  "token_type": "bearer",
  "user_id": 1,
  "role": "judge" | "organizer"
}
```
**状态**: ✅ 已实现

---

## 2. Judge API (`/api/judge`)

所有端点需要 Judge 权限（Bearer Token）

### ✅ GET `/api/judge/posters`
**功能**: 获取分配给当前 judge 的所有海报  
**响应**: `List[Poster]`  
**状态**: ✅ 已实现

### ✅ GET `/api/judge/evaluations/{poster_id}`
**功能**: 获取对指定海报的评价（如果存在）  
**响应**: `Evaluation | null`  
**状态**: ✅ 已实现

### ✅ POST `/api/judge/evaluations/{poster_id}/draft`
**功能**: 保存评价草稿（可多次保存）  
**请求体**:
```json
{
  "criteria1": 1-5,
  "criteria2": 1-5,
  "criteria3": 1-5,
  "comments": "string (optional)",
  "criteria_details": {} (optional)
}
```
**响应**: `{"message": "Draft saved"}`  
**状态**: ✅ 已实现

### ✅ POST `/api/judge/evaluations/{poster_id}/submit`
**功能**: 提交最终评价（提交后不可修改）  
**请求体**: 同 draft  
**响应**: `Evaluation`  
**状态**: ✅ 已实现

**Judge API 总结**: ✅ **4个端点全部实现**

---

## 3. Organizer API (`/api/organizer`)

所有端点需要 Organizer 权限（Bearer Token）

### ✅ GET `/api/organizer/posters`
**功能**: 获取所有海报  
**响应**: `List[Poster]`  
**状态**: ✅ 已实现

### ✅ POST `/api/organizer/posters`
**功能**: 创建新海报  
**请求体**:
```json
{
  "title": "string",
  "category": "AI" | "Web Development" | ... | "Other",
  "student_name": "string"
}
```
**响应**: `Poster`  
**状态**: ✅ 已实现（自动生成 QR code）

### ❌ POST `/api/organizer/posters/upload`
**功能**: CSV 批量导入海报  
**状态**: ❌ **未实现**（返回空结果）

### ✅ GET `/api/organizer/judges`
**功能**: 获取所有 judges  
**响应**: `List[User]`  
**状态**: ✅ 已实现

### ✅ POST `/api/organizer/judges`
**功能**: 创建新 judge  
**请求体**:
```json
{
  "email": "string",
  "name": "string",
  "password": "string",
  "role": "judge"
}
```
**响应**: `User`  
**状态**: ✅ 已实现

### ❌ POST `/api/organizer/judges/upload`
**功能**: CSV 批量导入 judges  
**状态**: ❌ **未实现**（返回空结果）

### ❌ GET `/api/organizer/assignments`
**功能**: 获取所有分配关系  
**状态**: ❌ **未实现**（返回空数组）

### ❌ POST `/api/organizer/assignments/generate`
**功能**: 自动生成分配（6 judges per poster）  
**状态**: ❌ **未实现**（返回空数组）

### ❌ POST `/api/organizer/assignments/confirm`
**功能**: 确认分配  
**状态**: ❌ **未实现**（仅返回消息）

### ❌ GET `/api/organizer/assignments/stats`
**功能**: 获取分配统计  
**状态**: ❌ **未实现**（返回空数据）

### ❌ GET `/api/organizer/progress`
**功能**: 获取评价进度（red/yellow/green）  
**状态**: ❌ **未实现**（返回空数组）

### ❌ GET `/api/organizer/leaderboard`
**功能**: 获取排行榜（60% external + 40% student）  
**参数**: `category` (optional)  
**状态**: ❌ **未实现**（返回空数组）

**Organizer API 总结**: ✅ **4个已实现** | ❌ **8个未实现**

---

## API 统计

| 模块 | 总数 | 已实现 | 未实现 | 完成度 |
|------|------|--------|--------|--------|
| Auth | 1 | 1 | 0 | 100% |
| Judge | 4 | 4 | 0 | 100% |
| Organizer | 12 | 4 | 8 | 33% |
| **总计** | **17** | **9** | **8** | **53%** |

---

## MVP 演示优先级

### ✅ 已可用（可直接演示）
1. **登录系统** - 完全可用
2. **Judge Portal 核心功能** - 完全可用
   - 查看分配的海报
   - 保存草稿
   - 提交评价

### ⚠️ 部分可用（需要完善）
3. **Organizer 基础管理**
   - ✅ 查看/创建 posters
   - ✅ 查看/创建 judges
   - ❌ 分配功能（需要实现）

### ❌ 未实现（MVP 可选）
4. CSV 导入
5. 自动分配算法
6. 进度监控
7. Leaderboard

---

## 下一步建议

### 优先级 1（MVP 必需）
1. ✅ **实现 GET `/api/organizer/assignments`** - 查看分配关系
2. ✅ **实现 POST `/api/organizer/assignments/generate`** - 自动分配算法
3. ✅ **实现 POST `/api/organizer/assignments/confirm`** - 确认分配

### 优先级 2（演示增强）
4. ✅ **实现 GET `/api/organizer/progress`** - 进度监控
5. ✅ **实现 GET `/api/organizer/leaderboard`** - 排行榜

### 优先级 3（后续完善）
6. CSV 导入功能
7. 分配统计

---

## 当前 API 逻辑总结

### 认证流程
1. 用户通过 `/api/auth/login` 登录
2. 返回 JWT token 和用户信息
3. 后续请求在 Header 中携带: `Authorization: Bearer <token>`

### Judge 工作流程
1. 登录获取 token
2. 获取分配的海报列表
3. 查看/创建评价草稿
4. 提交最终评价（锁定）

### Organizer 工作流程（当前）
1. 登录获取 token
2. 管理 posters（查看/创建）
3. 管理 judges（查看/创建）
4. ⚠️ 分配功能待实现

