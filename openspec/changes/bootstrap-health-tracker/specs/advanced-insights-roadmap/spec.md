## ADDED Requirements

### Requirement: OCR-assisted reading capture
The system SHALL support a future OCR-assisted workflow for extracting candidate blood pressure and pulse values from a photo of a measurement device.

#### Scenario: OCR produces candidate values
- **WHEN** OCR extracts systolic pressure, diastolic pressure, or pulse from an image
- **THEN** the user must confirm or correct the values before they are stored as a reading

### Requirement: Pattern detection transparency
The system SHALL support future automatic pattern detection in a way that exposes the data window, comparison method, and confidence or limitation of each finding.

#### Scenario: Pattern is suggested
- **WHEN** the system suggests a relationship between events and elevated readings
- **THEN** the user can see which readings, events, and time window contributed to the suggestion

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

