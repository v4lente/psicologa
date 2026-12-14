-- Apply explicitly to the V2 database only. No change to the V1 tables.
CREATE TABLE IF NOT EXISTS clinical_profiles (
  owner_id BIGINT UNSIGNED PRIMARY KEY,
  crp VARCHAR(20) NOT NULL,
  CONSTRAINT fk_clinical_profile_owner FOREIGN KEY (owner_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS clinical_cases (
  id CHAR(36) PRIMARY KEY,
  owner_id BIGINT UNSIGNED NOT NULL,
  current_version INT UNSIGNED NOT NULL DEFAULT 1,
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  INDEX idx_clinical_case_owner (owner_id, updated_at),
  CONSTRAINT fk_clinical_case_profile FOREIGN KEY (owner_id) REFERENCES clinical_profiles(owner_id)
);
CREATE TABLE IF NOT EXISTS clinical_report_versions (
  case_id CHAR(36) NOT NULL,
  version INT UNSIGNED NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  status ENUM('draft', 'ready', 'signed', 'delivered') NOT NULL DEFAULT 'draft',
  body MEDIUMBLOB NOT NULL,
  frozen_pdf MEDIUMBLOB NULL,
  signed_pdf MEDIUMBLOB NULL,
  receipt_pdf MEDIUMBLOB NULL,
  frozen_hash BINARY(32) NULL,
  signed_hash BINARY(32) NULL,
  receipt_hash BINARY(32) NULL,
  PRIMARY KEY (case_id, version),
  CONSTRAINT fk_clinical_version_case FOREIGN KEY (case_id) REFERENCES clinical_cases(id)
);
CREATE TABLE IF NOT EXISTS clinical_audit_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  owner_id BIGINT UNSIGNED NOT NULL,
  case_id CHAR(36) NOT NULL,
  version INT UNSIGNED NOT NULL,
  action VARCHAR(32) NOT NULL,
  occurred_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX idx_clinical_audit_case (case_id, id),
  CONSTRAINT fk_clinical_audit_version FOREIGN KEY (case_id, version) REFERENCES clinical_report_versions(case_id, version)
);
