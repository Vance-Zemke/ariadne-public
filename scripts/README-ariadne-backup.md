# Backup and restore for an Ariadne copy

Two scripts for an Ariadne copy that runs with Docker Compose beside another copy (for example a live Wanderer) on the same server.

Wanderer's own scripts (`backup_data.sh`, `restore_data.sh` and the others in the Community Edition's `scripts` folder) have the live container name `wanderer-wanderer_db-1` and the project name `wanderer` written into them. Run for a second copy, they act on the live one. Do not use them for an Ariadne copy.

## What makes these safe beside a live Wanderer

| Check | What it does |
| --- | --- |
| No container name is written in | The database container is found by its Docker Compose project name (`ariadne`) and service name (`ariadne-db`) |
| Wanderer's names are refused | Project `wanderer`, and the containers `wanderer-wanderer_db-1`, `wanderer-wanderer-1`, `wanderer_devcontainer-db-1`: the script stops with an error and does nothing |
| Exactly one container must match | None or more than one: the script stops |
| Restore asks first | It shows the containers it found and you type the project name to go on |
| Restore backs up first | A safety backup of the database as it is now is made before anything is changed |
| Own backup folder and file names | `ariadne-backup/ariadne_backup_<date>_<time>.dump`, beside the scripts |

## Use

```
chmod +x ariadne_backup.sh ariadne_restore.sh

./ariadne_backup.sh
./ariadne_restore.sh ariadne-backup/ariadne_backup_20261202_120000.dump
```

Keep both scripts in the same folder: the restore calls the backup.

A daily backup that keeps 7 days, as a cron line:

```
15 4 * * * ARIADNE_KEEP_DAYS=7 /path/to/ariadne_backup.sh >> /path/to/ariadne-backup/daily.log 2>&1
```

## If your names differ

The defaults fit the compose file in `SERVER-ADMINS.md` (`name: ariadne`, services `ariadne` and `ariadne-db`). For other names set these before the command:

| Setting | Default | Meaning |
| --- | --- | --- |
| `ARIADNE_PROJECT` | `ariadne` | The compose file's `name:` (or the `-p` name) |
| `ARIADNE_DB_SERVICE` | `ariadne-db` | The database service |
| `ARIADNE_APP_SERVICE` | `ariadne` | The map service (restore stops and starts it) |
| `ARIADNE_DB_USER` | `postgres` | Database user |
| `ARIADNE_DB_NAME` | `postgres` | Database name |
| `ARIADNE_BACKUP_DIR` | `ariadne-backup` beside the scripts | Where backup files go |
| `ARIADNE_KEEP_DAYS` | empty | Backup only: delete this copy's backup files older than this many days |

## What was tested, and what was not

Tested with two real PostgreSQL 16 databases side by side, one standing in for the Ariadne copy and one for a live Wanderer, with a stand-in for the `docker` command: backup, damage, restore gave back exactly the same data; the other database was never read or written; the refusals above all stopped with nothing changed.

Not tested: on a real server with real Docker, and with a real Wanderer or Ariadne database. Try the backup first, and try a restore on the second copy while it holds nothing you need.
