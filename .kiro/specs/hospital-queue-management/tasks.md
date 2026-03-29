# Implementation Plan: Hospital Queue Management System

## Overview

Incremental implementation of the Hospital Queue Management System using Node.js + Express + MongoDB + Socket.IO (backend) and React (frontend). Tasks build from data models and core services up through API endpoints, real-time sync, frontend components, and optional notifications.

## Tasks

- [x] 1. Project setup and data models
  - Initialize Node.js/Express project with TypeScript, Mongoose, Socket.IO, and fast-check dependencies
  - Create Mongoose schemas for `Patient`, `QueueSession`, and `Admin` with all fields and indexes defined in the design
  - Add unique compound index `{ sessionId, tokenNumber }` on Patient and unique index on Admin username
  - _Requirements: 2.2, 9.1_

- [x] 2. Auth Service
  - [x] 2.1 Implement `POST /api/auth/login` endpoint
    - Hash comparison with bcrypt (cost >= 10), issue signed JWT (8h expiry) on success, return 401 on failure
    - Create `authenticateJWT` middleware that validates Bearer tokens on protected routes
    - Add admin seeding script to create initial admin with bcrypt-hashed password
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [ ]* 2.2 Write unit tests for Auth Service
    - Valid credentials → 200 + JWT; invalid credentials → 401; missing/expired JWT on protected route → 401
    - _Requirements: 5.1, 5.2, 5.4, 5.5_

  - [ ]* 2.3 Write property test for Auth Service
    - **Property 5: Authentication rejects invalid or missing credentials**
    - **Property 6: Admin passwords stored as bcrypt hashes**
    - **Validates: Requirements 5.2, 5.3, 5.4, 5.5, 5.6**

- [x] 3. Queue Service — core state management
  - [x] 3.1 Implement `getOrCreateActiveSession` helper
    - On startup, restore active session from MongoDB; create new session if none exists
    - _Requirements: 9.2_

  - [x] 3.2 Implement wait-time calculation utility
    - `calcEstimatedWait(position: number, avgMinutes: number): number` — returns `Math.ceil((position - 1) * avgMinutes)`, 0 for position 1
    - _Requirements: 4.1, 4.2, 4.4, 4.5_

  - [ ]* 3.3 Write property test for wait-time calculation
    - **Property 4: Wait time formula correctness**
    - **Validates: Requirements 4.1, 4.2, 4.4, 4.5**

- [x] 4. Patient Registration endpoint
  - [x] 4.1 Implement `POST /api/patients`
    - Validate required fields (name, age, problemDescription); validate age is a positive integer ≤ 150
    - Atomically increment `lastTokenIssued` on the active session and persist Patient before responding
    - Return 201 `{ tokenNumber, position, estimatedWaitMinutes }` or 400 with descriptive error
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.4, 9.1_

  - [ ]* 4.2 Write unit tests for registration endpoint
    - Valid payload → 201 with correct token/position/wait; each invalid input variant → 400; DB write failure → 500
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 9.4_

  - [ ]* 4.3 Write property tests for registration
    - **Property 1: Valid registration assigns next sequential token**
    - **Property 2: Invalid registration inputs are rejected**
    - **Validates: Requirements 1.1, 1.2, 1.4, 1.5, 2.1, 2.2, 9.1**

- [x] 5. Queue Management endpoints
  - [x] 5.1 Implement `GET /api/queue`
    - Return current `QueueState` (currentToken, waitingCount, waitingPatients with estimatedWaitMinutes, sessionId)
    - _Requirements: 3.1, 3.2, 6.5, 6.6_

  - [x] 5.2 Implement `POST /api/queue/call-next` (JWT required)
    - Find lowest tokenNumber patient with status 'waiting'; set to 'serving', update session currentToken
    - If no waiting patients, return HTTP 200 informational response without changing state
    - Persist to DB before updating in-memory state; return 500 without state change on DB failure
    - _Requirements: 6.1, 6.2, 9.1, 9.4_

  - [x] 5.3 Implement `POST /api/queue/skip/:tokenNumber` (JWT required)
    - Find patient by tokenNumber in current session with status 'waiting'; set to 'skipped'
    - Advance currentToken to next waiting patient; return 404 if patient not found or not waiting
    - _Requirements: 6.3_

  - [x] 5.4 Implement `POST /api/queue/reset` (JWT required)
    - Set all patients in active session to 'archived', set currentToken to null, mark session inactive
    - Create new active QueueSession; persist all changes atomically before responding
    - _Requirements: 2.3, 6.4, 9.1_

  - [ ]* 5.5 Write unit tests for queue management endpoints
    - Call Next: advances token; empty queue returns informational 200; DB failure returns 500
    - Skip: marks skipped and advances; non-existent token returns 404
    - Reset: archives all patients; new session starts with null currentToken
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 9.4_

  - [ ]* 5.6 Write property tests for queue management
    - **Property 3: Queue reset restarts token sequence from 1**
    - **Property 7: Call Next advances current token to next waiting patient**
    - **Property 8: Skip marks patient skipped and advances queue**
    - **Property 9: Reset archives all patients and starts a new session**
    - **Validates: Requirements 2.3, 6.1, 6.3, 6.4**

- [x] 6. Checkpoint — Ensure all backend tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Socket.IO real-time synchronization
  - [x] 7.1 Wire Socket.IO server to Express HTTP server
    - On client connect, emit `queue:state` with current queue state immediately
    - Export a `broadcastQueueUpdate(state: QueueState)` helper used by Queue Service after every mutation
    - _Requirements: 7.1, 7.3_

  - [x] 7.2 Integrate `broadcastQueueUpdate` into all queue-mutating operations
    - Call after successful DB write in: patient registration, call-next, skip, reset
    - _Requirements: 1.6, 6.7, 7.2_

  - [ ]* 7.3 Write property test for real-time synchronization
    - **Property 10: Queue state changes broadcast to all connected clients**
    - **Property 11: Queue state display invariant**
    - **Validates: Requirements 1.6, 3.1, 3.2, 3.4, 6.7, 7.2**

- [x] 8. Server restart recovery
  - [x] 8.1 Implement startup restoration in Queue Service
    - On server start, query MongoDB for the active session and load currentToken and waiting patients into memory
    - _Requirements: 9.2_

  - [ ]* 8.2 Write property test for persistence and recovery
    - **Property 14: Server restart restores active session state**
    - **Property 15: Database write failure does not corrupt in-memory state**
    - **Validates: Requirements 9.2, 9.4**

- [x] 9. React frontend — Display Screen and Registration
  - [x] 9.1 Scaffold React app with routing
    - Set up React project with TypeScript; configure routes for `/` (DisplayScreen), `/register` (RegistrationForm), `/admin` (AdminDashboard)
    - Initialize Socket.IO client connection shared across components
    - _Requirements: 3.4, 7.4_

  - [x] 9.2 Implement `RegistrationForm` component
    - Form with name, age, problemDescription (required) and phone (optional) fields
    - POST to `/api/patients`; on success show token number, position, and estimated wait time
    - Display descriptive validation errors returned from the API
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 8.1_

  - [x] 9.3 Implement `DisplayScreen` component
    - Subscribe to `queue:update` Socket.IO event; show currentToken, waitingCount, and per-patient estimatedWaitMinutes
    - Show "No patients currently waiting" when queue is empty
    - _Requirements: 3.1, 3.2, 3.4, 3.5, 3.6_

- [x] 10. React frontend — Admin Dashboard
  - [x] 10.1 Implement `AdminLogin` component
    - POST credentials to `/api/auth/login`; store JWT in memory (not localStorage); redirect to dashboard on success
    - _Requirements: 5.1, 5.2_

  - [x] 10.2 Implement `AdminDashboard` component
    - Display full waiting patient list (tokenNumber, name, estimatedWaitMinutes) and current token with patient name
    - Call Next, Skip (per patient), and Reset Queue buttons that call the respective API endpoints with JWT header
    - Subscribe to `queue:update` to keep the view in sync without page reload
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 7.2_

- [x] 11. Optional Notification Service
  - [x] 11.1 Implement `NotificationService` with feature flag
    - Guard all notification logic behind `NOTIFICATIONS_ENABLED` env var; when disabled, export a no-op
    - After each queue mutation, check if any waiting patient's position dropped to ≤ 3 and has a phone number; if so, send SMS via Twilio SDK
    - On SMS failure, log `{ tokenNumber, attempt, error }` and retry up to 2 times with exponential backoff; do not block queue operations
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [ ]* 11.2 Write property tests for Notification Service
    - **Property 12: SMS notification triggered at position threshold**
    - **Property 13: SMS failure is logged and retried at most twice**
    - **Validates: Requirements 8.2, 8.4**

- [x] 12. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests use **fast-check** with a minimum of 100 iterations each
- Each property test file must include the comment tag: `// Feature: hospital-queue-management, Property <N>: <property_text>`
- JWT must be stored in memory on the frontend (not localStorage) to avoid XSS exposure
- The Notification Service is fully decoupled via `NOTIFICATIONS_ENABLED` env var and never blocks queue operations
