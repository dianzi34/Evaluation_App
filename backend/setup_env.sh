#!/bin/bash
# Setup script for backend environment

cat > .env << EOF
# Using port 5434 to avoid conflict with local PostgreSQL (5432) and other projects (5433)
DATABASE_URL=postgresql://user:password@localhost:5434/evaluation_db
SECRET_KEY=dev-secret-key-change-in-production-min-32-chars-please
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
EOF

echo ".env file created successfully!"
echo "Database URL: postgresql://user:password@localhost:5433/evaluation_db"

