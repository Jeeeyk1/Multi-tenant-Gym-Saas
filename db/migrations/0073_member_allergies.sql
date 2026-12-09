-- Migration : 0073_member_allergies
-- Description: Food allergies on the member profile, so meal plans and the AI coach never suggest
--              food the member is allergic to.
--              - allergies: common allergens from a fixed list (Allergen enum in apps/api/src/common/enums).
--                A list instead of free text so prompts get exact, unambiguous words.
--              - allergy_note: optional free text (at most 200 characters) for anything the list
--                doesn't cover, e.g. "kiwi" or "severe: even traces".
--              Deleting the account deletes the profile row, so both go with it.
-- Applied by : db/scripts/apply-migrations.ts

ALTER TABLE member_profiles
  ADD COLUMN IF NOT EXISTS allergies TEXT[] NOT NULL DEFAULT '{}'
    CONSTRAINT member_profiles_allergies_check CHECK (
      allergies <@ ARRAY['PEANUTS', 'TREE_NUTS', 'DAIRY', 'EGGS', 'FISH', 'SHELLFISH', 'SOY', 'GLUTEN', 'SESAME']::TEXT[]
    ),
  ADD COLUMN IF NOT EXISTS allergy_note VARCHAR(200)
    CONSTRAINT member_profiles_allergy_note_check CHECK (char_length(btrim(allergy_note)) > 0);
