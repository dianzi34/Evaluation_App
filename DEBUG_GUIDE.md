# Debugging Guide - HCI Evaluation App

## Current Issues Found:

### ❌ Issue 1: Virtual Environment Permission Error
**Error**: `PermissionError: [Errno 1] Operation not permitted: '/Users/jianingwang/Desktop/HCI_Evaluation_App/backend/venv/pyvenv.cfg'`

**Solution**: The venv has permission issues. You have two options:

**Option A: Fix venv permissions**
```bash
cd /Users/jianingwang/Desktop/HCI_Evaluation_App/backend
chmod -R u+w venv/
```

**Option B: Recreate venv (Recommended)**
```bash
cd /Users/jianingwang/Desktop/HCI_Evaluation_App/backend
rm -rf venv
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

### ❌ Issue 2: PostgreSQL Not Running
**Status**: PostgreSQL is not running on port 5432

**Solution**: Start PostgreSQL
```bash
# Check if PostgreSQL is installed
which psql

# Start PostgreSQL service
brew services start postgresql@16

# Or if that doesn't work:
pg_ctl -D /opt/homebrew/var/postgresql@16 start

# Create database
createdb evaluation_db
```

### ❌ Issue 3: Backend Not Running
**Status**: Backend server is not running on port 8000

**Solution**: After fixing issues 1 & 2, start backend:
```bash
cd /Users/jianingwang/Desktop/HCI_Evaluation_App/backend
source venv/bin/activate  # or use ./venv/bin/python directly

# Run migrations
alembic upgrade head

# Create test data
python3 scripts/create_test_data.py

# Start server
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### ❌ Issue 4: Frontend Not Running
**Status**: Frontend server is not running on port 5173

**Solution**: Start frontend
```bash
cd /Users/jianingwang/Desktop/HCI_Evaluation_App/frontend
npm run dev
```

## Quick Fix Script

Run these commands in order:

```bash
# 1. Fix/Recreate venv
cd /Users/jianingwang/Desktop/HCI_Evaluation_App/backend
rm -rf venv
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install fastapi==0.109.0 "uvicorn[standard]==0.27.0" sqlalchemy==2.0.25 "psycopg2-binary>=2.9.9" alembic==1.13.1 "python-jose[cryptography]==3.3.0" "passlib[bcrypt]==1.7.4" python-multipart==0.0.6 "pydantic>=2.5.3" "pydantic-settings>=2.1.0" python-dotenv==1.0.0

# 2. Start PostgreSQL
brew services start postgresql@16
sleep 2
createdb evaluation_db 2>/dev/null || echo "Database might already exist"

# 3. Setup database
cd /Users/jianingwang/Desktop/HCI_Evaluation_App/backend
source venv/bin/activate
alembic upgrade head
python3 scripts/create_test_data.py

# 4. Start backend (in one terminal)
uvicorn main:app --reload --host 0.0.0.0 --port 8000

# 5. Start frontend (in another terminal)
cd /Users/jianingwang/Desktop/HCI_Evaluation_App/frontend
npm run dev
```

## Verify Everything Works

1. **Check PostgreSQL**: `pg_isready -h localhost -p 5432`
2. **Check Backend**: `curl http://localhost:8000/api/health` (should return `{"status":"healthy"}`)
3. **Check Frontend**: Open `http://localhost:5173` in browser
4. **Test Login**: Use `ExternalJudge1@gmail.com` / `1234` or `organizer@university.edu` / `1234`

## Common Errors & Solutions

### "command not found: alembic"
- Make sure venv is activated: `source venv/bin/activate`
- Or use: `./venv/bin/alembic upgrade head`

### "No module named 'pydantic_settings'"
- Install dependencies: `pip install -r requirements.txt`
- Or install individually: `pip install pydantic-settings`

### "Connection refused" (PostgreSQL)
- PostgreSQL not running: `brew services start postgresql@16`
- Wrong port: Check `.env` file has correct `DATABASE_URL`

### "Port already in use"
- Kill process on port 8000: `lsof -ti:8000 | xargs kill -9`
- Kill process on port 5173: `lsof -ti:5173 | xargs kill -9`
