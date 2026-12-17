# CloudVault Authentication & Security Architecture

## API Endpoints

| Method | Endpoint | Access | Rate Limited | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Yes (`authRateLimiter`) | Creates a standard `"user"` account, hashes password with `bcryptjs`, and sets an HttpOnly JWT cookie. |
| `POST` | `/api/auth/login` | Public | Yes (`authRateLimiter`) | Validates credentials, rejects inactive users, and sets an HttpOnly JWT cookie. |
| `POST` | `/api/auth/logout` | Public | General `/api` limiter | Clears the authentication cookie using matching cookie attributes. |
| `GET` | `/api/auth/me` | Protected (`authenticate`) | General `/api` limiter | Verifies the HttpOnly JWT cookie and returns the sanitized current user profile. |

## Cookie & JWT Configuration

- **JWT Secret**: Loaded from `JWT_SECRET` in `backend/.env`; startup fails fast if missing.
- **JWT Expiry**: `1d`.
- **Cookie Name**: `cloudvault_token`.
- **Cookie Flags (Local/Same-Site)**: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure=true` when `NODE_ENV=production`.
- **Browser Storage**: No tokens are stored in `localStorage` or `sessionStorage`.

## Cross-Site Production Deployment Note

If the React frontend and Express API are deployed on separate origins (cross-site) in production:

1. Configure the authentication cookie with `SameSite=None` and `Secure=true` (HTTPS is required by browsers for `SameSite=None`).
2. Keep `CORS` strictly restricted to the exact production `FRONTEND_URL` with `credentials: true`.
3. Implement CSRF protection (such as a double-submit CSRF token cookie + custom header verification) for state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`).
