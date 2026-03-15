# 前端对接指南

给前端同学：按这份做即可对接后端，周一 demo、24 号交付都够用。

---

## 1. 依赖的文档

**只看这一份**：项目根目录的 **`API_AND_DB_SPEC.md`**  
- 里面是所有 API 的路径、请求体、响应格式、Query 参数。  
- 做页面时按它来调接口、定义/核对 TypeScript 类型。

---

## 2. 本地怎么跑

1. **后端**（先启动）  
   ```bash
   cd backend
   source venv/bin/activate   # Windows: venv\Scripts\activate
   uvicorn main:app --reload --host 0.0.0.0 --port 8000
   ```

2. **前端**  
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   默认会连 `http://localhost:8000/api`，一般不用改 `.env`。  
   若要改后端地址：在 `frontend` 下建 `.env`，写 `VITE_API_BASE_URL=http://你的后端地址/api`。

3. **测试账号**（见后端测试数据）  
   - 组织者：`organizer@university.edu` / `1234`  
   - 评委：见 `backend/scripts/create_test_data.py` 里的邮箱，密码也是 `1234`  

---

## 3. 前端已经接好的部分

- **登录**：`authApi.login` → 返回 `access_token`、`user_id`、`role`，已存到 `authStore`，后续请求会自动带 `Authorization: Bearer <token>`。  
- **API 客户端**：`src/api/client.ts` 里 `baseURL`、请求头、401 跳转登录都已配好。  
- **接口封装**：`src/api/auth.ts`、`organizer.ts`、`judge.ts` 里该有的方法基本都有，直接在各页面里 `organizerApi.xxx()` / `judgeApi.xxx()` 即可。

所以前端同学**不用从零写请求**，主要是：  
- 在**组织者/评委页面**里调用这些 API；  
- 把**返回数据**按 `API_AND_DB_SPEC.md` 的格式接到 UI 上（列表、表单、统计等）。

---

## 4. 按角色要做的页面/流程（最小可交付）

**组织者（organizer）**  
- 登录后进 organizer dashboard。  
- **分配**：展示分配列表（`getAssignments`）→ 一键生成（`generateAssignments`）→ 确认（`confirmAssignments`）→ 展示统计（`getAssignmentStats`）。  
- 可选：海报/评委列表、CSV 上传、进度（progress）、排行榜（leaderboard）。  

**评委（judge）**  
- 登录后进 judge dashboard。  
- 我的海报列表（`judgeApi.getPosters()`）→ 点进某海报 → 获取/保存草稿（`getEvaluation` / `saveDraft`）→ 提交（`submitEvaluation`）。  

优先把「组织者分配流程」和「评委打分流程」做通，其余再补。

---

## 5. 和文档/后端对齐时注意

- **分配统计**：后端返回的是 `avg_judges_per_poster`、`avg_posters_per_judge`、`external_judges`、`student_judges` 等，前端类型已按此更新，展示时用这些字段即可。  
- **一键生成**：后端返回 `{ generated, message }`，不是数组；生成后若要刷新列表，再调一次 `getAssignments()`。  
- **确认分配**：后端返回 `{ message, confirmed_count }`，可按需展示 `confirmed_count`。  
- 其他接口的请求/响应以 **`API_AND_DB_SPEC.md`** 为准；若发现和现有类型不一致，以文档为准改类型或接口封装。

---

## 6. 联调时若 401

- 先确认已登录，且登录后拿到的 `access_token` 有存进 authStore。  
- 再确认请求头里带 `Authorization: Bearer <token>`（`client.ts` 已统一加，一般不用改）。  
- 若仍 401，用浏览器开发者工具看请求头里的 token 是否和登录响应一致；后端是否在 8000 端口、CORS 是否允许前端端口（已允许 3000/5173）。

---

## 7. 小结

| 做什么 | 怎么做 |
|--------|--------|
| 接口契约 | 看 **`API_AND_DB_SPEC.md`** |
| 调接口 | 用现有 `organizerApi` / `judgeApi` / `authApi` |
| 本地跑 | 先起后端 8000，再起前端，默认即连本地 API |
| 最小交付 | 组织者：分配列表→生成→确认→统计；评委：海报列表→打分/提交 |

有问题先对一下文档和 `src/api/*` 里的类型与返回值，再和后端对一下实际响应 body。
