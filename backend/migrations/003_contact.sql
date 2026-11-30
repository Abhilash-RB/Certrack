CREATE TABLE IF NOT EXISTS contact_messages (
 id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), name text NOT NULL, email text NOT NULL,
 message text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
