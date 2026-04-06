# Organizer Live Monitor + Progress（手动 QA 对齐）

## 完整手动验收顺序（真实 PostgreSQL，与浏览器一致）

**第一步就是灌库并核对条数**；下面这条会写进你 `backend/.env` 里 `DATABASE_URL` 指向的库（不是 pytest 的内存库）。

**Step 1**

演示脚本集中在 **`backend/scripts/organizer_live_progress_demo/`**（根目录下的 `scripts/seed_live_scale_demo.py` 等为转发入口，二选一即可）。

```bash
cd backend
python3 scripts/organizer_live_progress_demo/seed_live_scale_demo.py --refresh
```

确认库里有 **60** 张 `LiveSim Poster *` 海报、**70** 个 `*@livesim.local` 评委（可用下面一条只读查询）：

```bash
python3 -c "
from app.core.database import SessionLocal
from app.models.poster import Poster
from app.models.user import User, UserRole
from sqlalchemy import func
db = SessionLocal()
try:
    np = db.query(func.count(Poster.id)).filter(Poster.title.like('LiveSim Poster %')).scalar()
    nj = db.query(func.count(User.id)).filter(User.role==UserRole.JUDGE, User.email.like('%@livesim.local')).scalar()
    print('LiveSim posters:', np, '| livesim judges:', nj)
finally:
    db.close()
"
```

期望：`LiveSim posters: 60 | livesim judges: 70`（若已存在部分数据，`--refresh` 会先清再灌，仍应对齐）。

**Step 2～6**：打开 `/organizer/monitor`、Play、`scripts/organizer_live_progress_demo/demo_livesim_scenario.py`、评委提交、`/organizer/progress`、Reset 等——按你们团队清单在浏览器与脚本里执行。

---

## `pytest` 里 PASSED / FAILED 是什么？怎么判断？

- 在终端跑 `python3 -m pytest ...` 时，**每个用例里的 `assert` 都成立**且没有未捕获异常，pytest 就打印 **PASSED**；进程**退出码为 0**。
- 任一断言失败或代码抛错，会打印 **FAILED**、带**失败位置与对比信息**，进程**退出码非 0**。
- 助手/CI 和你本地一样：看终端输出与最后的 `X passed` / `X failed` 即可。

**重要**：本目录的 pytest 使用 `conftest.py` 里的 **内存 SQLite**，**不会**执行 Step 1 的 seed，也**不会**改你的 PostgreSQL。它是「接口逻辑回归」，和「真实库 + 前端」那条线**并行**，不能代替 Step 1。

---

## 后端 API 回归（内存 SQLite，可选）

与 Step 1 无先后依赖；改完 monitor / live-session 相关代码后用来快速回归。

```bash
cd backend
python3 -m pytest tests/organizer_live_progress/ -v
```

全量后端：`python3 -m pytest tests/ -v`

## 手动步骤 ↔ 本目录 pytest 的对应关系

| 手动步骤 | 本目录 pytest（内存库） |
|----------|-------------------------|
| Step 1 seed + 数库 | **不覆盖**（见上文 Step 1） |
| Step 2 `/organizer/monitor` 轮询 | 间接：`monitor/coverage`、`monitor/judges`（轮询是前端行为） |
| Step 3 Play / Reset | `test_live_session.py` |
| Step 4 评委签到后状态 | `test_monitor_judges.py`、`test_monitor_coverage.py` |
| Step 5 Progress 红黄绿 | **仅手动** |
| Step 6 Reset 不动签到 | **仅手动**（时钟仍由 `test_live_session` 覆盖） |

## 数据脚本补充（真实库）

见 **`scripts/organizer_live_progress_demo/README.md`**。常用：

- `python3 scripts/organizer_live_progress_demo/demo_livesim_scenario.py`（或 `scripts/demo_livesim_scenario.py` 转发）
