-- Remove the abandoned spreadsheet-to-operator mapping table.
-- The current NPS workflow is entered manually and uses profiles.id directly.
DROP TABLE IF EXISTS public.nps_operator_mappings;