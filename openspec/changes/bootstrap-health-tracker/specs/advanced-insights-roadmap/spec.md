## ADDED Requirements

### Requirement: OCR-assisted reading capture
The system SHALL support a future OCR-assisted workflow for extracting candidate blood pressure and pulse values from a photo of a measurement device.

#### Scenario: OCR produces candidate values
- **WHEN** OCR extracts systolic pressure, diastolic pressure, or pulse from an image
- **THEN** the user must confirm or correct the values before they are stored as a reading

### Requirement: OpenAI-compatible LLM provider configuration
The system SHALL support configuring optional OpenAI-compatible providers through server-side configuration including API base URL, API key, text model, vision model, timeout, retry count, and enabled status.

#### Scenario: LLM provider is configured
- **WHEN** the backend starts with LLM provider configuration
- **THEN** LLM features can use the configured provider chain without exposing API keys to the frontend

#### Scenario: Primary provider fails and fallback exists
- **WHEN** the primary provider is slow or unavailable
- **THEN** the backend automatically tries the next configured provider before returning an upstream failure

### Requirement: LLM feature disablement
The system SHALL run core data entry, analytics, and reminders without requiring an LLM provider.

#### Scenario: LLM provider is disabled
- **WHEN** no LLM provider is configured or the provider is disabled
- **THEN** manual entry, structured analytics, and existing application functions continue to work

### Requirement: Vision-assisted OCR confirmation
The system SHALL treat LLM-extracted OCR values as candidates that require user confirmation before persistence.

#### Scenario: Low-quality photo is processed
- **WHEN** a dark, angled, reflective, or partially cropped photo produces candidate reading values
- **THEN** the user can review confidence and ambiguity information before accepting or correcting the values

### Requirement: Pattern detection transparency
The system SHALL support future automatic pattern detection in a way that exposes the data window, comparison method, and confidence or limitation of each finding.

#### Scenario: Pattern is suggested
- **WHEN** the system suggests a relationship between events and elevated readings
- **THEN** the user can see which readings, events, and time window contributed to the suggestion

### Requirement: Statistical pattern detection first
The system SHALL identify candidate relationships between events and blood pressure changes using deterministic or statistical methods before any LLM-generated explanation is shown.

#### Scenario: Event relationship is analyzed
- **WHEN** the system evaluates whether an event type is associated with blood pressure changes
- **THEN** the candidate result is based on structured readings, structured events, sample counts, and explicit time windows

### Requirement: LLM-assisted explanation
The system MAY use an LLM to explain statistically generated pattern candidates in plain language, but the explanation SHALL NOT replace the underlying structured calculation.

#### Scenario: LLM explanation is generated
- **WHEN** an LLM explains a candidate pattern
- **THEN** the application also displays the underlying data window, sample size, and calculation summary

### Requirement: No medical diagnosis
The system SHALL present automatic insights as personal data observations and SHALL NOT present them as medical diagnosis or treatment advice.

#### Scenario: Insight is displayed
- **WHEN** an automatic insight appears in the application
- **THEN** the insight text avoids diagnosis and treatment instructions

### Requirement: Extensible ingestion design
The system SHALL keep the data model compatible with future reading sources such as manual entry, OCR-assisted entry, and imported data.

#### Scenario: Reading source is stored
- **WHEN** a reading is created
- **THEN** the system records the source type so future analytics can distinguish manually entered and assisted readings
