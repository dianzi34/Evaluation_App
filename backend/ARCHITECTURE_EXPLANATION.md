# 后端架构设计说明

## 📁 文件结构概览

```
backend/
├── main.py                 # 应用入口点
├── app/                    # 主应用包
│   ├── api/               # API 路由层
│   ├── core/              # 核心配置和工具
│   ├── models/            # 数据库模型层 (SQLAlchemy)
│   └── schemas/           # 数据验证层 (Pydantic)
├── alembic/               # 数据库迁移工具
├── scripts/               # 工具脚本
└── requirements.txt       # 依赖管理
```

---

## 🎯 设计原则：分层架构 (Layered Architecture)

这是 FastAPI 推荐的标准架构模式，遵循 **关注点分离 (Separation of Concerns)** 原则。

### 1. **API 层** (`app/api/`)
**职责**: 处理 HTTP 请求和响应

```
api/
├── auth.py          # 认证相关端点
├── judge.py         # Judge 功能端点
├── organizer.py     # Organizer 功能端点
└── dependencies.py  # 共享依赖（认证、权限检查）
```

**设计原因**:
- ✅ **按功能模块分离**: 每个文件对应一个业务领域
- ✅ **易于维护**: 修改某个功能不影响其他模块
- ✅ **清晰的 URL 结构**: `/api/judge/*`, `/api/organizer/*`
- ✅ **依赖注入**: `dependencies.py` 集中管理认证逻辑

**为什么需要 `dependencies.py`?**
- 避免在每个 API 文件中重复编写认证代码
- 统一的权限检查逻辑
- 可复用的依赖函数

---

### 2. **核心层** (`app/core/`)
**职责**: 应用级配置和基础设施

```
core/
├── config.py      # 环境配置（数据库URL、密钥等）
├── database.py    # 数据库连接和会话管理
└── security.py    # 安全相关（密码哈希、JWT）
```

**设计原因**:
- ✅ **集中配置管理**: 所有配置在一个地方
- ✅ **环境隔离**: 开发/生产环境使用不同配置
- ✅ **可测试性**: 可以轻松 mock 数据库连接
- ✅ **安全性**: 密码和 JWT 逻辑集中管理

**为什么分开 `database.py` 和 `security.py`?**
- `database.py`: 数据库连接池、会话管理（基础设施）
- `security.py`: 业务安全逻辑（密码、token）
- 职责清晰，便于单独测试和维护

---

### 3. **模型层** (`app/models/`)
**职责**: 数据库表结构定义 (SQLAlchemy ORM)

```
models/
├── user.py           # User 表模型
├── poster.py         # Poster 表模型
├── evaluation.py     # Evaluation 表模型
├── assignment.py     # Assignment 表模型
└── poster_score.py   # PosterScore 表模型
```

**设计原因**:
- ✅ **ORM 映射**: SQLAlchemy 将 Python 类映射到数据库表
- ✅ **关系定义**: 定义表之间的外键和关系
- ✅ **类型安全**: 使用 Python 类型提示
- ✅ **迁移支持**: Alembic 可以自动生成迁移

**为什么每个表一个文件?**
- 当表结构复杂时，单个文件会变得很大
- 便于查找和维护特定表的定义
- 符合单一职责原则

---

### 4. **Schema 层** (`app/schemas/`)
**职责**: 数据验证和序列化 (Pydantic)

```
schemas/
├── auth.py        # 登录请求/响应格式
├── user.py        # 用户数据格式
├── poster.py      # 海报数据格式
└── evaluation.py  # 评价数据格式
```

**设计原因**:
- ✅ **输入验证**: 自动验证 API 请求数据
- ✅ **输出序列化**: 控制 API 响应格式
- ✅ **文档生成**: FastAPI 自动生成 OpenAPI 文档
- ✅ **类型安全**: 编译时类型检查

**为什么需要 Models 和 Schemas 两层?**

| 层 | 用途 | 示例 |
|---|---|---|
| **Models** | 数据库表结构 | `User.id`, `User.email`, `User.hashed_password` |
| **Schemas** | API 数据格式 | `UserCreate` (不包含 `hashed_password`), `UserResponse` |

**原因**:
- 🔒 **安全性**: Schema 可以隐藏敏感字段（如密码）
- 📝 **灵活性**: 同一个 Model 可以有多个 Schema（Create, Update, Response）
- ✅ **验证**: Schema 可以添加业务规则验证

**示例**:
```python
# Model: 数据库中的完整结构
class User(Base):
    id = Column(Integer)
    email = Column(String)
    hashed_password = Column(String)  # 敏感信息

# Schema: API 响应中不包含密码
class UserResponse(BaseModel):
    id: int
    email: str
    # hashed_password 不在这里！
```

---

### 5. **迁移层** (`alembic/`)
**职责**: 数据库版本控制和迁移

```
alembic/
├── env.py              # Alembic 配置
├── versions/           # 迁移文件历史
└── script.py.mako      # 迁移模板
```

**设计原因**:
- ✅ **版本控制**: 跟踪数据库结构变化
- ✅ **团队协作**: 多人开发时同步数据库结构
- ✅ **回滚支持**: 可以撤销数据库更改
- ✅ **生产部署**: 安全地更新生产数据库

---

## 🔄 数据流向

```
HTTP Request
    ↓
[API Layer]      ← 验证输入 (Schemas)
    ↓
[Dependencies]   ← 认证和权限检查
    ↓
[API Logic]      ← 业务逻辑
    ↓
[Models]         ← 数据库操作
    ↓
Database
    ↓
[Models]         ← 查询结果
    ↓
[Schemas]        ← 序列化输出
    ↓
HTTP Response
```

---

## ❓ 是否有冗余部分？

### ✅ **必要的部分**（无冗余）

1. **Models vs Schemas**: 
   - ❌ 不冗余！两者职责不同
   - Models: 数据库结构
   - Schemas: API 数据格式

2. **dependencies.py**:
   - ❌ 不冗余！避免代码重复
   - 如果没有它，每个 API 文件都要写认证代码

3. **core/ 目录**:
   - ❌ 不冗余！集中管理配置和工具
   - 便于维护和测试

### ⚠️ **可以优化的部分**

1. **`view_tables.py`** (根目录):
   - ⚠️ 可以移到 `scripts/` 目录
   - 这是开发工具，不是应用代码

2. **`setup_env.sh`** (根目录):
   - ⚠️ 可以移到 `scripts/` 目录
   - 或者使用更标准的 `.env.example` 文件

3. **`alembic/__init__.py`**:
   - ⚠️ 可能不需要（Alembic 不要求）
   - 但保留也无害

---

## 🎯 架构优势

### 1. **可维护性**
- 每个文件职责单一
- 修改某个功能不影响其他部分

### 2. **可扩展性**
- 添加新功能只需添加新的 API 文件
- 数据库变更通过迁移管理

### 3. **可测试性**
- 每层可以独立测试
- 可以 mock 数据库和依赖

### 4. **团队协作**
- 清晰的代码组织
- 符合 FastAPI 最佳实践

---

## 📊 与其他架构对比

### ❌ **不好的设计**（扁平结构）
```
backend/
├── main.py
├── routes.py      # 所有路由在一个文件
├── models.py      # 所有模型在一个文件
└── utils.py       # 所有工具函数在一个文件
```
**问题**: 文件会变得巨大，难以维护

### ✅ **当前设计**（分层结构）
```
backend/
├── main.py
├── app/
│   ├── api/      # 按功能分离
│   ├── models/   # 按表分离
│   └── schemas/  # 按功能分离
```
**优势**: 清晰、可维护、可扩展

---

## 🚀 总结

当前架构设计：
- ✅ **符合 FastAPI 最佳实践**
- ✅ **遵循 SOLID 原则**
- ✅ **易于维护和扩展**
- ✅ **没有明显的冗余**

**建议的优化**:
1. 将 `view_tables.py` 移到 `scripts/`
2. 考虑添加 `app/services/` 层（如果业务逻辑变复杂）
3. 考虑添加 `app/utils/` 层（如果有共享工具函数）

---

## 📚 参考

- [FastAPI 项目结构](https://fastapi.tiangolo.com/tutorial/bigger-applications/)
- [SQLAlchemy 最佳实践](https://docs.sqlalchemy.org/en/20/orm/best_practices.html)
- [Pydantic 文档](https://docs.pydantic.dev/)

