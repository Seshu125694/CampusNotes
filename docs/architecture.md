# CampusNotes Architecture

- **Frontend**: React 18 + Vite + Tailwind CSS v4 (`frontend/src/`).
- **Primary Backend**: Node.js + Express.js REST API (`backend/`), featuring JWT authentication, bcrypt password hashing, Multer file validation (PDF/DOCX/PPT/PPTX up to 20 MB), and role-based access control for students and admins.
- **Database**: Relational schema (`database/schema.sql`) supporting MySQL 8.0+ in production and zero-config SQLite locally via `node:sqlite`.
- **AI Assistant**: `POST /api/ai/summarize` proxies to `python-ai/` when running or falls back to the built-in study synthesizer.
