-- Вкладка «Доставка» / процесс импорта включена по умолчанию у всех компаний и сделок.
ALTER TABLE "deals" ALTER COLUMN "importProcessEnabled" SET DEFAULT true;

UPDATE "deals"
SET "importProcessEnabled" = true
WHERE "importProcessEnabled" = false;

UPDATE "company_workspace_settings"
SET "dealTabs" = jsonb_set(
  CASE
    WHEN jsonb_typeof("dealTabs") = 'object' THEN "dealTabs"
    ELSE '{}'::jsonb
  END,
  '{importProcess}',
  'true'::jsonb,
  true
);
