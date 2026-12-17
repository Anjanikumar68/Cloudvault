# CloudVault — Cloud File Management System

CloudVault is a modular MERN stack cloud file management platform with separate frontend (React + Vite + Tailwind CSS v4) and backend (Node.js + Express + Mongoose) applications.

## Project Structure

```text
CloudVault/
├── frontend/          # React + Vite + Tailwind CSS v4 client
├── backend/           # Node.js + Express + Mongoose ES Module API
├── docs/              # Architecture and developer documentation
├── .gitignore
├── package.json       # Root workspace scripts (concurrently)
└── README.md
```

## Prerequisites

- Node.js 22.x
- npm 11.x (or compatible)
- MongoDB Atlas connection string (for database persistence)

## Environment Setup

Create `.env` files from the provided examples before running with real database/auth secrets:

1. Backend (`backend/.env` from `backend/.env.example`):
   ```env
   PORT=5000
   NODE_ENV=development
   FRONTEND_URL=http://localhost:5173
   MONGODB_URI=
   JWT_SECRET=
   ```
2. Frontend (`frontend/.env` from `frontend/.env.example`):
   ```env
   VITE_API_URL=http://localhost:5000/api
   ```

## Installation

```bash
npm run install:all
```

## Running the Application

Start both frontend and backend together from the project root:

```bash
npm run dev
```

Or run each application independently:

- Frontend (`http://localhost:5173`):
  ```bash
  npm run dev:frontend
  ```
- Backend (`http://localhost:5000`):
  ```bash
  npm run dev:backend
  ```

## Health Check

```http
GET http://localhost:5000/api/health
```

Expected response:

```json
{
  "success": true,
  "message": "CloudVault API is running"
}
```
