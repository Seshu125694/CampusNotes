# CampusNotes API Documentation

- `GET /api/health` — API and database status
- `POST /api/auth/register` — Register a student account
- `POST /api/auth/login` — Login as student or admin
- `POST /api/auth/logout` — Revoke current JWT token
- `GET /api/auth/profile` & `PUT /api/auth/profile` — View/update profile
- `GET /api/notes/taxonomy` — Departments, semesters, subjects, categories
- `GET /api/notes` — Search, filter, and sort approved notes (or `mine=true` for student uploads)
- `GET /api/notes/:id` — Note details and student reviews
- `GET /api/notes/:id/download` — Download file and increment counter
- `POST /api/notes` — Multipart upload (PDF, DOCX, PPT, PPTX)
- `POST /api/notes/:id/bookmark` — Toggle bookmark
- `POST /api/notes/:id/reviews` — Submit or update rating (1–5) and comment
- `POST /api/notes/:id/report` — Report content to moderators
- `GET /api/admin/analytics`, `GET /api/admin/students`, `GET /api/admin/notes`, `PATCH /api/admin/notes/:id/approve`, `PATCH /api/admin/notes/:id/reject`, `DELETE /api/admin/notes/:id` — Admin moderation & analytics
