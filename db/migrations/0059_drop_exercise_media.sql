-- Migration : 0059_drop_exercise_media
-- Description: Drop exercise_media, the name-keyed GIF cache from the hasaneyldrm/exercises-dataset. Its GIFs are
--              © Gym visual and not licensed to us, and exercises now come from exercise_library (0058).
--              Saved AI plans that use the old names keep working; their exercises just have no muscle clip.
-- Applied by : db/scripts/apply-migrations.ts

DROP TABLE IF EXISTS exercise_media;
