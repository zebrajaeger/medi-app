## ADDED Requirements

### Requirement: Event area catalog
The system SHALL maintain configurable event area definitions that represent top-level categories for trackable events.

#### Scenario: Event area is configured
- **WHEN** an event area definition exists in the catalog
- **THEN** the area appears as an available choice during event entry

### Requirement: Event item catalog per area
The system SHALL maintain configurable event item definitions per event area, including display name and allowed value/unit options.

#### Scenario: Event item is configured
- **WHEN** an event item exists in a configured area
- **THEN** the item appears as an available choice during event entry for that area

### Requirement: Seeded defaults
The system SHALL support seeded default catalog data from repository configuration while allowing persisted catalog records to become the runtime source of truth.

#### Scenario: Fresh environment is initialized
- **WHEN** the application database is initialized for the first time
- **THEN** default catalog entries are available without manual database editing
