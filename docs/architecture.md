# CloudVault Architecture Overview

## Applications

1. **Frontend (`frontend/`)**
   - Built with React, Vite, React Router, Axios, Lucide icons, and Tailwind CSS v4 (`@tailwindcss/vite`).
   - Organized into `components/` (`common`, `layout`, `ui`), `pages/` (`auth`, `dashboard`), `services/`, `context/`, `hooks/`, and `utils/`.

2. **Backend (`backend/`)**
   - ES Module Node.js + Express.js API with Helmet, CORS, Morgan, rate limiting, centralized error handling, and 404 middleware.
   - Database layer prepared with Mongoose (`backend/src/config/db.js`) using `MONGODB_URI`.

3. **Planned Future Phases**
   - User authentication and JWT session management.
   - File metadata models and folder hierarchy APIs.
   - AWS S3 object storage integration via pre-signed URLs.
