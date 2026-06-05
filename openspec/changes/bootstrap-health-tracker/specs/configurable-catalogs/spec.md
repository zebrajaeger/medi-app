## ADDED Requirements

### Requirement: Medication catalog
The system SHALL maintain configurable medication definitions including display name, allowed doses, and dose units.

#### Scenario: Medication is configured
- **WHEN** a medication definition exists in the catalog
- **THEN** the medication appears as an available choice during medication event entry

### Requirement: Event type catalog
The system SHALL maintain configurable event type definitions for contexts and trackable activities.

#### Scenario: Event type is configured
- **WHEN** an event type is enabled in the catalog
- **THEN** the event type can be selected during relevant reading or event entry workflows

### Requirement: Caffeine catalog
The system SHALL maintain configurable caffeine options such as espresso and cup of coffee.

#### Scenario: Caffeine option is configured
- **WHEN** a caffeine option exists in the catalog
- **THEN** the option appears as an available choice during caffeine event entry

### Requirement: Seeded defaults
The system SHALL support seeded default catalog data from repository configuration while allowing persisted catalog records to become the runtime source of truth.

#### Scenario: Fresh environment is initialized
- **WHEN** the application database is initialized for the first time
- **THEN** default catalog entries are available without manual database editing

