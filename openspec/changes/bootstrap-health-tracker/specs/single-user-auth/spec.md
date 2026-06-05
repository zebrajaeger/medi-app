## ADDED Requirements

### Requirement: Username and password login
The system SHALL allow the configured user to sign in with username and password.

#### Scenario: Valid credentials are submitted
- **WHEN** the user submits the correct username and password
- **THEN** the system creates an authenticated session and allows access to protected application areas

### Requirement: Protected health data access
The system SHALL require an authenticated session for all health data entry, catalog, sync, analytics, and export APIs.

#### Scenario: Unauthenticated request reaches protected API
- **WHEN** an unauthenticated client requests protected health data
- **THEN** the API rejects the request without returning personal health data

### Requirement: Secure password storage
The system SHALL store only password hashes generated with a modern password hashing algorithm.

#### Scenario: User record is stored
- **WHEN** a user account exists in the database
- **THEN** the database stores no plaintext password

### Requirement: Single-user first, extensible schema
The system SHALL support one primary user for the initial product while keeping user ownership fields on personal data records.

#### Scenario: Health record is created
- **WHEN** an authenticated user creates a reading or event
- **THEN** the stored record is associated with that user

