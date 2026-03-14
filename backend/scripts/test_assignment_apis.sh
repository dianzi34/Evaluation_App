#!/bin/bash
# 在 backend 目录外、项目根目录运行: ./backend/scripts/test_assignment_apis.sh
# 或 cd backend && ./scripts/test_assignment_apis.sh
# 确保后端已启动: uvicorn main:app --reload --host 0.0.0.0 --port 8000

BASE="${1:-http://localhost:8000}"
echo "Base URL: $BASE"
echo ""

# 1. Login
echo "========== 1. Login =========="
RESP=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" -d '{"email":"organizer@university.edu","password":"1234"}')
TOKEN=$(echo "$RESP" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('access_token',''), end='')" 2>/dev/null)
if [ -z "$TOKEN" ]; then
  echo "Login failed. Response: $RESP"
  exit 1
fi
echo "Login OK"
echo ""

AUTH="Authorization: Bearer $TOKEN"

# 2. GET assignments
echo "========== 2. GET /api/organizer/assignments =========="
curl -s -H "$AUTH" "$BASE/api/organizer/assignments" | python3 -m json.tool 2>/dev/null | head -50
echo ""

# 3. GET stats
echo "========== 3. GET /api/organizer/assignments/stats =========="
curl -s -H "$AUTH" "$BASE/api/organizer/assignments/stats"
echo ""
echo ""

# 4. POST generate
echo "========== 4. POST /api/organizer/assignments/generate =========="
curl -s -X POST -H "$AUTH" -H "Content-Type: application/json" "$BASE/api/organizer/assignments/generate"
echo ""
echo ""

# 5. GET assignments again
echo "========== 5. GET /api/organizer/assignments (after generate) =========="
curl -s -H "$AUTH" "$BASE/api/organizer/assignments" | python3 -c "import sys,json; d=json.load(sys.stdin); print('Total:', len(d), 'assignments')"
echo ""

# 6. GET stats again
echo "========== 6. GET /api/organizer/assignments/stats (after generate) =========="
curl -s -H "$AUTH" "$BASE/api/organizer/assignments/stats"
echo ""
echo ""

# 7. POST confirm
echo "========== 7. POST /api/organizer/assignments/confirm =========="
curl -s -X POST -H "$AUTH" -H "Content-Type: application/json" "$BASE/api/organizer/assignments/confirm"
echo ""
echo ""

# 8. POST manual (add one assignment) - use poster_id=1, judge_id=5 (if not already assigned)
echo "========== 8. POST /api/organizer/assignments (manual) =========="
curl -s -X POST -H "$AUTH" -H "Content-Type: application/json" -d '{"poster_id":1,"judge_id":5}' "$BASE/api/organizer/assignments"
echo ""
echo ""

# 9. DELETE one (get first assignment id from list, then delete)
echo "========== 9. DELETE /api/organizer/assignments/{id} =========="
FIRST_ID=$(curl -s -H "$AUTH" "$BASE/api/organizer/assignments" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d[0]['id'] if d else '')" 2>/dev/null)
if [ -n "$FIRST_ID" ]; then
  echo "Deleting assignment id=$FIRST_ID (status 204 = success)"
  curl -s -o /dev/null -w "HTTP %{http_code}\n" -X DELETE -H "$AUTH" "$BASE/api/organizer/assignments/$FIRST_ID"
else
  echo "No assignment to delete"
fi
echo ""
echo "========== Done =========="
