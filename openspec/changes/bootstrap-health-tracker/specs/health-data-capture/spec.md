## ADDED Requirements

### Requirement: Manual blood pressure reading entry
The system SHALL allow the authenticated user to record systolic pressure, diastolic pressure, pulse, measurement time, and optional notes.

#### Scenario: User saves a complete reading
- **WHEN** the user enters systolic pressure, diastolic pressure, pulse, and measurement time
- **THEN** the system stores the reading and makes it available in later views and analytics

### Requirement: Reading context capture
The system SHALL allow each blood pressure reading to include contextual properties such as work, rest, standing, sitting, lying down, before medication, after medication, or other configured contexts.

#### Scenario: User adds context to a reading
- **WHEN** the user selects one or more contexts while saving a reading
- **THEN** the stored reading retains those contexts for filtering and analysis

### Requirement: Medication intake event entry
The system SHALL allow the authenticated user to record medication intake with medication type, dose, unit, time, and optional notes.

#### Scenario: User records medication
- **WHEN** the user selects a medication, dose, unit, and intake time
- **THEN** the system stores a medication event linked to the authenticated user

### Requirement: Caffeine event entry
The system SHALL allow the authenticated user to record caffeine intake such as espresso or cup of coffee with type, quantity, time, and optional notes.

#### Scenario: User records coffee intake
- **WHEN** the user selects a caffeine type, quantity, and time
- **THEN** the system stores a caffeine event linked to the authenticated user

### Requirement: Extensible event entry
The system SHALL allow additional event types to be added without requiring a new database table for every event category.

#### Scenario: New event type is configured
- **WHEN** a new event type exists in the catalog
- **THEN** the user can record that event type with validated event-specific details

