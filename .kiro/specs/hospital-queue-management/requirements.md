# Requirements Document

## Introduction

A real-time Hospital Queue Management System for clinics and hospitals. Patients register at a kiosk or reception and receive a token number. A live queue display shows the current token being served and estimated wait times. Doctors and admins manage the queue through a dedicated dashboard. All connected devices (patient displays, admin panels) stay in sync via WebSocket without requiring a page refresh. An optional SMS/notification feature alerts patients when their turn is near.

## Glossary

- **System**: The Hospital Queue Management System as a whole
- **Patient**: A person who registers to receive medical care and is assigned a token
- **Token**: A unique sequential number assigned to a patient upon registration for a given queue session
- **Queue**: The ordered list of registered patients waiting to be served
- **Admin**: A hospital staff member or doctor authorized to manage the queue
- **Dashboard**: The admin-facing interface for managing the queue
- **Display_Screen**: The public-facing interface showing live queue status (intended for TV/kiosk display)
- **Queue_Service**: The backend service responsible for queue state management and business logic
- **Auth_Service**: The backend service responsible for admin authentication
- **Notification_Service**: The optional service responsible for sending SMS/push notifications to patients
- **Socket_Server**: The WebSocket server component (Socket.IO) responsible for broadcasting real-time events
- **Token_Number**: A positive integer assigned sequentially to each patient within a queue session
- **Current_Token**: The Token_Number of the patient currently being served
- **Estimated_Wait_Time**: A calculated duration in minutes representing how long a patient must wait before being served
- **Queue_Session**: A single operational period of the queue, starting from reset and ending at the next reset

---

## Requirements

### Requirement 1: Patient Registration

**User Story:** As a patient, I want to register my details and receive a token number, so that I can join the queue and know my position.

#### Acceptance Criteria

1. WHEN a patient submits a registration form with name, age, and problem description, THE System SHALL create a new Patient record and assign the next available Token_Number.
2. THE System SHALL display the assigned Token_Number to the patient immediately after successful registration.
3. THE System SHALL display the patient's current queue position and Estimated_Wait_Time on the registration confirmation screen.
4. IF the registration form is submitted with any required field (name, age, problem description) missing, THEN THE System SHALL display a descriptive validation error and SHALL NOT create a Patient record.
5. IF the age field contains a non-positive integer or a value greater than 150, THEN THE System SHALL display a validation error and SHALL NOT create a Patient record.
6. WHEN a patient is successfully registered, THE Socket_Server SHALL broadcast a queue update event to all connected clients.

---

### Requirement 2: Token Generation

**User Story:** As a hospital, I want tokens to be generated sequentially and uniquely within a session, so that queue order is deterministic and unambiguous.

#### Acceptance Criteria

1. THE Queue_Service SHALL assign Token_Numbers as sequential positive integers starting from 1 at the beginning of each Queue_Session.
2. THE Queue_Service SHALL guarantee that no two patients within the same Queue_Session share the same Token_Number.
3. WHEN the queue is reset by an Admin, THE Queue_Service SHALL restart Token_Number assignment from 1 for the new Queue_Session.
4. THE System SHALL persist each Token_Number assignment to the database before returning it to the patient, ensuring no token is lost on server restart.

---

### Requirement 3: Live Queue Display

**User Story:** As a patient in the waiting area, I want to see the live queue status on a display screen, so that I know which token is currently being served without refreshing the page.

#### Acceptance Criteria

1. THE Display_Screen SHALL show the Current_Token being served at all times.
2. THE Display_Screen SHALL show the total number of patients currently waiting in the queue.
3. WHEN the Current_Token changes, THE Socket_Server SHALL push the updated queue state to all connected Display_Screen clients within 2 seconds.
4. THE Display_Screen SHALL reflect the updated Current_Token without requiring a page reload.
5. IF the queue is empty (no patients registered), THEN THE Display_Screen SHALL show a message indicating no patients are currently waiting.
6. THE Display_Screen SHALL show the Estimated_Wait_Time for each waiting patient's token.

---

### Requirement 4: Estimated Wait Time Calculation

**User Story:** As a patient, I want to see an estimated waiting time, so that I can plan my time accordingly.

#### Acceptance Criteria

1. THE Queue_Service SHALL calculate Estimated_Wait_Time for a patient as: (patient's queue position - 1) × average consultation duration in minutes.
2. THE Queue_Service SHALL use a configurable default average consultation duration of 10 minutes per patient when no historical data is available.
3. WHEN a patient is called or skipped, THE Queue_Service SHALL recalculate Estimated_Wait_Time for all remaining patients in the queue.
4. THE System SHALL display Estimated_Wait_Time in whole minutes, rounding up to the nearest minute.
5. WHEN a patient is at position 1 (next to be called), THE System SHALL display an Estimated_Wait_Time of 0 minutes.

---

### Requirement 5: Admin Authentication

**User Story:** As a hospital administrator, I want to log in with credentials, so that only authorized staff can manage the queue.

#### Acceptance Criteria

1. WHEN an Admin submits valid credentials (username and password), THE Auth_Service SHALL return a signed JSON Web Token (JWT) with an expiry of 8 hours.
2. IF an Admin submits invalid credentials, THEN THE Auth_Service SHALL return an error response with HTTP status 401 and SHALL NOT issue a token.
3. THE System SHALL require a valid JWT on all admin queue-management API endpoints.
4. IF a request to an admin endpoint is made without a valid JWT, THEN THE System SHALL return HTTP status 401 and SHALL NOT execute the requested operation.
5. IF a JWT has expired, THEN THE Auth_Service SHALL return HTTP status 401 on any protected endpoint request.
6. THE Auth_Service SHALL store admin passwords as bcrypt hashes with a minimum cost factor of 10 and SHALL NOT store plaintext passwords.

---

### Requirement 6: Admin Queue Management Dashboard

**User Story:** As an admin or doctor, I want a dashboard to call the next patient, skip a patient, and reset the queue, so that I can manage patient flow efficiently.

#### Acceptance Criteria

1. WHEN an authenticated Admin triggers "Call Next", THE Queue_Service SHALL advance the Current_Token to the next waiting patient's Token_Number and update the queue state in the database.
2. WHEN an authenticated Admin triggers "Call Next" and no waiting patients remain, THE Queue_Service SHALL return an informational response indicating the queue is empty and SHALL NOT change the Current_Token.
3. WHEN an authenticated Admin triggers "Skip Patient" for a specific Token_Number, THE Queue_Service SHALL mark that patient's status as "skipped" and SHALL advance the queue to the next waiting patient.
4. WHEN an authenticated Admin triggers "Reset Queue", THE Queue_Service SHALL mark all current patients as archived, reset the Current_Token to null, and begin a new Queue_Session.
5. THE Dashboard SHALL display the full list of waiting patients with their Token_Number, name, and Estimated_Wait_Time.
6. THE Dashboard SHALL display the Current_Token and the name of the patient currently being served.
7. WHEN any queue state change occurs (call next, skip, reset), THE Socket_Server SHALL broadcast the updated queue state to all connected clients within 2 seconds.

---

### Requirement 7: Real-Time Synchronization

**User Story:** As a hospital, I want all devices (admin panel, display screens, patient kiosks) to stay in sync in real time, so that everyone sees consistent queue information without manual refresh.

#### Acceptance Criteria

1. THE Socket_Server SHALL maintain persistent WebSocket connections with all connected clients using Socket.IO.
2. WHEN a queue state change event occurs (registration, call next, skip, reset), THE Socket_Server SHALL emit the updated queue state to all connected clients.
3. WHEN a client connects or reconnects, THE Socket_Server SHALL immediately emit the current queue state to that client.
4. IF a client loses connection, THE System SHALL attempt to reconnect automatically using Socket.IO's built-in reconnection mechanism.
5. THE Socket_Server SHALL support a minimum of 100 concurrent WebSocket connections without degradation of broadcast latency beyond 2 seconds.

---

### Requirement 8: Optional SMS/Notification Alerts

**User Story:** As a patient, I want to receive an SMS notification when my turn is near, so that I don't have to watch the display screen continuously.

#### Acceptance Criteria

1. WHERE the Notification_Service is enabled, THE System SHALL collect a patient's mobile phone number as an optional field during registration.
2. WHERE the Notification_Service is enabled, WHEN a patient's queue position reaches 3 or fewer remaining patients ahead, THE Notification_Service SHALL send an SMS alert to the patient's registered mobile number.
3. WHERE the Notification_Service is enabled, THE Notification_Service SHALL send the SMS within 30 seconds of the triggering queue state change.
4. WHERE the Notification_Service is enabled, IF the SMS delivery fails, THEN THE Notification_Service SHALL log the failure with the patient's Token_Number and SHALL NOT retry more than 2 times.
5. WHERE the Notification_Service is enabled, THE System SHALL function correctly for patients who did not provide a mobile number, without errors or degraded queue management behavior.

---

### Requirement 9: Data Persistence and Recovery

**User Story:** As a hospital, I want queue data to be persisted in a database, so that the system can recover queue state after a server restart.

#### Acceptance Criteria

1. THE Queue_Service SHALL persist all patient registrations, token assignments, and status changes to MongoDB before acknowledging the operation to the client.
2. WHEN the server restarts, THE Queue_Service SHALL restore the active Queue_Session's state (current token, waiting list) from the database.
3. THE System SHALL retain archived Queue_Session data in the database for a minimum of 30 days for reporting purposes.
4. IF a database write operation fails, THEN THE Queue_Service SHALL return an error response to the client and SHALL NOT update in-memory queue state.
