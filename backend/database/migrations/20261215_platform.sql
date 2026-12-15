CREATE TABLE IF NOT EXISTS user_roles (
 user_id BIGINT UNSIGNED NOT NULL, role ENUM('admin','professional','patient') NOT NULL,
 PRIMARY KEY(user_id,role), FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS platform_accounts (
 user_id BIGINT UNSIGNED PRIMARY KEY, active BOOLEAN NOT NULL DEFAULT TRUE,
 mfa MEDIUMBLOB, last_step BIGINT, logo_id CHAR(36),
 FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS platform_sessions (
 digest BINARY(32) PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL, expires DATETIME NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id), INDEX(expires)
);
CREATE TABLE IF NOT EXISTS patients (
 id CHAR(36) PRIMARY KEY, details MEDIUMBLOB NOT NULL, archived BOOLEAN DEFAULT FALSE,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS patient_professionals (
 patient_id CHAR(36), owner_id BIGINT UNSIGNED, PRIMARY KEY(patient_id,owner_id),
 FOREIGN KEY(patient_id) REFERENCES patients(id), FOREIGN KEY(owner_id) REFERENCES clinical_profiles(owner_id)
);
CREATE TABLE IF NOT EXISTS patient_portal_accounts (
 patient_id CHAR(36) PRIMARY KEY, user_id BIGINT UNSIGNED UNIQUE NOT NULL,
 FOREIGN KEY(patient_id) REFERENCES patients(id), FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS patient_invitations (
 digest BINARY(32) PRIMARY KEY, purpose ENUM('patient','professional','reset') NOT NULL,
 patient_id CHAR(36), user_id BIGINT UNSIGNED, target MEDIUMBLOB NOT NULL,
 expires DATETIME NOT NULL, used_at DATETIME, FOREIGN KEY(patient_id) REFERENCES patients(id),
 FOREIGN KEY(user_id) REFERENCES users(id), INDEX(expires)
);
CREATE TABLE IF NOT EXISTS document_templates (
 id CHAR(36) PRIMARY KEY, creator BIGINT UNSIGNED NOT NULL, scope ENUM('global','private') NOT NULL,
 latest INT UNSIGNED NOT NULL, published INT UNSIGNED, audience ENUM('all','selected') DEFAULT 'selected',
 archived BOOLEAN DEFAULT FALSE, FOREIGN KEY(creator) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS document_template_versions (
 template_id CHAR(36), version INT UNSIGNED, name VARCHAR(140) NOT NULL, category VARCHAR(100) NOT NULL,
 description VARCHAR(600) NOT NULL, body MEDIUMBLOB NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(template_id,version), FOREIGN KEY(template_id) REFERENCES document_templates(id)
);
CREATE TABLE IF NOT EXISTS document_template_shares (
 template_id CHAR(36), owner_id BIGINT UNSIGNED, PRIMARY KEY(template_id,owner_id),
 FOREIGN KEY(template_id) REFERENCES document_templates(id), FOREIGN KEY(owner_id) REFERENCES clinical_profiles(owner_id)
);
CREATE TABLE IF NOT EXISTS document_template_assets (
 id CHAR(36) PRIMARY KEY, creator BIGINT UNSIGNED NOT NULL, data MEDIUMBLOB NOT NULL,
 FOREIGN KEY(creator) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS clinical_report_releases (
 case_id CHAR(36), version INT UNSIGNED, patient_id CHAR(36) NOT NULL,
 released_at DATETIME NOT NULL, revoked_at DATETIME,
 PRIMARY KEY(case_id,version), FOREIGN KEY(case_id,version) REFERENCES clinical_report_versions(case_id,version),
 FOREIGN KEY(patient_id) REFERENCES patients(id)
);
CREATE TABLE IF NOT EXISTS security_audit_events (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, actor BIGINT UNSIGNED, action VARCHAR(52) NOT NULL,
 target VARCHAR(100), occurred_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(actor,occurred_at)
);
CREATE TABLE IF NOT EXISTS patient_timeline_events (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, patient_id CHAR(36) NOT NULL,
 owner_id BIGINT UNSIGNED NOT NULL, action VARCHAR(52) NOT NULL, reference_id VARCHAR(100),
 occurred_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(patient_id,owner_id,occurred_at),
 FOREIGN KEY(patient_id) REFERENCES patients(id), FOREIGN KEY(owner_id) REFERENCES clinical_profiles(owner_id)
);
