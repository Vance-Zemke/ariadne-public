defmodule WandererAppWeb.AllianceRegionPingsEventHandler do
  @moduledoc false
  # Alliance Map theme — pings on the k-space region map (28 Oct 2026): "Meet in X" / "Meet on the gate
  # to Y" / own message, for pilots roaming out of wormhole space. NOT Wanderer's rally ping (that one needs the
  # system on the wormhole map, and only one per map). Kept in the server's memory only: ETS table
  # :al_region_pings (made by WandererApp.Server.AllianceKspaceStats), one row per map
  # {map_id, %{character_eve_id => ping}}. One ping per pilot (a new one replaces the old), gone after
  # 60 minutes, anyone on the map can remove one. Every change goes to everyone on the map as the whole list
  # (event "alliance_region_pings"). A server restart clears them.
  require Logger

  alias WandererAppWeb.{MapEventHandler, MapCoreEventHandler}

  @table :al_region_pings
  @expire_ms :timer.minutes(60)
  # how long a ping lasts, chosen in the Ping window (28 Oct 2026: default 10 minutes)
  @minutes [1, 5, 10, 15, 30, 60]
  @default_minutes 10
  @max_text 100
  @max_pings 50
  # blips (job R): how long a series lasts / keeps counting, and the flood guard (max ~3 a second per pilot)
  # 29 Oct 2026 afternoon: 5 s, and Shift + click the same system again adds 5 s (up to 5 minutes)
  @blip_ms 5_000
  @blip_max_ms 300_000
  @blip_min_gap_ms 300
  # bug 189: bubbles and 'eyes' on the region map's gate lines - how long a bubble stays, the longest 'eyes' can
  # stay if no browser takes them off, and the most marks one map keeps
  @gate_bubble_ms :timer.hours(3)
  @gate_eyes_ms :timer.hours(24)
  @gate_max 400

  def handle_server_event(%{event: :alliance_region_pings, payload: payload}, socket),
    do: socket |> MapEventHandler.push_map_event("alliance_region_pings", payload)

  # job R (29 Oct 2026): a quick blip, sent to everyone on the map, nothing kept except a pilot's last blip
  def handle_server_event(%{event: :alliance_region_blip, payload: payload}, socket),
    do: socket |> MapEventHandler.push_map_event("alliance_region_blip", payload)

  def handle_server_event(event, socket),
    do: MapCoreEventHandler.handle_server_event(event, socket)

  # bug 18 (1 Nov 2026): the public Thera + Turnur holes (EVE Scout / Signal Cartel) for the region map's
  # "Show Thera + Turnur holes" half cards. A READ of Wanderer's own caches (TheraDataFetcher / TurnurDataFetcher,
  # refreshed every minute), nothing is fetched or kept here. hub = Thera / Turnur, other = the far end;
  # size = Wanderer's ship size (0 small, 1 medium or large, 2 extra large); short = less than 2 hours left
  # (time_status 1, end of life).
  #
  # Bugs 74 + 79 (2 Nov 2026: "show any details possible eg size life time"): Wanderer's fetchers keep only
  # 3 sizes and under/over 2 hours, so we ALSO read EVE Scout ourselves (same public list, at most once a minute and
  # only while someone has the map open) for the exact end time, both signatures, medium vs large and the wormhole
  # type. Every hole is kept (two holes to the same far end = two rows). If EVE Scout can't be reached, Wanderer's
  # copy is used as before. pending = our first read is still on its way (the browser asks again in a few seconds).
  def handle_ui_event("get_alliance_public_holes", _body, socket) do
    base = public_holes(:thera_data_fetcher, "31000005") ++ public_holes(:turnur_data_fetcher, "30002086")
    {holes, pending} = scout_holes(base)
    {:reply, %{holes: holes, pending: pending}, socket}
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not read Thera / Turnur holes: #{inspect(e)}")
      {:reply, %{holes: [], error: true}, socket}
  end

  # bug 89 (4 Nov 2026: "its important to us wormholers as some effects stop you cloaking!"): metaliminal
  # storms for the region map boxes and the wormhole map's k-space cards. EVE Scout's public storm list
  # (api.eve-scout.com/v2/public/observations, reported by players) read by us at most every 10 minutes and only
  # while someone has the map open. Reporter names are thrown away. storms = one row per storm (its CENTRE);
  # reach = system id => [[storm index, gate jumps from the centre]] for 0-3 jumps (0-1 strong, 2-3 weak), worked
  # out over Wanderer's own stargate list. pending = our first read is still on its way.
  # bug 99 (5 Nov 2026): assets of the asking user's OWN characters (nobody else's — only characters in
  # current_user.characters are looked at). body "character_eve_ids" = which ones (missing / empty = all of them).
  # Each row: eve_id, name, permission (false = added without "Access to character assets"), pending (a read is on
  # its way — ask again in a few seconds), error, read_at / next_refresh_at (ISO), total, locations (one per place:
  # id, kind station / structure / space / other, name, system_id, total, ships_count, ships_value, ships = ship
  # names biggest first, items_count, items_value). Values are whole ISK. enabled = the server has the assets EVE app.
  def handle_ui_event("get_alliance_assets", body, socket) do
    {:reply, assets_reply(body, socket, &WandererApp.Server.AllianceAssets.get/1), socket}
  rescue
    e ->
      Logger.error("[AllianceAssets] could not answer get_alliance_assets: #{inspect(e, limit: 5)}")
      {:reply, %{characters: [], error: true}, socket}
  end

  # "Refresh assets" button: at most once an hour per character (too_soon + next_refresh_at otherwise)
  def handle_ui_event("refresh_alliance_assets", body, socket) do
    {:reply, assets_reply(body, socket, &WandererApp.Server.AllianceAssets.refresh/1), socket}
  rescue
    e ->
      Logger.error("[AllianceAssets] could not answer refresh_alliance_assets: #{inspect(e, limit: 5)}")
      {:reply, %{characters: [], error: true}, socket}
  end

  # fleet fuel in the jump range (13 Dec 2026): for the characters of this map among the asked ones, the mass
  # changing things fitted to the ship each one flies (mods), read from EVE by the server for the characters that
  # gave the assets permission. state = why there is no list: "pending" (a read is on its way), "no_permission",
  # "ship_not_read" (the ship was not in the last read) or "error". Only these type ids leave the server.
  def handle_ui_event("get_alliance_fleet_fits", %{"character_eve_ids" => ids}, %{assigns: %{map_id: map_id}} = socket)
      when is_list(ids) do
    wanted = ids |> Enum.take(100) |> MapSet.new(&to_string/1)

    fits =
      map_id
      |> WandererApp.Map.list_characters()
      |> Enum.filter(&(is_map(&1) and MapSet.member?(wanted, to_string(Map.get(&1, :eve_id)))))
      |> Enum.map(fn c ->
        character = fresh_character(c)
        ship = Map.get(c, :ship_item_id) || Map.get(character, :ship_item_id)
        base = %{eve_id: to_string(c.eve_id)}

        case WandererApp.Server.AllianceAssets.ship_mass_mods(character, ship) do
          {:ok, mods, _read_ms} when is_list(mods) -> Map.put(base, :mods, mods)
          {:ok, _, _} -> Map.put(base, :state, "ship_not_read")
          :pending -> Map.put(base, :state, "pending")
          :no_permission -> Map.put(base, :state, "no_permission")
          _ -> Map.put(base, :state, "error")
        end
      end)

    {:reply, %{fits: fits}, socket}
  rescue
    e ->
      Logger.error("[AllianceAssets] could not answer get_alliance_fleet_fits: #{inspect(e, limit: 5)}")
      {:reply, %{fits: [], error: true}, socket}
  end

  def handle_ui_event("get_alliance_fleet_fits", _body, socket), do: {:reply, %{fits: []}, socket}

  # jump fatigue (13 Dec 2026): for the characters of this map among the asked ones, the seconds of jump fatigue
  # left (left_s, 0 = none) and the seconds since the last jump (jumped_s, nil = not known), read from EVE by the
  # server for the characters whose login has the fatigue permission. state = why there are no numbers:
  # "pending" (a read is on its way), "no_permission" or "error".
  def handle_ui_event("get_alliance_fatigue", %{"character_eve_ids" => ids}, %{assigns: %{map_id: map_id}} = socket)
      when is_list(ids) do
    wanted = ids |> Enum.take(300) |> MapSet.new(&to_string/1)
    now = DateTime.utc_now()

    rows =
      map_id
      |> WandererApp.Map.list_characters()
      |> Enum.filter(&(is_map(&1) and MapSet.member?(wanted, to_string(Map.get(&1, :eve_id)))))
      |> Enum.map(fn c ->
        base = %{eve_id: to_string(c.eve_id)}

        case WandererApp.Server.AllianceAssets.fatigue(fresh_character(c)) do
          {:ok, %{error: true}} ->
            Map.put(base, :state, "error")

          {:ok, f} ->
            jumped = fatigue_secs(f.last_jump, now)

            Map.merge(base, %{
              left_s: max(fatigue_secs(f.expire, now) || 0, 0),
              jumped_s: if(is_integer(jumped), do: max(-jumped, 0), else: nil)
            })

          :pending ->
            Map.put(base, :state, "pending")

          _ ->
            Map.put(base, :state, "no_permission")
        end
      end)

    {:reply, %{fatigue: rows}, socket}
  rescue
    e ->
      Logger.error("[AllianceAssets] could not answer get_alliance_fatigue: #{inspect(e, limit: 5)}")
      {:reply, %{fatigue: [], error: true}, socket}
  end

  def handle_ui_event("get_alliance_fatigue", _body, socket), do: {:reply, %{fatigue: []}, socket}

  # training marks on the portraits (14 Dec 2026): for each of the asking person's own characters whose login
  # has the permissions, the seconds until its skill queue ends (ends_s, nil = empty or paused, below 0 = ended),
  # whether the clone it is in now is the one picked as its training clone (in_clone) and whether one is picked
  # at all (picked). state = "pending" while the first read is on its way. Characters without the permissions
  # are left out.
  def handle_ui_event("get_alliance_training", _body, socket) do
    now = DateTime.utc_now()

    rows =
      socket
      |> own_characters()
      |> Enum.filter(&WandererApp.Server.AllianceTraining.permitted?/1)
      |> Enum.take(300)
      |> Enum.map(fn c ->
        base = %{eve_id: to_string(c.eve_id)}

        case WandererApp.Server.AllianceTraining.state(c, training_online?(c)) do
          {:ok, rec} ->
            Map.merge(base, %{
              ends_s: fatigue_secs(rec[:queue_end], now),
              in_clone: WandererApp.Server.AllianceTraining.in_training_clone?(c.id, rec),
              picked: WandererApp.Server.AllianceTraining.picked(c.id) != nil
            })

          :pending ->
            Map.put(base, :state, "pending")

          _ ->
            Map.put(base, :state, "no_permission")
        end
      end)

    {:reply, %{training: rows}, socket}
  rescue
    e ->
      Logger.error("[AllianceTraining] could not answer get_alliance_training: #{inspect(e, limit: 5)}")
      {:reply, %{training: [], error: true}, socket}
  end

  # bug 112 "Details" window: the volume breakdown of one system, all your characters with assets there together
  def handle_ui_event("get_alliance_assets_detail", %{"system_id" => sys}, socket) do
    summaries =
      own_characters(socket)
      |> Enum.flat_map(fn c ->
        case WandererApp.Server.AllianceAssets.get(fresh_character(c)) do
          {:ok, s} -> [s]
          _ -> []
        end
      end)

    {:reply, WandererApp.Server.AllianceAssets.detail_for_system(summaries, to_string(sys)), socket}
  rescue
    e ->
      Logger.error("[AllianceAssets] could not answer get_alliance_assets_detail: #{inspect(e, limit: 5)}")
      {:reply, %{hulls: [], groups: [], error: true}, socket}
  end

  # bug 150 asset search (13 Nov 2026): part of an item name, searched in the asking user's OWN characters only
  # (the same own_characters list as every other assets ask). A character not read yet is read now (pending =
  # how many are still being read - ask again in a few seconds).
  # bug 163 (16 Nov 2026): + "query2" (a second set of words), "op" ("and" / "or" / "not") and "system_id" (instead
  # of query2: only that system).
  def handle_ui_event("search_alliance_assets", %{"query" => query} = params, socket) do
    {owned, pending} =
      own_characters(socket)
      |> Enum.reduce({[], 0}, fn c, {acc, p} ->
        character = fresh_character(c)

        case WandererApp.Server.AllianceAssets.get(character) do
          {:ok, s} ->
            {[{character.name, s, WandererApp.Server.AllianceAssets.search_items(character.id)} | acc], p}

          :pending ->
            {acc, p + 1}

          _ ->
            {acc, p}
        end
      end)

    reply =
      WandererApp.Server.AllianceAssets.search(owned, query, %{
        query2: params["query2"],
        op: params["op"],
        system_id: params["system_id"]
      })
      |> Map.merge(%{pending: pending, characters: length(owned)})

    {:reply, reply, socket}
  rescue
    e ->
      Logger.error("[AllianceAssets] could not answer search_alliance_assets: #{inspect(e, limit: 5)}")
      {:reply, %{rows: [], more: 0, error: true}, socket}
  end

  # bug 113 part 2 "Fetch skill level" (7 Nov 2026): one of the asking user's OWN characters' freighter
  # skill. Reply: level (active, 0 = not trained) + trained, or error "no_permission" / "not_yours" / a reason.
  def handle_ui_event("get_alliance_skill", %{"character_eve_id" => eve, "skill_id" => skill}, socket) do
    skill_id = if is_binary(skill), do: String.to_integer(skill), else: skill

    reply =
      case Enum.find(own_characters(socket), &(to_string(&1.eve_id) == to_string(eve))) do
        nil ->
          %{error: "not_yours"}

        c ->
          case WandererApp.Server.AllianceAssets.skill_level(fresh_character(c), skill_id) do
            {:ok, a, t} -> %{level: a, trained: t, name: c.name}
            :no_permission -> %{error: "no_permission", name: c.name}
            {:error, r} -> %{error: to_string(r), name: c.name}
          end
      end

    {:reply, reply, socket}
  rescue
    e ->
      Logger.error("[AllianceAssets] could not answer get_alliance_skill: #{inspect(e, limit: 5)}")
      {:reply, %{error: "failed"}, socket}
  end

  def handle_ui_event("get_alliance_storms", _body, socket) do
    {:reply, storms_now(), socket}
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not read storms: #{inspect(e, limit: 5)}")
      {:reply, %{storms: [], reach: %{}, error: true}, socket}
  end

  # bug 172: raidable Skyhooks for the region map (a read)
  def handle_ui_event("get_alliance_skyhooks", _body, socket) do
    {:reply, skyhooks_now(), socket}
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not read Skyhooks: #{inspect(e, limit: 5)}")
      {:reply, %{skyhooks: [], error: true}, socket}
  end

  # bug 187: for the arrow heads on wormhole lines - every wormhole signature on this map that has a type
  # and leads to a system: s = the system it is in, l = the system it leads to, t = its type (a read)
  # bug 221: a signature with no type yet is listed too (t empty), for its code e
  def handle_ui_event("get_alliance_wh_ends", _body, %{assigns: %{map_id: map_id}} = socket) do
    {:ok, systems} = WandererApp.Map.list_systems(map_id)
    solar_of = Map.new(systems, &{&1.id, &1.solar_system_id})

    ends =
      solar_of
      |> Map.keys()
      |> WandererApp.Api.MapSystemSignature.by_system_ids!()
      |> Enum.filter(fn sig ->
        sig.deleted != true and sig.group == "Wormhole" and is_integer(sig.linked_system_id)
      end)
      |> Enum.map(&%{s: Map.get(solar_of, &1.system_id), l: &1.linked_system_id, t: &1.type, e: &1.eve_id})
      |> Enum.reject(&is_nil(&1.s))

    {:reply, %{ends: ends}, socket}
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not read wormhole ends: #{inspect(e, limit: 5)}")
      {:reply, %{ends: [], error: true}, socket}
  end

  # "High level overview": every signature on this map - s = the system it is in, g = its group ("Gas Site",
  # "Relic Site", "Wormhole" ...), n = its name ("" when it is not scanned that far), t = a wormhole's type
  # ("" when not known), l = true when the system a wormhole leads to is known (a read); gas = EVE's average
  # price of one unit of each of the nine fullerite gases and the eight ores of wormhole ore sites (item type
  # id => ISK), renewed every hour
  def handle_ui_event("get_alliance_overview", _body, %{assigns: %{map_id: map_id}} = socket) do
    {:ok, systems} = WandererApp.Map.list_systems(map_id)
    solar_of = Map.new(systems, &{&1.id, &1.solar_system_id})

    sites =
      solar_of
      |> Map.keys()
      |> WandererApp.Api.MapSystemSignature.by_system_ids!()
      |> Enum.filter(fn sig -> sig.deleted != true end)
      |> Enum.map(
        &%{
          s: Map.get(solar_of, &1.system_id),
          g: &1.group || "",
          n: &1.name || "",
          t: &1.type || "",
          l: not is_nil(&1.linked_system_id)
        }
      )
      |> Enum.reject(&is_nil(&1.s))

    gas =
      WandererApp.Server.AllianceAssets.type_prices(
        [30370, 30371, 30372, 30373, 30374, 30375, 30376, 30377, 30378] ++
          [46676, 46678, 46679, 46680, 46683, 46684, 46685, 46686]
      )

    {:reply, %{sites: sites, gas: gas}, socket}
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not read the sites: #{inspect(e, limit: 5)}")
      {:reply, %{sites: [], error: true}, socket}
  end

  def handle_ui_event("get_alliance_region_pings", _body, %{assigns: %{map_id: map_id}} = socket) do
    {:reply, payload(current(map_id)), socket}
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not read pings: #{inspect(e)}")
      {:reply, %{pings: [], now: now(), error: true}, socket}
  end

  def handle_ui_event(
        "add_alliance_region_ping",
        %{"solar_system_id" => sys} = body,
        %{assigns: %{map_id: map_id, main_character_id: main_id}} = socket
      )
      when not is_nil(main_id) do
    with {:ok, sys_id} <- to_id(sys),
         {:ok, gate} <- opt_id(body["gate_to"]),
         {:ok, %{eve_id: eve_id, name: name}} <- WandererApp.Character.get_character(main_id) do
      text = "#{body["text"] || ""}" |> String.trim() |> String.slice(0, @max_text)
      minutes = if body["minutes"] in @minutes, do: body["minutes"], else: @default_minutes
      at = now()

      ping = %{
        id: "#{eve_id}-#{at}",
        solar_system_id: "#{sys_id}",
        gate_to: if(gate, do: "#{gate}", else: nil),
        text: text,
        # bug 11 (30 Oct 2026): "Rally at" — which wormhole / signature / structure (nil = whole system)
        target: clean_target(body["target"]),
        character_eve_id: "#{eve_id}",
        character_name: name,
        at: at,
        expires: at + :timer.minutes(minutes)
      }

      pings = current(map_id) |> Map.put("#{eve_id}", ping) |> keep_newest()
      :ets.insert(@table, {map_id, pings})
      send_all(map_id, pings)
      # one meeting point per pilot (29 Oct 2026 bug list): a new ping removes this pilot's own rally
      remove_own_rally(map_id, main_id, socket.assigns[:current_user])
      {:reply, Map.put(payload(pings), :ok, true), socket}
    else
      error ->
        Logger.warning("[AllianceRegionPings] ping not added: #{inspect(error)}")
        {:reply, %{ok: false}, socket}
    end
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not add ping: #{inspect(e)}")
      {:reply, %{ok: false}, socket}
  end

  def handle_ui_event("add_alliance_region_ping", _body, socket),
    do: {:reply, %{ok: false, reason: "no_main_character"}, socket}

  def handle_ui_event("cancel_alliance_region_ping", %{"id" => id}, %{assigns: %{map_id: map_id}} = socket) do
    pings = current(map_id)
    left = pings |> Enum.reject(fn {_k, p} -> p.id == "#{id}" end) |> Map.new()

    if map_size(left) != map_size(pings) do
      :ets.insert(@table, {map_id, left})
      send_all(map_id, left)
    end

    {:reply, Map.put(payload(left), :ok, true), socket}
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not remove ping: #{inspect(e)}")
      {:reply, %{ok: false}, socket}
  end

  # bug 189 (17 Nov 2026): bubbles and 'eyes' on the two ends of a GATE line on the region map. Kept in the server's
  # memory only, like the pings: the same ETS table, one row per map {{:gate_marks, map_id}, %{"a|b|sys" => mark}}
  # (a < b = the gate's two systems, sys = which end); mark = %{a, b, sys, bub: nil | %{at, by}, w: [%{id, name, at}]}.
  # A bubble goes by itself after @gate_bubble_ms. 'eyes' are taken off by the browsers when the character leaves the
  # system or logs off (after @gate_eyes_ms at the latest). Every change goes to everyone on the map as the whole
  # list, inside the "alliance_region_pings" event (key gate_marks; the ping readers skip it). A restart clears them.
  def handle_ui_event("get_alliance_gate_marks", _body, %{assigns: %{map_id: map_id}} = socket) do
    {:reply, gate_payload(gate_current(map_id)), socket}
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not read gate marks: #{inspect(e)}")
      {:reply, %{gate_marks: [], now: now(), error: true}, socket}
  end

  # "on" true = report a bubble (an existing one keeps its time), anything else = remove it. Anyone on the map can.
  # "by" = the reporter's character name: used only when it is one of the asking user's own characters.
  def handle_ui_event(
        "set_alliance_gate_bubble",
        %{"a" => a, "b" => b, "sys" => sys} = body,
        %{assigns: %{map_id: map_id}} = socket
      ) do
    case gate_key(a, b, sys) do
      {:ok, key, ids} ->
        marks = gate_current(map_id)
        mark = Map.get(marks, key, gate_blank(ids))

        mark =
          cond do
            body["on"] != true -> %{mark | bub: nil}
            is_nil(mark.bub) -> %{mark | bub: %{at: now(), by: gate_reporter(body["by"], socket)}}
            true -> mark
          end

        gate_save(map_id, Map.put(marks, key, mark), socket)

      _ ->
        {:reply, %{ok: false}, socket}
    end
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not save a gate bubble: #{inspect(e)}")
      {:reply, %{ok: false}, socket}
  end

  # only one of the asking user's OWN characters; it comes off every other gate end first (one end at a time)
  def handle_ui_event(
        "add_alliance_gate_eyes",
        %{"a" => a, "b" => b, "sys" => sys, "character_eve_id" => eve},
        %{assigns: %{map_id: map_id}} = socket
      ) do
    eve = "#{eve}"

    with {:ok, key, ids} <- gate_key(a, b, sys),
         %{name: name} <- Enum.find(own_characters(socket), &("#{&1.eve_id}" == eve)) do
      marks = gate_drop_watchers(gate_current(map_id), [eve])
      mark = Map.get(marks, key, gate_blank(ids))
      mark = %{mark | w: mark.w ++ [%{id: eve, name: name, at: now()}]}
      gate_save(map_id, Map.put(marks, key, mark), socket)
    else
      _ -> {:reply, %{ok: false}, socket}
    end
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not add gate 'eyes': #{inspect(e)}")
      {:reply, %{ok: false}, socket}
  end

  # takes the characters off every gate end. Anyone on the map can (a browser does it by itself when a character has
  # left the system or logged off, like on the wormhole map).
  def handle_ui_event("drop_alliance_gate_eyes", %{"character_eve_ids" => ids}, %{assigns: %{map_id: map_id}} = socket)
      when is_list(ids) do
    ids = ids |> Enum.take(50) |> Enum.map(&"#{&1}")
    gate_save(map_id, gate_drop_watchers(gate_current(map_id), ids), socket)
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not remove gate 'eyes': #{inspect(e)}")
      {:reply, %{ok: false}, socket}
  end

  def handle_ui_event(event, _body, socket)
      when event in ["set_alliance_gate_bubble", "add_alliance_gate_eyes", "drop_alliance_gate_eyes"],
      do: {:reply, %{ok: false}, socket}

  # cyno fitted, set by hand (13 Dec 2026): a "c" on a friend for the time EVE's item list is behind. Kept in the
  # server's memory only, one list per map under {:cyno_marks, map_id}: character eve id => the mark. A mark
  # belongs to the ship type the character flew when it was set and is dropped once the character flies another.
  # Anyone on the map can set or remove one, for a character of this map. Every change goes to everyone on the
  # map as the whole list, inside the pings event (key cyno_marks).
  def handle_ui_event("get_alliance_cyno_marks", _body, %{assigns: %{map_id: map_id}} = socket) do
    {:reply, cyno_payload(cyno_current(map_id)), socket}
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not read cyno marks: #{inspect(e)}")
      {:reply, %{cyno_marks: [], error: true}, socket}
  end

  def handle_ui_event(
        "set_alliance_cyno_mark",
        %{"character_eve_id" => eve, "ship" => ship} = body,
        %{assigns: %{map_id: map_id}} = socket
      )
      when is_integer(ship) do
    eve = "#{eve}"
    ships = cyno_ships(map_id)
    marks = cyno_clean(cyno_current(map_id), ships)

    marks =
      cond do
        body["on"] != true -> Map.delete(marks, eve)
        "#{Map.get(ships, eve)}" != "#{ship}" or map_size(marks) >= @gate_max -> marks
        true -> Map.put(marks, eve, Map.merge(%{id: eve, ship: ship, at: now()}, cyno_setter(socket)))
      end

    :ets.insert(@table, {{:cyno_marks, map_id}, marks})
    WandererApp.Map.Server.Impl.broadcast!(map_id, :alliance_region_pings, cyno_payload(marks))
    {:reply, Map.put(cyno_payload(marks), :ok, true), socket}
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not save a cyno mark: #{inspect(e)}")
      {:reply, %{ok: false}, socket}
  end

  def handle_ui_event(event, _body, socket)
      when event in ["get_alliance_cyno_marks", "set_alliance_cyno_mark"],
      do: {:reply, %{ok: false}, socket}

  # job R — blips (29 Oct 2026): hold Shift + click a system (region map or, since job S, wormhole map) →
  # a short purple splash for everyone on the map. Each blip lasts @blip_ms; Shift + click a system the same pilot is
  # still blipping adds @blip_ms more (no new number, up to @blip_max_ms in all). A NEW system gets the next number
  # while any of that pilot's blips is still showing, else it starts again at 1. Only each pilot's showing blips are
  # kept (for the numbers, the extra time and the flood guard), in the same ETS table under {:blip, map_id, eve_id}.
  def handle_ui_event(
        "alliance_region_blip",
        %{"solar_system_id" => sys},
        %{assigns: %{map_id: map_id, main_character_id: main_id}} = socket
      )
      when not is_nil(main_id) do
    with {:ok, sys_id} <- to_id(sys),
         {:ok, %{eve_id: eve_id, name: name}} <- WandererApp.Character.get_character(main_id) do
      at = now()
      key = {:blip, map_id, "#{eve_id}"}

      last =
        case :ets.lookup(@table, key) do
          [{_, l}] when is_map(l) -> l
          _ -> %{}
        end

      last_at = Map.get(last, :at, 0)

      active =
        last
        |> Map.get(:active, %{})
        |> Enum.filter(fn {_, b} -> b.until > at end)
        |> Map.new()

      s_id = "#{sys_id}"

      if at - last_at < @blip_min_gap_ms do
        {:reply, %{ok: false, reason: "too_fast"}, socket}
      else
        blip =
          case Map.get(active, s_id) do
            %{} = b ->
              %{b | until: min(max(b.until, at) + @blip_ms, b.start + @blip_max_ms)}

            _ ->
              n =
                case Map.values(active) do
                  [] -> 1
                  list -> min(Enum.max(Enum.map(list, & &1.n)) + 1, 99)
                end

              %{n: n, start: at, until: at + @blip_ms}
          end

        :ets.insert(@table, {key, %{at: at, active: Map.put(active, s_id, blip)}})

        WandererApp.Map.Server.Impl.broadcast!(map_id, :alliance_region_blip, %{
          solar_system_id: s_id,
          character_eve_id: "#{eve_id}",
          character_name: name,
          n: blip.n,
          at: at,
          start: blip.start,
          left_ms: blip.until - at,
          total_ms: blip.until - blip.start
        })

        {:reply, %{ok: true, n: blip.n, total_ms: blip.until - blip.start}, socket}
      end
    else
      error ->
        Logger.warning("[AllianceRegionPings] blip not sent: #{inspect(error)}")
        {:reply, %{ok: false}, socket}
    end
  rescue
    e ->
      Logger.error("[AllianceRegionPings] could not send blip: #{inspect(e)}")
      {:reply, %{ok: false}, socket}
  end

  def handle_ui_event("alliance_region_blip", _body, socket),
    do: {:reply, %{ok: false, reason: "no_main_character"}, socket}

  def handle_ui_event(event, body, socket),
    do: MapCoreEventHandler.handle_ui_event(event, body, socket)

  # One meeting point per pilot (29 Oct 2026 bug list, chose B): a new Wanderer rally removes the same
  # pilot's region map ping. Called from Wanderer's map_pings_event_handler.ex ("add_ping", rally only).
  def remove_pilot_ping(map_id, main_character_id) do
    try do
      with {:ok, %{eve_id: eve_id}} <- WandererApp.Character.get_character(main_character_id) do
        pings = current(map_id)

        if Map.has_key?(pings, "#{eve_id}") do
          left = Map.delete(pings, "#{eve_id}")
          :ets.insert(@table, {map_id, left})
          send_all(map_id, left)
        end
      end

      :ok
    rescue
      e ->
        Logger.error("[AllianceRegionPings] could not remove the pilot's ping: #{inspect(e)}")
        :ok
    end
  end

  # --- helpers ---

  # the other way round: a new region map ping removes this pilot's own Wanderer rally (type 1)
  defp remove_own_rally(map_id, main_id, user) do
    try do
      {:ok, pings} = WandererApp.MapPingsRepo.get_by_map(map_id)

      pings
      |> Enum.filter(fn p -> p.type == 1 and p.character_id == main_id end)
      |> Enum.each(fn p ->
        WandererApp.Map.Server.cancel_ping(map_id, %{
          id: p.id,
          type: 1,
          character_id: main_id,
          user_id: if(user, do: user.id, else: nil)
        })
      end)
    rescue
      e -> Logger.error("[AllianceRegionPings] could not remove the pilot's rally: #{inspect(e)}")
    end
  end

  defp now, do: System.os_time(:millisecond)

  # --- bug 189: gate marks ---

  defp gate_key(a, b, sys) do
    with {:ok, ia} <- to_id(a),
         {:ok, ib} <- to_id(b),
         {:ok, is} <- to_id(sys),
         true <- ia != ib and (is == ia or is == ib) do
      {lo, hi} = {min(ia, ib), max(ia, ib)}
      {:ok, "#{lo}|#{hi}|#{is}", {lo, hi, is}}
    else
      _ -> {:error, :bad_gate}
    end
  end

  defp gate_blank({lo, hi, is}), do: %{a: "#{lo}", b: "#{hi}", sys: "#{is}", bub: nil, w: []}

  # the map's gate marks that haven't run out yet
  defp gate_current(map_id) do
    case :ets.lookup(@table, {:gate_marks, map_id}) do
      [{_, marks}] when is_map(marks) -> gate_clean(marks, now())
      _ -> %{}
    end
  end

  defp gate_clean(marks, t) do
    marks
    |> Enum.map(fn {k, m} ->
      bub = if is_map(m.bub) and m.bub.at > t - @gate_bubble_ms, do: m.bub, else: nil
      {k, %{m | bub: bub, w: Enum.filter(m.w, &(&1.at > t - @gate_eyes_ms))}}
    end)
    |> Enum.reject(fn {_k, m} -> is_nil(m.bub) and m.w == [] end)
    |> Map.new()
  end

  # the seconds from now until an EVE time (minus = in the past); nil when there is none
  defp fatigue_secs(iso, now) when is_binary(iso) do
    case DateTime.from_iso8601(iso) do
      {:ok, t, _} -> DateTime.diff(t, now, :second)
      _ -> nil
    end
  end

  defp fatigue_secs(_, _), do: nil

  defp cyno_current(map_id) do
    case :ets.lookup(@table, {:cyno_marks, map_id}) do
      [{_, marks}] when is_map(marks) -> marks
      _ -> %{}
    end
  end

  # character eve id => the ship type it flies now, for the characters of this map
  defp cyno_ships(map_id) do
    map_id
    |> WandererApp.Map.list_characters()
    |> Enum.filter(&is_map/1)
    |> Map.new(&{"#{Map.get(&1, :eve_id)}", Map.get(&1, :ship)})
  end

  defp cyno_clean(marks, ships), do: marks |> Enum.filter(fn {eve, m} -> "#{Map.get(ships, eve)}" == "#{m.ship}" end) |> Map.new()

  defp cyno_payload(marks), do: %{cyno_marks: Map.values(marks)}

  # who set it: the asking user's main character, name and eve id (the browser shows that character's comms name
  # when it has one; a comms name is never kept here)
  defp cyno_setter(socket) do
    with main_id when not is_nil(main_id) <- socket.assigns[:main_character_id],
         {:ok, %{name: name} = c} <- WandererApp.Character.get_character(main_id) do
      %{by: name, by_id: "#{Map.get(c, :eve_id)}"}
    else
      _ -> %{by: "", by_id: ""}
    end
  end

  defp gate_drop_watchers(marks, ids),
    do: Map.new(marks, fn {k, m} -> {k, %{m | w: Enum.reject(m.w, &(&1.id in ids))}} end)

  defp gate_payload(marks), do: %{gate_marks: Map.values(marks), now: now()}

  defp gate_save(map_id, marks, socket) do
    marks = gate_clean(marks, now())

    if map_size(marks) > @gate_max do
      {:reply, %{ok: false, reason: "too_many"}, socket}
    else
      :ets.insert(@table, {{:gate_marks, map_id}, marks})
      WandererApp.Map.Server.Impl.broadcast!(map_id, :alliance_region_pings, gate_payload(marks))
      {:reply, Map.put(gate_payload(marks), :ok, true), socket}
    end
  end

  # who reported the bubble: the name the browser sent when it is one of the user's own characters, else their main
  defp gate_reporter(by, socket) do
    case Enum.find(own_characters(socket), &(is_binary(by) and &1.name == by)) do
      %{name: name} ->
        name

      _ ->
        with main_id when not is_nil(main_id) <- socket.assigns[:main_character_id],
             {:ok, %{name: name}} <- WandererApp.Character.get_character(main_id) do
          name
        else
          _ -> ""
        end
    end
  end

  # the map's pings that haven't run out yet (never more than 60 minutes)
  defp current(map_id) do
    t = now()

    case :ets.lookup(@table, map_id) do
      [{_, pings}] ->
        pings
        |> Enum.filter(fn {_k, p} -> Map.get(p, :expires, p.at + @expire_ms) > t and p.at > t - @expire_ms end)
        |> Map.new()

      _ -> %{}
    end
  end

  defp keep_newest(pings) when map_size(pings) <= @max_pings, do: pings

  defp keep_newest(pings),
    do: pings |> Enum.sort_by(fn {_k, p} -> -p.at end) |> Enum.take(@max_pings) |> Map.new()

  # "now" lets each browser allow for its clock being a bit off from the server's
  defp payload(pings), do: %{pings: Map.values(pings), now: now()}

  defp send_all(map_id, pings),
    do: WandererApp.Map.Server.Impl.broadcast!(map_id, :alliance_region_pings, payload(pings))

  defp to_id(v) when is_integer(v) and v > 0, do: {:ok, v}

  defp to_id(v) when is_binary(v) do
    case Integer.parse(v) do
      {n, ""} when n > 0 -> {:ok, n}
      _ -> {:error, :bad_system_id}
    end
  end

  defp to_id(_), do: {:error, :bad_system_id}

  # bug 11: the "Rally at" choice, as the browser sends it — k "c" connection / "s" structure / "g" signature,
  # its id, t = the words after "at the " (e.g. "C3 J654321 WH"), ln = the system a signature's wormhole leads to
  defp clean_target(%{"k" => k, "id" => id} = t) when k in ["c", "s", "g"] and is_binary(id) and id != "" do
    %{
      k: k,
      id: String.slice(id, 0, 64),
      t: if(is_binary(t["t"]), do: String.slice(t["t"], 0, 80), else: nil),
      ln:
        case t["ln"] do
          v when is_binary(v) and v != "" -> String.slice(v, 0, 20)
          v when is_integer(v) -> "#{v}"
          _ -> nil
        end
    }
  end

  defp clean_target(_), do: nil

  @scout_key :al_eve_scout_holes
  @scout_busy :al_eve_scout_busy
  @scout_ms 60_000
  @scout_keep_ms 300_000
  @scout_url "https://api.eve-scout.com/v2/public/signatures"

  defp scout_holes(base) do
    cached = WandererApp.Cache.get(@scout_key)
    age = if is_map(cached), do: now() - cached.at, else: nil
    if is_nil(age) or age >= @scout_ms, do: scout_refresh()

    if is_integer(age) and age < @scout_keep_ms,
      do: {cached.holes, false},
      else: {base, is_nil(age)}
  end

  defp scout_refresh do
    if is_nil(WandererApp.Cache.get(@scout_busy)) do
      WandererApp.Cache.put(@scout_busy, true, ttl: 25_000)

      Task.start(fn ->
        try do
          with {:ok, t} <- scout_fetch("thera", "31000005"),
               {:ok, u} <- scout_fetch("turnur", "30002086") do
            WandererApp.Cache.put(@scout_key, %{at: now(), holes: t ++ u})
          else
            e -> Logger.warning("[AllianceRegionPings] EVE Scout not read: #{inspect(e, limit: 5)}")
          end
        rescue
          e -> Logger.warning("[AllianceRegionPings] EVE Scout not read: #{inspect(e, limit: 5)}")
        end

        WandererApp.Cache.delete(@scout_busy)
      end)
    end
  end

  defp scout_fetch(name, hub) do
    case Req.get(@scout_url,
           params: [system_name: name],
           retry: false,
           connect_options: [timeout: 10_000],
           receive_timeout: 10_000
         ) do
      {:ok, %{status: 200, body: list}} when is_list(list) -> {:ok, Enum.flat_map(list, &scout_row(&1, hub))}
      {:ok, %{status: status}} -> {:error, {name, status}}
      {:error, e} -> {:error, {name, e}}
    end
  end

  defp scout_row(s, hub) when is_map(s) do
    out_id = "#{s["out_system_id"]}"
    in_id = "#{s["in_system_id"]}"

    {other, hub_sig, other_sig} =
      cond do
        out_id == hub -> {in_id, s["out_signature"], s["in_signature"]}
        in_id == hub -> {out_id, s["in_signature"], s["out_signature"]}
        true -> {nil, nil, nil}
      end

    hours = s["remaining_hours"]
    ship = s["max_ship_size"]

    if other in [nil, "", hub] or s["signature_type"] not in [nil, "wormhole"] do
      []
    else
      [
        %{
          hub: hub,
          other: other,
          size:
            case ship do
              "small" -> 0
              "xlarge" -> 2
              "capital" -> 2
              _ -> 1
            end,
          ship: ship,
          short: is_number(hours) and hours < 2,
          expires: iso_ms(s["expires_at"]),
          found: iso_ms(s["created_at"]),
          hub_sig: hub_sig,
          other_sig: other_sig,
          wh_type: s["wh_type"]
        }
      ]
    end
  end

  defp scout_row(_, _), do: []

  defp iso_ms(t) when is_binary(t) do
    case DateTime.from_iso8601(t) do
      {:ok, dt, _} -> DateTime.to_unix(dt, :millisecond)
      _ -> nil
    end
  end

  defp iso_ms(_), do: nil

  # bug 89: storms (see "get_alliance_storms")
  @storm_key :al_eve_scout_storms
  @storm_busy :al_eve_scout_storms_busy
  @storm_gates_key :al_storm_gates
  @storm_ms 600_000
  @storm_keep_ms 3_600_000
  @storm_url "https://api.eve-scout.com/v2/public/observations"
  @storm_types ~w(electric gamma plasma exotic)
  @storm_reach 3

  defp storms_now do
    cached = WandererApp.Cache.get(@storm_key)
    age = if is_map(cached), do: now() - cached.at, else: nil
    if is_nil(age) or age >= @storm_ms, do: storm_refresh()

    if is_integer(age) and age < @storm_keep_ms,
      do: %{storms: cached.storms, reach: cached.reach, read_at: cached.at, pending: false},
      else: %{storms: [], reach: %{}, pending: is_nil(age)}
  end

  defp storm_refresh do
    if is_nil(WandererApp.Cache.get(@storm_busy)) do
      WandererApp.Cache.put(@storm_busy, true, ttl: 25_000)

      Task.start(fn ->
        try do
          case Req.get(@storm_url, retry: false, connect_options: [timeout: 10_000], receive_timeout: 10_000) do
            {:ok, %{status: 200, body: list}} when is_list(list) ->
              storms = Enum.flat_map(list, &storm_row/1)
              WandererApp.Cache.put(@storm_key, %{at: now(), storms: storms, reach: storm_reach(storms)})

            {:ok, %{status: status}} ->
              Logger.warning("[AllianceRegionPings] EVE Scout storms not read: HTTP #{status}")

            {:error, e} ->
              Logger.warning("[AllianceRegionPings] EVE Scout storms not read: #{inspect(e, limit: 5)}")
          end
        rescue
          e -> Logger.warning("[AllianceRegionPings] EVE Scout storms not read: #{inspect(e, limit: 5)}")
        end

        WandererApp.Cache.delete(@storm_busy)
      end)
    end
  end

  defp storm_row(%{"observation_category" => "storm"} = s) do
    type = s["observation_type"] |> to_string() |> String.split("_") |> hd()
    id = storm_int(s["system_id"])

    if type in @storm_types and is_integer(id) do
      [
        %{
          type: type,
          centre: "#{id}",
          name: s["system_name"],
          region: s["region_name"],
          hours: s["hours_in_system"],
          at: iso_ms(s["created_at"])
        }
      ]
    else
      []
    end
  end

  defp storm_row(_), do: []

  defp storm_int(v) when is_integer(v), do: v

  defp storm_int(v) when is_binary(v) do
    case Integer.parse(v) do
      {i, ""} -> i
      _ -> nil
    end
  end

  defp storm_int(_), do: nil

  defp storm_reach([]), do: %{}

  defp storm_reach(storms) do
    adj = storm_gates()

    storms
    |> Enum.with_index()
    |> Enum.reduce(%{}, fn {st, i}, acc ->
      adj
      |> storm_bfs(storm_int(st.centre), @storm_reach)
      |> Enum.reduce(acc, fn {sys, d}, acc2 -> Map.update(acc2, "#{sys}", [[i, d]], &[[i, d] | &1]) end)
    end)
  end

  # every system up to `max` gate jumps from `start` => its number of jumps
  defp storm_bfs(adj, start, max) do
    {seen, _} =
      Enum.reduce(1..max, {%{start => 0}, [start]}, fn d, {seen, front} ->
        next =
          front
          |> Enum.flat_map(&Map.get(adj, &1, []))
          |> Enum.uniq()
          |> Enum.reject(&Map.has_key?(seen, &1))

        {Enum.reduce(next, seen, &Map.put(&2, &1, d)), next}
      end)

    seen
  end

  # Wanderer's own stargate list (CachedInfo), turned into system => neighbours once and kept
  defp storm_gates do
    case WandererApp.Cache.get(@storm_gates_key) do
      adj when is_map(adj) and map_size(adj) > 0 ->
        adj

      _ ->
        adj =
          case WandererApp.CachedInfo.get_solar_system_jumps() do
            {:ok, jumps} when is_list(jumps) ->
              jumps
              |> Enum.reduce(%{}, fn j, acc ->
                a = storm_int(j.from_solar_system_id)
                b = storm_int(j.to_solar_system_id)

                if is_integer(a) and is_integer(b),
                  do: acc |> Map.update(a, [b], &[b | &1]) |> Map.update(b, [a], &[a | &1]),
                  else: acc
              end)
              |> Map.new(fn {k, v} -> {k, Enum.uniq(v)} end)

            _ ->
              %{}
          end

        if map_size(adj) > 0, do: WandererApp.Cache.put(@storm_gates_key, adj)
        adj
    end
  end

  defp public_holes(cache_name, hub) do
    case WandererApp.Cache.get(cache_name) do
      list when is_list(list) ->
        Enum.flat_map(list, fn item ->
          a = "#{item[:source_solar_system_id]}"
          b = "#{item[:destination_solar_system_id]}"

          other =
            cond do
              a == hub -> b
              b == hub -> a
              true -> nil
            end

          if other in [nil, "", hub],
            do: [],
            else: [%{hub: hub, other: other, size: item[:ship_size_type], short: item[:time_status] == 1}]
        end)

      _ ->
        []
    end
  end

  defp opt_id(nil), do: {:ok, nil}
  defp opt_id(""), do: {:ok, nil}
  defp opt_id(v), do: to_id(v)

  # --- bug 99 assets ---

  defp assets_reply(body, socket, fun) do
    wanted =
      case body do
        %{"character_eve_ids" => ids} when is_list(ids) and ids != [] -> Enum.map(ids, &to_string/1)
        _ -> nil
      end

    rows =
      own_characters(socket)
      |> Enum.filter(fn c -> is_nil(wanted) or to_string(c.eve_id) in wanted end)
      |> Enum.map(fn c ->
        character = fresh_character(c)
        assets_row(character, fun.(character))
      end)

    %{enabled: WandererApp.Server.AllianceAssets.enabled?(), characters: rows}
  end

  # bug 114 (7 Nov 2026): the user's characters read fresh from the database each time, so a character
  # added after the map page was opened (on the Characters page) is read too, without reloading the map. The page's
  # own list (current_user, loaded when the page opened) is only the fallback.
  defp own_characters(socket) do
    case socket.assigns do
      %{current_user: %{id: user_id, characters: chars}} when is_list(chars) ->
        case WandererApp.Api.Character.active_by_user(%{user_id: user_id}) do
          {:ok, fresh} when is_list(fresh) -> fresh
          _ -> chars
        end

      _ ->
        []
    end
  rescue
    _ ->
      case socket.assigns do
        %{current_user: %{characters: chars}} when is_list(chars) -> chars
        _ -> []
      end
  end

  defp training_online?(c) do
    case WandererApp.Character.get_character_state(c.id, false) do
      {:ok, %{is_online: is_online}} when is_boolean(is_online) -> is_online
      _ -> Map.get(c, :online) == true
    end
  rescue
    _ -> false
  end

  defp fresh_character(c) do
    case WandererApp.Character.get_character(c.id) do
      {:ok, %{} = fresh} -> fresh
      _ -> c
    end
  end

  defp assets_row(c, result) do
    # skills = added with the skills permission too (bug 113 part 2 "Fetch skill level")
    base = %{
      eve_id: to_string(c.eve_id),
      name: c.name,
      permission: true,
      skills: WandererApp.Server.AllianceAssets.can_read_skills?(c)
    }

    case result do
      :no_permission ->
        %{base | permission: false}

      :pending ->
        Map.put(base, :pending, true)

      {:too_soon, next} ->
        base |> Map.put(:too_soon, true) |> Map.put(:next_refresh_at, iso(next)) |> Map.put(:pending, false)

      {:error, reason} ->
        Map.put(base, :error, to_string(reason))

      {:ok, s} ->
        Map.merge(base, %{
          read_at: iso(s.read_ms),
          next_refresh_at: iso(s.next_refresh_ms),
          total: s.total,
          # bug 112: the breakdown stays on the server (asked for with get_alliance_assets_detail)
          locations: Enum.map(s.locations, &Map.delete(&1, :detail))
        })
    end
  end

  # bug 172: raidable Skyhooks for the region map (see "get_alliance_skyhooks"). EVE's own public list
  # (ESI /skyhooks/raidable, no login): every Skyhook whose reagents can be stolen now or within about two
  # hours. Read ONCE for everyone, at most every 5 minutes (EVE's own cache time), and only while someone
  # has the tick box on. Planet names come from EVE once per planet and are kept until a restart.
  @skyhook_key :al_esi_skyhooks
  @skyhook_busy :al_esi_skyhooks_busy
  @skyhook_fail :al_esi_skyhooks_fail
  @skyhook_ms 300_000
  @skyhook_keep_ms 900_000
  @skyhook_url "https://esi.evetech.net/skyhooks/raidable"
  @skyhook_planet_url "https://esi.evetech.net/universe/planets/"
  @skyhook_headers [
    {"x-compatibility-date", "2026-10-01"},
    {"user-agent", "AllianceMap/1.0 (Wanderer fork, EVE alliance wormhole map)"}
  ]
  @skyhook_names_max 240

  defp skyhooks_now do
    cached = WandererApp.Cache.get(@skyhook_key)
    age = if is_map(cached), do: now() - cached.at, else: nil
    stale? = is_nil(age) or age >= @skyhook_ms
    if stale?, do: skyhook_refresh()

    if is_integer(age) and age < @skyhook_keep_ms,
      do: %{skyhooks: cached.skyhooks, read_at: cached.at, pending: false},
      else: %{skyhooks: [], pending: is_nil(WandererApp.Cache.get(@skyhook_fail))}
  end

  defp skyhook_refresh do
    if is_nil(WandererApp.Cache.get(@skyhook_busy)) and is_nil(WandererApp.Cache.get(@skyhook_fail)) do
      WandererApp.Cache.put(@skyhook_busy, true, ttl: 90_000)

      Task.start(fn ->
        try do
          case skyhook_get(@skyhook_url) do
            {:ok, %{status: 200, body: %{"skyhooks" => list}}} when is_list(list) ->
              rows = Enum.flat_map(list, &skyhook_row/1)
              planets = skyhook_planets(rows)

              out =
                Enum.map(rows, fn r ->
                  {name, kind} = Map.get(planets, r.pid, {nil, nil})
                  %{s: r.s, p: name, k: kind, from: r.from, to: r.to}
                end)

              WandererApp.Cache.put(@skyhook_key, %{at: now(), skyhooks: out})

            {:ok, %{status: status}} ->
              skyhook_failed("HTTP #{status}")

            {:error, e} ->
              skyhook_failed(inspect(e, limit: 5))
          end
        rescue
          e -> skyhook_failed(inspect(e, limit: 5))
        end

        WandererApp.Cache.delete(@skyhook_busy)
      end)
    end
  end

  # after a failed read, wait a minute before asking EVE again (EVE allows 30 reads per 15 minutes)
  defp skyhook_failed(why) do
    WandererApp.Cache.put(@skyhook_fail, true, ttl: 60_000)
    Logger.warning("[AllianceRegionPings] EVE raidable Skyhooks not read: #{why}")
  end

  defp skyhook_get(url),
    do: Req.get(url, finch: WandererApp.Finch, headers: @skyhook_headers, retry: false, receive_timeout: 15_000)

  defp skyhook_row(%{"solar_system_id" => s, "planet_id" => p, "theft_vulnerability" => %{"start" => a, "end" => b}}) do
    with sid when is_integer(sid) <- storm_int(s),
         pid when is_integer(pid) <- storm_int(p),
         from when is_integer(from) <- iso_ms(a),
         to when is_integer(to) <- iso_ms(b) do
      [%{s: "#{sid}", pid: pid, from: from, to: to}]
    else
      _ -> []
    end
  end

  defp skyhook_row(_), do: []

  # planet id => {name, "lava" | "ice" | nil}; the ones not known yet are asked from EVE six at a time, and
  # the asking stops at the first answer that is not a planet (EVE busy): those are tried again next time
  defp skyhook_planets(rows) do
    ids = rows |> Enum.map(& &1.pid) |> Enum.uniq()
    known = for id <- ids, v = WandererApp.Cache.get({:al_planet, id}), into: %{}, do: {id, v}

    ids
    |> Enum.reject(&Map.has_key?(known, &1))
    |> Enum.take(@skyhook_names_max)
    |> Enum.chunk_every(6)
    |> Enum.reduce_while(known, fn chunk, acc ->
      got =
        chunk
        |> Task.async_stream(&skyhook_planet/1, max_concurrency: 6, timeout: 20_000, on_timeout: :kill_task)
        |> Enum.flat_map(fn
          {:ok, {id, {_name, _kind} = v}} -> [{id, v}]
          _ -> []
        end)

      Enum.each(got, fn {id, v} -> WandererApp.Cache.put({:al_planet, id}, v) end)
      acc = Map.merge(acc, Map.new(got))
      if length(got) == length(chunk), do: {:cont, acc}, else: {:halt, acc}
    end)
  end

  defp skyhook_planet(id) do
    case skyhook_get("#{@skyhook_planet_url}#{id}") do
      {:ok, %{status: 200, body: %{"name" => name} = body}} when is_binary(name) ->
        kind =
          case body["type_id"] do
            2015 -> "lava"
            12 -> "ice"
            _ -> nil
          end

        {id, {name, kind}}

      _ ->
        {id, nil}
    end
  rescue
    _ -> {id, nil}
  end

  defp iso(ms), do: ms |> DateTime.from_unix!(:millisecond) |> DateTime.to_iso8601()
end
