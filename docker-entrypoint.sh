#!/bin/sh
set -eu

# A persistent disk mounted over /app/data arrives owned by root and hides the
# directory the image prepared, so ownership is fixed at start, not at build.
if [ "$(id -u)" = "0" ]; then
  data_dir=$(dirname "$RELEASEPILOT_DB")
  mkdir -p "$data_dir"
  chown -R node:node "$data_dir"
  exec setpriv --reuid=node --regid=node --init-groups -- "$@"
fi

exec "$@"
