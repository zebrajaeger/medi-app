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

### Requirement: Configurable event entry
The system SHALL allow the authenticated user to record a generic event using configured event area, configured event item, numeric value, unit, time, and optional notes.

#### Scenario: User records event from configured area
- **WHEN** the user selects an event area, an item in that area, a value option, and event time
- **THEN** the system stores an event linked to the authenticated user

### Requirement: Extensible event entry
The system SHALL allow additional event types to be added without requiring a new database table for every event category.

#### Scenario: New event area is configured
- **WHEN** a new event area with items and values exists in the catalog
- **THEN** the user can record that event area without backend schema changes
