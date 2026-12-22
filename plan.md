# MediSlot Backend — Phase-by-Phase Implementation Plan

> **Project:** MediSlot — *Better Healthcare, Without the Wait.*  
> **Stack:** Node.js, Express.js, TypeScript, MongoDB Atlas (Native Driver), Zod, JWT (HttpOnly Cookies), Google OAuth (`google-auth-library`), Socket.IO  
> **Scope Note:** No payment gateway/method is included. Patients book appointments directly by selecting a doctor's available date & time slot.

---

## Target Folder Structure

```text
src/
├── config/
│   ├── env.ts              # Validated environment variables
│   └── database.ts         # MongoDB Atlas client, DB getter & index setup
├── middlewares/
│   ├── auth.middleware.ts      # verifyToken, verifyActiveUser
│   ├── role.middleware.ts      # verifyRole(...allowedRoles)
│   ├── validate.middleware.ts  # Zod request body/query/params validator
│   └── error.middleware.ts     # Centralized error handler
├── modules/
│   ├── auth/               # Register, login, Google OAuth, logout, /me
│   ├── users/              # Profile read/update
│   ├── specialties/        # Specialties CRUD (Admin)
│   ├── doctors/            # Public listing/details, Doctor profile, Admin verification/CRUD
│   ├── slots/              # Doctor date/time slot CRUD
│   ├── appointments/       # Time-slot booking, atomic lock, status transitions
│   ├── conversations/      # Appointment-scoped chat threads
│   ├── messages/           # REST message history & Socket.IO real-time sync
│   ├── notifications/      # (Optional P3) In-app notifications
│   └── admin/              # Platform stats, user role/status management, oversight
├── socket/
│   └── index.ts            # Socket.IO server, JWT handshake auth & room handlers
├── utils/
│   ├── AppError.ts
│   ├── asyncHandler.ts
│   └── jwt.ts
├── app.ts                  # Express app, CORS, cookie-parser, routes, errorHandler
└── server.ts               # HTTP server + MongoDB connect + Socket.IO attach
```

---

## Database Collections & Indexes (`MongoDB Native Driver`)

| Collection | Key Fields | Indexes |
|---|---|---|
| `users` | `name`, `email`, `passwordHash?`, `googleId?`, `role` (`patient` \| `doctor` \| `admin`), `status` (`active` \| `blocked`), `avatar?`, `doctorProfile?` (`specialization`, `qualification`, `experience`, `bio`, `verificationStatus`), `createdAt` | Unique: `email`, Sparse Unique: `googleId`; Normal: `role`, `status` |
| `specialties` | `name`, `description`, `isActive`, `createdAt` | Unique: `name` |
| `doctor_slots` | `doctorId`, `date`, `startAt`, `endAt`, `status` (`Available` \| `Booked`), `createdAt` | Compound: `{ doctorId: 1, startAt: 1 }`, `{ doctorId: 1, status: 1 }` |
| `appointments` | `patientId`, `doctorId`, `slotId`, `date`, `startAt`, `endAt`, `reason?`, `status` (`Pending` \| `Approved` \| `Rejected` \| `Completed` \| `Cancelled`), `createdAt`, `updatedAt` | `{ patientId: 1, createdAt: -1 }`, `{ doctorId: 1, createdAt: -1 }`, `{ slotId: 1 }` |
| `conversations` | `appointmentId`, `patientId`, `doctorId`, `lastMessage?`, `updatedAt` | Unique: `appointmentId`; `{ patientId: 1, updatedAt: -1 }`, `{ doctorId: 1, updatedAt: -1 }` |
| `messages` | `conversationId`, `senderId`, `message`, `isRead`, `createdAt` | `{ conversationId: 1, createdAt: 1 }` |

---

## Phase 0 — Project Bootstrap, Database & Core Middlewares (`P0`)

**Goal:** Establish a clean, type-safe Express + TypeScript server connected to MongoDB Atlas with standardized validation and error handling.

### Tasks
1. **Initialize TypeScript & Express Project**
   - Configure `package.json`, `tsconfig.json`, `eslint`/`prettier`, and dev scripts (`tsx watch src/server.ts`, `tsc` build).
   - Install core dependencies: `express`, `cors`, `cookie-parser`, `dotenv`, `mongodb`, `zod`, `helmet`, `morgan`.
2. **Environment & Database Config**
   - Create `src/config/env.ts` to validate required env vars (`PORT`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`, `GOOGLE_CLIENT_ID`, `NODE_ENV`) at startup.
   - Create `src/config/database.ts` using the native `MongoClient` with a singleton `connectDB()` / `getDB()` and an `ensureIndexes()` bootstrap function.
3. **Core Utilities & Middlewares**
   - `AppError.ts` (operational HTTP status + message) and `asyncHandler.ts`.
   - `validate.middleware.ts` (validate `body`, `query`, `params` against Zod schemas).
   - `error.middleware.ts` (consistent JSON error response, hiding stack traces in production).
4. **Express App & Health Check**
   - Configure `app.ts` with `cors({ origin: env.CLIENT_URL, credentials: true })`, `express.json()`, `cookieParser()`.
   - Add `GET /api/v1/health` returning server & DB status.

---

## Phase 1 — Authentication, RBAC & User Profile (`P0` / `P1`)

**Goal:** Secure cookie-based JWT authentication, Google OAuth, and strict server-side role & active-status enforcement.

### Tasks
1. **Auth Module (`modules/auth/`)**
   - `POST /api/v1/auth/register`: Hash password with `bcrypt`, assign default role `patient` (never trust client-supplied role), create user, issue JWT cookie.
   - `POST /api/v1/auth/login`: Verify email/password, reject `blocked` users, issue HttpOnly JWT cookie (`SameSite`, `Secure` in production).
   - `POST /api/v1/auth/google` (`P1`): Verify Google ID token using `google-auth-library`; create or link user with default `patient` role; issue JWT cookie.
   - `POST /api/v1/auth/logout`: Clear auth cookie cleanly.
   - `GET /api/v1/auth/me`: Return authenticated user's safe profile (excluding `passwordHash`).
2. **Security Middlewares (`middlewares/`)**
   - `verifyToken`: Extract & verify JWT from HttpOnly cookie; attach `req.user` (`userId`, `role`).
   - `verifyActiveUser`: Query DB to ensure user still exists and `status !== 'blocked'` (even if JWT is still valid).
   - `verifyRole(...roles)`: Enforce role-based access (`403 Forbidden` on mismatch).
3. **Users Module (`modules/users/`)**
   - `GET /api/v1/users/me` & `PATCH /api/v1/users/me` (update own name/avatar; prevent role/status self-escalation).

---

## Phase 2 — Specialties, Doctors & Time Slots CRUD (`P0` / `P1`)

**Goal:** Implement full CRUD on core resources (`specialties`, `doctor_slots`, `doctors`) with server-side search, filter, sort, and pagination.

### Tasks
1. **Specialties Module (`modules/specialties/`)**
   - `GET /api/v1/specialties` (Public read of active specialties; Admin can view all).
   - `POST /api/v1/specialties` (Admin only).
   - `PATCH /api/v1/specialties/:id` (Admin only).
   - `DELETE /api/v1/specialties/:id` (Admin only — soft-deactivate `isActive: false` if referenced by doctors).
2. **Doctors Module (`modules/doctors/`)**
   - `GET /api/v1/doctors` (Public): Server-side `search` (name/bio/qualification), `specialty`, `sort` (`experience`, `newest`), `page`, and `limit` pagination returning `{ data, meta: { total, page, limit, totalPages } }`.
   - `GET /api/v1/doctors/:id` (Public): Doctor profile + upcoming `Available` slots.
   - `POST /api/v1/doctors` (Admin): Create/promote verified doctor account.
   - `PATCH /api/v1/doctors/:id` (Admin: verify/update/deactivate; Owning Doctor: update permitted `doctorProfile` fields).
   - `DELETE /api/v1/doctors/:id` (Admin: soft-delete/deactivate to preserve historical appointments).
3. **Time Slots Module (`modules/slots/`)**
   - `GET /api/v1/doctors/:id/slots` (Public): Filterable by `date` and `status` (`Available` by default for patients).
   - `POST /api/v1/slots` (Doctor only): Create single or batch time slots (`startAt`, `endAt`), validating `endAt > startAt` and preventing overlapping slots for the same doctor.
   - `PATCH /api/v1/slots/:id` (Owning Doctor only): Edit slot time only if `status === 'Available'`.
   - `DELETE /api/v1/slots/:id` (Owning Doctor only): Delete slot only if `status === 'Available'`.

---

## Phase 3 — Time-Slot Appointment Booking & Double-Booking Prevention (`P0`)

**Goal:** Enable patients to book an appointment by selecting a time slot, with atomic concurrency safety and strict status transition rules.

### Tasks
1. **Atomic Time-Slot Booking (`POST /api/v1/appointments`)**
   - Accessible to `patient` role only.
   - Validate `doctorId`, `slotId`, and optional `reason` via Zod.
   - Atomically claim the slot using `doctor_slots.findOneAndUpdate({ _id: slotId, doctorId, status: 'Available' }, { $set: { status: 'Booked' } })` (and wrap in a MongoDB transaction on replica-set Atlas, or use compensating release if appointment insert fails).
   - If no slot is matched, reject with `409 Conflict` ("Selected time slot is no longer available").
   - Insert appointment with `status: 'Pending'`.
2. **Appointment Listing (`GET /api/v1/appointments`)**
   - Patient: sees only own appointments (`patientId === req.user.userId`), populated with doctor & slot details.
   - Doctor: sees only assigned appointments (`doctorId === req.user.userId`), populated with patient & slot details.
   - Support filtering by `status` and pagination.
3. **Appointment Status Transitions**
   - `PATCH /api/v1/appointments/:id/status` (Owning Doctor only):
     - `Pending` → `Approved` or `Rejected` (if `Rejected`, release `slotId` back to `Available`).
     - `Approved` → `Completed`.
     - Reject invalid transitions with `400 Bad Request`.
   - `PATCH /api/v1/appointments/:id/cancel` (Owning Patient only):
     - Permitted when status is `Pending` or `Approved` (before consultation).
     - Update status to `Cancelled` and atomically release `slotId` back to `Available`.

---

## Phase 4 — Patient–Doctor Private Messaging (`P2`)

**Goal:** Provide appointment-scoped private messaging between a Patient and their booked Doctor via REST history + Socket.IO real-time events.

### Tasks
1. **Conversations & Messages REST API (`modules/conversations/`, `modules/messages/`)**
   - Auto-create or fetch conversation linked to an `appointmentId`.
   - `GET /api/v1/conversations`: List conversations where `req.user.userId` is `patientId` or `doctorId`.
   - `GET /api/v1/conversations/:id/messages`: Verify membership (`403` for non-members, including Admin), return paginated message history, and mark incoming messages as `isRead: true`.
   - `POST /api/v1/conversations/:id/messages`: Verify membership, persist message, update `conversation.lastMessage` & `updatedAt`.
2. **Socket.IO Real-Time Layer (`socket/index.ts`)**
   - Authenticate socket handshake by verifying the JWT from cookies (never trust client-sent `userId`).
   - On `join_conversation`, verify the authenticated user belongs to that `conversationId` before joining the room.
   - On `send_message`, persist to MongoDB and emit `new_message` to the conversation room.

---

## Phase 5 — Admin Management & Role Dashboards (`P0` / `P1`)

**Goal:** Provide database-backed analytics and administrative controls for users, doctors, specialties, and appointments.

### Tasks
1. **Admin Module (`modules/admin/`)**
   - `GET /api/v1/admin/stats`: Aggregated counts for total users, doctors (verified/pending), patients, and appointments by status.
   - `GET /api/v1/admin/users`: Searchable, filterable, paginated user list.
   - `PATCH /api/v1/admin/users/:id/role`: Assign `patient` | `doctor` | `admin` role.
   - `PATCH /api/v1/admin/users/:id/status`: Block or unblock user (`active` | `blocked`).
   - `GET /api/v1/admin/appointments`: Platform-wide appointment oversight with filters.
2. **Patient & Doctor Dashboard Stats**
   - `GET /api/v1/appointments/stats`: Return role-specific MongoDB aggregations (Patient: total, upcoming, pending, completed; Doctor: total, pending, approved, completed).
   - `GET /api/v1/doctors/me/patients`: Return distinct patients who have booked with the authenticated doctor.

---

## Phase 6 — Testing, Deployment & Documentation (`P0` / `P1`)

**Goal:** Verify security, concurrency, and RBAC rules, deploy to Render, and finalize documentation.

### Tasks
1. **Verification Checklist**
   - [ ] Patient/Doctor/Admin login & `GET /auth/me` return expected roles.
   - [ ] Patient calling `/admin/*` receives `403 Forbidden`.
   - [ ] Doctor A cannot modify Doctor B's slots or appointments (`403`/`404`).
   - [ ] Blocked user with an existing valid JWT is denied by `verifyActiveUser`.
   - [ ] Concurrent `POST /appointments` on the same `slotId` succeeds for only 1 request (`201`) and fails for the other (`409`).
   - [ ] Non-member attempting to read/send messages in a conversation receives `403`.
   - [ ] Server-side search, specialty filter, sort, and pagination work accurately.
2. **Deployment (Render)**
   - Configure `app.set('trust proxy', 1)` for secure cookies behind Render proxy.
   - Verify WebSocket support for Socket.IO and production `CORS` origin matching Vercel client URL.
3. **Documentation (`README.md`)**
   - Add architecture overview, environment variable template (`.env.example`), local setup commands, API endpoint summary, and seeded test credentials.
