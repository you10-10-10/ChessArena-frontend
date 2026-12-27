#!/usr/bin/env bash
# Runs security.e2e.mjs against this folder's Docker image with a throwaway database.
# Needs Docker, Node 22+ and openssl.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
net=nakama-e2e
certs="$(mktemp -d)"
cleanup() {
  docker rm -f nakama-e2e-db nakama-e2e-stub nakama-e2e-server >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
  rm -rf "$certs"
}
trap cleanup EXIT

openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=stub.supabase.co \
  -addext subjectAltName=DNS:stub.supabase.co -keyout "$certs/key.pem" -out "$certs/cert.pem" 2>/dev/null
chmod 755 "$certs"; chmod 644 "$certs"/*.pem

docker build -q -t chess-nakama-e2e "$here/.." >/dev/null
docker network create "$net" >/dev/null
docker run -d --name nakama-e2e-db --network "$net" -e POSTGRES_PASSWORD=localdev -e POSTGRES_DB=nakama postgres:18 >/dev/null
docker run -d --name nakama-e2e-stub --network "$net" --network-alias stub.supabase.co \
  -v "$certs:/certs:ro" -v "$here/supabase-stub.mjs:/stub.mjs:ro" node:24-alpine node /stub.mjs >/dev/null
db=postgres:localdev@nakama-e2e-db:5432/nakama
until docker exec nakama-e2e-db pg_isready -h 127.0.0.1 -q; do sleep 1; done
docker run --rm --network "$net" --entrypoint /nakama/nakama chess-nakama-e2e migrate up --database.address "$db" >/dev/null 2>&1
docker run -d --name nakama-e2e-server --network "$net" -p 127.0.0.1:7350:7350 \
  -v "$certs/cert.pem:/test-ca.pem:ro" -e SSL_CERT_FILE=/test-ca.pem --entrypoint /nakama/nakama chess-nakama-e2e \
  --database.address "$db" --runtime.path /nakama/data/modules --runtime.js_entrypoint index.js \
  --runtime.env SUPABASE_AUTH_URL=https://stub.supabase.co/auth/v1/user \
  --runtime.env SUPABASE_ANON_KEY=test-only >/dev/null
until curl -fsS http://127.0.0.1:7350/healthcheck >/dev/null 2>&1; do sleep 1; done

node "$here/security.e2e.mjs"
node "$here/match.e2e.mjs"
