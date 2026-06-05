## ADDED Requirements

### Requirement: Installable PWA
The system SHALL provide a web frontend that can be installed on supported smartphones as a progressive web app.

#### Scenario: Smartphone opens the application
- **WHEN** the user opens the application in a supported mobile browser
- **THEN** the browser can offer installation according to platform support

### Requirement: Offline entry capture
The system SHALL allow the user to create readings and events while temporarily offline.

#### Scenario: User saves while offline
- **WHEN** the user creates a reading or event without network connectivity
- **THEN** the PWA stores the entry locally as pending sync

### Requirement: Offline synchronization
The system SHALL synchronize pending offline entries to the backend when connectivity returns.

#### Scenario: Connectivity returns
- **WHEN** pending entries exist and the backend is reachable
- **THEN** the PWA sends pending entries to the API without creating duplicates

### Requirement: Randomized reminders
The system SHALL allow the user to configure reminder windows and generate reminders at random times within those windows.

#### Scenario: Reminder window is active
- **WHEN** the current day and time fall within an enabled reminder window
- **THEN** the system can notify the user at a randomized scheduled time according to the configured frequency

### Requirement: Reminder capability fallback
The system SHALL show whether reminder notifications are active, unsupported, denied, or require permission.

#### Scenario: Notifications are unavailable
- **WHEN** the user's browser or permissions prevent notifications
- **THEN** the app displays the reminder status without treating it as a data-entry failure

