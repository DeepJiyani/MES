ALTER TABLE "programs" ALTER COLUMN "expected_completion_date" DROP NOT NULL;
ALTER TABLE "programs" ADD COLUMN IF NOT EXISTS "total_water_liters" numeric(14, 3);
ALTER TABLE "programs" ADD COLUMN IF NOT EXISTS "total_fabric_weight_kg" numeric(14, 3);
