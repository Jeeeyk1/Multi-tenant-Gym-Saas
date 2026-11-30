#!/usr/bin/env bash
# Upload the exercise library's photos (two per exercise: start and finish position) to the public R2 bucket.
#
#   ./upload.sh v1
#
# Photos come from free-exercise-db (public domain) at the same commit as db/seeds/data/free-exercise-db.json, and
# go to exercises/<version>/<image path>, e.g. exercises/v1/Side_Lateral_Raise/0.jpg. Phones cache them for a year,
# so never overwrite a published version: upload changed photos as the next version and update the API's
# EXERCISE_IMAGES_BASE_URL.
#
# Uses the AWS CLI (brew install awscli) and the R2 key in design/muscle-clips/.env (same bucket, never commit it).
set -euo pipefail
cd "$(dirname "$0")"

DATASET_COMMIT=f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5
version="${1:?usage: ./upload.sh <version, e.g. v1>}"
env_file=../muscle-clips/.env
[[ -f "$env_file" ]] || { echo "Missing $env_file (see design/muscle-clips/README.md)"; exit 1; }
set -a; source "$env_file"; set +a

export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION=auto
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required

images=".cache/free-exercise-db-$DATASET_COMMIT/exercises"
if [[ ! -d "$images" ]]; then
  echo "Downloading free-exercise-db at $DATASET_COMMIT (about 100 MB)..."
  mkdir -p .cache
  curl -fsSL -o .cache/dataset.tar.gz "https://codeload.github.com/yuhonas/free-exercise-db/tar.gz/$DATASET_COMMIT"
  tar -xzf .cache/dataset.tar.gz -C .cache
fi

prefix="exercises/$version/"
# s3api, not `s3 ls`: `s3 ls` exits non-zero for an empty prefix, which is the normal case here.
existing=$(aws s3api list-objects-v2 --bucket "$R2_BUCKET" --prefix "$prefix" --max-items 1 \
  --query 'length(Contents || `[]`)' --output text --endpoint-url "$R2_ENDPOINT") \
  || { echo "Can't reach the bucket; check $env_file"; exit 1; }
if [[ "$existing" != "0" ]]; then
  echo "$prefix already exists in the bucket. Upload changed photos as a new version."
  exit 1
fi

aws s3 cp "$images/" "s3://$R2_BUCKET/$prefix" --recursive --exclude '*' --include '*.jpg' \
  --endpoint-url "$R2_ENDPOINT" \
  --content-type image/jpeg \
  --cache-control 'public, max-age=31536000, immutable' \
  --only-show-errors
echo "Uploaded $(find "$images" -name '*.jpg' | wc -l | tr -d ' ') photos to $R2_BUCKET/$prefix"
