#!/usr/bin/env bash
#
# ariadne_restore.sh
#
# Restores a backup file made by ariadne_backup.sh into the database of ONE
# Ariadne copy that runs with Docker Compose. It never touches another copy
# on the same server (for example a live Wanderer): the containers are found
# by their Docker Compose project name and service name, never by a fixed
# container name.
#
# Usage:   ./ariadne_restore.sh <backup file>
#
# What it does, in this order:
#   1. shows which containers it found and asks you to type the project name
#   2. stops this copy's map container
#   3. makes a safety backup of the database as it is now
#   4. empties the database and restores the backup file into it
#   5. starts this copy's map container again
#
# Settings (environment variables, all optional):
#   ARIADNE_PROJECT      Docker Compose project name of this copy   (default: ariadne)
#   ARIADNE_DB_SERVICE   name of its database service               (default: ariadne-db)
#   ARIADNE_APP_SERVICE  name of its map service                    (default: ariadne)
#   ARIADNE_DB_USER      database user                              (default: postgres)
#   ARIADNE_DB_NAME      database name                              (default: postgres)
#   ARIADNE_BACKUP_DIR   folder for the safety backup               (default: ariadne-backup beside this script)
#   ARIADNE_ASSUME_YES   set to the project name to skip the question (for use from another script)

set -euo pipefail

PROJECT="${ARIADNE_PROJECT:-ariadne}"
DB_SERVICE="${ARIADNE_DB_SERVICE:-ariadne-db}"
APP_SERVICE="${ARIADNE_APP_SERVICE:-ariadne}"
DB_USER="${ARIADNE_DB_USER:-postgres}"
DB_NAME="${ARIADNE_DB_NAME:-postgres}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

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

[[ $# -eq 1 ]] || die "usage: $0 <backup file>"
BACKUP_FILE="$1"
[[ -f "$BACKUP_FILE" ]] || die "backup file not found: ${BACKUP_FILE}"
[[ -s "$BACKUP_FILE" ]] || die "backup file is empty: ${BACKUP_FILE}"

DB_CONTAINER="$(find_container "$DB_SERVICE")"
APP_CONTAINER="$(find_container "$APP_SERVICE")"

echo "Checking the backup file with pg_restore --list..."
docker exec -i "$DB_CONTAINER" pg_restore --list < "$BACKUP_FILE" > /dev/null \
  || die "this is not a backup file pg_restore can read. Nothing was changed."

echo "====================================================="
echo "RESTORE into the Ariadne copy '${PROJECT}'"
echo "Database container: ${DB_CONTAINER}"
echo "Map container:      ${APP_CONTAINER}   (stopped during the restore)"
echo "Database:           ${DB_NAME}"
echo "Backup file:        ${BACKUP_FILE}"
echo
echo "Everything in this copy's database is replaced by the backup file."
echo "A safety backup of the database as it is now is made first."
echo "====================================================="

if [[ "${ARIADNE_ASSUME_YES:-}" != "$PROJECT" ]]; then
  read -r -p "Type the project name (${PROJECT}) to go on, anything else stops: " ANSWER
  [[ "$ANSWER" == "$PROJECT" ]] || die "stopped. Nothing was changed."
fi

echo "Stopping the map container ${APP_CONTAINER}..."
docker stop "$APP_CONTAINER" > /dev/null
restart_app() { echo "Starting the map container ${APP_CONTAINER}..."; docker start "$APP_CONTAINER" > /dev/null || echo "WARNING: could not start ${APP_CONTAINER}. Start it by hand." >&2; }
trap restart_app EXIT

echo "Making the safety backup..."
ARIADNE_BACKUP_TAG="before_restore_" ARIADNE_KEEP_DAYS="" \
  ARIADNE_PROJECT="$PROJECT" ARIADNE_DB_SERVICE="$DB_SERVICE" ARIADNE_DB_USER="$DB_USER" ARIADNE_DB_NAME="$DB_NAME" \
  "${SCRIPT_DIR}/ariadne_backup.sh" \
  || die "the safety backup failed. The database was NOT changed."

echo "Emptying the database..."
docker exec -i "$DB_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" \
  -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;" \
  || die "could not empty the database. The safety backup made a moment ago holds what was there."

echo "Restoring..."
docker exec -i "$DB_CONTAINER" pg_restore -U "$DB_USER" -d "$DB_NAME" --no-owner < "$BACKUP_FILE" \
  || die "pg_restore reported errors. The safety backup made a moment ago holds what was there before."

echo "====================================================="
echo "Restore finished."
echo "====================================================="
