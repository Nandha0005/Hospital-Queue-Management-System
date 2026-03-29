# Design Document: Hospital Queue Management System

## Overview

The Hospital Queue Management System is a real-time web application that manages patient queues in clinics and hospitals. Patients register at a kiosk or reception desk and receive a sequential token number. A live display screen shows the current token being served and estimated wait times. Admins manage the queue through a protected dashboard. All connected devices stay synchronized via WebSocket (Socket.IO) without requiring page refreshes.

The system is composed of:
- A React single-page application (frontend) serving both the patient-facing display and the admin dashboard
- A Node.js + Express REST API (backend) handling business logic and data persistence
- A MongoDB database for persistent storage of patients, tokens, and queue sessions
- A Socket.IO server (co-located with Express) for real-time event broadcasting
- An optional Notification Service for SMS alerts via a third-party provider (e.g., Twilio)

---

## Architecture

```mermaid
graph TD
    subgraph Client Layer
        A[Patient Kiosk / Registration UI]
        B[Display Screen UI]
        C[Admin Dashboard UI]
    end

    subgraph Server Layer
        D[Express REST API]
        E[Socket.IO Server]
        F[Auth Service]
        G[Queue Service]
        H[Notification Service - optional]
    end

    subgraph Data Layer
        I[(MongoDB)]
    end

    A -- HTTP POST /api/patients --> D
    C -- HTTP REST /api/admin/** --> D
    D -- JWT Auth --> F
    D -- Queue ops --> G
    G -- persist --> I
    G -- emit events --> E
    E -- WebSocket broadcast --> A
    E -- WebSocket broadcast --> B
    E -- WebSocket broadcast --> C
    G -- trigger --> H
    H -- SMS via Twilio --> ExternalSMS[External SMS Provider]
```

### Key Architectural Decisions

- Socket.IO server shares the same Node.js process as Express to simplify deployment and allow the Queue Service to emit events directly after database writes.
- JWT authentication is stateless; tokens are validated on every protected request via middleware without a session store.
- The Notification Service is feature-flagged via an environment variable (`NOTIFICATIONS_ENABLED`). When disabled, it is a no-op and does not affect queue behavior.
- MongoDB is used with Mongoose ODM for schema validation and query convenience.

---

## Components and Interfaces

### REST API Endpoints

#### Patient Registration
```
POST /api/patients
Body: { name: string, age: number, problemDescription: string, phone?: string }
Response 201: { tokenNumber: number, position: number, estimatedWaitMinutes: number }
Response 400: { error: string }
```

#### Admin Authentication
```
POST /api/auth/login
Body: { username: string, password: string }
Response 200: { token: string }
Response 401: { error: string }
```

#### Queue Management (all require Authorization: Bearer <jwt>)
```
GET    /api/queue              → current queue state
POST   /api/queue/call-next    → advance to next patient
POST   /api/queue/skip/:tokenNumber  → skip a specific patient
POST   /api/queue/reset        → reset queue and start new session
```

### Socket.IO Events

| Event Name       | Direction        | Payload                          | Description                              |
|------------------|------------------|----------------------------------|------------------------------------------|
| `queue:update`   | Server → Client  | `QueueState`                     | Emitted on any queue state change        |
| `queue:state`    | Server → Client  | `QueueState`                     | Emitted to a newly connected client      |

`QueueState` shape:
```json
{
  "currentToken": 3,
  "waitingCount": 5,
  "waitingPatients": [
    { "tokenNumber": 4, "name": "Alice", "estimatedWaitMinutes": 10 }
  ],
  "sessionId": "abc123"
}
```

### Frontend Components

- `RegistrationForm` — patient self-registration, posts to `/api/patients`, shows token confirmation
- `DisplayScreen` — public TV/kiosk view, subscribes to `queue:update`, shows current token and wait list
- `AdminLogin` — login form, stores JWT in memory (not localStorage for XSS safety)
- `AdminDashboard` — protected view, shows full patient list, call/skip/reset controls, subscribes to `queue:update`

---

## Data Models

### Patient Document (MongoDB)

```typescript
interface Patient {
  _id: ObjectId;
  sessionId: ObjectId;          // reference to QueueSession
  tokenNumber: number;          // sequential within session
  name: string;
  age: number;
  problemDescription: string;
  phone?: string;               // optional, for SMS notifications
  status: 'waiting' | 'serving' | 'served' | 'skipped' | 'archived';
  registeredAt: Date;
  calledAt?: Date;
  notificationSent?: boolean;
}
```

### QueueSession Document (MongoDB)

```typescript
interface QueueSession {
  _id: ObjectId;
  startedAt: Date;
  endedAt?: Date;
  currentToken: number | null;  // null when queue is empty or reset
  lastTokenIssued: number;      // counter for next token assignment
  isActive: boolean;
  avgConsultationMinutes: number; // default 10, configurable
}
```

### Admin Document (MongoDB)

```typescript
interface Admin {
  _id: ObjectId;
  username: string;
  passwordHash: string;         // bcrypt, cost factor >= 10
  createdAt: Date;
}
```

### Indexes

- `Patient`: `{ sessionId: 1, tokenNumber: 1 }` unique index to enforce token uniqueness per session
- `Patient`: `{ sessionId: 1, status: 1 }` for efficient waiting-list queries
- `QueueSession`: `{ isActive: 1 }` for fast active session lookup
- `Admin`: `{ username: 1 }` unique index

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*


### Property 1: Valid registration assigns next sequential token

*For any* sequence of valid patient registrations within a single queue session, each registration should succeed, the returned token number should equal the previous token number plus one (starting from 1), and the patient record should be persisted in the database before the response is returned.

**Validates: Requirements 1.1, 1.2, 2.1, 2.2, 9.1**

### Property 2: Invalid registration inputs are rejected

*For any* registration payload where at least one required field (name, age, problemDescription) is missing or where age is non-positive or greater than 150, the system should return a 400 error with a descriptive message and no patient record should be created.

**Validates: Requirements 1.4, 1.5**

### Property 3: Queue reset restarts token sequence from 1

*For any* queue session with any number of registered patients, after an admin triggers a reset, the next patient registration should receive token number 1 and a new session ID should be active.

**Validates: Requirements 2.3**

### Property 4: Wait time formula correctness

*For any* patient at queue position p with a configured average consultation duration d (in minutes), the system should calculate estimatedWaitMinutes as ceiling((p - 1) × d). Specifically, a patient at position 1 should always have an estimated wait of 0 minutes.

**Validates: Requirements 4.1, 4.2, 4.4, 4.5**

### Property 5: Authentication rejects invalid or missing credentials

*For any* login attempt with incorrect username or password, the system should return HTTP 401 and not issue a JWT. *For any* request to a protected admin endpoint without a valid JWT (absent, malformed, or expired), the system should return HTTP 401 and not execute the operation.

**Validates: Requirements 5.2, 5.3, 5.4, 5.5**

### Property 6: Admin passwords stored as bcrypt hashes

*For any* admin account, the stored credential should be a valid bcrypt hash with a cost factor of at least 10, and bcrypt.compare with the original plaintext password should return true.

**Validates: Requirements 5.6**

### Property 7: Call Next advances current token to next waiting patient

*For any* queue with at least one waiting patient, triggering "Call Next" should set the current token to the lowest token number among patients with status 'waiting', and that patient's status should be updated to 'serving'.

**Validates: Requirements 6.1**

### Property 8: Skip marks patient skipped and advances queue

*For any* waiting patient with a given token number, triggering "Skip" for that token should set that patient's status to 'skipped' and advance the current token to the next waiting patient (if any).

**Validates: Requirements 6.3**

### Property 9: Reset archives all patients and starts a new session

*For any* active queue session, triggering "Reset Queue" should set all patients in that session to 'archived' status, set currentToken to null, mark the session as inactive, and create a new active session.

**Validates: Requirements 6.4, 2.3**

### Property 10: Queue state changes broadcast to all connected clients

*For any* queue state change (registration, call next, skip, reset), the Socket.IO server should emit a `queue:update` event to all currently connected clients with the updated queue state payload.

**Validates: Requirements 1.6, 6.7, 7.2**

### Property 11: Queue state display invariant

*For any* queue state, the values of currentToken and waitingCount in the emitted `queue:update` payload should exactly match the persisted state in the database (currentToken from the active QueueSession, waitingCount from the count of patients with status 'waiting').

**Validates: Requirements 3.1, 3.2, 3.4**

### Property 12: SMS notification triggered at position threshold

*For any* patient who provided a phone number and whose queue position drops to 3 or fewer (when the Notification Service is enabled), the Notification Service should attempt to send an SMS to that patient's registered number.

**Validates: Requirements 8.2**

### Property 13: SMS failure is logged and retried at most twice

*For any* SMS send attempt that fails, the Notification Service should log the failure with the patient's token number and should not retry more than 2 times total.

**Validates: Requirements 8.4**

### Property 14: Server restart restores active session state

*For any* active queue session state persisted to MongoDB, after a server restart the Queue Service should restore the same currentToken, waiting patient list, and session ID from the database.

**Validates: Requirements 9.2**

### Property 15: Database write failure does not corrupt in-memory state

*For any* queue operation where the database write fails, the system should return an error response to the client and the in-memory queue state should remain unchanged from before the attempted operation.

**Validates: Requirements 9.4**

---

## Error Handling

### Validation Errors (HTTP 400)
- Missing required registration fields → `{ error: "Field '<name>' is required" }`
- Invalid age range → `{ error: "Age must be a positive integer not exceeding 150" }`
- Malformed request body → `{ error: "Invalid request body" }`

### Authentication Errors (HTTP 401)
- Invalid credentials → `{ error: "Invalid username or password" }`
- Missing Authorization header → `{ error: "Authorization token required" }`
- Expired or invalid JWT → `{ error: "Token is invalid or expired" }`

### Queue State Errors (HTTP 409 / HTTP 200 informational)
- Call Next on empty queue → HTTP 200 `{ message: "Queue is empty", currentToken: null }`
- Skip non-existent or already-served token → HTTP 404 `{ error: "Patient not found or not in waiting status" }`

### Database Errors (HTTP 500)
- Any MongoDB write failure → HTTP 500 `{ error: "Database operation failed" }`, in-memory state unchanged
- Connection loss on startup → server logs error and exits with non-zero code; process manager (e.g., PM2) handles restart

### Notification Errors (non-blocking)
- SMS delivery failure → logged to application logger with `{ tokenNumber, attempt, error }`, retried up to 2 times with exponential backoff; queue management continues unaffected

### Socket.IO Error Handling
- Client disconnect → Socket.IO handles reconnection automatically; no server-side action required
- Emit failure → logged but does not block the originating HTTP response

---

## Testing Strategy

### Dual Testing Approach

Both unit tests and property-based tests are required. They are complementary:
- Unit tests cover specific examples, integration points, and edge cases
- Property-based tests verify universal correctness across randomized inputs

### Unit Tests

Focus areas:
- Registration endpoint: valid payload returns 201 with token, position, and wait time
- Registration endpoint: each invalid input variant returns 400
- Auth endpoint: valid credentials return JWT; invalid credentials return 401
- Protected endpoint: request without JWT returns 401; with expired JWT returns 401
- Call Next: advances token correctly; returns informational response on empty queue
- Skip: marks patient skipped; advances to next waiting patient
- Reset: archives all patients; new session starts with token counter at 0
- Wait time calculation: specific examples including position 1 (0 min), position 3 with 10 min avg (20 min)
- Socket.IO: new client connection receives current state via `queue:state` event
- Notification trigger: patient at position 3 triggers SMS; patient at position 4 does not

### Property-Based Tests

Library: **fast-check** (TypeScript/JavaScript)

Each property test must run a minimum of **100 iterations**.

Each test must include a comment tag in the format:
`// Feature: hospital-queue-management, Property <N>: <property_text>`

| Property | Test Description |
|----------|-----------------|
| P1 | Generate N random valid patient payloads, register sequentially, assert token numbers are 1..N and all records exist in DB |
| P2 | Generate random payloads with missing fields or invalid ages, assert all return 400 and no DB record created |
| P3 | Register random patients, reset, register again, assert first new token is 1 |
| P4 | Generate random (position, avgDuration) pairs, assert estimatedWaitMinutes = ceil((position-1)*avgDuration) |
| P5 | Generate random invalid credential pairs and random protected endpoint requests without valid JWT, assert all return 401 |
| P6 | For any created admin, assert stored hash is valid bcrypt with cost >= 10 and verifies against original password |
| P7 | Generate queue with random waiting patients, call next, assert currentToken = min(waiting token numbers) |
| P8 | Generate queue with random waiting patients, skip a random one, assert status = 'skipped' and queue advances |
| P9 | Generate random active session, reset, assert all patients archived and new session active with null currentToken |
| P10 | For any queue mutation, assert all connected mock socket clients receive queue:update event |
| P11 | Generate queues where a patient's position drops to <= 3, assert SMS send is called for that patient |
| P12 | Simulate SMS failures, assert retry count never exceeds 2 and failure is logged each time |
| P13 | Persist random queue state, simulate restart, assert restored state matches persisted state |
| P14 | Simulate DB write failure for any operation, assert in-memory state unchanged and HTTP 500 returned |
| P15 | For any queue state, assert emitted payload's currentToken and waitingCount match DB values |

### Test File Organization

```
tests/
  unit/
    registration.test.ts
    auth.test.ts
    queue-management.test.ts
    wait-time.test.ts
    notifications.test.ts
  property/
    registration.property.test.ts
    auth.property.test.ts
    queue-management.property.test.ts
    wait-time.property.test.ts
    notifications.property.test.ts
    persistence.property.test.ts
    socket.property.test.ts
```
