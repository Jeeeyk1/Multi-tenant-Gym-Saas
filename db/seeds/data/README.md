# Seed data

`free-exercise-db.json` is a copy of [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db)
`dist/exercises.json` at commit `f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5` (public domain, Unlicense). It is
committed so the exercise library can always be re-seeded, even if the source repository changes or disappears.
`pnpm seed:exercises` loads it into `exercise_library`.

To update it, download the file at a newer commit, replace this one, note the new commit here and re-run the seed.
