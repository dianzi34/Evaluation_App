# Organizer Live / Progress 演示数据脚本

与 **`tests/organizer_live_progress/`**（pytest，内存库）配套：本目录脚本写入 **`.env` 中的真实 `DATABASE_URL`**，用于手动验收 Monitor、Progress、Play 时钟等。

| 脚本 | 作用 |
|------|------|
| `seed_live_scale_demo.py` | 60 张 LiveSim 海报 + 70 个 `@livesim.local` 评委；`--reset` / `--refresh` / `--sync-event-settings` |
| `demo_livesim_scenario.py` | 在已 seed 的前提下模拟分批签到与可选少量提交 |

从 `backend` 目录执行：

```bash
python3 scripts/organizer_live_progress_demo/seed_live_scale_demo.py --refresh
python3 scripts/organizer_live_progress_demo/demo_livesim_scenario.py --seed-eval
```

`scripts/seed_live_scale_demo.py` 与 `scripts/demo_livesim_scenario.py` 为**转发入口**，参数相同。

### PostgreSQL 上 poster ``id`` 为何会出现「空洞」？

`posters.id` 是 **SERIAL（序列）**：**删行不会把序列拨回去**。若曾经插入过 id 7–66 又删掉，下一次插入仍可能是 67。  
本脚本的 ``reset_livesim`` 在删 LiveSim 海报后会执行 **``setval`` 与当前 ``MAX(id)`` 对齐**（仅 Postgres），这样紧接着 seed 的 60 张一般会从 **7** 开始（若库里还剩 6 张旧海报）。**SQLite 无此步骤**（行为不同）。
