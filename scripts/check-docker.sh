#!/bin/sh
# Builds the Docker image, starts it and checks its headers. Part of `ci:extra`.
set -eu

docker build -t shotmask .
name="shotmask-smoke-$$"
docker run -d --name "$name" -p 127.0.0.1::8080 shotmask
trap 'docker rm -f "$name"' EXIT
url="http://$(docker port "$name" 8080/tcp)"

for _ in $(seq 1 20); do
  curl -sf -o /dev/null "$url/" && break
  sleep 1
done

curl -sfI "$url/" | grep -i "^content-security-policy:.*'wasm-unsafe-eval'"
