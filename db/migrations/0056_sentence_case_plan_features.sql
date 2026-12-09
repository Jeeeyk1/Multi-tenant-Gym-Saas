-- Migration : 0056_sentence_case_plan_features
-- Description: The FitOps pricing tiers (0050) list "AI Coach" and "AI Insights" as features. UI text
--              uses sentence case and these feature names are not proper nouns, so they become
--              "AI coach" and "AI insights". The features are shown on the landing pricing cards.
-- Applied by : db/scripts/apply-migrations.ts

UPDATE saas_plans
SET features   = replace(replace(features::text,
                   '"AI Coach: workout and meal plans"', '"AI coach: workout and meal plans"'),
                   '"AI Insights about your gym data"', '"AI insights about your gym data"')::jsonb,
    updated_at = NOW()
WHERE features::text LIKE '%"AI Coach: workout and meal plans"%'
   OR features::text LIKE '%"AI Insights about your gym data"%';
