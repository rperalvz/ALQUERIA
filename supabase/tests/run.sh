#!/usr/bin/env bash
# -----------------------------------------------------------------------------
# Tests de base de datos (npm run test:db)
#
# Arranca un Postgres limpio en Docker, aplica en orden:
#   1. supabase/tests/00_supabase_stubs.sql   (solo test: imita a Supabase)
#   2. supabase/migrations/*.sql              (las migraciones reales)
#   3. supabase/tests/[1-9]*.sql              (los tests)
# y elimina el contenedor al terminar, también si algo falla.
#
# Antes copia supabase/seed/demo-history.sql a /tmp del contenedor para que
# 80_demo_history.sql lo pueda ejecutar con \i.
# -----------------------------------------------------------------------------
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
IMAGE="${PG_TEST_IMAGE:-postgres:17}"
CONTAINER="alqueria-db-test-$$"

if ! command -v docker >/dev/null 2>&1; then
  echo "ERROR: se necesita Docker para ejecutar los tests de base de datos." >&2
  exit 1
fi

cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "==> Arrancando $IMAGE ($CONTAINER)"
docker run -d --rm --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=postgres \
  -e TZ=UTC \
  "$IMAGE" >/dev/null

# El entrypoint arranca primero un servidor temporal solo por socket; esperar
# a que acepte TCP garantiza que ya es el servidor definitivo.
ready=0
for _ in $(seq 1 60); do
  if docker exec "$CONTAINER" pg_isready -q -h 127.0.0.1 -U postgres >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done
if [ "$ready" -ne 1 ]; then
  echo "ERROR: Postgres no arrancó a tiempo." >&2
  docker logs "$CONTAINER" >&2 || true
  exit 1
fi

# Ejecuta un archivo SQL entero; se detiene en el primer error.
run_sql() {
  docker exec -i "$CONTAINER" \
    psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U postgres -d postgres <"$1"
}

apply() {
  local file="$1" output
  echo "==> Aplicando ${file#"$ROOT"/}"
  if ! output="$(run_sql "$file" 2>&1)"; then
    echo "$output" >&2
    echo "ERROR al aplicar ${file#"$ROOT"/}" >&2
    exit 1
  fi
}

# Scripts que los tests ejecutan con \i (p. ej. 80_demo_history.sql).
docker cp "$ROOT/supabase/seed/demo-history.sql" "$CONTAINER:/tmp/demo-history.sql" >/dev/null

apply "$ROOT/supabase/tests/00_supabase_stubs.sql"

shopt -s nullglob
migrations=("$ROOT"/supabase/migrations/*.sql)
if [ "${#migrations[@]}" -eq 0 ]; then
  echo "ERROR: no hay migraciones en supabase/migrations/." >&2
  exit 1
fi
for file in "${migrations[@]}"; do
  apply "$file"
done

total=0
for file in "$ROOT"/supabase/tests/[1-9]*.sql; do
  echo "==> Ejecutando ${file#"$ROOT"/}"
  if ! output="$(run_sql "$file" 2>&1)"; then
    echo "$output" | sed -E 's/^psql:[^:]*:[0-9]+: //' >&2
    echo "FALLO en ${file#"$ROOT"/}" >&2
    exit 1
  fi
  passed="$(echo "$output" | grep -c 'NOTICE:  ok - ' || true)"
  echo "$output" | grep 'NOTICE:  ok - ' | sed -E 's/^.*NOTICE:  /    /'
  total=$((total + passed))
done

echo "==> OK: $total comprobaciones superadas"
