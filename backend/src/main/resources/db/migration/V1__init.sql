CREATE TABLE users (
    id              uuid PRIMARY KEY,
    email           text        NOT NULL,
    password_hash   text        NOT NULL,
    display_name    text        NOT NULL,
    birth_date      date        NOT NULL,
    country         char(2)     NOT NULL,
    interests       text        NOT NULL DEFAULT '',
    role            text        NOT NULL DEFAULT 'USER'   CHECK (role IN ('USER', 'ADMIN')),
    status          text        NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'BANNED', 'DELETED')),
    suspended_until timestamptz,
    accepted_rules_at timestamptz NOT NULL DEFAULT now(),
    signup_ip       text,
    last_ip         text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    last_seen_at    timestamptz NOT NULL DEFAULT now(),
    deleted_at      timestamptz
);
CREATE UNIQUE INDEX users_email_live ON users (lower(email)) WHERE status <> 'DELETED';

CREATE TABLE sessions (
    token_hash text PRIMARY KEY,
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

-- Who spoke to whom and when. No audio, video or chat text is ever stored.
CREATE TABLE matches (
    id         uuid PRIMARY KEY,
    user_a     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    user_b     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    started_at timestamptz NOT NULL DEFAULT now(),
    ended_at   timestamptz
);
CREATE INDEX matches_started ON matches (started_at);
CREATE INDEX matches_a ON matches (user_a);
CREATE INDEX matches_b ON matches (user_b);

CREATE TABLE blocks (
    blocker    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    blocked    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (blocker, blocked)
);
CREATE INDEX blocks_blocked ON blocks (blocked);

CREATE TABLE reports (
    id          uuid PRIMARY KEY,
    match_id    uuid        NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
    reporter    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    reported    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    source      text        NOT NULL CHECK (source IN ('USER', 'AUTO')),
    reason      text        NOT NULL,
    details     text        NOT NULL DEFAULT '',
    snapshot    bytea,
    status      text        NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ACTIONED', 'DISMISSED')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    reviewed_at timestamptz,
    UNIQUE (match_id, reporter, source)
);
CREATE INDEX reports_open ON reports (status, created_at);
CREATE INDEX reports_reported ON reports (reported, created_at);

CREATE TABLE moderation_log (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor      uuid REFERENCES users (id) ON DELETE SET NULL,
    user_id    uuid REFERENCES users (id) ON DELETE SET NULL,
    action     text        NOT NULL,
    note       text        NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
);
