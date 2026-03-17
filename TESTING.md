# 完整测试说明

## 一、自动化 API 测试

### 前提

- 后端运行在 **http://localhost:8000**（建议在虚拟环境中运行，见下文「手动 E2E」）
- 数据库已有测试数据（若无，在 `backend/` 下执行：`python scripts/create_test_data.py`）

### 运行

在**项目根目录**执行：

```bash
python backend/scripts/full_test.py
```

### 覆盖范围

| 步骤 | 内容 |
|------|------|
| 1 | Health check |
| 2 | Organizer 登录 |
| 3–4 | GET 评委列表、PATCH 5 名评委签到 |
| 5–6 | GET 海报、GET 分配统计 |
| 7 | GET/PATCH 评分窗口 |
| 8–10 | 生成分配、GET 分配列表、确认分配 |
| 11 | Judge 登录 |
| 12–14 | GET /judge/me、POST checkin、GET /judge/me 再次 |
| 15–16 | GET /judge/tasks/summary、GET /judge/posters |
| 17 | 对一张未提交海报 GET evaluation、POST draft、POST submit |
| 18–19 | GET progress、GET leaderboard |
| 20 | 关闭评分窗口后 Judge 提交 → 预期 403 |
| 21 | GET export evaluations（未实现则 SKIP） |

全部通过会输出：`All checks passed.`

---

## 二、手动 E2E（前端）

### 启动

1. **后端**（在 `backend/` 下，建议先激活虚拟环境）：
   ```bash
   cd backend
   source venv/bin/activate   # Windows: venv\Scripts\activate（若无 venv 则先执行 python -m venv venv && pip install -r requirements.txt）
   uvicorn main:app --reload --host 0.0.0.0 --port 8000
   ```
2. **前端**（在 `frontend/` 下）：
   ```bash
   npm run dev
   ```
3. 浏览器打开：**http://localhost:3000**（或 Vite 提示的地址）

### 测试账号（默认密码均为 `1234`）

| 角色 | 邮箱 | 说明 |
|------|------|------|
| Organizer | organizer@university.edu | 管理海报/评委/分配/进度/排行榜/评分窗口 |
| 评委 | ExternalJudge1@gmail.com … ExternalJudge4@gmail.com | 外部评委 |
| 评委 | StudentJudge1@gmail.com … StudentJudge4@gmail.com | 学生评委 |

### 建议流程

1. **Organizer** 登录 → 评委管理：确认列表中有「已签到/未签到」。
2. 分配管理：先将若干评委 PATCH 为已签到（或让评委端自己签到），再「生成分配」→ 预览列表 →「确认分配」；可切换「评分窗口」开关。
3. **Judge** 登录（如 ExternalJudge1@gmail.com）→ 若未签到则先签到 → 工作台应看到「未完成任务」与分配的海报 → 进入某海报评分 → 保存/提交。
4. **Organizer** 进度页：每 5 秒刷新，红/黄/绿状态正确；排行榜有排名与分数。
5. **Organizer** 关闭评分窗口后，**Judge** 再尝试提交 → 前端应提示「评分已结束」。

---

## 三、旧脚本（仅分配相关）

```bash
python backend/scripts/test_assignment_apis.py
```

仅覆盖 Organizer 登录与 assignments 的 GET/POST generate/confirm、手动 POST、DELETE。
