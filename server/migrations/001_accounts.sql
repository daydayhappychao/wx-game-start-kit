CREATE TABLE players (
    uid text PRIMARY KEY,
    identity_hash text NOT NULL UNIQUE,
    nickname text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_login timestamptz NOT NULL DEFAULT now(),
    blocked boolean NOT NULL DEFAULT false,
    session_version integer NOT NULL DEFAULT 0
);
CREATE INDEX players_login ON players(last_login DESC, uid);
CREATE TABLE admin_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uid text NOT NULL REFERENCES players(uid),
    blocked boolean NOT NULL,
    reason text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_events_uid ON admin_events(uid, id DESC);
