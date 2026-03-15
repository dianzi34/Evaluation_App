# 明天 Push 前必做（同学 B / C）

同学 A 的代码已经推到 `main`，你们本地分支很可能落后于远程，直接 `git push` 会被拒绝或产生大量冲突。按下面做可以**先拉再推、在本地解决冲突**，避免把乱码推上去。

---

## 1. 先拉远程，再在本地解决冲突（推荐）

在项目根目录执行：

```bash
cd /Users/yuyu/Evaluation_App

# 先拉取远程 main 并变基到你的提交之上（推荐）
git fetch origin
git pull --rebase origin main
```

如果出现 **Conflict**，按下面第 2 步处理；解决完再：

```bash
git add .
git rebase --continue
# 若还有冲突，重复修改 → add → rebase --continue
# 全部解决后
git push origin main
```

若不想用 rebase，可以用普通 merge（会多一个 merge commit）：

```bash
git pull origin main
# 解决冲突后
git add .
git commit -m "Merge origin/main"
git push origin main
```

---

## 2. 可能冲突的文件（心里有数）

| 文件 | 同学 A 改了什么 | 你们可能改的 | 冲突概率 |
|------|------------------|-------------|----------|
| `backend/app/api/organizer.py` | 6 个 assignment 接口（列表/生成/确认/统计/手动增删） | B: posters/upload, judges/upload, PATCH/DELETE poster；C: progress, leaderboard, PATCH/DELETE judge | **高** |
| `backend/app/schemas/__init__.py` | 导出 assignment 相关 schema | 若你们新增了 schema 并在这里 export | 中 |
| `backend/main.py` | 无（只 include 了现有 router） | 若你们加了新 router 或改 CORS | 低 |
| `backend/app/core/config.py` | `.env` 改为按代码路径加载 | 一般不会动 | 低 |
| `backend/app/core/security.py` | 加了 JWT 失败时的 logger | 一般不会动 | 低 |
| `backend/app/api/dependencies.py` | `sub` 转 int、logger | 一般不会动 | 低 |
| `backend/app/api/auth.py` | `sub` 改为 `str(user.id)` | 一般不会动 | 低 |

**最可能冲突的是 `organizer.py`**：A 写了 assignment 一整块，B/C 写的是其他路由。冲突时 Git 会标出 `<<<<<<<` / `=======` / `>>>>>>>`，保留**你们自己的新函数**，同时**保留 A 的 assignment 相关代码**（GET/POST/DELETE assignments 等），不要整段删掉。

---

## 3. 解决冲突时注意

- **不要**把同学 A 的 assignment 实现整段删掉（那 6 个接口已经测过、在用）。
- **保留** A 对 `auth`、`dependencies`、`config`、`security` 的修改（JWT 和 .env 修复），否则登录/认证可能又挂。
- 若有 `backend/requirements.txt` 冲突：保留 A 的 `bcrypt==4.0.1`，再合并你们新增的依赖。

---

## 4. 冲突解决完建议测一下

```bash
cd backend
source venv/bin/activate   # 或 . venv/bin/activate
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

另开终端：

```bash
cd /Users/yuyu/Evaluation_App
python3 backend/scripts/test_assignment_apis.py
```

全部 200/204 再 push 更稳。

---

总结：**先 `git pull --rebase origin main`（或 `git pull origin main`），在本地解决冲突，保留 A 的 assignment 与 auth 相关修改，再 `git push origin main`。**
