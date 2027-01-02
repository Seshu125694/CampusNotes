# CampusNotes System Architecture (v4.0-hilo)

```text
                STUDENTS / CONTRIBUTORS / ADMINS
                  (Web Browser & Android APK)
                              │
                              ▼
               REACT + VITE + TAILWIND FRONTEND
     (Deep Navy / Indigo / Slate SaaS Design System,
      7 Languages, SVEC Calculator, Anti-Lag Booster)
                              │
                    HTTPS + Bearer JWT
                              │
                              ▼
                 NODE.JS + EXPRESS REST API
   (Helmet, Strict CORS, Rate Limiter, NoIndex Headers,
    Publication Book Censor v2.0, Magic-Byte Validator)
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
  POSTGRESQL / MYSQL /    PRIVATE FILE STORAGE   RAZORPAY API &
  SQLITE (Parameterized)  (AWS S3 / Local Disk)  HMAC-SHA256 WEBHOOK
```

## Security Controls
1. **Password Security:** `bcrypt` hashing (12 rounds), strong password validation, brute-force account lockouts.
2. **Authorization:** Strict server-side `requireAuth`, `requireStudent`, and `requireAdmin` middleware; never relies on frontend state.
3. **Payment Integrity:** Server-side order creation, `crypto.timingSafeEqual` signature verification on both checkout callbacks and webhooks, idempotent webhook processing, unpaid legacy upgrade hold enforcement, duplicate payment blocking (`409`).
4. **Upload Protection:** File extension allowlist, MIME-type check, magic-byte signature verification, 20 MB limit, SHA-256 hash deduplication, and Publication Book Censor v2.0 (`403 COPYRIGHT_CENSOR_BLOCKED`).
5. **Privacy & SEO:** `X-Robots-Tag: noindex, nofollow` on `/api/*`, `/dashboard`, `/profile`, `/admin`, and `/upload`.
6. **Auditability:** Security, moderation, maintenance, and payment events logged to `audit_logs` without storing secrets, passwords, or tokens.

## External Configuration Checklist
Configure in Render Environment Variables for live payments & strict custom-domain CORS:
- `DATABASE_URL` (PostgreSQL persistent connection)
- `JWT_SECRET` (strong random 32+ char key)
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET` (point webhook to `/api/auth/razorpay/webhook`)
- `ALLOWED_ORIGINS` (optional comma-separated custom domains)
