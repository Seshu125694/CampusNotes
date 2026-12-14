# CampusNotes – Full Stack College Notes Sharing Platform

**Live Website:** https://seshu6159-rh1i.onrender.com

A unified full-stack academic resource sharing platform built with React, Vite, Tailwind CSS, Node.js, Express.js, and MySQL (with zero-config local SQLite support).

The AIML catalog includes starter courses and sample notes for Reinforcement Learning (CS166), Machine Learning (AIML301), and Deep Learning (AIML401).

To store new uploads in AWS S3, set `STORAGE_PROVIDER=s3`, `AWS_REGION`, and `AWS_BUCKET_NAME` in `backend/.env`, and provide AWS credentials through an IAM role or the AWS SDK credential chain. See [cloud/aws-setup.md](./cloud/aws-setup.md).

## Unified Quick Start (Single Origin on Port 5000)

From the project root (`CampusNotes/`):

```bash
npm run install:all
npm run build
npm start
```

Open `http://localhost:5000` — Express serves both the compiled React frontend and all `/api/*` endpoints from one unified origin.

### Development Mode (Hot Reload)
```bash
npm run dev
```
Runs `backend` (`http://localhost:5000`) and `frontend` Vite dev server (`http://localhost:5173` with `/api` proxy) together.

### Run Automated Tests
```bash
npm test
```

## Demo Credentials
- **Student:** `aarav@campusnotes.edu` / `Student@123`
- **Admin:** `admin@campusnotes.edu` / `Admin@123`
