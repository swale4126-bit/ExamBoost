# ThinkPrep / ExaBoost — University Freshman Conceptual Examination Preparation Platform

ThinkPrep (ExaBoost) is a conceptual examination preparation and practice platform designed for university freshman students.

## Architecture Overview

- **Frontend (`/frontend`)**: React 19, Vite, Tailwind CSS (dark/light mode, mobile-responsive), React Router, TanStack Query, Recharts, Lucide React, Framer Motion.
- **Backend (`/backend`)**: Node.js, Express.js, JWT Authentication & RBAC, Zod validation, Multer + SheetJS (`xlsx`) bulk import/export, Vitest + Supertest integration tests.
- **Database (`/backend/prisma`)**: PostgreSQL 16 + Prisma ORM.
- **Question Bank Source (`/logic`)**: Original `logic .docx` preserved untouched and extracted deterministically via `backend/prisma/extract_logic_docx.py` into `backend/prisma/logic_questions.json` (282 questions: 180 MCQs, 62 True/False, 40 Short-Answer).

## Setup & Running Locally

### 1. Database Setup
Ensure PostgreSQL 16 is running and create `exaboost_db` (or update `backend/.env` `DATABASE_URL`):
```bash
cd backend
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
node prisma/seed.js
```
*(If running Node.js behind a Windows corporate/local root certificate store, set `NODE_OPTIONS=--use-system-ca` when running `prisma generate`.)*

### 2. Start Backend API
```bash
cd backend
npm run dev
```
The API listens on `http://localhost:5000`.

### 3. Start Frontend Application
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

## Default Seeded Accounts
- **Student**: `student@thinkprep.edu` / `Student@1234`
- **Administrator**: `admin@thinkprep.edu` / `Admin@1234`

## Adding Future Courses & Question Banks (Zero Code Changes)
1. Sign in as an **Administrator** and open **Admin Console → Courses, Chapters & Topics**.
2. Create any University, Department, Academic Year, Course, Chapter, or Topic (including prerequisite links).
3. Add questions individually via **Question Bank → New Question**, or open **Bulk Import & Export**, download the `.xlsx` template, upload your `.xlsx`/`.csv` file to inspect row-level validation errors before saving, and commit valid rows.
4. Set question approval status to `PUBLISHED` so they appear in student examinations.
