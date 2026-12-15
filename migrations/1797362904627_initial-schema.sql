-- Up Migration

-- NULL (no rows visible) when the context is not set
CREATE FUNCTION app_tenant_id() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid $$;
CREATE FUNCTION app_user_id() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT NULLIF(current_setting('app.user_id', true), '')::uuid $$;

-- From identity.company.created; id is the tenant_id
CREATE TABLE companies (
  id         uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE companies ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON companies USING (id = app_tenant_id());

-- Architecture §5
CREATE TABLE outbox (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  topic        text NOT NULL,
  key          text NOT NULL,
  payload      jsonb NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX outbox_pending_idx ON outbox (created_at) WHERE published_at IS NULL;

-- IDs of consumed events, so duplicates are skipped
CREATE TABLE inbox (
  event_id     uuid PRIMARY KEY,
  processed_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON companies TO access_app;
GRANT SELECT, INSERT, UPDATE ON outbox TO access_app;
GRANT SELECT, INSERT ON inbox TO access_app;

-- Down Migration

DROP TABLE inbox, outbox, companies;
DROP FUNCTION app_tenant_id(), app_user_id();
