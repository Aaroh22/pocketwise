#!/bin/zsh -f
set -eu
cd -- "${0:A:h}"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if [[ ! -f .env.local ]]; then
  print 'This copy has no cloud configuration. See README.md or open Pocketwise.html for the offline demo.'
  exit 1
fi
print 'Keep this window open while using Pocketwise. Press Control+C to stop.'
exec node --env-file=.env.local server.mjs --open
