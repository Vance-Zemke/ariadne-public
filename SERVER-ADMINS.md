# Running Ariadne on a Wanderer server: notes for server admins

Last updated: 30 Nov 2026

## In short

Ariadne is a fork of Wanderer v1.105.0. It runs from one ready-made bundle (a Docker image), in place of Wanderer's own, on a server that already runs Wanderer's Community Edition with Docker.

| What | Detail |
| --- | --- |
| Bundle name | `ghcr.io/vance-zemke/ariadne-public:latest` |
| Replaces | `wandererltd/community-edition:latest` in `docker-compose.yml` |
| Download | Public, no login needed, about 103 MB |
| Platform | `linux/amd64` only. An ARM build can be added if a server needs it |
| Source code | [github.com/Vance-Zemke/ariadne-public](https://github.com/Vance-Zemke/ariadne-public) |
| Based on | Wanderer v1.105.0, the newest Wanderer release on 30 Nov 2026 |

**The bundle has been built and its download tested. It has not been started on any server yet.** The first start on a second, parallel copy of the map is the first real run. Please start it there, not on the live map.

Keys and passwords go only in your own settings file (`wanderer-conf.env`). None are in the bundle or in the public code.

## Run Ariadne in place of Wanderer

Set up a second copy of the [Community Edition](https://github.com/wanderer-industries/community-edition) folder exactly as for Wanderer, then change one line.

If the Wanderer it replaces keeps running on the same server, use the file in "A second copy on the same server" instead.

1. In `docker-compose.yml`, in the service `wanderer`, change the bundle's name:

    ```yaml
    wanderer:
      image: ghcr.io/vance-zemke/ariadne-public:latest
    ```

2. Leave the rest of `docker-compose.yml` as it is, including the `command:` line. That line runs `db createdb` and `db migrate` before the start, so the database is prepared without a separate step.
3. Add the Ariadne lines to `wanderer-conf.env` (next section).
4. Start it the usual way: `docker compose -f docker-compose.yml up -d`, with your reverse-proxy file added if you use one.
5. On a fresh database, do Wanderer's normal first steps: log in with a first character, then open `/admin` and click "Update EVE DB Data".

The other services of the Community Edition (`wanderer_db`, `eve-route-builder`, `wanderer-kills`) stay on Wanderer's own bundles. Ariadne's recipe file (`Dockerfile`) and its start script are Wanderer's, unchanged.

## A second copy on the same server

Use this when Ariadne runs beside a Wanderer that stays live on the same server. The Community Edition's `docker-compose.yml` cannot simply be started twice there, and changing a `PORT` line is not enough.

| What clashes | Why | What the file below does |
| --- | --- | --- |
| The names `eve-route-builder` and `wanderer-kills` | The Community Edition fixes them with `container_name:`, and Docker allows each container name once per server | No `container_name:` lines |
| Containers, the private network and the database volume | Two copies with the same project name are one project to Docker | Its own project name: `name: ariadne`. The database volume becomes `ariadne_db-data`, a new empty database |
| The service names on the shared `web` network | A shared network resolves a service name to every container that has it, so one copy could reach the other copy's `wanderer-kills` | The four services are renamed, and `DATABASE_URL`, `CUSTOM_ROUTE_BASE_URL` and `WANDERER_KILLS_BASE_URL` point at the new names |
| The server's port 8000 | One program per server port | `8001:8000`: the left number is the server's port, the right number stays |

The inside ports (2001, 4004, 5432, 8000) do not change. They are not published on the server; each copy's services talk to each other on that copy's own private network, so both copies can use the same numbers.

In `docker ps`, a port with an arrow (`0.0.0.0:4004->4004/tcp`) is published on the server; a port without one (`5432/tcp`) is not. Older copies of the Community Edition's file publish the kills service with `ports: "4004:4004"`; Wanderer removed that line on 9 Nov 2025, and this copy does not need it. If your own set-up file publishes another service, give this copy a different left number there too.

Save this as `docker-compose.ariadne.yml`:

```yaml
name: ariadne

services:
  ariadne-routes:
    image: wandererltd/eve-route-builder:main
    restart: always
    networks:
      ariadne-internal:
    environment:
      - PORT=2001

  ariadne-kills:
    image: wandererltd/wanderer-kills:latest
    environment:
      - PORT=4004
      - MIX_ENV=prod
      - ESI_BASE_URL=https://esi.evetech.net/latest
      - ESI_DATASOURCE=tranquility
      - CACHE_KILLMAIL_TTL=300
      - CACHE_SYSTEM_TTL=3600
      - CACHE_ESI_TTL=86400
    networks:
      ariadne-internal:
      web:
    restart: unless-stopped

  ariadne-db:
    image: postgres:16-alpine
    restart: unless-stopped
    networks:
      ariadne-internal:
    volumes:
      - db-data:/var/lib/postgresql/data
    environment:
      - POSTGRES_PASSWORD=postgres

  ariadne:
    image: ghcr.io/vance-zemke/ariadne-public:latest
    restart: always
    command: sh -c "sleep 10 && /app/entrypoint.sh db createdb && /app/entrypoint.sh db migrate && /app/entrypoint.sh run"
    depends_on:
      - ariadne-routes
      - ariadne-db
    networks:
      ariadne-internal:
      web:
    healthcheck:
      disable: true
    ports:
      - 8001:8000
    ulimits:
      memlock:
        soft: -1
        hard: -1
    environment:
      - DATABASE_URL=postgresql://postgres:postgres@ariadne-db:5432/postgres
      - CUSTOM_ROUTE_BASE_URL=http://ariadne-routes:2001
      - WANDERER_KILLS_SERVICE_ENABLED=true
      - WANDERER_KILLS_BASE_URL=ws://ariadne-kills:4004
      - PHX_SERVER=true
      - ECTO_IPV6=false
      - ERL_AFLAGS=-proto_dist inet6_tcp
      - ERL_MAX_PORTS=1024
    env_file:
      - ariadne-conf.env

volumes:
  db-data:
    driver: local

networks:
  ariadne-internal:
    internal: true
  web:
    external: true
    name: web
```

1. Make its own settings file, `ariadne-conf.env`: the same lines as `wanderer-conf.env`, plus Ariadne's lines (next section). Wherever these notes say `wanderer-conf.env` or the service `wanderer`, read `ariadne-conf.env` and `ariadne` for this copy.
2. `WEB_APP_URL` in that file is this copy's own address. The callback of its EVE apps is `<WEB_APP_URL>/auth/eve/callback`, so this copy needs its own EVE apps or its own callback entries.
3. Start it: `docker compose -f docker-compose.ariadne.yml up -d`.
4. If a reverse proxy sits in front, point this copy's address at the service `ariadne`, port 8000.

This file has been checked with `docker compose config`. It has not been started on a server yet.

## Settings lines Ariadne needs

Ariadne reads every setting Wanderer reads, plus four lines in `wanderer-conf.env`.

| Line in `wanderer-conf.env` | What it switches on | Without it |
| --- | --- | --- |
| `EVE_CLIENT_WITH_ASSETS_ID=<client id of the second EVE app>` | The asset features: the tick box "Permission to read character assets" on the Characters page, asset search, ship values, jump fatigue, the training mark on portraits | The asset features stay hidden. Everything else works |
| `EVE_CLIENT_WITH_ASSETS_SECRET=<secret key of the second EVE app>` | The same; both lines are needed | The same |
| `WANDERER_WEBHOOKS_ENABLED=true` | Discord messages: Wanderer's kill notifications and Ariadne's "My system alerts" pings | Alerts are still listed and marked on the map, but no Discord ping is sent |
| `ARIADNE_ZKILLBOARD_READER=false` (optional) | Switches OFF Ariadne's own zKillboard reader. Use it when other programs on the same server also read zKillboard and get blocked: zKillboard allows 15 requests a second per server address, shared by all of them | The reader is on: at most 3 requests a second while it loads the last hour after a restart, then about one per kill. Switched off, the region maps show EVE's hourly kill numbers, and Live Kills Radar and the M / R marks show nothing |

The settings file is read when the container is made, not at a restart. After a change, remove the container and make it again (`docker compose stop wanderer`, `docker compose rm wanderer`, then `up -d`).

One Wanderer setting to leave alone: `WANDERER_LEGACY_CHARACTERS_PAGE_ENABLED`. Keep it unset or `false`. Ariadne's additions are on Wanderer's new Characters page; the old page has neither the comms name box nor the assets tick box.

## The EVE app keys

Ariadne uses two EVE apps: the normal one every Wanderer server already has, and a second one for the asset features. Both are made on [EVE's developer website](https://developers.eveonline.com/) the way Wanderer's Community Edition page describes: "MANAGE APPLICATIONS", "CREATE NEW APPLICATION", connection type "Authentication & API Access".

| Item | App 1: the normal app | App 2: the assets app |
| --- | --- | --- |
| Needed for | Logging in, character locations, waypoints | "Permission to read character assets", asset search, ship values |
| Already on a Wanderer server? | Yes | No, new for Ariadne |
| Callback address | `https://[YOUR_DOMAIN]/auth/eve/callback` | The same address |
| Lines in `wanderer-conf.env` | `EVE_CLIENT_ID`, `EVE_CLIENT_SECRET` | `EVE_CLIENT_WITH_ASSETS_ID`, `EVE_CLIENT_WITH_ASSETS_SECRET` |
| Number of scopes | 5 | 12 (the same 5, plus 7) |

Scopes for app 1, unchanged from Wanderer:

- `esi-location.read_location.v1`
- `esi-location.read_ship_type.v1`
- `esi-location.read_online.v1`
- `esi-ui.write_waypoint.v1`
- `esi-search.search_structures.v1`

Scopes for app 2: the five above, plus these seven:

- `esi-assets.read_assets.v1`
- `esi-universe.read_structures.v1`
- `esi-skills.read_skills.v1`
- `esi-skills.read_skillqueue.v1` (new in December 2026: is a character training?)
- `esi-characters.read_fatigue.v1` (new in December 2026: jump fatigue)
- `esi-clones.read_clones.v1` (new in December 2026: which jump clones a character has)
- `esi-clones.read_implants.v1` (new in December 2026: which clone a character is in)

**If app 2 was made before 14 December 2026:** add the four new scopes to it, and save, before you install an Ariadne update from 15 December 2026 or later. Ariadne asks EVE for all twelve, and EVE refuses the login if the app does not have them all. Characters that were added earlier keep working; each must be added again once, with the tick box ticked, to show jump fatigue and the training mark.

Points to know:

- `[YOUR_DOMAIN]` is the address of the copy the app is for. Ariadne builds the callback from `WEB_APP_URL`, so a second copy on its own address needs apps whose callback is that address.
- Copy each app's Client ID and Secret Key from its settings page into `wanderer-conf.env`. Do not put them anywhere else.
- Do not untick a scope on an app that is in use.
- A character only uses app 2 when its owner ticks "Permission to read character assets" while adding it on the Characters page. Characters added without the tick use app 1 and work as in Wanderer.

## The Discord ping for "My system alerts"

Ariadne's alerts ping only the person who set the alert, through the map's own Discord webhook and Wanderer's own Discord sender. An admin sets up three things once per map; each player then adds one number of their own.

The admin, once:

1. `WANDERER_WEBHOOKS_ENABLED=true` in `wanderer-conf.env` (see above).
2. In Discord, make a webhook for the channel the pings should appear in: the channel's cog, "Integrations", "Create Webhook", "Copy Webhook URL".
3. In Ariadne, save that address on the map: Maps page (`/maps`), the cog on the map's tile, "Map Settings", tab "Notifications", box "Discord webhook URL", "Save". A green "Saved." appears, and "Send test message" posts a test into the channel.

Alerts are sent even when "Discord kill notifications" on that tab is switched to "Disabled". The webhook address is a secret: anyone who has it can post into the channel.

Each player, once:

1. In Discord: settings, "Developer", switch "Developer Mode" on. Then right-click your own name in a server's member list and pick "Copy User ID".
2. In Ariadne: right-click empty space on the wormhole map, "My system alerts", paste the number into "Discord user number:" and save. "Send test message" there sends a ping to that player only.

Without steps 1 to 3 of the admin, players see "Discord messages are switched off on this server." or "This map has no Discord webhook yet." in the alerts window.

Ariadne keeps alerts and Discord numbers in two tables it makes itself on first use (`al_alerts`, `al_alert_users`).

## What differs from normal Wanderer

For the server, Ariadne behaves like Wanderer v1.105.0: the same services, the same settings file, the same database layout.

| Area | Wanderer v1.105.0 | Ariadne |
| --- | --- | --- |
| Database changes at the start | Wanderer's migrations | The same migrations, none added |
| Own tables | None of these | Five, made by Ariadne itself on first use: `al_alerts`, `al_alert_users`, `al_comms_names`, `al_thera_added`, `al_thera_visited` |
| Values saved in Wanderer's tables | Wanderer's | A few extra ones, such as an "IMM" connection lifetime and the map layout "Straight-line chains" |
| Map systems layout of a new map | Wanderer's default | "Straight-line chains" |
| Theme of a new user | Wanderer's default | "Ariadne Dark". Ariadne's features need an Ariadne theme; on Wanderer's themes it looks and works much like Wanderer |
| Version shown in the app | 1.105.0 | 1.105.0, not changed |

Three things follow for an admin:

- **Wanderer versions.** Never start Ariadne on a database that a newer Wanderer than Ariadne's base has already changed. Today both are v1.105.0. When Wanderer releases a newer version, wait for an Ariadne bundle built on it.
- **An existing map keeps its saved layout.** To use Ariadne's layout on a map that existed before: Maps page, the cog on the map's tile, "Map Settings", tab "Settings", "Map systems layout", pick "Straight-line chains".
- **Going back to Wanderer on the same database is not tested.** Wanderer does not know Ariadne's extra values. Keep the live Wanderer and its database untouched until Ariadne has proved itself on the second copy.

## Updating later, and going back

A new Ariadne version replaces the bundle behind the name `latest`. Updating is Wanderer's own routine:

```
docker compose pull wanderer
docker compose stop wanderer
docker compose rm wanderer
docker compose -f docker-compose.yml up -d
```

Back up the database before each update. For a second copy beside a live Wanderer, use the scripts `scripts/ariadne_backup.sh` and `scripts/ariadne_restore.sh` (explained in `scripts/README-ariadne-backup.md`), not Wanderer's own backup scripts: those have the live copy's container name written into them. The start runs any new database changes by itself.

Every bundle also has a fixed name that never moves, of the form `ghcr.io/vance-zemke/ariadne-public:sha-5e4b47b` (this one is the first bundle, 30 Nov 2026). The list of all of them is on the [bundle's page on GitHub](https://github.com/Vance-Zemke/ariadne-public/pkgs/container/ariadne-public).

| To | Do this |
| --- | --- |
| Stay on one version until you choose to update | Write its `sha-…` name in `docker-compose.yml` instead of `latest` |
| Go back to the Ariadne version before an update | Write the earlier `sha-…` name, then stop, rm, up. If the update changed the database, restore the backup first |
| Go back to Wanderer | Keep running the live Wanderer copy. Putting Wanderer's bundle onto a database Ariadne has used is not tested |

## A choice for the admin: which database

A second, parallel copy can have its own empty database, or a copy of the live map's database.

| Choice | What it means for Ariadne |
| --- | --- |
| Its own empty database | The simplest first run. Maps, characters and access lists start from nothing |
| A copy of the live database | Players see their real maps. The live copy must be on Wanderer v1.105.0 or older when the copy is taken, and the copy's address needs its own EVE apps and callback |

Either works. Please do not point Ariadne at the live database itself.

## How the bundle is made

GitHub builds the bundle from the public code with one build file, [`.github/workflows/ariadne-bundle.yml`](https://github.com/Vance-Zemke/ariadne-public/blob/main/.github/workflows/ariadne-bundle.yml), and stores it in GitHub's own store for bundles (`ghcr.io`).

| Step | What happens |
| --- | --- |
| 1. Start | Someone presses "Run workflow" on the repository's Actions page, or a version tag starting with `v` is pushed. Saving code alone starts nothing |
| 2. Build | A GitHub machine checks out the code and runs Wanderer's own, unchanged `Dockerfile`. It builds on Wanderer's two public base bundles, `wandererltd/build-base` and `wandererltd/runner-base` |
| 3. Store | The result is pushed as `latest`, as `sha-<commit>`, and as the version tag if there is one |

The first build took about 9 minutes. The build file holds no keys or passwords: the login to GitHub's store uses the temporary token GitHub gives each run. It costs nothing on a public repository.

Anyone who forks the repository can build their own bundle the same way; the bundle's name follows the fork's name.
