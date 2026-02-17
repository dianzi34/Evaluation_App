# Project Structure

## Overview

This is a unified codebase that works for both iOS and Android using Ionic + React. You don't need separate folders - Ionic handles cross-platform compilation.

## Directory Structure

```
Evaluation_App/
├── frontend/                    # React + Ionic frontend (works for iOS & Android)
│   ├── src/
│   │   ├── api/                # API client functions
│   │   │   ├── client.ts      # Axios client with interceptors
│   │   │   ├── auth.ts        # Authentication API
│   │   │   ├── judge.ts       # Judge portal API
│   │   │   └── organizer.ts   # Organizer portal API
│   │   ├── components/        # Reusable components
│   │   │   └── auth/
│   │   │       └── ProtectedRoute.tsx
│   │   ├── pages/             # Page components
│   │   │   ├── auth/
│   │   │   │   └── LoginPage.tsx
│   │   │   ├── judge/
│   │   │   │   ├── JudgeDashboard.tsx
│   │   │   │   ├── JudgeEvaluation.tsx
│   │   │   │   └── JudgeReview.tsx
│   │   │   └── organizer/
│   │   │       ├── OrganizerDashboard.tsx
│   │   │       ├── OrganizerPosters.tsx
│   │   │       ├── OrganizerJudges.tsx
│   │   │       ├── OrganizerAssignments.tsx
│   │   │       ├── OrganizerProgress.tsx
│   │   │       └── OrganizerLeaderboard.tsx
│   │   ├── routes/
│   │   │   └── AppRoutes.tsx  # Route definitions
│   │   ├── store/             # Zustand state management
│   │   │   ├── authStore.ts
│   │   │   └── evaluationStore.ts
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── capacitor.config.ts     # Capacitor config for mobile
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── index.html
│
├── backend/                     # FastAPI backend
│   ├── app/
│   │   ├── api/                # API routes
│   │   │   ├── __init__.py
│   │   │   ├── dependencies.py # Auth dependencies
│   │   │   ├── auth.py         # Authentication endpoints
│   │   │   ├── judge.py        # Judge endpoints
│   │   │   └── organizer.py    # Organizer endpoints
│   │   ├── core/               # Core configuration
│   │   │   ├── __init__.py
│   │   │   ├── config.py       # Settings
│   │   │   ├── database.py     # Database connection
│   │   │   └── security.py     # Password hashing & JWT
│   │   ├── models/            # SQLAlchemy models
│   │   │   ├── __init__.py
│   │   │   ├── user.py
│   │   │   ├── poster.py
│   │   │   ├── evaluation.py
│   │   │   └── assignment.py
│   │   └── schemas/           # Pydantic schemas
│   │       ├── __init__.py
│   │       ├── auth.py
│   │       ├── user.py
│   │       ├── poster.py
│   │       └── evaluation.py
│   ├── alembic/                # Database migrations
│   │   ├── versions/          # Migration files
│   │   ├── env.py
│   │   └── script.py.mako
│   ├── alembic.ini
│   ├── main.py                 # FastAPI app entry point
│   ├── requirements.txt
│   └── .env.example
│
├── docker-compose.yml          # Local PostgreSQL setup
├── README.md
└── .gitignore
```

## Mobile App Build Process

### How It Works

1. **Development**: Build and test as a web app first
2. **Mobile Build**: Use Capacitor to generate native iOS/Android projects
3. **Platform-Specific**: Only customize when needed (rarely)

### Commands

```bash
# Sync web build to native projects
npm run cap:sync

# Open in Xcode (iOS)
npm run cap:ios

# Open in Android Studio (Android)
npm run cap:android
```

### Platform-Specific Customization

If you need platform-specific code:

1. **Capacitor Plugins**: Use `@capacitor/core` to detect platform
   ```typescript
   import { Capacitor } from '@capacitor/core';
   if (Capacitor.getPlatform() === 'ios') {
     // iOS-specific code
   }
   ```

2. **Native Config**: Edit `ios/` or `android/` folders after `cap:sync`
   - These folders are generated and can be customized
   - Changes persist unless you delete and regenerate

3. **Build Config**: Modify `capacitor.config.ts` for app-wide settings

## Key Features

### Judge Portal
- ✅ Login
- ✅ View assigned posters
- ✅ Evaluation form (1-5 scale, 3 criteria)
- ✅ Auto-save draft functionality
- ✅ Edit drafts until submission
- ✅ Submit final evaluation (locked after submission)
- ✅ Review submitted evaluations (read-only)

### Organizer Portal
- ✅ Dashboard structure
- 🔄 Data import (CSV) - TODO
- 🔄 Auto-assignment algorithm - TODO
- 🔄 Real-time progress monitoring - TODO
- 🔄 Leaderboard by category - TODO

## Next Steps

1. **Week 1**: Set up database and run migrations
2. **Week 2**: Complete judge portal features
3. **Week 3**: Implement organizer backend features
4. **Week 4**: Build auto-assignment algorithm
5. **Week 5**: Add monitoring and leaderboard

