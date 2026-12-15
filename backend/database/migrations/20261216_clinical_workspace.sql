CREATE TABLE IF NOT EXISTS clinical_sessions (
 appointment_id BIGINT UNSIGNED PRIMARY KEY, owner_id BIGINT UNSIGNED NOT NULL,
 patient_id CHAR(36), state ENUM('waiting','inSession','completed','cancelled','noShow') NOT NULL,
 arrived_at DATETIME(3), started_at DATETIME(3), ended_at DATETIME(3),
 active_owner BIGINT UNSIGNED GENERATED ALWAYS AS (IF(state='inSession',owner_id,NULL)) STORED,
 UNIQUE KEY one_active_session(active_owner), INDEX(owner_id,patient_id),
 FOREIGN KEY(appointment_id) REFERENCES appointments(id),
 FOREIGN KEY(owner_id) REFERENCES clinical_profiles(owner_id),
 FOREIGN KEY(patient_id) REFERENCES patients(id)
);
CREATE TABLE IF NOT EXISTS session_notes (
 appointment_id BIGINT UNSIGNED PRIMARY KEY, body MEDIUMBLOB NOT NULL,
 revision INT UNSIGNED NOT NULL, updated_at DATETIME(3) NOT NULL,
 FOREIGN KEY(appointment_id) REFERENCES clinical_sessions(appointment_id)
);
CREATE TABLE IF NOT EXISTS clinical_progress (
 id CHAR(36) PRIMARY KEY, owner_id BIGINT UNSIGNED NOT NULL, patient_id CHAR(36) NOT NULL,
 appointment_id BIGINT UNSIGNED UNIQUE, effective_date DATE NOT NULL,
 body MEDIUMBLOB NOT NULL, revision INT UNSIGNED NOT NULL,
 created_at DATETIME(3) NOT NULL, finalized_at DATETIME(3),
 INDEX(owner_id,patient_id,effective_date),
 FOREIGN KEY(owner_id) REFERENCES clinical_profiles(owner_id),
 FOREIGN KEY(patient_id) REFERENCES patients(id),
 FOREIGN KEY(appointment_id) REFERENCES appointments(id)
);
CREATE TABLE IF NOT EXISTS clinical_progress_addenda (
 id CHAR(36) PRIMARY KEY, progress_id CHAR(36) NOT NULL, body MEDIUMBLOB NOT NULL,
 created_at DATETIME(3) NOT NULL, INDEX(progress_id,created_at),
 FOREIGN KEY(progress_id) REFERENCES clinical_progress(id)
);
CREATE TABLE IF NOT EXISTS treatment_plans (
 id CHAR(36) PRIMARY KEY, owner_id BIGINT UNSIGNED NOT NULL, patient_id CHAR(36) NOT NULL,
 effective_date DATE NOT NULL, body MEDIUMBLOB NOT NULL, created_at DATETIME(3) NOT NULL,
 INDEX(owner_id,patient_id,effective_date),
 FOREIGN KEY(owner_id) REFERENCES clinical_profiles(owner_id),
 FOREIGN KEY(patient_id) REFERENCES patients(id)
);
CREATE TABLE IF NOT EXISTS clinical_milestones (
 id CHAR(36) PRIMARY KEY, owner_id BIGINT UNSIGNED NOT NULL, patient_id CHAR(36) NOT NULL,
 effective_date DATE NOT NULL, body MEDIUMBLOB NOT NULL, created_at DATETIME(3) NOT NULL,
 INDEX(owner_id,patient_id,effective_date),
 FOREIGN KEY(owner_id) REFERENCES clinical_profiles(owner_id),
 FOREIGN KEY(patient_id) REFERENCES patients(id)
);
CREATE TABLE IF NOT EXISTS progress_templates (
 id CHAR(36) PRIMARY KEY, owner_id BIGINT UNSIGNED NOT NULL, body MEDIUMBLOB NOT NULL,
 created_at DATETIME(3) NOT NULL, INDEX(owner_id),
 FOREIGN KEY(owner_id) REFERENCES clinical_profiles(owner_id)
);
CREATE TABLE IF NOT EXISTS clinical_attachments (
 id CHAR(36) PRIMARY KEY, owner_id BIGINT UNSIGNED NOT NULL, patient_id CHAR(36) NOT NULL,
 appointment_id BIGINT UNSIGNED, metadata BLOB NOT NULL, body MEDIUMBLOB NOT NULL,
 created_at DATETIME(3) NOT NULL, INDEX(owner_id,patient_id),
 FOREIGN KEY(owner_id) REFERENCES clinical_profiles(owner_id),
 FOREIGN KEY(patient_id) REFERENCES patients(id),
 FOREIGN KEY(appointment_id) REFERENCES appointments(id)
);
