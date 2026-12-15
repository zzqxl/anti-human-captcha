#!/usr/bin/env bash
# Isolated HTTPS reverse proxy with caching. No public DNS, certificate or database.
set -euo pipefail
cd "$(dirname -- "$0")/.."
bin=${HC_NGINX:-/usr/local/libexec/fnos-nginx}
if [[ ! -x "$bin" ]]; then bin=$(command -v nginx);fi
stage=$(mktemp -d /tmp/humancheck-tls-XXXXXXXX)
umask 077
cleanup() {
  for pid in "${nginxpid:-}" "${nodepid:-}";do
    if [[ -n "$pid" ]];then kill -TERM "$pid" 2>/dev/null || :; wait "$pid" || :;fi
  done
  if [[ "$stage" == /tmp/humancheck-tls-???????? ]];then rm -rf -- "$stage";fi
}
trap cleanup EXIT
openssl req -newkey rsa:2048 -nodes -x509 -sha256 -days 1 -subj /CN=127.0.0.1 \
  -addext 'subjectAltName=IP:127.0.0.1' -keyout "$stage/key.pem" -out "$stage/cert.pem" 2>/dev/null
sed -e "s@/run/humantest/@./@g" -e "s@127.0.0.1:4319@127.0.0.1:4461@g" \
    -e "s@127.0.0.1:14319@127.0.0.1:14320@g" -e "s@root /srv/humantest/current;@root \"$PWD/dist\";@" \
    -e '/^}$/d' deploy/nginx.conf >"$stage/nginx.conf"
cat >>"$stage/nginx.conf" <<EOF
    proxy_cache_path $stage/cache levels=1:2 keys_zone=local_test:1m;
    server {
        listen 127.0.0.1:4463 ssl;
        ssl_certificate $stage/cert.pem;
        ssl_certificate_key $stage/key.pem;
        location / {
            proxy_pass http://127.0.0.1:4461;
            proxy_set_header Host \$http_host;
            proxy_cache local_test;
        }
    }
}
EOF
export HC_STATS_TOKEN=$(openssl rand -hex 32)
export NODE_EXTRA_CA_CERTS="$stage/cert.pem"
HC_DB="$stage/isolated.sqlite" HC_ORIGIN=https://127.0.0.1:4463 HC_PORT=14320 \
  "${HC_NODE:-node}" server/main.mjs >"$stage/node.log" 2>&1 &
nodepid=$!
"$bin" -p "$stage/" -c "$stage/nginx.conf" -e stderr -g 'daemon off;' >"$stage/nginx.log" 2>&1 &
nginxpid=$!
for i in {1..60}; do
  if ! kill -0 "$nodepid" || ! kill -0 "$nginxpid"; then cat "$stage/node.log" "$stage/nginx.log";exit 1;fi
  if curl -fsS --max-time 2 --cacert "$stage/cert.pem" https://127.0.0.1:4463/humantest/api/pass-count 2>/dev/null |grep -q '"count":0';then break;fi
  sleep 0.1
done
node scripts/check-pass-count.mjs --tls --retry

