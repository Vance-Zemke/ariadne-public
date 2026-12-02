#!/usr/bin/env bash
#
# ariadne_backup.sh
#
# Backs up the database of ONE Ariadne copy that runs with Docker Compose.
# It never touches another copy on the same server (for example a live
# Wanderer): the database container is found by its Docker Compose project
# name and service name, never by a fixed container name.
#
# Usage:   ./ariadne_backup.sh
#
# Settings (environment variables, all optional):
#   ARIADNE_PROJECT     Docker Compose project name of this copy   (default: ariadne)
#   ARIADNE_DB_SERVICE  name of its database service               (default: ariadne-db)
#   ARIADNE_DB_USER     database user                              (default: postgres)
#   ARIADNE_DB_NAME     database name                              (default: postgres)
#   ARIADNE_BACKUP_DIR  folder the backup files go to              (default: ariadne-backup beside this script)
#   ARIADNE_KEEP_DAYS   delete this copy's backup files older than this many days
#                       (default: empty = delete nothing)
#
# The backup is a compressed pg_dump file (custom format), checked with
# pg_restore --list before it gets its final name.

set -euo pipefail

PROJECT="${ARIADNE_PROJECT:-ariadne}"
DB_SERVICE="${ARIADNE_DB_SERVICE:-ariadne-db}"
DB_USER="${ARIADNE_DB_USER:-postgres}"
DB_NAME="${ARIADNE_DB_NAME:-postgres}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR="${ARIADNE_BACKUP_DIR:-${SCRIPT_DIR}/ariadne-backup}"
KEEP_DAYS="${ARIADNE_KEEP_DAYS:-}"

# Names these scripts refuse to work on: Wanderer's own project and containers.
PROTECTED_PROJECTS=("wanderer" "wanderer_devcontainer")
PROTECTED_CONTAINERS=("wanderer-wanderer_db-1" "wanderer_devcontainer-db-1" "wanderer-wanderer-1")

die() { echo "ERROR: $*" >&2; exit 1; }

# Prints the name of the one running container of this project and service.
find_container() {
  local service="$1" ids count name p
  for p in "${PROTECTED_PROJECTS[@]}"; do
    [[ "$PROJECT" == "$p" ]] && die "the project name '$PROJECT' is Wanderer's own. These scripts are only for an Ariadne copy with its own project name."
  done
  ids="$(docker ps -q \
    --filter "label=com.docker.compose.project=${PROJECT}" \
    --filter "label=com.docker.compose.service=${service}")"
  count="$(printf '%s\n' "$ids" | grep -c . || true)"
  [[ "$count" -eq 0 ]] && die "no running container found for project '${PROJECT}', service '${service}'. Is this copy started? ('docker ps' lists what runs.)"
  [[ "$count" -gt 1 ]] && die "${count} containers found for project '${PROJECT}', service '${service}'. Expected exactly one."
  name="$(docker inspect --format '{{.Name}}' "$ids")"
  name="${name#/}"
  for p in "${PROTECTED_CONTAINERS[@]}"; do
    [[ "$name" == "$p" ]] && die "the container found is '$name', which is Wanderer's own. Nothing was done."
  done
  printf '%s\n' "$name"
}

CONTAINER="$(find_container "$DB_SERVICE")"

mkdir -p "$BACKUP_DIR"
TIMESTAMP="$(date +'%Y%m%d_%H%M%S')"
TAG="${ARIADNE_BACKUP_TAG:-}"
OUTPUT_FILE="${BACKUP_DIR}/${PROJECT}_backup_${TAG}${TIMESTAMP}.dump"
PARTIAL_FILE="${OUTPUT_FILE}.partial"
trap 'rm -f "$PARTIAL_FILE"' EXIT

echo "====================================================="
echo "Backup of the Ariadne copy '${PROJECT}'"
echo "Database container: ${CONTAINER}"
echo "Database:           ${DB_NAME}"
echo "====================================================="

echo "Running pg_dump..."
docker exec -i "$CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$PARTIAL_FILE" \
  || die "pg_dump failed. No backup file was kept."
[[ -s "$PARTIAL_FILE" ]] || die "pg_dump wrote an empty file. No backup file was kept."

echo "Checking the backup file with pg_restore --list..."
docker exec -i "$CONTAINER" pg_restore --list < "$PARTIAL_FILE" > /dev/null \
  || die "the backup file did not pass the check. No backup file was kept."

mv "$PARTIAL_FILE" "$OUTPUT_FILE"
echo "Backup saved to: ${OUTPUT_FILE}"

if [[ -n "$KEEP_DAYS" ]]; then
  [[ "$KEEP_DAYS" =~ ^[0-9]+$ ]] || die "ARIADNE_KEEP_DAYS must be a whole number of days."
  echo "Deleting this copy's backup files older than ${KEEP_DAYS} days:"
  find "$BACKUP_DIR" -maxdepth 1 -type f -name "${PROJECT}_backup_*.dump" -mtime "+${KEEP_DAYS}" -print -delete
fi

echo "Done."
