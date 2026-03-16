# Connection Timeout Fix Guide

## Current Status
✅ Backend is running on port 8000
✅ Database is connected
✅ CORS is configured for `http://localhost:5173`

## Common Timeout Issues & Solutions

### Issue 1: Frontend Not Running
**Symptom**: Connection timeout when trying to access the app

**Solution**: Start the frontend
```bash
cd /Users/jianingwang/Desktop/HCI_Evaluation_App/frontend
npm run dev
```

### Issue 2: Backend Not Accessible
**Symptom**: Frontend can't connect to backend

**Check**: 
1. Backend is running: `curl http://localhost:8000/api/health`
2. Should return: `{"status":"healthy"}`

**If backend is not running**:
```bash
cd /Users/jianingwang/Desktop/HCI_Evaluation_App/backend
source venv/bin/activate
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### Issue 3: CORS Issues
**Symptom**: Browser console shows CORS errors

**Check**: Backend `.env` should have:
```
CORS_ORIGINS=["http://localhost:3000","http://localhost:5173"]
```

**Fix**: Make sure the frontend URL matches one in CORS_ORIGINS

### Issue 4: Wrong API URL
**Symptom**: Frontend trying to connect to wrong URL

**Check**: Frontend uses `http://localhost:8000/api` by default (see `frontend/src/api/client.ts`)

**Optional**: Create `frontend/.env`:
```
VITE_API_BASE_URL=http://localhost:8000/api
```

### Issue 5: Database Connection Timeout
**Symptom**: Backend starts but requests timeout

**Check**: Database is running
```bash
docker compose ps db
```

**Should show**: `Up X minutes (healthy)`

**If not running**:
```bash
docker compose up -d db
```

## Quick Diagnostic Steps

1. **Check backend**:
   ```bash
   curl http://localhost:8000/api/health
   ```
   Should return: `{"status":"healthy"}`

2. **Check frontend**:
   ```bash
   curl http://localhost:5173
   ```
   Should return HTML

3. **Check database**:
   ```bash
   docker compose ps db
   ```
   Should show status: `Up (healthy)`

4. **Check browser console**:
   - Open browser DevTools (F12)
   - Check Network tab for failed requests
   - Check Console for error messages

## Restart Everything

If all else fails, restart everything:

```bash
# 1. Stop all processes
pkill -f uvicorn
pkill -f "npm run dev"

# 2. Restart database
cd /Users/jianingwang/Desktop/HCI_Evaluation_App
docker compose restart db

# 3. Start backend (Terminal 1)
cd backend
source venv/bin/activate
uvicorn main:app --reload --host 0.0.0.0 --port 8000

# 4. Start frontend (Terminal 2)
cd frontend
npm run dev
```

## Still Having Issues?

1. Check if ports are in use:
   ```bash
   lsof -ti:8000  # Backend
   lsof -ti:5173  # Frontend
   ```

2. Check firewall settings (macOS):
   - System Settings → Network → Firewall
   - Make sure it's not blocking connections

3. Try accessing directly:
   - Backend: http://localhost:8000/docs
   - Frontend: http://localhost:5173
