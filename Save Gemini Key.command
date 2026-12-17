#!/bin/zsh -f
set -eu
cd -- "${0:A:h}"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
umask 077
print 'Pocketwise • Gemini setup'
print 'Copy the API key from https://aistudio.google.com/apikey'
print 'Paste once with Command+V, then press Return. The line will stay blank.'
while true; do
  print -n 'Gemini key (hidden, Return on an empty line cancels) > '
  read -rs key
  print
  [[ -n "$key" ]] || exit 0
  if print -rn -- "$key" | node scripts/save-gemini.mjs; then
    unset key
    break
  fi
  unset key
  print 'Try again below.'
done
