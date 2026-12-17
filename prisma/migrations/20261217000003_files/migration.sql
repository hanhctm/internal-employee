-- Migration 3: files
CREATE TABLE files (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_key        text NOT NULL UNIQUE,
  original_name      text NOT NULL,
  mime_type          text NOT NULL,
  size_bytes         int NOT NULL CHECK (size_bytes <= 12582912),
  sha256             char(64) NOT NULL,
  is_encrypted       boolean NOT NULL DEFAULT false,
  is_sensitive       boolean NOT NULL DEFAULT false,
  category           text NOT NULL,
  owner_employee_id  uuid,
  uploaded_by        text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
