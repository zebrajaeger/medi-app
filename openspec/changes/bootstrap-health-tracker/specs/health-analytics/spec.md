## ADDED Requirements

### Requirement: Time period filtering
The system SHALL allow the user to view readings and related events for day, week, month, and all-time periods.

#### Scenario: User selects a period
- **WHEN** the user selects day, week, month, or all-time
- **THEN** the system displays readings and events constrained to that period

### Requirement: Blood pressure and pulse visualization
The system SHALL visualize systolic pressure, diastolic pressure, and pulse over time.

#### Scenario: User opens analytics
- **WHEN** readings exist for the selected period
- **THEN** the system displays the readings in a time-based visualization

### Requirement: Event overlay for correlation exploration
The system SHALL show relevant events such as medication and caffeine near blood pressure readings to support manual correlation exploration.

#### Scenario: Readings and events overlap
- **WHEN** readings and events exist in the selected period
- **THEN** the system displays enough timing information to compare readings with surrounding events

### Requirement: Basic summary statistics
The system SHALL calculate basic summaries for selected periods, including average systolic pressure, average diastolic pressure, average pulse, minimums, and maximums.

#### Scenario: User views period summary
- **WHEN** the selected period contains readings
- **THEN** the system displays summary statistics for that period

