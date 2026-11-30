#!/usr/bin/env bash
# Upload the rendered clips in clips/ to the public R2 bucket.
#
#   ./upload.sh v1
#
# Clips go to <version>/<key>.mp4 and are cached by phones for a year, so never overwrite a published
# version: after re-rendering, upload as the next version (v2, ...) and point the API's clip base URL at it.
#
# Needs the AWS CLI (brew install awscli) and a .env next to this script with R2_ENDPOINT, R2_ACCESS_KEY_ID,
# R2_SECRET_ACCESS_KEY and R2_BUCKET. The .env is git-ignored; never commit it.
set -euo pipefail
cd "$(dirname "$0")"

version="${1:?usage: ./upload.sh <version, e.g. v1>}"
[[ -f .env ]] || { echo "Missing .env (see README)"; exit 1; }
set -a; source .env; set +a

export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION=auto
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required

# s3api, not `s3 ls`: `s3 ls` exits non-zero for an empty prefix, which is the normal case here.
existing=$(aws s3api list-objects-v2 --bucket "$R2_BUCKET" --prefix "$version/" --max-items 1 \
  --query 'length(Contents || `[]`)' --output text --endpoint-url "$R2_ENDPOINT") \
  || { echo "Can't reach the bucket; check .env"; exit 1; }
if [[ "$existing" != "0" ]]; then
  echo "$version already exists in the bucket. Upload re-rendered clips as a new version."
  exit 1
fi

aws s3 cp clips/ "s3://$R2_BUCKET/$version/" --recursive --exclude '*' --include '*.mp4' \
  --endpoint-url "$R2_ENDPOINT" \
  --content-type video/mp4 \
  --cache-control 'public, max-age=31536000, immutable' \
  --only-show-errors
echo "Uploaded $(ls clips/*.mp4 | wc -l | tr -d ' ') clips to $R2_BUCKET/$version/"
