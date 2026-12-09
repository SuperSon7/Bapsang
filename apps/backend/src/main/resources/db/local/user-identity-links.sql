CREATE TABLE IF NOT EXISTS user_identity_links (
    issuer VARBINARY(512) NOT NULL,
    subject VARBINARY(255) NOT NULL,
    user_id VARCHAR(26) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (issuer, subject),
    CONSTRAINT fk_identity_link_user FOREIGN KEY (user_id) REFERENCES users(id)
);
