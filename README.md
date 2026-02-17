# Evaluation App

HCI_S26 project to design an evaluation app for showcase event at Silicon Valley Campus

## Tech Stack

### Frontend
- React + TypeScript
- Ionic (for mobile app-like experience)
- Tailwind CSS
- Zustand (state management)
- React Query (data fetching)
- Vite (build tool)

### Backend
- FastAPI
- PostgreSQL
- SQLAlchemy (ORM)
- Alembic (migrations)
- JWT (authentication)

### Deployment
- Frontend: Vercel
- Backend: Railway

## Project Structure

```
Evaluation_App/
├── frontend/          # React + Ionic frontend
│   ├── src/
│   │   ├── api/      # API client functions
│   │   ├── components/  # Reusable components
│   │   ├── pages/    # Page components
│   │   ├── routes/   # Route definitions
│   │   └── store/    # Zustand stores
│   └── ...
├── backend/           # FastAPI backend
│   ├── app/
│   │   ├── api/      # API routes
│   │   ├── core/     # Core config, database, security
│   │   ├── models/   # SQLAlchemy models
│   │   └── schemas/  # Pydantic schemas
│   └── ...
└── docker-compose.yml # Local development setup
```

## Getting Started

### Prerequisites
- Node.js 18+
- Python 3.10+
- PostgreSQL 15+
- Docker (optional, for local DB)

### Backend Setup

1. Navigate to backend directory:
```bash
cd backend
```

2. Create virtual environment:
```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

3. Install dependencies:
```bash
pip install -r requirements.txt
```

4. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your database credentials
```

5. Start PostgreSQL (using Docker):
```bash
cd ..
docker-compose up -d db
```

6. Run migrations:
```bash
cd backend
alembic upgrade head
```

7. Start the server:
```bash
uvicorn main:app --reload
```

### Frontend Setup

1. Navigate to frontend directory:
```bash
cd frontend
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your API URL
```

4. Start development server:
```bash
npm run dev
```

## Mobile App Build

### iOS
```bash
cd frontend
npm run cap:sync
npm run cap:ios
```

### Android
```bash
cd frontend
npm run cap:sync
npm run cap:android
```

## Features

### Judge Portal
- Login
- View assigned posters
- Evaluation form (1-5 scale, 3 criteria)
- Auto-save draft functionality
- Edit drafts until submission
- Submit final evaluation (locked after submission)
- Review submitted evaluations (read-only)

### Organizer Portal
- Data import (CSV)
- Auto-assignment algorithm
- Real-time progress monitoring
- Leaderboard by category

## Development Timeline

See project timeline in the original requirements document.

## License

MIT
