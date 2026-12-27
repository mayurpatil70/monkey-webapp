ALTER TABLE users
    ADD COLUMN email_verified_at timestamptz,
    ADD COLUMN device_id text,
    -- Set at sign-up when the account looks like a banned or paused person coming back.
    ADD COLUMN flag text CHECK (flag IN ('DEVICE', 'NETWORK'));
CREATE INDEX users_device ON users (device_id);
CREATE INDEX users_flag ON users (created_at) WHERE flag IS NOT NULL;

-- One-time links sent by email. Only a hash of each token is stored.
CREATE TABLE email_tokens (
    token_hash text PRIMARY KEY,
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    purpose    text        NOT NULL CHECK (purpose IN ('VERIFY', 'RESET')),
    expires_at timestamptz NOT NULL,
    UNIQUE (user_id, purpose)
);

CREATE TABLE appeals (
    id          uuid PRIMARY KEY,
    user_id     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    message     text        NOT NULL,
    status      text        NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ACCEPTED', 'REJECTED')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    reviewed_at timestamptz
);
CREATE UNIQUE INDEX appeals_one_open ON appeals (user_id) WHERE status = 'OPEN';
