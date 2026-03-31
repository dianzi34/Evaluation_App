# Resubmit + 站内消息实现文档（结合现有代码）

## 1. 背景与目标

当前系统已有：

- Judge 评分接口：`POST /api/judge/evaluations/{poster_id}/draft`、`POST /api/judge/evaluations/{poster_id}/submit`
- Judge 评分页：`frontend/src/pages/judge/JudgeEvaluation.tsx`
- 公开签到 + 二维码登录：`POST /api/checkin`、`GET /api/auth/qr-login`

本次新增两块能力：

1. **Resubmit**：已提交的评审允许修改后再次提交，不设显式 Save 按钮。
2. **站内消息提醒**：管理员向评委账号发送系统内消息（非短信）；支持红点提醒，关键消息可弹窗 `acknowledge`。

---

## 2. 当前代码现状（关键点）

### 2.1 Resubmit 现状

- 后端 `submit` 已支持覆盖更新（逻辑上允许 resubmit）：
  - 文件：`backend/app/api/judge.py`
  - 注释已写明：`resubmit allowed: update and refresh submitted_at`
- 但前端评分页显式阻断了重复提交：
  - 文件：`frontend/src/pages/judge/JudgeEvaluation.tsx`
  - `existingEvaluation?.submitted_at` 为真时：
    - 输入组件 `disabled`
    - `handleSubmit` 直接 `alert('This evaluation has already been submitted')`

结论：**后端基本可 resubmit，前端目前不允许**。

### 2.2 站内消息现状

- 当前无消息表、无消息 API、无 judge 消息中心、无红点状态。
- 已有手机号字段：`users.checkin_phone`（可用于 admin 人工电话联系，但不用于系统内消息投递）。

---

## 3. Resubmit 设计

## 3.1 产品行为

- Judge 页面保留单一主动作：
  - 初次提交：`Submit Evaluation`
  - 已提交后：`Resubmit Evaluation`
- 已提交后仍可编辑，页面提示：
  - `Submitted at: <time>`
  - `You are editing a submitted evaluation.`
- 每次点击 Resubmit，最新内容覆盖当前有效版本。
- 评审窗口关闭时，`draft/submit/resubmit` 全部禁止（沿用现有 `evaluation_open` 规则）。

## 3.2 后端改造（最小）

后端已有基础逻辑，可做增强而不是重写：

1. `POST /api/judge/evaluations/{poster_id}/submit`
   - 继续复用同一路由，语义定义为：`submit_or_resubmit`
2. 返回字段增强（建议）：
   - `submission_version`（int）
   - `first_submitted_at`（datetime）
   - `last_submitted_at`（datetime）

### 数据库建议（最小可追溯）

在 `evaluations` 表新增：

- `submission_version` int, default `0`
- `first_submitted_at` datetime nullable
- `last_submitted_at` datetime nullable

行为规则：

- draft（`submitted_at` 为空）不改版本号
- 首次 submit：`submission_version = 1`，同时写 `first_submitted_at` / `last_submitted_at` / `submitted_at`
- resubmit：`submission_version += 1`，更新 `last_submitted_at` / `submitted_at`

> 说明：`submitted_at` 可继续保留，作为“最后一次提交时间”；`first_submitted_at` 用于审计和展示首次提交时间。

### 可选增强（非一期必须）

- 新增 `evaluation_history` 表记录每次 submit 快照（包含三项分数、comments、时间、version），用于严格审计。

## 3.3 前端改造

文件：`frontend/src/pages/judge/JudgeEvaluation.tsx`

1. 去掉“已提交即禁止编辑”的逻辑：
   - 取消 `IonRange` / `IonTextarea` 的 `disabled={isSubmitted}`
   - 删除 `handleSubmit` 中阻断 `alert`
2. 按 `isSubmitted` 切换按钮文案：
   - `Submit Evaluation` / `Resubmit Evaluation`
3. 增加提交状态展示：
   - 显示 `last_submitted_at` 和 `submission_version`
4. 成功提示文案区分：
   - 首提：`Submitted`
   - 重提：`Resubmitted`

文件：`frontend/src/api/judge.ts`

- `Evaluation` 类型新增：
  - `submission_version?: number`
  - `first_submitted_at?: string | null`
  - `last_submitted_at?: string | null`

---

## 4. 站内消息设计（红点 + 可选 ack）

## 4.1 产品策略

消息分级：

- `info`：普通提醒，仅红点 + 列表展示
- `urgent`：关键提醒，登录后或页面切换时弹窗一次，需 `acknowledge`

不做短信发送，仅系统内消息。手机号继续用于 admin 线下电话联系。

## 4.2 数据模型

### 表 1：`messages`（消息主表）

- `id`
- `title`
- `content`
- `priority` enum(`info`, `urgent`)
- `target_role` enum(`judge`, `organizer`) nullable
- `created_by` (FK users.id) nullable
- `created_at`

### 表 2：`message_receipts`（每个接收人的状态）

- `id`
- `message_id` (FK messages.id)
- `user_id` (FK users.id)
- `is_read` bool default false
- `read_at` datetime nullable
- `is_acknowledged` bool default false
- `acknowledged_at` datetime nullable
- `delivered_at` datetime nullable

唯一约束：`(message_id, user_id)`

> 这样可以支持群发、红点统计、ack 追踪，不污染 `users` 表。

## 4.3 后端 API（建议挂在 organizer/judge）

### Organizer 侧

- `POST /api/organizer/messages`
  - 创建消息并指定接收人（`user_ids`）或按条件群发（例如未完成任务评委）
- `GET /api/organizer/messages`
  - 消息列表 + 送达统计
- `GET /api/organizer/messages/{id}/receipts`
  - 查看哪些人未读/未 ack

### Judge 侧

- `GET /api/judge/messages?unread_only=false`
  - 拉取当前 judge 消息
- `GET /api/judge/messages/unread-count`
  - 红点数字
- `POST /api/judge/messages/{receipt_id}/read`
  - 标记已读
- `POST /api/judge/messages/{receipt_id}/ack`
  - 对 urgent 消息确认

## 4.4 前端改造点

### Judge 端

- 新增页面：`frontend/src/pages/judge/JudgeMessages.tsx`
- 在 Judge 顶部导航或 dashboard 卡片显示未读红点
- 登录后请求一次“未 ack 的 urgent 消息”，有则弹窗

### Organizer 端

- 新增页面：`frontend/src/pages/organizer/OrganizerMessages.tsx`
- 支持：
  - 选择接收人（单人/多人）
  - 快速筛选“未完成任务评委”
  - 发送模板消息（如“活动结束前15分钟，请尽快提交”）

---

## 5. 与现有规则的兼容点

- 不影响现有扫码登录流程：消息是登录后能力。
- 不影响 `checkin_phone`：仍用于人工联系，不参与消息投递。
- 不影响现有评分统计：resubmit 只改变同一条 evaluation 的最终有效值。
- 保持 `evaluation_open=False` 时禁止 draft/submit/resubmit（当前后端已有限制）。

---

## 6. 建议迭代顺序（可两天内先做 MVP）

### Day 1（Resubmit MVP）

1. 前端解锁“已提交可编辑并重新提交”
2. 按钮文案改为 Submit/Resubmit
3. 后端返回 `submission_version`（如先不加迁移，可先前端只改交互）

### Day 2（消息 MVP）

1. 建 `messages` + `message_receipts` 两表与基础 API
2. Judge 端红点 + 消息列表（先不做复杂筛选）
3. Organizer 端最小发送页（指定 user_ids 群发）

---

## 7. 验收用例（最小）

### Resubmit

1. Judge 首次提交成功，`submitted_at` 不为空
2. Judge 再次修改并提交成功，数据更新、版本号 +1
3. 评分窗口关闭后，提交与重提交都返回 403

### 站内消息

1. Organizer 发一条 info 消息给 2 名 judge
2. 两名 judge 的未读数 +1
3. judge A 打开消息并已读，未读数减少；judge B 不变
4. Organizer 可看到 read/ack 状态

---

## 8. 备注

- 若后续要接短信网关，可在 `message_receipts` 基础上扩展 `channel`（in_app/sms）和发送日志，不需推翻当前设计。
- 若担心开发时间，优先保证：
  - Resubmit 前端放开
  - 消息红点 + 列表 + 已读
  - `urgent + ack` 可作为下一步增强。

