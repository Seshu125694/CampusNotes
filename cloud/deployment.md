# Deployment Guide

- **Frontend (`frontend/`)**: Deploy to Vercel (`npm run build`, output `dist/`) with `VITE_API_URL` pointing to your backend API.
- **Backend (`backend/`)**: Deploy to Render or AWS EC2 (`npm start`), or run the full stack via `docker compose up -d`.
- **AI Microservice (`python-ai/`)**: Run `uvicorn app:app --host 0.0.0.0 --port 8000` and set `PYTHON_AI_URL` in backend `.env`.
