# CareSync - System Design Write-up

This document outlines the architectural patterns and solutions designed to resolve critical concurrency, reliability, and business logic challenges in the **CareSync** clinic management platform.

---

## 1. Double-Booking Prevention & Concurrency Control

In high-concurrency systems, two users attempting to book the exact same slot at the same millisecond presents a classic race condition. Relying purely on read-before-write logic at the application layer is unsafe, as both requests can read the slot as "available" before either completes writing.

### Database-Level Unique Constraint Solution
To prevent this, CareSync implements a compound unique index on the **SlotHold** collection:
```javascript
SlotHoldSchema.index({ doctorId: 1, startTime: 1 }, { unique: true });
```
This compound index acts as an atomic lock. When two concurrent requests execute, MongoDB guarantees that only one write succeeds. The second attempt violates the unique constraint and throws a duplicate key error (`code 11000`).

### Execution Flow:
1. The application checks if an appointment with status `CONFIRMED` or `PENDING` already exists.
2. If none exists, it attempts to insert a document into the `SlotHold` collection.
3. If MongoDB accepts the insert, the slot is safely locked.
4. If MongoDB throws a `11000` duplicate key error, the transaction is rejected, and the second user receives an immediate `409 Conflict` response: *"This slot was just selected by another patient. Please choose a different slot."*

---

## 2. Slot Hold Mechanism (Cart Hoarding Prevention)

To give patients time to describe their symptoms and fill out forms without someone else stealing the slot, a reservation system is necessary. However, patients may close their browsers, leading to orphaned locks.

### Solution: TTL-Driven Database Holds
CareSync utilizes a lightweight reservation record in the `SlotHold` collection linked to a `PENDING` appointment. It includes an expiration date (`expiresAt`) set to 10 minutes in the future.

### Automatic Cleanup via MongoDB TTL Index
To clean up expired holds without heavy cron job overhead, we use MongoDB's native Time-To-Live (TTL) index:
```javascript
SlotHoldSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
```
MongoDB's background thread evaluates this index every 60 seconds and deletes documents where the current time is greater than `expiresAt`.
- **On Success**: When the patient confirms the booking, the `SlotHold` document is deleted, and the appointment status is updated to `CONFIRMED`.
- **On Expiration**: If the hold expires, MongoDB deletes the hold. The patient-side booking attempt will receive a `410 Gone` error, and the slot immediately shows as available to other users.

---

## 3. Doctor Leave Management & Conflict Resolution

When an administrator marks a doctor as "on leave" for a specific date, existing active bookings on that date must be handled gracefully to ensure high customer satisfaction and clinical consistency.

### Resolution Routine:
Upon receiving a doctor leave date, the system triggers the following batch operations:
1. **Identify Conflicts**: Queries the `Appointment` collection for all active bookings (`CONFIRMED` or `PENDING`) where the date matches the leave day.
2. **Atomic Cancellation**: Updates the status of all affected appointments to `CANCELLED`.
3. **Google Calendar Desync**: Iterates through affected appointments. If a `googleEventId` exists, the system calls the Google Calendar API to delete the event from both the doctor's and the patient's calendars.
4. **Queue Patient Alerts**: Inserts personalized cancellation emails into the `EmailQueue` notifying patients of the conflict, apologizing for the inconvenience, and directing them to reschedule.

---

## 4. Notification Reliability & Failure Handling

Inline email delivery slows down HTTP response times and is prone to transient network failures. If an external SMTP server is down, the entire booking flow should not fail.

### Solution: Transactional Outbox Pattern
CareSync decoupling email sending from business transactions by using a database-backed **EmailQueue**.

### Queue Lifecycle:
1. **Queuing**: When an event occurs (e.g., booking, leave cancellation, medication reminder), the system writes the email payload to the `EmailQueue` in a `PENDING` state.
2. **Processing**: A background worker (triggered by the cron endpoint `/api/cron/notifications`) polls the database for `PENDING` or `FAILED` emails.
3. **Execution**: The worker attempts SMTP delivery.
   - **Success**: Status is updated to `SENT`, and `attempts` is incremented.
   - **Transient Failure**: If SMTP times out or fails, the status is set to `FAILED`, the `attempts` counter increments, and the error stack is stored in `lastError`.
4. **Exponential Retry**: On subsequent cron runs, failed emails are retried up to 3 times before being marked as permanently failed for manual administrative review.
