# Frontend Implementation Tasks Based on API_AND_DB_SPEC.md

This document outlines what needs to be implemented in the frontend based on the API specification.

## 📋 Overview

The frontend has **10 pages** but most organizer pages are empty TODOs. Here's what needs to be done:

---

## ✅ Already Implemented

- ✅ **Login Page** - Working
- ✅ **Judge Dashboard** - Shows assigned posters, can navigate to evaluation
- ✅ **Judge Evaluation** - (Need to verify if fully implemented)
- ✅ **Judge Review** - (Need to verify if fully implemented)
- ✅ **API Client Setup** - Basic structure exists in `src/api/`

---

## 🔴 Critical Tasks (Week 3 - Must Have)

### 1. **OrganizerPosters.tsx** - Complete CRUD + Search/Filter

**Current State**: Empty page with TODO comments

**What to Implement**:
- [ ] **List all posters** - Call `GET /api/organizer/posters`
- [ ] **Search functionality** - Add search input, pass `?search=keyword` query param
- [ ] **Category filter** - Add dropdown/select, pass `?category=AI` query param
- [ ] **Add new poster** - Modal/form to call `POST /api/organizer/posters`
- [ ] **Edit poster** - Call `PATCH /api/organizer/posters/{poster_id}` (Week 3 requirement)
- [ ] **Delete poster** - Call `DELETE /api/organizer/posters/{poster_id}` (Week 3 requirement)
- [ ] **CSV upload** - File input to call `POST /api/organizer/posters/upload`
- [ ] **Display poster list** - Show title, category, student_name, QR code

**API Updates Needed**:
- Update `organizerApi.getPosters()` to accept `search` and `category` query params
- Change `updatePoster()` from `PUT` to `PATCH` (per spec)
- Ensure `deletePoster()` uses correct endpoint

---

### 2. **OrganizerJudges.tsx** - Complete CRUD + Search/Filter

**Current State**: Empty page with TODO comments

**What to Implement**:
- [ ] **List all judges** - Call `GET /api/organizer/judges`
- [ ] **Search functionality** - Add search input, pass `?search=keyword` query param
- [ ] **Judge type filter** - Add dropdown (external/student), pass `?judge_type=external` query param
- [ ] **Add new judge** - Modal/form to call `POST /api/organizer/judges`
  - **Important**: Must include `judge_type: "external" | "student"` field (per spec)
- [ ] **Edit judge** - Call `PATCH /api/organizer/judges/{judge_id}` (Week 3 requirement)
- [ ] **Delete judge** - Call `DELETE /api/organizer/judges/{judge_id}` (Week 3 requirement)
- [ ] **CSV upload** - File input to call `POST /api/organizer/judges/upload`
- [ ] **Display judge list** - Show name, email, judge_type, is_active

**API Updates Needed**:
- Update `organizerApi.getJudges()` to accept `search` and `judge_type` query params
- Update `Judge` interface to include `judge_type` and `is_active` fields
- Update `createJudge()` to include `judge_type` in request
- Change `updateJudge()` from `PUT` to `PATCH` (per spec)
- Ensure `deleteJudge()` uses correct endpoint

---

### 3. **OrganizerAssignments.tsx** - Assignment Management

**Current State**: Empty page with TODO comments

**What to Implement**:
- [ ] **View assignments** - Call `GET /api/organizer/assignments` to show all assignments
- [ ] **Display assignment stats** - Call `GET /api/organizer/assignments/stats`
- [ ] **Generate assignments** - Button to call `POST /api/organizer/assignments/generate`
  - Show preview before confirming
  - Display: poster title, judge name, judge_type, assignment_type
- [ ] **Confirm assignments** - Button to call `POST /api/organizer/assignments/confirm`
- [ ] **Assignment list view** - Table/cards showing:
  - Poster (title, category, student)
  - Judge (name, email, judge_type)
  - Status (is_confirmed, assignment_type)
- [ ] **Regenerate option** - (Week 4) Allow regenerating if not confirmed

**API Updates Needed**:
- Update `Assignment` interface to include `is_confirmed` and `assignment_type` fields
- Update `generateAssignments()` to accept optional params (judges_per_poster, etc.)

---

### 4. **OrganizerProgress.tsx** - Real-time Progress Monitoring

**Current State**: Empty page with TODO comments

**What to Implement**:
- [ ] **Display progress list** - Call `GET /api/organizer/progress`
- [ ] **Auto-refresh every 5 seconds** - Use `setInterval` or React Query polling (Week 5 requirement)
- [ ] **Color-coded status** - Red/Yellow/Green indicators:
  - Green = All assigned judges submitted
  - Yellow = Some submitted
  - Red = None submitted
- [ ] **Progress display** - Show for each poster:
  - Poster title and category
  - Assigned judges count
  - Submitted evaluations count
  - Status indicator
- [ ] **Category filter** - Optional `?category=` query param

**API Updates Needed**:
- Update `ProgressStatus` interface to match spec response format
- Use React Query with `refetchInterval: 5000` for auto-refresh

---

### 5. **OrganizerLeaderboard.tsx** - Rankings with Category Filter

**Current State**: Empty page with TODO comments

**What to Implement**:
- [ ] **Display leaderboard** - Call `GET /api/organizer/leaderboard`
- [ ] **Category filter** - Dropdown to filter by category (Week 5 requirement)
- [ ] **Ranking display** - Show:
  - Rank number
  - Poster title, category, student_name
  - Overall score
  - External average score
  - Student average score
  - Evaluation count
- [ ] **Sort by score** - Already sorted by backend, but verify descending order
- [ ] **Two leaderboards** - If implementing Research/Discovery split (per spec discussion)

**API Updates Needed**:
- Update `LeaderboardEntry` interface to match spec:
  - `rank`, `overall_score`, `external_avg_score`, `student_avg_score`, `evaluation_count`
- Ensure `getLeaderboard()` accepts `category` query param

---

## 🟡 Important Tasks (Week 4-10)

### 6. **OrganizerDashboard.tsx** - Overview Dashboard

**Current State**: Need to check implementation

**What to Implement**:
- [ ] **Summary cards** - Total posters, total judges, total assignments
- [ ] **Quick stats** - Call assignment stats API
- [ ] **Recent activity** - Show recent evaluations or assignments
- [ ] **Navigation cards** - Quick links to other pages

---

### 7. **Export Functionality** (Week 10)

**What to Implement**:
- [ ] **Export evaluations** - Button to call `GET /api/organizer/export/evaluations`
  - Download CSV file
  - Handle optional query params (category, poster_id)
- [ ] **Export leaderboard** - Button to call `GET /api/organizer/export/leaderboard`
  - Download CSV file
  - Handle optional category filter

**API Updates Needed**:
- Add `exportEvaluations()` and `exportLeaderboard()` to `organizerApi`

---

### 8. **QR Code Generation** (Week 9 - Optional)

**What to Implement**:
- [ ] **Display QR codes** - Show QR code for each poster
- [ ] **QR code page** - Printable page with poster info + QR code
- [ ] **Generate QR** - Use frontend library (e.g., `qrcode.react`) or call backend endpoint

**Note**: Spec says this can be done in frontend, so may not need backend API

---

## 🔧 API Client Fixes Needed

### Update `frontend/src/api/organizer.ts`:

1. **Fix HTTP methods**:
   - Change `updatePoster()` from `PUT` to `PATCH`
   - Change `updateJudge()` from `PUT` to `PATCH`

2. **Add query parameters**:
   ```typescript
   getPosters: async (search?: string, category?: string): Promise<Poster[]> => {
     const params: any = {};
     if (search) params.search = search;
     if (category) params.category = category;
     const response = await apiClient.get<Poster[]>('/organizer/posters', { params });
     return response.data;
   },
   
   getJudges: async (search?: string, judge_type?: string): Promise<Judge[]> => {
     const params: any = {};
     if (search) params.search = search;
     if (judge_type) params.judge_type = judge_type;
     const response = await apiClient.get<Judge[]>('/organizer/judges', { params });
     return response.data;
   },
   ```

3. **Update interfaces**:
   ```typescript
   export interface Judge {
     id: number;
     name: string;
     email: string;
     role: string;
     judge_type: 'external' | 'student' | null;  // ADD THIS
     is_active: boolean;  // ADD THIS
     created_at: string;
   }
   
   export interface Assignment {
     id: number;
     poster_id: number;
     judge_id: number;
     is_confirmed: boolean;  // ADD THIS
     assignment_type: 'auto' | 'manual';  // ADD THIS
     created_at: string;
     poster: Poster;
     judge: Judge;
   }
   
   export interface ProgressStatus {
     poster_id: number;
     poster_title: string;  // FIX: was "poster_id"
     assigned_judges: number;
     submitted_count: number;  // FIX: was "completed_evaluations"
     status: 'red' | 'yellow' | 'green';
   }
   
   export interface LeaderboardEntry {
     rank: number;  // ADD THIS
     poster_id: number;
     title: string;
     category: string;
     student_name: string;
     overall_score: number;  // FIX: was "total_score"
     external_avg_score: number;  // FIX: was "external_score"
     student_avg_score: number;  // FIX: was "student_score"
     evaluation_count: number;  // ADD THIS
   }
   ```

4. **Add export functions**:
   ```typescript
   exportEvaluations: async (category?: string, poster_id?: number): Promise<Blob> => {
     const params: any = {};
     if (category) params.category = category;
     if (poster_id) params.poster_id = poster_id;
     const response = await apiClient.get('/organizer/export/evaluations', {
       params,
       responseType: 'blob',
     });
     return response.data;
   },
   
   exportLeaderboard: async (category?: string): Promise<Blob> => {
     const params = category ? { category } : {};
     const response = await apiClient.get('/organizer/export/leaderboard', {
       params,
       responseType: 'blob',
     });
     return response.data;
   },
   ```

---

## 📝 Implementation Priority

### Week 3 (Critical):
1. ✅ OrganizerPosters - Full CRUD + Search/Filter
2. ✅ OrganizerJudges - Full CRUD + Search/Filter
3. ✅ Fix API client (PATCH methods, query params, interfaces)

### Week 4:
4. ✅ OrganizerAssignments - Generate, preview, confirm
5. ✅ OrganizerDashboard - Overview stats

### Week 5:
6. ✅ OrganizerProgress - Real-time monitoring with 5s polling
7. ✅ OrganizerLeaderboard - Rankings with category filter

### Week 9-10:
8. ✅ Export functionality
9. ✅ QR code generation (optional)

---

## 🎨 UI/UX Considerations

- Use Ionic components consistently (IonCard, IonList, IonItem, etc.)
- Add loading states for all API calls
- Add error handling and user feedback
- Use React Query for data fetching and caching
- Implement proper form validation
- Add confirmation dialogs for delete actions
- Show success/error toasts for actions

---

## 📚 Reference

- **API Spec**: See `API_AND_DB_SPEC.md` for exact request/response formats
- **Backend Base URL**: `http://localhost:8000/api` (development)
- **Authentication**: Bearer token in Authorization header (handled by apiClient)
