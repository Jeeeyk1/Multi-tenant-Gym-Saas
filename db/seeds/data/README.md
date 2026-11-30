# Seed data

`free-exercise-db.json` is a copy of [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db)
`dist/exercises.json` at commit `f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5` (public domain, Unlicense). It is
committed so the exercise library can always be re-seeded, even if the source repository changes or disappears.
`pnpm seed:exercises` loads it into `exercise_library`.

To update it, download the file at a newer commit, replace this one, note the new commit here and re-run the seed.

`common-exercises.json` is our own list of the exercises most gym-goers know, by free-exercise-db `id`, each with
the muscle-map clip to show (`muscleGroup`, a `MuscleGroup` value, or `null` for no clip, e.g. cardio machines).
These exercises are listed first to the AI and get the detailed clip (side delts rather than shoulders). Edit the
file and re-run `pnpm seed:exercises` to change the list; the seed fails if an id isn't in the dataset.
