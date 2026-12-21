# Ariadne, a fork of Wanderer

Ariadne is an independent fork of [Wanderer](https://github.com/wanderer-industries/wanderer) (MIT licence), with extra features and its own Ariadne Light / Ariadne Dark themes. All credit for Wanderer itself goes to the Wanderer team; Wanderer's own README follows below.

Running your own server? See [Running Ariadne on a Wanderer server: notes for server admins](SERVER-ADMINS.md).

## Watch Ariadne in action

[![Ariadne in action: watch the video on YouTube](https://img.youtube.com/vi/4KasKIU1VdQ/maxresdefault.jpg)](https://youtu.be/4KasKIU1VdQ)

## What Ariadne adds or changes

Ariadne keeps everything Wanderer does and adds a new look, a live region map for k-space, route tools that talk to EVE, alerts for the systems you are looking for, and a few extras for day-to-day life in wormhole space. The complete list of changes, day by day, is in the map itself under Map settings → What's new.

Everything below needs the Ariadne Dark or Ariadne Light theme. A new user starts on Ariadne Dark. As you can imagine, this has been a lot of work, so for now I have concentrated on Ariadne Dark. Ariadne Light has had little testing, so its colours and contrasts are not checked yet. On one of Wanderer's own themes the map looks and works very much like normal Wanderer.

- Undo
- In-game routing (into and out of WH space)
- Routes also show recent kills
- Routes sent to EVE, for one character or all of them
- Warnings for dangerous space and bubbles on your route
- Can add bubbles to WH or structures
- Can add 'eyes' to WH or structures
- Structures in WH systems
- Full integration with K-space region maps
- K-space region maps showing WH connections
- Follow character on both maps
- Live intel on the region maps as you fly around: jumps, kills, rats, Skyhooks, friends, assets and sovereignty
- Every wormhole has its own connection
- Flag a connection with a message
- Lifetime, mass status and ship size on every connection
- Appearance settings to tune the look yourself
- Kills in the last hour, nearest trade hubs and sovereignty on each system
- Several Homes, each with its own Home Name
- Signatures window and map highlight each other
- Thera and its EVE Scout exits on the wormhole map
- Comms names for characters
- Rallies and pings
- My system alerts, with a Discord ping
- Rolling Assistant (experimental and still under test)
- Assets search and asset values on both maps
- "User experience level": GRUNT or FC

### A new look you can tune yourself
Ariadne comes with two new themes, Ariadne Light and Ariadne Dark (most of the colour work and colour optimisation has been done on Ariadne Dark). Systems are all drawn the same size, apart from a Home system, which is bigger. They have coloured class numbers, EVE-accurate security colours and faction nebula backgrounds. A new Appearance tab in Map settings lets each pilot adjust text size, colours, how strong the backgrounds are, what is written on the connection lines, whether anything flashes, and more. Every setting has its own button to put it back to the default. Settings are saved in your own browser, so everyone can set the map up the way they like it. You can also choose your own colours for each signature group.

At the top of the Appearance tab, "User experience level" chooses how much the map shows. GRUNT, the start setting, shows less: a system with structures shows one small icon, and the structures slide out when you move the mouse onto it. FC shows everything all the time. One tick box, "Simpler k-space colours", swaps the colour per security level for plain blue, orange and red on both maps.

### A new connection system
In normal Wanderer a system has four points where connections can join it (top, bottom, left and right), so several wormholes often share one point. Ariadne gives every wormhole its own connection: each hole joins its system at its own point, with a rounded "foot" at each end, and it shares that connection with nobody except its counterpart on the other side. Because every hole has its own end, 'eyes' (watching characters) and bubbles can be put on the map exactly where they are, on the right hole in the right system. Lines are drawn as separate curves that no longer pile up on one spot.

Roll the mouse over a connection to read its lifetime, its mass status and its ship size. You can also have the lifetime and mass written on the line itself. You choose how the lifetime is written: Wanderer's words (such as 4H) or the most time the hole can still have left (such as 3h15, meaning 3 hours 15 minutes). A hole with 1 hour left or less is pink. When a hole with 1 hour left is probably about to close, the map marks it "IMM?" by itself. A hole that a person sets to IMM is removed from the map 60 minutes later. Red on a connection only ever means a bubble, and apart from a bubbled connection nothing flashes unless you tick it.

You can also flag a connection: right-click it, choose "Flag connection" and type a short message, for example that you are out through it and it should not be rolled. Everyone sees a flag icon on the line with your message until the time you chose is up.

### More on every system
Each system shows the structures in it, and any structure or wormhole end can be marked as watched or bubbled so the whole fleet can see it. The kill number always means kills in the last hour, k-space systems show their two nearest trade hubs with the number of jumps, and null-sec systems show who holds sovereignty. Your Home gets its own marker and a name of your choice, and a group that lives in more than one wormhole can have several Homes, each with its own Home Name. Systems where your characters are get a gold outline. New systems continue the chain from the system they were entered from, and Undo and Redo (Ctrl+Z / Ctrl+Y) let you take back your own changes, including structures. Move the mouse onto a wormhole in the Signatures window and the system it leads to lights up on the map, and the other way round.

### Thera on the wormhole map
When someone jumps into Thera, or into a system with a public Thera hole listed on EVE Scout, Thera and all its EVE Scout exits appear on the wormhole map within seconds, set out round Thera and clear of your chain. They are real systems with real connections, so they take signatures, bubbles, 'eyes' and notes like any other system. Holes that have closed are removed by themselves.

### A live region map for k-space
Click the green "Region map" button on the wormhole map, or right-click any k-space system and choose "Go to region map", and Ariadne opens a dotlan-style map of the region, with a smooth "gate jump" animation between regions and back to the wormhole map. Your characters are tracked live on it: tick "Follow character" and the map follows you from system to system, region to region. Two buttons choose how it shows a region: "Show whole region", or "Centre on me", which keeps your character in the middle, zoomed in.

Each system can show extra information live: jumps, kills, rats, raidable Skyhooks, friends, your own assets or sovereignty, two at a time, each in its own colour. Your chain's exits into k-space appear as half systems in the right place, with the signature that leads there, the time it has left and how many splashes it is from Home. Public Thera and Turnur holes are shown with their signatures and time left, with a special view of everywhere Thera and Turnur connect to. Bubbles and 'eyes' can be put on gates too. Storms, a search box and quick links to the trade hubs complete the picture.

### Routes that work with EVE
Right-click a system on either map and choose "Show route here" to see the route there, laid out system by system down the side of the map and drawn as a wide band on the map itself. "Set route now" sends it to EVE, for one character or for all of them at once, so EVE flies the same route the map shows. The menu also says where each of your characters is right now.

Routes can use your own wormhole chain and the public Thera holes. A route that passes through a wormhole is split into parts: the gate parts are sent to EVE, the wormhole jumps you do by hand, and the next part is sent when you arrive. If you take a wrong gate or a wrong wormhole, the route is made again from where you are and sent to EVE again. You get a warning before a route takes you into more dangerous space than you are in, and when someone has reported a bubble on your route.

A Routes settings box sits right next to the route: prefer the shorter or the safer way, and avoid wormholes that are crit, have less than 1 hour left, or are about to close. An "About routes in EVE" box explains plainly what an app can and can't do with EVE's autopilot.

### My system alerts
Right-click empty space on the wormhole map and choose "My system alerts" to keep your own list of things you want found: a wormhole system you name, a type of wormhole system (by class, effect and where its statics lead), or a k-space system such as Jita within a number of gate jumps of the chain. When a system that fits turns up in the chain, everyone on the map sees the word "WANTED" on it, and you can be pinged on Discord.

### Rolling Assistant (experimental and still under test)
Right-click a wormhole connection and choose "Rolling Assistant". You answer a few questions (your aim, whether other players may have put mass through the hole, a safety margin, how many battleships you have) and it shows each trip as a picture, with the safest option, a riskier option where there is one, and the chance of each outcome. The wormhole type, its mass status and the known mass through the hole are filled in from the map when it knows them.

### Rallies and pings
You can call a rally on a whole system, a wormhole, a signature or a structure, and it shows on both maps so everyone knows where to meet. On the region map you can ping a meeting point such as "Meet at the Hek gate", or drop a quick blip with Shift+click.

### Your assets on the map
Ariadne can show where your characters' things are and what they are worth, on both maps. "Assets search" finds anything you own from any system, also what is fitted to a ship or inside a container. A Details window lists your assembled ships and works out whether your stuff will fit in a freighter, using your characters' skill levels. All numbers are hidden while you are screen sharing. This needs one extra tick, "Permission to read character assets", when a character is added.

### Characters page
Each pilot can set a comms name, the short name they are known by on voice comms, and the page shows which characters have asset access.

### Fixes we have also sent to Wanderer
Routes through Thera no longer lose a hole that is listed in both directions (Wanderer issue #686), and Thera and Turnur holes from EVE Scout now get their end of life the right way round (Wanderer issue #687).

---

# Wanderer

[Wanderer](https://wanderer.ltd/) is an #1 EVE Online mapper tool, light and fast alternative to Pathfinder. You can self-host Wanderer Community Edition or have us manage Wanderer for you in the cloud. Made and hosted in the EU 🇪🇺

![Wanderer](https://wanderer.ltd/images/news/09-10-map-features-guide/cover.png)

## Why Wanderer?

Here's what makes Wanderer a great Pathfinder alternative:

- **Clutter Free**: Wanderer provides simple interface and it cuts through the noise. No training necessary.
- **Lightweight, fast and secure**: Wanderer is lightweight and fast. It uses a self-hosted database and a self-hosted server.
- **See all your characaters on a single page**: Wanderer provides a simple interface to see all your characters on a single page.
- **SPA support**: Wanderer is built with modern web frameworks in core.
- **Active development**: Wanderer is actively developed and improved with new features and updates every week based on user feedback.

Interested to learn more? [Check more on our website](https://wanderer.ltd/news).

### Can Wanderer be self-hosted?

Wanderer is open source project and we have a free as in beer and self-hosted solution called [Wanderer Community Edition (CE)](https://wanderer.ltd/news/community-edition). Here are the differences between Wanderer and Wanderer CE:

|                               | Wanderer Cloud                                                                                                                                                                                                                                                                                                                              | Wanderer Community Edition                                                                                                                                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Infrastructure management** | Easy and convenient. It takes 2 minutes to register your character and create a map. We manage everything so you don’t have to worry about anything and can focus on gameplay.                                                                                                                                                              | You do it all yourself. You need to get a server and you need to manage your infrastructure. You are responsible for installation, maintenance, upgrades, server capacity, uptime, backup, security, stability, consistency, loading time and so on. |
| **Release schedule**          | Continuously developed and improved with new features and updates multiple times per week.                                                                                                                                                                                                                                                  | Latest features and improvements won't be immediately available.                                                                                                                                                                                     |
| **Server location**           | All visitor data is exclusively processed on EU-owned cloud infrastructure. We keep your site data on a secure, encrypted and green energy powered server in Germany. This ensures that your site data is protected by the strict European Union data privacy laws and ensures compliance with GDPR. Your website data never leaves the EU. | You have full control and can host your instance on any server in any country that you wish. Host it on a server in your basement or host it with any cloud provider wherever you want, even those that are not GDPR compliant.                      |

Interested in self-hosting Wanderer CE on your server? Take a look at our [Wanderer CE installation instructions](https://github.com/wanderer-industries/community-edition/).

Wanderer CE is a community supported project and there are no guarantees that you will get support from the creators of Wanderer to troubleshoot your self-hosting issues. There is a [community supported forum](https://github.com/orgs/wanderer-industries/discussions/4) where you can ask for help.

Our only source of funding is your donations.

## Technology

Wanderer is a standard Elixir/Phoenix application backed by a PostgreSQL database for general data. On the frontend we use [TailwindCSS](https://tailwindcss.com/) for styling and React to make the map interactive.

## Development

### Setup

- Copy `.env.example` to `.env` and fill in the values

- Run `mix setup` to install and setup dependencies
- (optional step) run `make yarn` to install client dependencies

### Run

- Start server with `make server` or `make s`

Now you can visit [`localhost:8000`](http://localhost:8000) from your browser.

#### Using .devcontainer

- Copy `.env.example` to `.env` and fill in the values
- Open the repository in the dev container ("Reopen in Container")

The image ships Erlang/Elixir pinned to `.tool-versions`, Node.js 18, yarn and
the usual CLI tooling, and runs as the non-root `developer` user. On first
create, `.devcontainer/setup.sh` fetches and compiles deps, creates and migrates
the database, seeds the EVE SDE reference data if it is missing, and installs
and builds the client assets — so there is nothing to install by hand.

- If your host user id is not `1000`, export `USER_UID`/`USER_GID` before
  building so files written through the bind mount stay host-owned. See
  `.devcontainer/docker-compose.override.yml.example` for this and other
  host-specific settings.

- See how to run server in #Run section

#### Using nix flakes

- Run `nix develop`
- Run local postgres server: `pg-setup` & `pg-start`
- See how to start server in #setup section

### Migrations

#### Reset database

`mix ecto.reset`

#### Run seed data

- `mix run priv/repo/seeds.exs`

#### Generate new migration

- `mix ash.codegen <name_of_migration>`
- `mix ash.migrate`

#### Generate cloak key

- `iex> 32 |> :crypto.strong_rand_bytes() |> Base.encode64()`
