-- Migration : 0065_badges_nutrition_overload
-- Description: Nutrition and progressive-overload badges, and deload weeks.
--              1. badge_catalog.tier (BRONZE/SILVER/GOLD) so catalog badges in a family show their tier rim.
--              2. Six catalog badges: nutrition consistency (1/3/6 consistent months, CONSISTENCY category) and
--                 progressive overload (1/4/8-week streak, STRENGTH category). Rules: modules/badges/domain/streaks.ts.
--              3. member_deload_weeks: weeks (by Monday, gym timezone) a member marked as a planned lighter week.
--                 A deload week pauses the overload streak; at most one in any 4 weeks (enforced by the API).
-- Applied by : db/scripts/apply-migrations.ts

-- 1. Tiers on catalog badges -----------------------------------------------------------

ALTER TABLE badge_catalog ADD COLUMN IF NOT EXISTS tier VARCHAR(10);

ALTER TABLE badge_catalog
  DROP CONSTRAINT IF EXISTS badge_catalog_tier_check,
  ADD CONSTRAINT badge_catalog_tier_check CHECK (tier IN ('BRONZE', 'SILVER', 'GOLD'));

-- 2. Badges ------------------------------------------------------------------------------

INSERT INTO badge_catalog (key, name, description, icon, color, criteria_type, criteria_value, is_auto_awarded, category, tier) VALUES
  ('NUTRITION_BRONZE', 'On Target',    '1 consistent month of hitting your calorie and protein targets',  'nutrition',   '#16A34A', 'NUTRITION_MONTHS', 1, TRUE, 'CONSISTENCY', 'BRONZE'),
  ('NUTRITION_SILVER', 'Dialed In',    '3 consistent months in a row',                                    'nutrition',   '#16A34A', 'NUTRITION_MONTHS', 3, TRUE, 'CONSISTENCY', 'SILVER'),
  ('NUTRITION_GOLD',   'Fuel Master',  '6 consistent months in a row',                                    'nutrition',   '#16A34A', 'NUTRITION_MONTHS', 6, TRUE, 'CONSISTENCY', 'GOLD'),
  ('OVERLOAD_BRONZE',  'Level Up',     'A week where every muscle group you trained beat last time',      'trending-up', '#DC2626', 'OVERLOAD_WEEKS',   1, TRUE, 'STRENGTH',    'BRONZE'),
  ('OVERLOAD_SILVER',  'Momentum',     '4 weeks of progressive overload in a row',                        'trending-up', '#DC2626', 'OVERLOAD_WEEKS',   4, TRUE, 'STRENGTH',    'SILVER'),
  ('OVERLOAD_GOLD',    'Relentless',   '8 weeks of progressive overload in a row',                        'trending-up', '#DC2626', 'OVERLOAD_WEEKS',   8, TRUE, 'STRENGTH',    'GOLD')
ON CONFLICT (key) DO NOTHING;

-- 3. Deload weeks -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS member_deload_weeks (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id      UUID         NOT NULL REFERENCES gyms (id) ON DELETE CASCADE,
  member_id   UUID         NOT NULL REFERENCES gym_members (id) ON DELETE CASCADE,
  -- The Monday of the week, in the gym's timezone.
  week_start  DATE         NOT NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

  CONSTRAINT member_deload_weeks_monday CHECK (EXTRACT(ISODOW FROM week_start) = 1),
  CONSTRAINT member_deload_weeks_once UNIQUE (member_id, week_start)
);
