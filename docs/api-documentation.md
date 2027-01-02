# CampusNotes API Documentation (v4.0-hilo)

Base URL:
- **Production:** `https://seshu6159-rh1i.onrender.com/api`
- **Local Development:** `http://localhost:5000/api`

All `/api/*` responses include `X-Robots-Tag: noindex, nofollow` and rate-limit headers (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`).

## Authentication & Security
- Bearer JWT tokens (`Authorization: Bearer <token>`)
- Brute-force lockout after 5 failed attempts (3-minute lock)
- Role-based access control (`student`, `moderator`, `admin`, `super_admin`)
- `bcrypt` password hashing (cost 12) + strong password policy (`>=8` chars, upper, lower, digit)
- Strict CORS origin allowlist (`ALLOWED_ORIGINS`)

### Endpoints
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | API health, database engine (`postgres`/`mysql`/`sqlite`), maintenance status |
| `POST` | `/auth/register` | Public | Register student (paid tiers require verified Razorpay `paymentOrderId` + `paymentToken`) |
| `POST` | `/auth/login` | Public | Student or Admin sign-in (enforces 24h warning block) |
| `POST` | `/auth/logout` | Auth | Revoke current JWT token |
| `POST` | `/auth/forgot-password` | Public | Generate 6-digit SHA-256 hashed 15-minute reset code |
| `POST` | `/auth/reset-password` | Public | Reset password with valid code |
| `POST` | `/auth/change-password` | Auth | Rotate password and revoke prior JWT |
| `GET` | `/auth/profile` | Auth | Full profile, stats, standing, subscription, security pass, recent uploads/activity |
| `PUT` | `/auth/profile` | Auth | Update student profile fields or admin display name |
| `GET` | `/auth/admin/signup-status` | Public | 5-minute admin signup window status |
| `POST` | `/auth/admin/register` | Public | Create admin account during open window (auto-locks until `5/1/2027`) |
| `GET` | `/auth/security-pass` | Auth | Security Pass status |
| `POST` | `/auth/security-pass/setup` | Auth | Configure PIN + biometric flag |
| `POST` | `/auth/security-pass/verify` | Auth | Verify Security Pass PIN |
| `DELETE` | `/auth/security-pass` | Auth | Disable Security Pass |

## Plans & Razorpay Payments
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/auth/plans` | Public | Active plan catalog (`free`, `pro`, `campus`) & Razorpay mode |
| `GET` | `/auth/subscription` | Auth | Current membership & payment-hold status |
| `POST` | `/auth/subscription` | Auth | Switch plan (rejects unpaid paid upgrades with `402`) |
| `POST` | `/auth/razorpay/guest-order` | Public | Create Razorpay order before registration |
| `POST` | `/auth/razorpay/guest-verify` | Public | Verify guest payment via HMAC-SHA256 |
| `POST` | `/auth/razorpay/order` | Auth | Create order for existing account (blocks duplicate paid orders with `409`) |
| `POST` | `/auth/razorpay/verify` | Auth | Verify signature & activate membership |
| `POST` | `/auth/razorpay/webhook` | Razorpay | Verified (`X-Razorpay-Signature`) idempotent webhook (`payment.captured`, `order.paid`, `payment.failed`) |
| `GET` | `/auth/payments` | Auth | Authenticated user payment history |

## Academic Resource Library
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/notes/taxonomy` | Public | Departments, semesters, subjects, categories, storage provider |
| `POST` | `/notes/censor-check` | Public | Publication Book Censor v2.0 weighted risk evaluation (`0–100`) |
| `GET` | `/notes` | Optional | Search & filter approved notes (dept, sem, subject, category, unit, format, sort) |
| `GET` | `/notes/:id` | Optional | Resource metadata, reviews, rating summary |
| `GET` | `/notes/:id/preview` | Optional | Stream inline preview |
| `GET` | `/notes/:id/download` | Optional | Download resource & log download history |
| `POST` | `/notes` | Student | Upload PDF/DOCX/PPT (magic-byte check, SHA-256 hash, copyright censor, pending moderation) |
| `PUT` | `/notes/:id` | Student | Update own note metadata |
| `DELETE` | `/notes/:id` | Student | Delete own note |
| `POST` | `/notes/:id/bookmark` | Student | Toggle bookmark |
| `POST` | `/notes/:id/reviews` | Student | Rate & review note |
| `POST` | `/notes/:id/report` | Student | Report inappropriate/copyrighted resource |

## Admin Console (Strict RBAC)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/admin/analytics` | Admin | Real DB counts, department/category stats, top downloads |
| `GET` | `/admin/students` | Admin | List registered students |
| `GET` | `/admin/students/:id/details` | Admin | Full student details, standing, subscription, payments, uploads |
| `PATCH` | `/admin/students/:id/toggle` | Admin | Activate or suspend student account |
| `GET` | `/admin/notes` | Admin | Moderation queue (`all`, `pending`, `approved`, `rejected`) |
| `PATCH` | `/admin/notes/:id/approve` | Admin | Approve & publish note |
| `PATCH` | `/admin/notes/:id/reject` | Admin | Reject note with reason |
| `DELETE` | `/admin/notes/:id` | Admin | Permanently delete note & stored file |
| `GET` | `/admin/reports` | Admin | Content reports queue |
| `PATCH` | `/admin/reports/:id` | Admin | Resolve or dismiss report |
| `GET` | `/admin/audit-logs` | Admin | Recent security & moderation audit events |
| `GET` | `/admin/standing` | Admin | Rewards, penalties, warnings (`>7` = 24h auto-block) |
| `POST` | `/admin/students/:id/reward` | Admin | Award reward points |
| `POST` | `/admin/students/:id/penalty` | Admin | Apply penalty points |
| `POST` | `/admin/students/:id/warning` | Admin | Issue warning (`#8` auto-blocks 24h) |
| `POST` | `/admin/students/:id/unblock` | Admin | Lift 24h block |
| `GET` | `/admin/maintenance` | Admin | Manual & monthly 1–4 auto-maintenance status |
| `POST` | `/admin/maintenance/run-now` | Admin | Run maintenance cleanup cycle |
| `GET` | `/admin/database/integrity` | Admin | Duplicate email, roll number, and file-hash scan |
| `POST` | `/admin/database/cleanup` | Admin | Remove duplicate identities safely |
