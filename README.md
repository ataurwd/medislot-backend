# MediSlot Backend

**Better Healthcare, Without the Wait.**

Backend API and real-time messaging server for the MediSlot healthcare appointment booking and patient–doctor communication platform.

## Tech Stack

- **Runtime & Framework:** Node.js, Express.js, TypeScript
- **Database:** MongoDB Atlas (Native MongoDB Driver)
- **Validation:** Zod
- **Authentication:** JWT (HttpOnly cookies), bcrypt, Google OAuth (`google-auth-library`)
- **Real-Time Messaging:** Socket.IO (authenticated via JWT cookie handshake)

## Architecture Overview

- `src/config/`: Environment validation (`env.ts`) and MongoDB connection + index setup (`database.ts`)
- `src/middlewares/`: `verifyToken`, `verifyActiveUser`, `verifyRole`, `validateRequest`, `errorHandler`
- `src/modules/`: `auth`, `users`, `specialties`, `doctors`, `slots`, `appointments`, `conversations`, `messages`, `admin`
- `src/socket/`: Socket.IO server with cookie-based JWT verification and appointment-scoped rooms

## Setup & Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your values:
   ```bash
   cp .env.example .env
   ```
3. Seed sample specialties, users, and doctor time slots:
   ```bash
   npm run seed
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```

## Seeded Test Accounts (`npm run seed`)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@medislot.local` | `MediSlot@123` |
| Doctor | `dr.rahman@medislot.local` | `MediSlot@123` |
| Doctor | `dr.sadia@medislot.local` | `MediSlot@123` |
| Patient | `patient@medislot.local` | `MediSlot@123` |

## API Endpoints (`/api/v1`)

- **Health:** `GET /health`
- **Auth:** `POST /auth/register`, `POST /auth/login`, `POST /auth/google`, `POST /auth/logout`, `GET /auth/me`
- **Users:** `GET /users/me`, `PATCH /users/me`
- **Specialties:** `GET /specialties`, `POST /specialties`, `PATCH /specialties/:id`, `DELETE /specialties/:id`
- **Doctors:** `GET /doctors`, `GET /doctors/:id`, `GET /doctors/:id/slots`, `GET /doctors/me/patients`, `POST /doctors`, `PATCH /doctors/:id`, `DELETE /doctors/:id`
- **Slots:** `GET /slots/me`, `POST /slots`, `PATCH /slots/:id`, `DELETE /slots/:id`
- **Appointments:** `POST /appointments`, `GET /appointments`, `GET /appointments/stats`, `PATCH /appointments/:id/status`, `PATCH /appointments/:id/cancel`
- **Messaging:** `GET /conversations`, `POST /conversations/appointment/:appointmentId`, `GET /conversations/:id/messages`, `POST /conversations/:id/messages`
- **Admin:** `GET /admin/stats`, `GET /admin/users`, `PATCH /admin/users/:id/role`, `PATCH /admin/users/:id/status`, `GET /admin/appointments`

## Production Deployment (Render)

- `app.set('trust proxy', 1)` is enabled for secure cross-site cookies behind Render's proxy.
- Set `NODE_ENV=production`, `CLIENT_URL=https://<your-vercel-app>.vercel.app`, and a strong `JWT_SECRET`.
