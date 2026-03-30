# Database Design Summary

## ✅ Completed Updates

Based on our discussions, the database models have been updated as follows:

### 1. Users Table
- ✅ Added `judge_type` field (Enum: 'external' | 'student')
- ✅ Used to distinguish between external judges and student judges
- ✅ Only used when `role='judge'`
- ✅ 账号池按 `judge_type` 预生成，命名规范：
  - External 账号：`externalJudge01@showcase.local` ～ `externalJudge35@showcase.local`（35 个）
  - Student 账号：`studentJudge01@showcase.local` ～ `studentJudge25@showcase.local`（25 个）
  - 每个账号在创建时即绑定对应的 `judge_type`，签到时系统根据评委选择的类型从匹配的账号池中取号
- ✅ Added `judge_role` field (Enum: 'regular' | 'backup', default: 'regular')
  - `regular`：常规评委，可参与自动分配
  - `backup`：备用评委，提前录入系统，待管理员激活后才可使用
- ✅ Added `account_status` field (Enum: 'available' | 'standby' | 'assigned' | 'disabled', default: 'available')
  - `available`：账号在池中待分配（未分配给任何到场者）
  - `standby`：backup 评委的待命状态（尚未激活）
  - `assigned`：已通过现场扫码流程分配给到场评委
  - `disabled`：账号已禁用（如评委缺席）
- ✅ Added `token_version` field (Integer, default: 1)
  - 用于二维码登录 token 失效控制；每次生成新登录二维码时递增，旧 token 自动失效
- ✅ Added `checkin_phone` field (String(20), nullable)
  - 现场签到时评委填写的手机号；配合 `judge_type` 一起用于身份核验（确认是 external 还是 student）和找回登录二维码（按手机号 + 类型查询已分配账号）
- ✅ Added `checkin_at` field (DateTime with timezone, nullable)
  - 首次签到成功时写入 UTC 时间；**自动分配**时按 `checkin_at` 对外部评委、学生评委分别**排序**，海报按 `id` 升序切成连续块；每块对应「签到顺序里连续几位评委」的滑动窗口（每张海报仍 3 外部 + 2 学生）。块大小 ≈ `ceil(海报数 / 该类型评委数)`（外部与学生可不同）。

#### 三个状态字段的职责划分

| 字段 | 含义 | 现有逻辑 |
|------|------|----------|
| `is_active` | 账号是否存在/启用（全局） | 不变；`False` 表示账号被系统禁用，不可登录 |
| `is_available_for_event` | 评委是否已签到参与本次活动 | 不变；`True` 表示已签到，是自动分配的前提条件之一 |
| `account_status` | 账号池分配状态（新增） | 新增；控制账号是否被分配给到场者，以及是否为 backup 待命状态 |

**典型状态组合说明：**

| 场景 | is_active | is_available_for_event | account_status | judge_type |
|------|-----------|----------------------|----------------|------------|
| External 账号待分配 | True | False | available | external |
| Student 账号待分配 | True | False | available | student |
| Backup External 待命 | True | False | standby | external |
| Backup Student 待命 | True | False | standby | student |
| External 评委已签到（可参与分配） | True | True | assigned | external |
| Student 评委已签到（可参与分配） | True | True | assigned | student |
| 评委缺席被禁用 | True | False | disabled | external / student |

**自动分配约束**（更新）：维护两个独立分配池，backup 评委不参与自动分配：

| 分配池 | 筛选条件 | 每张海报分配数 |
|--------|----------|----------------|
| External 池 | `judge_role='regular'` 且 `account_status='assigned'` 且 `judge_type='external'` | 3 人 |
| Student 池 | `judge_role='regular'` 且 `account_status='assigned'` 且 `judge_type='student'` | 2 人 |

两个池各自贪心均衡（从已分配海报数最少的评委中选），互不干扰。

### 2. Posters Table
- ✅ `category` changed to Enum type, including:
  - AI
  - Web Development
  - Mobile App
  - Data Science
  - Cybersecurity
  - Game Development
  - UX/UI Design
  - Research/Capstone
  - Other
- ✅ `leaderboard_track` (string, NOT NULL, default `research_innovation`): dual-leaderboard bucket for proposal **Type 1 / Type 2**
  - `research_innovation` — Research and Innovation leaderboard
  - `discovery` — Discovery leaderboard  
  Independent from `category` (domain tags vs. award track). Used to filter/sort per-track leaderboards later.
- ✅ `qr_code` changed to nullable (not needed for now)

### 3. Evaluations Table
- ✅ Added `criteria_details` (JSON) field to store detailed notes
- ✅ Added unique constraint `(poster_id, judge_id)` to prevent duplicate evaluations
- ✅ Criteria definitions:
  - **Criteria1**: Significance & Innovation (1-5)
  - **Criteria2**: Execution & Rigor (1-5)
  - **Criteria3**: Presentation & Collaboration (1-5)

### 4. Assignments Table
- ✅ Added unique constraint `(poster_id, judge_id)` to prevent duplicate assignments
- ✅ Added `assignment_type` field ('auto' | 'manual')
- ✅ Added `updated_at` field

### 5. AssignmentHistory Table (New)
- ✅ Records all assignment change history
- ✅ Fields: action, assignment_type, changed_by, created_at

### 6. PosterScore Table (New)
- ✅ Stores calculated overall scores
- ✅ Fields:
  - `external_avg_score`: Average score from external judges
  - `student_avg_score`: Average score from student judges
  - `overall_score`: Weighted total score (60% external + 40% student)
  - `external_count`, `student_count`: For verifying judge ratio

## 📋 Evaluation Criteria Definitions

Based on the provided documentation:

### Criteria #1: Significance & Innovation
- **Research-Based**: (1) Clarity of research question, (2) Originality in addressing literature gap, (3) Potential impact to the field
- **Non-Research-Based**: (1) Relevance of problem being solved, (2) Novelty of solution approach, (3) Potential value to users/industry

### Criteria #2: Execution & Rigor
- **Research-Based**: (1) Quality and appropriateness of methodology, (2) Rigor in data analysis
- **Non-Research-Based**: (1) Completeness and functionality of system/prototype, (2) Technical complexity

### Criteria #3: Presentation & Collaboration
- **Both**: (1) Poster organization and visual appeal, (2) Communication clarity, (3) Teamwork/collaboration

### Scoring Scale (1-5)
- **1**: Very weak or incomplete
- **2**: Below average; significant gaps
- **3**: Adequate; meets minimum expectations
- **4**: Strong; well-executed
- **5**: Exceptional; exemplary

## 🔄 Next Steps

1. **Run migrations** (Database connection issue resolved)
2. **Create initial data** (Test judges and posters)
3. **Implement auto-assignment algorithm** (Ensure 6 judges per poster, consistent external/student ratio)
4. **Implement Leaderboard calculation** (60% external + 40% student)

## ⚠️ Notes

- Database connection: Using Docker PostgreSQL on port 5434 to avoid conflict with local PostgreSQL
- Migration files created and applied successfully
- All test data populated and ready for use

## 📦 账号池规划（现场签到流程）

实际评委规模：
- External judges：20–30 人（目前已有 21 人报名，本月仍在增加）
- Student judges：约 20 人

**建议预生成账号数量（含备用）**：

| 类型 | 预计到场 | 建议预生成 | 备用数量 |
|------|----------|------------|----------|
| External | 20–30 人 | **35 个** | 5 个 |
| Student | 约 20 人 | **25 个** | 5 个 |
| **合计** | **约 45 人** | **60 个** | 10 个 |

- 所有预生成账号初始 `account_status='available'`、`judge_role='regular'`，密码统一默认值（hash 存储）
- Backup 评委（`judge_role='backup'`）单独录入，初始 `account_status='standby'`，不计入上述 60 个账号池
- 实际到场人数超出账号池时，`POST /api/checkin` 返回 409，需管理员手动追加账号或激活 backup
