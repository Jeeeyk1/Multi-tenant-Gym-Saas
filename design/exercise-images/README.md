# Exercise photos

Each exercise in the library has two photos from free-exercise-db (public domain): the start and the finish
position. The app shows them under the muscle-map clip on the exercise sheet.

```bash
./upload.sh v1      # downloads the dataset at the pinned commit into .cache/, uploads exercises/v1/…
```

Photos go to the same public R2 bucket as the muscle clips, under `exercises/<version>/<image path>` (the path is
`exercise_library.image_paths`, e.g. `Side_Lateral_Raise/0.jpg`). The API builds the URLs from
`EXERCISE_IMAGES_BASE_URL` (currently `https://pub-fdc950d481d94ae69f9ac13fbd69c6f2.r2.dev/exercises/v1`).

The script reuses the R2 key in `design/muscle-clips/.env` and refuses to overwrite a published version, because
phones cache photos for a year. `DATASET_COMMIT` in the script must match the commit noted in
`db/seeds/data/README.md`.

v1: 1,746 photos, about 99 MB, 750×500 JPEG.
