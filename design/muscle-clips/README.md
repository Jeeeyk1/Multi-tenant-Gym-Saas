# Muscle clips

Short looping videos for the workout screen's muscle map: a slowly swaying 3D body with the target muscle pulsing
red. One clip per muscle group, rendered with Blender from the free Z-Anatomy model.

See `docs/00-product/member-app-feature-notes.md` (Workouts → muscle map) for the product decision.

## Render

```bash
brew install --cask blender                 # once
./render-all.sh                             # every clip → clips/<key>.mp4 (about 10 minutes)
./render-all.sh chest lats                  # only these
PREVIEW=1 ./render-all.sh chest             # a still → previews/chest.png, for checking framing quickly
```

The first run downloads the model (about 85 MB) into `.cache/`. `clips/`, `previews/` and `.cache/` are not
committed.

## Upload

The app doesn't bundle the clips. They're served from the public Cloudflare R2 bucket `fitops-muscle-clips` and
cached on the phone.

```bash
brew install awscli                         # once
./upload.sh v1                              # clips/*.mp4 → fitops-muscle-clips/v1/<key>.mp4
```

`upload.sh` reads `.env` in this folder (git-ignored, never commit it):

```
R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com   # no bucket name on the end
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=fitops-muscle-clips
```

Use an R2 API token with Object Read & Write on this bucket only, not the backups token.

Phones cache clips for a year, so a published version is never overwritten and the script refuses to. After
re-rendering, upload as the next version (`./upload.sh v2`) and point the API's clip base URL at it.

The bucket also holds the exercise photos under `exercises/` (see `design/exercise-images/`). It is public: only
put public content in it. The current public URL is the development `r2.dev` link
(`https://pub-fdc950d481d94ae69f9ac13fbd69c6f2.r2.dev/v1/<key>.mp4`). Before launch it moves to a custom domain.
Some office networks block `r2.dev`; test playback on mobile data.

## Files

- `muscles.json`: the muscle groups. Keys match `free-exercise-db` muscle names, plus `front_delts`,
  `side_delts`, `rear_delts` and `upper_chest`. Each entry lists the Z-Anatomy muscles to highlight, the camera
  angle (`view`: 0 front, 90 left side, 180 back) and, where needed, muscles to `hide` because they cover the
  target (for example the lats over the lower back).
- `render_muscle.py`: renders one clip. Run it through Blender; its docstring lists the arguments.
- `render-all.sh`: renders every entry in `muscles.json`.

## Output

450×600, 30 fps, 4-second seamless loop, H.264 MP4, about 450 KB per clip. The head is left out and the top of the
frame fades into the background, so the cut-off neck never shows.

To add a muscle group, add an entry to `muscles.json` and preview it. Z-Anatomy object names can be looked up by
opening `.cache/Z-Anatomy/Startup.blend` in Blender.

## License

Z-Anatomy is licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) and is based on
BodyParts3D (CC BY-SA 2.1 Japan). The rendered clips are adaptations, so:

- the clips must be distributed under CC BY-SA 4.0, and
- the app must credit both. The mobile app does this on the Credits screen (`apps/mobile/src/app/(member)/credits.tsx`,
  linked from Me → About):
  *"3D anatomy: Z-Anatomy (CC BY-SA 4.0), based on BodyParts3D © The Database Center for Life Science
  (CC BY-SA 2.1 JP)."*

Only the muscular and skeletal systems are used. Some other Z-Anatomy parts (inner ear, kidney) carry
non-commercial licenses and must not be added.
