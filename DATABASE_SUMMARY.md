# Database Design Summary

## ✅ Completed Updates

Based on our discussions, the database models have been updated as follows:

### 1. Users Table
- ✅ Added `judge_type` field (Enum: 'external' | 'student')
- ✅ Used to distinguish between external judges and student judges
- ✅ Only used when `role='judge'`

### 2. Posters Table
- ✅ `category` changed to Enum type, including:
  - AI
  - Web Development
  - Mobile App
  - Data Science
  - Cybersecurity
  - Game Development
  - UX/UI Design
  - Other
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
