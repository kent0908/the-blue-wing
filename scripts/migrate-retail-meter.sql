BEGIN;
CREATE TABLE IF NOT EXISTS model_retail_tariffs (
  model_id text PRIMARY KEY CHECK (model_id=lower(model_id)),
  tariff jsonb NOT NULL CHECK (jsonb_typeof(tariff)='object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE credit_ledger ADD COLUMN IF NOT EXISTS retail_meter jsonb;
CREATE INDEX IF NOT EXISTS credit_ledger_pending_retail_meter ON credit_ledger (created_at)
WHERE retail_meter->>'status' = 'pending';
ALTER TABLE character_scene_requests ALTER COLUMN credits_spent DROP NOT NULL;
COMMIT;
