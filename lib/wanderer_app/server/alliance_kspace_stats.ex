# Alliance Map theme — numbers for the k-space region map (18 Oct 2026).
#
# Two public sources, fetched ONCE on the server for everyone (no login needed):
#   * EVE (ESI) /universe/system_kills/ + /universe/system_jumps/: rats killed, ships/pods killed and jumps
#     per system for the last hour. EVE makes a new snapshot about once an hour; we fetch again as soon as
#     EVE's "expires" time has passed, and keep EVE's "last-modified" time to show how old the numbers are.
#   * zKillboard's live killmail feed (R2Z2): every kill within seconds. We count player ships + pods killed
#     per system over the real last 60 minutes. If the feed is down (or still loading the last hour after a
#     restart), the region map uses EVE's hourly kill numbers instead.
#
# The browser asks with the "get_kspace_stats" event (map_structures_event_handler.ex).
defmodule WandererApp.Server.AllianceKspaceStats do
  @moduledoc false
  use GenServer

  require Logger

  @esi "https://esi.evetech.net"
  @r2z2 "https://r2z2.zkillboard.com/ephemeral"
  @user_agent "AllianceMap/1.0 (Wanderer fork, EVE alliance wormhole map)"

  @stats :al_kspace_stats
  @zkb :al_kspace_zkb
  # who and what was killed, for the kill list of one system (same kills as @zkb)
  @zkb_km :al_kspace_zkb_km
  @list_max 40

  @window_ms :timer.minutes(60)
  # zKillboard asks: at most 15 requests/second per address, and 6 s after "no new kill yet". Every program on
  # the same server that reads zKillboard shares that address, so we stay at 3 a second.
  @gap_ms 334
  # zKillboard refused us (403 / 429): it blocks an address for an hour, so wait a little longer than that
  @blocked_ms :timer.minutes(61)
  # a server admin can switch this reader off with the settings line ARIADNE_ZKILLBOARD_READER=false
  @reader_env "ARIADNE_ZKILLBOARD_READER"
  @idle_ms 6_000
  @backfill_max 4_000
  @pods [670, 33328]

  # Mining ships and ratters killed by players (15 Dec 2026), for the marks of the jump range.
  # A mining ship is known by its type. A ratter is a guess: rats of a pirate faction were on the kill as well
  # as players, or the ship is one that is often used against rats.
  @miner_ships %{
    17476 => "Covetor",
    17478 => "Retriever",
    17480 => "Procurer",
    22544 => "Hulk",
    22546 => "Skiff",
    22548 => "Mackinaw",
    28352 => "Rorqual",
    28606 => "Orca",
    32880 => "Venture",
    33697 => "Prospect",
    37135 => "Endurance",
    42244 => "Porpoise"
  }
  @ratter_ships %{
    645 => "Dominix",
    12005 => "Ishtar",
    17715 => "Gila",
    17843 => "Vexor Navy Issue",
    17918 => "Rattlesnake",
    22852 => "Hel",
    23757 => "Archon",
    23911 => "Thanatos",
    23913 => "Nyx",
    23915 => "Chimera",
    23917 => "Wyvern",
    23919 => "Aeon",
    24483 => "Nidhoggur",
    24700 => "Myrmidon",
    28659 => "Paladin",
    28661 => "Kronos",
    28665 => "Vargur",
    28710 => "Golem",
    29984 => "Tengu",
    47466 => "Praxis"
  }
  # Guristas, Angel Cartel, Blood Raiders, Sansha's Nation, Serpentis, Rogue Drones
  @rat_factions [500_010, 500_011, 500_012, 500_019, 500_020, 500_025]
  @prey_max 6
  # the radar rings of the region map: a kill is new for 5 minutes
  @recent_ms :timer.minutes(5)

  # ---------------------------------------------------------------------------------------------------------
  # Reading (called from the LiveView process — straight from the tables, never waits for this server)

  def get(system_ids) when is_list(system_ids) do
    ids = system_ids |> Enum.map(&to_int/1) |> Enum.reject(&is_nil/1) |> MapSet.new()
    esi = lookup(:esi, %{})
    zkb_status = lookup(:zkb_status, %{})
    zkb_live? = zkb_live?(zkb_status)

    pick = fn map, f ->
      Enum.reduce(ids, %{}, fn id, acc ->
        case Map.get(map, id) do
          nil -> acc
          v -> if f.(v) == 0, do: acc, else: Map.put(acc, to_string(id), f.(v))
        end
      end)
    end

    esi_kills = Map.get(esi, :kills, %{})
    {sov, sov_owners} = sov_for(ids)
    kill_ages = if zkb_live?, do: zkb_ages(ids), else: %{}

    kills =
      if zkb_live? do
        zkb_counts(ids)
      else
        Enum.reduce(ids, %{}, fn id, acc ->
          case Map.get(esi_kills, id) do
            {ship, _npc, pod} when ship + pod > 0 -> Map.put(acc, to_string(id), [ship, pod])
            _ -> acc
          end
        end)
      end

    %{
      jumps: pick.(Map.get(esi, :jumps, %{}), & &1),
      rats: pick.(esi_kills, fn {_s, npc, _p} -> npc end),
      kills: kills,
      kill_ages: kill_ages,
      prey: if(zkb_live?, do: zkb_prey(ids), else: %{}),
      recent: if(zkb_live?, do: zkb_recent(ids), else: %{}),
      kills_source: if(zkb_live?, do: "zkb", else: "esi"),
      esi_kills_modified: Map.get(esi, :kills_modified),
      esi_kills_expires: Map.get(esi, :kills_expires),
      esi_jumps_modified: Map.get(esi, :jumps_modified),
      esi_jumps_expires: Map.get(esi, :jumps_expires),
      sov: sov,
      sov_owners: sov_owners
    }
  rescue
    # tables not there yet (server just starting): nothing to show
    _ -> %{jumps: %{}, rats: %{}, kills: %{}, kills_source: "esi", sov: %{}, sov_owners: %{}}
  end

  # bug 23 (31 Oct 2026): who holds each asked system, and the details of those holders
  #   sov:        %{"30000142" => %{o: "a99003581", h: "Holding corp name"}}   (o = "a" alliance / "f" NPC faction)
  #   sov_owners: %{"a99003581" => %{n: name, t: ticker, c: systems held in all of EVE, ex: executor corp, fd: founded}}
  defp sov_for(ids) do
    sov = lookup(:sov, %{})
    sys = Map.get(sov, :sys, %{})
    info = Map.get(sov, :info, %{})
    counts = Map.get(sov, :counts, %{})
    corps = Map.get(sov, :corps, %{})

    Enum.reduce(ids, {%{}, %{}}, fn id, {out, owners} ->
      case Map.get(sys, id) do
        {k, oid, cid} ->
          key = k <> to_string(oid)
          one = %{o: key, h: if(cid, do: Map.get(corps, cid))}

          i = Map.get(info, {k, oid}, %{})

          owner = %{
            n: Map.get(i, :n),
            t: Map.get(i, :t),
            c: Map.get(counts, {k, oid}, 0),
            ex: if(i[:ex], do: Map.get(corps, i[:ex])),
            fd: Map.get(i, :fd)
          }

          {Map.put(out, to_string(id), one), Map.put(owners, key, owner)}

        _ ->
          {out, owners}
      end
    end)
  end

  defp lookup(key, default) do
    case :ets.lookup(@stats, key) do
      [{^key, v}] -> v
      _ -> default
    end
  end

  # The kills of the last 60 minutes in these systems, newest first (at most @list_max), in the shape of
  # Wanderer's own kill rows. Empty while the zKillboard reader is not live (the counts then come from EVE,
  # which has no list).
  def kills_list(system_ids) when is_list(system_ids) do
    ids = system_ids |> Enum.map(&to_int/1) |> Enum.reject(&is_nil/1) |> MapSet.new()

    if MapSet.size(ids) > 0 and zkb_live?(lookup(:zkb_status, %{})) do
      cutoff = now_ms() - @window_ms

      rows =
        @zkb_km
        |> :ets.select([{{:"$1", :"$2", :"$3", :"$4"}, [{:>=, :"$2", cutoff}], [{{:"$1", :"$2", :"$3", :"$4"}}]}])
        |> Enum.filter(fn {_kid, _t, sys, _info} -> MapSet.member?(ids, sys) end)
        |> Enum.sort_by(fn {_kid, t, _sys, _info} -> -t end)
        |> Enum.take(@list_max)

      names = names_for(rows)
      Enum.map(rows, fn row -> kill_row(row, names) end)
    else
      []
    end
  rescue
    _ -> []
  end

  def kills_list(system_id), do: kills_list([system_id])

  defp kill_row({kid, t, sys, i}, names) do
    nm = fn kind, id, field -> names |> Map.get({kind, id}, %{}) |> Map.get(field) end

    %{
      killmail_id: kid,
      solar_system_id: sys,
      kill_time: t |> DateTime.from_unix!(:millisecond) |> DateTime.to_iso8601(),
      victim_char_id: i.v_char,
      victim_char_name: nm.(:char, i.v_char, :name),
      victim_corp_id: i.v_corp,
      victim_corp_ticker: nm.(:corp, i.v_corp, :ticker),
      victim_corp_name: nm.(:corp, i.v_corp, :name),
      victim_alliance_id: i.v_alli,
      victim_alliance_ticker: nm.(:alli, i.v_alli, :ticker),
      victim_alliance_name: nm.(:alli, i.v_alli, :name),
      victim_ship_type_id: i.v_ship,
      victim_ship_name: nm.(:type, i.v_ship, :name),
      final_blow_char_id: i.f_char,
      final_blow_char_name: nm.(:char, i.f_char, :name),
      final_blow_corp_id: i.f_corp,
      final_blow_corp_ticker: nm.(:corp, i.f_corp, :ticker),
      final_blow_corp_name: nm.(:corp, i.f_corp, :name),
      final_blow_alliance_id: i.f_alli,
      final_blow_alliance_ticker: nm.(:alli, i.f_alli, :ticker),
      final_blow_alliance_name: nm.(:alli, i.f_alli, :name),
      final_blow_ship_type_id: i.f_ship,
      final_blow_ship_name: nm.(:type, i.f_ship, :name),
      attacker_count: i.attackers,
      total_value: i.value,
      npc: i.npc
    }
  end

  # names from EVE for every character, corporation, alliance and ship in the rows; each is asked once and kept
  defp names_for(rows) do
    keys =
      rows
      |> Enum.flat_map(fn {_kid, _t, _sys, i} ->
        [
          {:char, i.v_char},
          {:corp, i.v_corp},
          {:alli, i.v_alli},
          {:type, i.v_ship},
          {:char, i.f_char},
          {:corp, i.f_corp},
          {:alli, i.f_alli},
          {:type, i.f_ship}
        ]
      end)
      |> Enum.filter(fn {_kind, id} -> is_integer(id) end)
      |> Enum.uniq()

    {known, unknown} =
      Enum.reduce(keys, {%{}, []}, fn key, {known, unknown} ->
        case :ets.lookup(@stats, {:name, key}) do
          [{_, v}] -> {Map.put(known, key, v), unknown}
          _ -> {known, [key | unknown]}
        end
      end)

    unknown
    |> Task.async_stream(fn key -> {key, name_of(key)} end,
      max_concurrency: 8,
      timeout: 6_000,
      on_timeout: :kill_task
    )
    |> Enum.reduce(known, fn
      {:ok, {key, %{} = v}}, acc ->
        :ets.insert(@stats, {{:name, key}, v})
        Map.put(acc, key, v)

      _, acc ->
        acc
    end)
  end

  defp name_of({kind, id}) do
    try do
      got =
        case kind do
          :char -> WandererApp.Esi.get_character_info(id)
          :corp -> WandererApp.Esi.get_corporation_info(id)
          :alli -> WandererApp.Esi.get_alliance_info(id)
          :type -> WandererApp.Esi.get_type_info(id)
        end

      case got do
        {:ok, %{"name" => name} = info} when is_binary(name) -> %{name: name, ticker: info["ticker"]}
        _ -> nil
      end
    rescue
      _ -> nil
    catch
      _, _ -> nil
    end
  end

  defp zkb_live?(%{ready: true, last_contact: t}) when is_integer(t),
    do: now_ms() - t < :timer.minutes(2)

  defp zkb_live?(_), do: false

  defp zkb_counts(ids) do
    cutoff = now_ms() - @window_ms

    :ets.foldl(
      fn {_kid, t, sys, pod?}, acc ->
        if t >= cutoff and MapSet.member?(ids, sys) do
          key = to_string(sys)
          [s, p] = Map.get(acc, key, [0, 0])
          Map.put(acc, key, if(pod?, do: [s, p + 1], else: [s + 1, p]))
        else
          acc
        end
      end,
      %{},
      @zkb
    )
  end

  # Target score, version 2 (12 Dec 2026): for each asked system the kills of the last 60 minutes as
  # [minutes ago, podded] rows, one row per pilot lost. podded 1 = the pilot's pod was killed (their ship of the
  # same hour is not counted again), 0 = a ship was killed and its pilot got away.
  defp zkb_ages(ids) do
    now = now_ms()
    cutoff = now - @window_ms

    :ets.foldl(
      fn {_kid, t, sys, info}, acc ->
        if t >= cutoff and MapSet.member?(ids, sys) do
          key = {sys, info[:v_char]}
          {ships, pods} = Map.get(acc, key, {[], []})
          age = div(now - t, 60_000)

          if info[:v_ship] in @pods,
            do: Map.put(acc, key, {ships, [age | pods]}),
            else: Map.put(acc, key, {[age | ships], pods})
        else
          acc
        end
      end,
      %{},
      @zkb_km
    )
    |> Enum.reduce(%{}, fn {{sys, _char}, {ships, pods}}, out ->
      free = ships |> Enum.sort() |> Enum.drop(length(pods))
      rows = Enum.map(pods, &[&1, 1]) ++ Enum.map(free, &[&1, 0])
      Map.update(out, to_string(sys), rows, &(rows ++ &1))
    end)
  end

  # The player ships and pods killed in the last 5 minutes, per asked system: [kill id, time of the kill in ms]
  defp zkb_recent(ids) do
    cutoff = now_ms() - @recent_ms

    :ets.foldl(
      fn {kid, t, sys, _pod?}, acc ->
        if t >= cutoff and MapSet.member?(ids, sys),
          do: Map.update(acc, to_string(sys), [[kid, t]], &[[kid, t] | &1]),
          else: acc
      end,
      %{},
      @zkb
    )
  end

  # Mining ships and ratters killed by players in the last 60 minutes, per asked system, newest first:
  # [time of the kill, "M" mining ship / "R" ratter, ship name (nil while EVE is asked for it)]
  defp zkb_prey(ids) do
    cutoff = now_ms() - @window_ms

    :ets.foldl(
      fn {_kid, t, sys, info}, acc ->
        kind = if t >= cutoff and MapSet.member?(ids, sys), do: prey_kind(info)

        if kind,
          do: Map.update(acc, sys, [{t, kind, info[:v_ship]}], &[{t, kind, info[:v_ship]} | &1]),
          else: acc
      end,
      %{},
      @zkb_km
    )
    |> Map.new(fn {sys, rows} ->
      {to_string(sys),
       rows
       |> Enum.sort_by(fn {t, _kind, _ship} -> -t end)
       |> Enum.take(@prey_max)
       |> Enum.map(fn {t, kind, ship} ->
         [t |> DateTime.from_unix!(:millisecond) |> DateTime.to_iso8601(), kind, prey_ship_name(ship)]
       end)}
    end)
  end

  # a kill by rats alone is nobody hunting; a pod is not a ship
  defp prey_kind(info) do
    ship = info[:v_ship]

    cond do
      info[:npc] == true or ship in @pods -> nil
      Map.has_key?(@miner_ships, ship) -> "M"
      info[:rats] == true or Map.has_key?(@ratter_ships, ship) -> "R"
      true -> nil
    end
  end

  # never waits: a ship that is on neither list is asked from EVE in the background and named at the next ask
  defp prey_ship_name(ship) do
    case @miner_ships[ship] || @ratter_ships[ship] do
      nil ->
        case :ets.lookup(@stats, {:name, {:type, ship}}) do
          [{_, %{name: name}}] ->
            name

          _ ->
            if is_integer(ship) do
              Task.start(fn ->
                case name_of({:type, ship}) do
                  %{} = v -> :ets.insert(@stats, {{:name, {:type, ship}}, v})
                  _ -> :ok
                end
              end)
            end

            nil
        end

      name ->
        name
    end
  end

  # ---------------------------------------------------------------------------------------------------------
  # Server

  def start_link(opts \\ []), do: GenServer.start_link(__MODULE__, opts, name: __MODULE__)

  @impl true
  def init(_opts) do
    :ets.new(@stats, [:named_table, :public, :set, read_concurrency: true])
    :ets.new(@zkb, [:named_table, :public, :set, read_concurrency: true])
    :ets.new(@zkb_km, [:named_table, :public, :set, read_concurrency: true])
    # pings on the region map (WandererAppWeb.AllianceRegionPingsEventHandler) — this process just owns the table
    :ets.new(:al_region_pings, [:named_table, :public, :set])
    # bug 99 assets (WandererApp.Server.AllianceAssets) — small summaries + prices, memory only
    :ets.new(:al_assets, [:named_table, :public, :set])
    # bug 71 comms names (WandererApp.Server.AllianceCommsNames) — a cache of the database table
    :ets.new(:al_comms, [:named_table, :public, :set, read_concurrency: true])
    send(self(), {:esi, :kills})
    send(self(), {:esi, :jumps})
    # bug 27 (31 Oct 2026): sovereignty 3 min after start, so its few hundred EVE calls don't slow the first page loads
    Process.send_after(self(), :sov, :timer.minutes(3))
    if zkb_reader_on?() do
      send(self(), :start_zkb)
    else
      Logger.info("[AllianceKspaceStats] zKillboard reader is switched off (#{@reader_env}=false): kills come from EVE's hourly numbers")
    end

    Process.send_after(self(), :prune, :timer.minutes(1))
    {:ok, %{zkb: nil}}
  end

  # --- EVE (ESI) ---

  @impl true
  def handle_info({:esi, kind}, state) do
    me = self()

    Task.start(fn ->
      result =
        try do
          fetch_esi(kind)
        rescue
          e -> {:error, Exception.message(e)}
        end

      send(me, {:esi_done, kind, result})
    end)

    {:noreply, state}
  end

  def handle_info({:esi_done, kind, {:ok, data, modified, expires}}, state) do
    esi = lookup(:esi, %{})

    esi =
      case kind do
        :kills -> Map.merge(esi, %{kills: data, kills_modified: modified, kills_expires: expires})
        :jumps -> Map.merge(esi, %{jumps: data, jumps_modified: modified, jumps_expires: expires})
      end

    :ets.insert(@stats, {:esi, esi})
    Process.send_after(self(), {:esi, kind}, next_fetch_ms(expires))
    {:noreply, state}
  end

  def handle_info({:esi_done, kind, error}, state) do
    Logger.warning("[AllianceKspaceStats] EVE #{kind} not loaded: #{inspect(error)} — trying again in 2 min")
    Process.send_after(self(), {:esi, kind}, :timer.minutes(2))
    {:noreply, state}
  end

  # --- sovereignty (bug 23, 31 Oct 2026) ---

  def handle_info(:sov, state) do
    me = self()

    Task.start(fn ->
      result =
        try do
          fetch_sov()
        rescue
          e -> {:error, Exception.message(e)}
        end

      send(me, {:sov_done, result})
    end)

    {:noreply, state}
  end

  def handle_info({:sov_done, {:ok, data, expires}}, state) do
    :ets.insert(@stats, {:sov, data})
    Process.send_after(self(), :sov, next_fetch_ms(expires))
    {:noreply, state}
  end

  def handle_info({:sov_done, error}, state) do
    Logger.warning("[AllianceKspaceStats] EVE sovereignty not loaded: #{short(error)} — trying again in 5 min")
    Process.send_after(self(), :sov, :timer.minutes(5))
    {:noreply, state}
  end

  # --- zKillboard ---

  def handle_info(:start_zkb, state) do
    {pid, ref} = spawn_monitor(fn -> zkb_main() end)
    {:noreply, %{state | zkb: {pid, ref}}}
  end

  def handle_info({:DOWN, ref, :process, _pid, reason}, %{zkb: {_, ref}} = state) do
    wait = if reason == :zkb_blocked, do: @blocked_ms, else: 30_000

    if reason == :zkb_blocked do
      Logger.warning("[AllianceKspaceStats] zKillboard refused this server (403 / 429) — not asking again for 61 min")
    else
      Logger.warning("[AllianceKspaceStats] zKillboard reader stopped (#{inspect(reason)}) — restarting in 30 s")
    end

    :ets.insert(@stats, {:zkb_status, %{ready: false, last_contact: nil}})
    Process.send_after(self(), :start_zkb, wait)
    {:noreply, %{state | zkb: nil}}
  end

  def handle_info(:prune, state) do
    cutoff = now_ms() - @window_ms - :timer.minutes(5)
    :ets.select_delete(@zkb, [{{:_, :"$1", :_, :_}, [{:<, :"$1", cutoff}], [true]}])
    :ets.select_delete(@zkb_km, [{{:_, :"$1", :_, :_}, [{:<, :"$1", cutoff}], [true]}])
    Process.send_after(self(), :prune, :timer.minutes(1))
    {:noreply, state}
  end

  def handle_info(_msg, state), do: {:noreply, state}

  # ---------------------------------------------------------------------------------------------------------
  # EVE fetching

  defp fetch_esi(kind) do
    path = if kind == :kills, do: "/universe/system_kills/", else: "/universe/system_jumps/"

    case http_get(@esi <> path) do
      {:ok, %{status: 200, body: body} = resp} when is_list(body) ->
        data =
          case kind do
            :kills ->
              Map.new(body, fn k ->
                {k["system_id"], {k["ship_kills"] || 0, k["npc_kills"] || 0, k["pod_kills"] || 0}}
              end)

            :jumps ->
              Map.new(body, fn j -> {j["system_id"], j["ship_jumps"] || 0} end)
          end

        modified = header(resp, "last-modified")
        expires = header(resp, "expires")
        Logger.info("[AllianceKspaceStats] EVE #{kind} loaded: #{map_size(data)} systems, last-modified #{inspect(modified)}, expires #{inspect(expires)}")
        {:ok, data, modified, expires}

      {:ok, %{status: status}} ->
        {:error, {:status, status}}

      error ->
        error
    end
  end

  # --- sovereignty: EVE's /sovereignty/map/ (every system: alliance + holding corp, or NPC faction) ---

  @info_max_age_ms :timer.hours(24)

  defp fetch_sov do
    case http_get(@esi <> "/sovereignty/map/") do
      {:ok, %{status: 200, body: body} = resp} when is_list(body) ->
        sys =
          Enum.reduce(body, %{}, fn s, acc ->
            id = s["system_id"]

            cond do
              not is_integer(id) -> acc
              is_integer(s["alliance_id"]) -> Map.put(acc, id, {"a", s["alliance_id"], s["corporation_id"]})
              is_integer(s["faction_id"]) -> Map.put(acc, id, {"f", s["faction_id"], nil})
              true -> acc
            end
          end)

        counts = Enum.frequencies_by(Map.values(sys), fn {k, oid, _} -> {k, oid} end)
        old = lookup(:sov, %{})
        info = sov_info(sys, Map.get(old, :info, %{}))
        corps = sov_corps(sys, info, Map.get(old, :corps, %{}))

        n_all = counts |> Map.keys() |> Enum.count(fn {k, _} -> k == "a" end)
        Logger.info("[AllianceKspaceStats] EVE sovereignty loaded: #{map_size(sys)} systems, #{n_all} alliances")

        {:ok, %{sys: sys, counts: counts, info: info, corps: corps}, header(resp, "expires")}

      {:ok, %{status: status}} ->
        {:error, {:status, status}}

      error ->
        error
    end
  end

  # alliance name, ticker, executor, founded (one call per alliance, kept a day) + NPC faction names
  defp sov_info(sys, old) do
    now = now_ms()

    alliances =
      sys |> Map.values() |> Enum.filter(fn {k, _, _} -> k == "a" end) |> Enum.map(fn {_, a, _} -> a end) |> Enum.uniq()

    todo = Enum.reject(alliances, fn a -> fresh?(Map.get(old, {"a", a}), now) end)

    got =
      todo
      |> Task.async_stream(
        fn a ->
          try do
            case http_get(@esi <> "/alliances/#{a}/") do
              {:ok, %{status: 200, body: b}} ->
                b = decode(b)

                if is_map(b) do
                  {a,
                   %{
                     n: b["name"],
                     t: b["ticker"],
                     ex: b["executor_corporation_id"],
                     fd: if(is_binary(b["date_founded"]), do: String.slice(b["date_founded"], 0, 10)),
                     at: now
                   }}
                end

              _ ->
                nil
            end
          rescue
            _ -> nil
          end
        end,
        max_concurrency: 2,
        timeout: 30_000,
        on_timeout: :kill_task
      )
      |> Enum.reduce(%{}, fn
        {:ok, {a, v}}, acc -> Map.put(acc, {"a", a}, v)
        _, acc -> acc
      end)

    keep = Map.take(old, Enum.map(alliances, &{"a", &1}))
    info = keep |> Map.merge(got)

    has_factions? = Enum.any?(Map.keys(old), fn {k, _} -> k == "f" end)

    factions =
      if has_factions? do
        Map.filter(old, fn {{k, _}, _} -> k == "f" end)
      else
        case http_get(@esi <> "/universe/factions/") do
          {:ok, %{status: 200, body: b}} ->
            case decode(b) do
              list when is_list(list) ->
                Map.new(list, fn f -> {{"f", f["faction_id"]}, %{n: f["name"], at: now}} end)

              _ ->
                %{}
            end

          _ ->
            %{}
        end
      end

    Map.merge(info, factions)
  end

  defp fresh?(%{at: at}, now) when is_integer(at), do: now - at < @info_max_age_ms
  defp fresh?(_, _), do: false

  # names of holding + executor corporations (POST /universe/names/, up to 1000 ids a call); known names are kept
  defp sov_corps(sys, info, old) do
    holding = sys |> Map.values() |> Enum.map(fn {_, _, c} -> c end)
    execs = info |> Map.values() |> Enum.map(&Map.get(&1, :ex))
    wanted = (holding ++ execs) |> Enum.filter(&is_integer/1) |> Enum.uniq()
    todo = Enum.reject(wanted, &Map.has_key?(old, &1))

    got =
      todo
      |> Enum.chunk_every(1000)
      |> Enum.reduce(%{}, fn chunk, acc ->
        case http_post(@esi <> "/universe/names/", chunk) do
          {:ok, %{status: 200, body: b}} ->
            case decode(b) do
              list when is_list(list) ->
                Enum.reduce(list, acc, fn x, a -> Map.put(a, x["id"], x["name"]) end)

              _ ->
                acc
            end

          _ ->
            acc
        end
      end)

    old |> Map.take(wanted) |> Map.merge(got)
  end

  # fetch again 5 s after EVE's "expires" time (between 1 minute and 2 hours from now; 10 min if unknown)
  def next_fetch_ms(expires) do
    case parse_http_date(expires) do
      nil -> :timer.minutes(10)
      t -> (t - now_ms() + 5_000) |> max(:timer.minutes(1)) |> min(:timer.hours(2))
    end
  end

  def parse_http_date(nil), do: nil

  def parse_http_date(text) when is_binary(text) do
    # e.g. "Sun, 18 Oct 2026 11:09:21 GMT"
    months = ~w(Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec)

    case Regex.run(~r/(\d{1,2}) (\w{3}) (\d{4}) (\d{2}):(\d{2}):(\d{2})/, text) do
      [_, d, mon, y, hh, mm, ss] ->
        m = Enum.find_index(months, &(&1 == mon))

        with false <- is_nil(m),
             {:ok, date} <- Date.new(String.to_integer(y), m + 1, String.to_integer(d)),
             {:ok, time} <-
               Time.new(String.to_integer(hh), String.to_integer(mm), String.to_integer(ss)),
             {:ok, dt} <- DateTime.new(date, time, "Etc/UTC") do
          DateTime.to_unix(dt, :millisecond)
        else
          _ -> nil
        end

      _ ->
        nil
    end
  end

  # ---------------------------------------------------------------------------------------------------------
  # zKillboard reader (its own process; blocking calls + sleeps are fine here)

  defp zkb_main do
    :ets.insert(@stats, {:zkb_status, %{ready: false, last_contact: nil}})
    head = zkb_head!()
    contact()
    # 1) the last hour: walk backwards from the newest kill until kills are clearly older than an hour
    zkb_backfill(head - 1, 0, 0)
    :ets.insert(@stats, {:zkb_status, %{ready: true, last_contact: now_ms()}})
    Logger.info(
      "[AllianceKspaceStats] zKillboard: last hour loaded (#{:ets.info(@zkb, :size)} player kills), now following live kills"
    )
    # 2) live: newest kills as they come
    zkb_live(head, 0)
  end

  defp zkb_head! do
    case http_get(@r2z2 <> "/sequence.json") do
      {:ok, %{status: 200, body: body}} ->
        case decode(body) do
          %{"sequence" => seq} when is_integer(seq) -> seq
          other -> exit({:bad_sequence, other})
        end

      {:ok, %{status: status}} when status in [403, 429] ->
        exit(:zkb_blocked)

      other ->
        exit({:no_sequence, short(other)})
    end
  end

  # stops after 30 kills in a row older than the window (+5 min), or after @backfill_max files
  defp zkb_backfill(_seq, n, _old) when n >= @backfill_max, do: :ok
  defp zkb_backfill(_seq, _n, old) when old >= 30, do: :ok

  defp zkb_backfill(seq, n, old) do
    Process.sleep(@gap_ms)

    case zkb_file(seq) do
      {:ok, km} ->
        contact()
        cutoff = now_ms() - @window_ms - :timer.minutes(5)
        old = if km_time(km) < cutoff, do: old + 1, else: 0
        store(km)
        zkb_backfill(seq - 1, n + 1, old)

      :missing ->
        contact()
        zkb_backfill(seq - 1, n + 1, old)

      {:error, _} ->
        Process.sleep(5_000)
        zkb_backfill(seq, n + 1, old)
    end
  end

  defp zkb_live(seq, misses) do
    case zkb_file(seq) do
      {:ok, km} ->
        contact()
        store(km)
        Process.sleep(@gap_ms)
        zkb_live(seq + 1, 0)

      :missing ->
        contact()
        Process.sleep(@idle_ms)
        # about once a minute of "nothing new": if zKillboard is already further on, a file may be missing — skip it
        if misses > 0 and rem(misses, 10) == 0 do
          case safe_head() do
            h when is_integer(h) and h > seq -> zkb_live(seq + 1, 0)
            _ -> zkb_live(seq, misses + 1)
          end
        else
          zkb_live(seq, misses + 1)
        end

      {:error, reason} ->
        Logger.debug("[AllianceKspaceStats] zKillboard #{seq}: #{inspect(reason)}")
        Process.sleep(30_000)
        zkb_live(seq, misses)
    end
  end

  defp safe_head do
    zkb_head!()
  catch
    :exit, :zkb_blocked -> exit(:zkb_blocked)
    :exit, _ -> nil
  end

  @doc false
  def zkb_reader_on?, do: String.downcase(String.trim(System.get_env(@reader_env) || "true")) not in ["false", "0", "off", "no"]

  defp zkb_file(seq) do
    case http_get("#{@r2z2}/#{seq}.json") do
      {:ok, %{status: 200, body: body}} ->
        case decode(body) do
          %{} = km -> {:ok, km}
          _ -> {:error, :bad_json}
        end

      {:ok, %{status: 404}} ->
        :missing

      {:ok, %{status: status}} when status in [403, 429] ->
        exit(:zkb_blocked)

      {:ok, %{status: status}} ->
        {:error, {:status, status}}

      {:error, e} ->
        {:error, short(e)}
    end
  end

  # one kill → one row (the same kill seen twice is stored once). Only kills with a player victim
  # (ships + pods), like EVE's own "ship kills" + "pod kills".
  def store(km) do
    esi = km["esi"] || km["killmail"] || km
    victim = esi["victim"] || %{}
    kid = km["killmail_id"] || esi["killmail_id"]
    sys = esi["solar_system_id"]
    t = km_time(km)

    if is_integer(kid) and is_integer(sys) and is_integer(victim["character_id"]) and
         t > now_ms() - @window_ms - :timer.minutes(5) do
      :ets.insert(@zkb, {kid, t, sys, victim["ship_type_id"] in @pods})
      :ets.insert(@zkb_km, {kid, t, sys, km_info(km, esi, victim)})
    end

    :ok
  end

  defp km_info(km, esi, victim) do
    attackers = if is_list(esi["attackers"]), do: esi["attackers"], else: []
    blow = Enum.find(attackers, List.first(attackers) || %{}, fn a -> a["final_blow"] == true end)
    zkb = if is_map(km["zkb"]), do: km["zkb"], else: %{}

    %{
      v_char: victim["character_id"],
      v_corp: victim["corporation_id"],
      v_alli: victim["alliance_id"],
      v_ship: victim["ship_type_id"],
      f_char: blow["character_id"],
      f_corp: blow["corporation_id"],
      f_alli: blow["alliance_id"],
      f_ship: blow["ship_type_id"],
      attackers: length(attackers),
      value: zkb["totalValue"],
      npc: zkb["npc"] == true,
      # players and rats of a pirate faction were both on the kill
      rats:
        Enum.any?(attackers, &is_integer(&1["character_id"])) and
          Enum.any?(attackers, &(not is_integer(&1["character_id"]) and &1["faction_id"] in @rat_factions))
    }
  end

  def km_time(km) do
    esi = km["esi"] || km["killmail"] || km

    with t when is_binary(t) <- esi["killmail_time"],
         {:ok, dt, _} <- DateTime.from_iso8601(t) do
      DateTime.to_unix(dt, :millisecond)
    else
      _ -> 0
    end
  end

  defp contact do
    case :ets.lookup(@stats, :zkb_status) do
      [{_, s}] -> :ets.insert(@stats, {:zkb_status, %{s | last_contact: now_ms()}})
      _ -> :ets.insert(@stats, {:zkb_status, %{ready: false, last_contact: now_ms()}})
    end
  end

  # ---------------------------------------------------------------------------------------------------------
  # helpers

  defp http_get(url) do
    Req.get(url,
      finch: WandererApp.Finch,
      headers: [{"user-agent", @user_agent}],
      retry: false,
      receive_timeout: 20_000
    )
  rescue
    e -> {:error, Exception.message(e)}
  end

  defp http_post(url, json) do
    Req.post(url,
      finch: WandererApp.Finch,
      headers: [{"user-agent", @user_agent}],
      json: json,
      retry: false,
      receive_timeout: 20_000
    )
  rescue
    e -> {:error, Exception.message(e)}
  end

  defp header(resp, name) do
    case Req.Response.get_header(resp, name) do
      [v | _] -> v
      _ -> nil
    end
  end

  defp decode(body) when is_map(body), do: body
  defp decode(body) when is_list(body), do: body

  defp decode(body) when is_binary(body) do
    case Jason.decode(body) do
      {:ok, v} -> v
      _ -> nil
    end
  end

  defp decode(_), do: nil

  defp short(term), do: term |> inspect() |> String.slice(0, 200)

  defp to_int(v) when is_integer(v), do: v

  defp to_int(v) when is_binary(v) do
    case Integer.parse(v) do
      {n, ""} -> n
      _ -> nil
    end
  end

  defp to_int(_), do: nil

  defp now_ms, do: System.system_time(:millisecond)
end
