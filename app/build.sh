#! /bin/sh
# Build the web UI into app/dist.
set -eu

cd "$(dirname "$0")"

for tool in wasm-pack npm; do
  if ! command -v "$tool" > /dev/null 2>&1; then
    >&2 echo "\`$tool\` not found. Building the web UI requires wasm-pack (\`cargo install wasm-pack\`) and Node.js."
    exit 1
  fi
done

# The OPAQUE client, compiled from the same Rust code as the server.
wasm-pack build opaque --target web --release

npm ci
npm run build
