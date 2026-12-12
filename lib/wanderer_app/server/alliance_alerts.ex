defmodule WandererApp.Server.AllianceAlerts do
  @moduledoc false
  # Alliance Map theme — "My system alerts" (bug 160, 25 Nov 2026).
  #
  # Each person (user account) keeps a private list of alerts per map. An alert is one of:
  #   "system" - one named system                       data: %{"id" => solar system id, "name" => name}
  #   "desc"   - a description of a wormhole system     data: %{"class" => "C4", "effect" => "any" | "none" | name,
  #                                                             "statics" => ["c2", ...]} (every one must be there)
  #   "hub"    - a k-space system close to a system     data: %{"id" => id, "name" => name, "jumps" => n, "size" => s}
  #                                                             (at most n jumps by stargates, the shortest way;
  #                                                             s = the smallest ship size every wormhole connection
  #                                                             of the route from Home must allow, 0 = any)
  #   "sig"    - a signature in a system of the chain    data: %{"sig" => a part of the signature's name or group,
  #                                                             "class" => "any" (any wormhole system) | "C5" |
  #                                                             "kspace", "effect" => "any" | "none" | name,
  #                                                             "hops" => 1..10 (always there)}.
  #                                                             One message per signature:
  #                                                             {{:alert_site, alert id, system, code}, ms} remembers
  #                                                             every one that was told (or was there at the first look)
  # plus, when the person wrote one, "note" => their own few words about why they want it (not part of what fits),
  # plus, when asked for, "life" => 1 | 2: every connection of the route from Home must have more than an hour /
  # more than four hours left, and "off" => true: the person switched the alert off (it stays in their list),
  # plus, when asked for, "mass" => 1 | 2: every connection of the route must be fresh or half / fresh,
  # plus, when asked for, "hops" => 1..10: the system must be at most that many connections from the Home,
  # plus "mark" => true | false: whether the system found gets the mark everyone sees (not said: a signature alert
  # does not mark, every other kind does),
  # plus "home" => solar system id | nil: the Home whose chain is watched (nil = every Home of the map).
  #
  # A Home itself counts as found only when ANOTHER Home's chain reaches it (two home chains have joined).
  # "The chain" = every visible system that can be reached from a Home over the map's connections. A map without
  # a Home: every visible system counts. When a system that fits an alert joins the chain, the alert's owner gets ONE
  # Discord message that pings only them (the map's own Discord webhook, set on the Maps page; Wanderer's sender),
  # and for as long as the system stays in the chain everyone on the map sees a mark on it (who wants it and why).
  #
  # Stored in our OWN two small database tables, made the first time they are needed (no migration step):
  #   al_alerts (id, user_id, map_id, by_name, kind, data (JSON text), created_at)
  #   al_alert_users (user_id, discord_id, updated_at)
  # Cached in the ETS table :al_comms (made by AllianceKspaceStats):
  #   {{:alerts, map_id}, [alert]}               every person's alerts of that map
  #   {{:alert_discord, user_id}, "123..." | ""}
  #   {{:alert_state, map_id}, MapSet of {alert id, solar system id}}   what fitted at the last look (none yet = the
  #                                              first look after a server start: nothing is sent for what is there)
  #   {{:alert_marks, map_id}, [mark]}           what the browsers show
  #   {{:alert_dirty, map_id}, {stamp, character_id}}                   a look is on its way
  #   {{:alert_sent, alert id, solar system id}, ms}                    no second message for the same find for a while
  #   {:alerts_table_ready, true}
  # Nothing here may ever raise into the map server: every public function catches its own errors.
  require Logger
  alias WandererApp.Repo

  @ets :al_comms
  @max_alerts 25
  @debounce_ms 1_500
  @resend_ms :timer.minutes(30)
  @max_jumps 20
  @kspace_classes [7, 8, 9]
  @desc_classes ["C1", "C2", "C3", "C4", "C5", "C6"]
  @home_label "al-home"
  @home_name_key "alHomeName"
  @home_status 1
  @max_content 1_900
  # Wanderer's ship sizes of a connection (0 frigate, 1 medium, 2 normal, 3 huge, 4 capital) and its "stargate" type
  @size_words %{1 => "Medium", 2 => "Normal", 3 => "Huge", 4 => "Capital"}
  @default_size 2
  @gate_type 1
  @kspace_words %{7 => "High-sec", 8 => "Low-sec", 9 => "Null-sec"}
  @max_found 8
  @max_note 80
  @max_hops 10
  @max_sig 40
  @max_sites 10
  # Wanderer's time states of a connection, shortest first (7 = about to go, 1 = an hour or less, 2 = four hours or
  # less ...); a connection with no time state, and a stargate, rank above them all
  @life_rank %{7 => 0, 1 => 1, 2 => 2, 3 => 3, 4 => 4, 5 => 5, 6 => 6}
  @life_long 7
  # what an alert can ask of every connection of the route: 1 = more than an hour left, 2 = more than four hours
  @life_need %{1 => 2, 2 => 3}
  @life_words %{1 => "more than 1hr left", 2 => "more than 4hrs left"}
  # Wanderer's mass states of a connection: 0 fresh, 1 half, 2 crit. What an alert can ask of every connection:
  # 1 = fresh or half (the highest state allowed is 1), 2 = fresh only (the highest allowed is 0)
  @mass_max %{1 => 1, 2 => 0}
  @mass_any 2
  @mass_words %{1 => "Fresh or Massed (Half)", 2 => "Fresh"}
  # a find that was pinged and stops fitting within this time, because a connection of its route changed, gets a
  # second message; what a connection is now, in words (by ship size, by time rank, by mass state)
  @unfit_ms :timer.minutes(60)
  @size_now %{0 => "Frigate", 1 => "Medium", 2 => "Normal", 3 => "Huge", 4 => "Capital"}
  @life_now %{0 => "is now IMM", 1 => "now has 1hr or less left", 2 => "now has 4hrs or less left"}
  @mass_now %{1 => "Massed (Half)", 2 => "Crit"}

  def max_alerts, do: @max_alerts

  # ---------------------------------------------------------------------------------------------------------
  # what the window asks for

  @doc "Everything the window shows for one person on one map."
  def status(user_id, map_id) do
    %{
      alerts: user_id |> mine(map_id) |> Enum.map(&view/1),
      discord_id: discord_get(user_id),
      sender: sender_state(map_id),
      homes:
        map_id
        |> chain()
        |> Map.get(:homes)
        |> Enum.map(fn {id, name} -> %{id: "#{id}", name: name, chain: chain_word(name, sys_name(id))} end)
        |> Enum.sort_by(&String.downcase(&1.chain)),
      max: @max_alerts
    }
  rescue
    e ->
      Logger.error("[AllianceAlerts] status failed: #{inspect(e, limit: 5)}")
      %{alerts: [], discord_id: "", sender: "none", homes: [], max: @max_alerts, error: true}
  end

  @doc "Every kind of wormhole system that exists: [[class, effect, [static destinations], how many systems]]."
  def options do
    case :persistent_term.get({__MODULE__, :options}, nil) do
      nil ->
        list =
          all_systems()
          |> Enum.filter(&(&1.class_title in @desc_classes))
          |> Enum.frequencies_by(&{&1.class_title, &1.effect_name || "none", dests_of(&1.statics)})
          |> Enum.map(fn {{class, effect, dests}, n} -> [class, effect, dests, n] end)
          |> Enum.sort()

        if list != [], do: :persistent_term.put({__MODULE__, :options}, list)
        list

      list ->
        list
    end
  rescue
    e ->
      Logger.error("[AllianceAlerts] options failed: #{inspect(e, limit: 5)}")
      []
  end

  @doc "Up to 8 systems whose name starts with the typed text (which: :all, :wh = no k-space ones, :kspace = only k-space ones): [%{name: name, detail: what kind of system it is}]."
  def search(text, which \\ :all)

  def search(text, which) when is_binary(text) do
    key = text |> String.trim() |> String.downcase()
    keys = if key =~ ~r/^[0-9]+$/, do: [key, "j" <> key], else: [key]

    if String.length(key) < 2 do
      []
    else
      names()
      |> Enum.filter(fn {lc, {_id, _name, class}} ->
        Enum.any?(keys, &String.starts_with?(lc, &1)) and wanted_kind?(which, class in @kspace_classes)
      end)
      |> Enum.sort_by(fn {lc, _} -> {lc not in keys, lc} end)
      |> Enum.take(@max_found)
      |> Enum.map(fn {_lc, {id, name, _class}} -> %{name: name, detail: detail(id)} end)
    end
  rescue
    e ->
      Logger.error("[AllianceAlerts] search failed: #{inspect(e, limit: 5)}")
      []
  end

  def search(_, _), do: []

  defp wanted_kind?(:wh, kspace?), do: not kspace?
  defp wanted_kind?(:kspace, kspace?), do: kspace?
  defp wanted_kind?(_which, _kspace?), do: true

  @doc """
  Adds an alert. {:ok, status} | {:error, text for the person}. params["replace"] = ids of the person's own alerts the
  new one takes the place of (they are removed once the new one is saved). A named system that already has an alert
  which is not being replaced answers {:ok, %{clash: %{id: id, name: name}}} and saves nothing.
  """
  def add(user_id, map_id, by, params) when is_binary(user_id) and is_binary(map_id) and is_map(params) do
    replace = replace_ids(params)

    with {:ok, kind, data} <- clean(params),
         data = data |> with_size(params) |> with_life(params) |> with_mass(params) |> with_hops(params) |> with_note(params) |> with_times(params) |> with_mark(params),
         :ok <- times_differ(params),
         :ok <- not_own_home(kind, data),
         existing = user_id |> mine(map_id) |> Enum.reject(&(&1.id in replace)),
         :ok <- if(length(existing) < @max_alerts, do: :ok, else: {:error, "You can have #{@max_alerts} alerts on a map."}),
         :ok <- one_per_system(existing, kind, data),
         :ok <- if(Enum.any?(existing, &(&1.kind == kind and Map.drop(&1.data, ["note", "off", "mark"]) == Map.drop(data, ["note", "off", "mark"]))), do: {:error, "You already have this alert."}, else: :ok),
         :ok <- ensure_tables(),
         {:ok, user} <- Ecto.UUID.dump(user_id),
         {:ok, map} <- Ecto.UUID.dump(map_id),
         {:ok, %{rows: [[id]]}} <-
           Repo.query(
             "INSERT INTO al_alerts (user_id, map_id, by_name, kind, data) VALUES ($1, $2, $3, $4, $5) RETURNING id",
             [user, map, clean_by(by), kind, Jason.encode!(data)]
           ),
         {:ok, _} <- drop_replaced(replace, user, map) do
      drop_cache(map_id)
      look_soon(map_id, fresh: [id])
      {:ok, status(user_id, map_id)}
    else
      {:clash, id, name} -> {:ok, %{clash: %{id: id, name: name}}}
      {:error, text} when is_binary(text) -> {:error, text}
      other -> failed("add", other)
    end
  rescue
    e -> failed("add", e)
  end

  def add(_, _, _, _), do: {:error, "The alert could not be saved."}

  # the ids the window sent as "replace" (two at most: the alert being changed and one it clashes with)
  defp replace_ids(params) do
    params["replace"]
    |> List.wrap()
    |> Enum.flat_map(fn v ->
      case Integer.parse(num_text(v)) do
        {id, ""} -> [id]
        _ -> []
      end
    end)
    |> Enum.take(2)
  end

  defp drop_replaced([], _user, _map), do: {:ok, nil}

  defp drop_replaced(ids, user, map),
    do: Repo.query("DELETE FROM al_alerts WHERE id = ANY($1) AND user_id = $2 AND map_id = $3", [ids, user, map])

  @doc "Removes one of the person's own alerts."
  def remove(user_id, map_id, id) when is_binary(user_id) and is_binary(map_id) do
    with {id, ""} <- Integer.parse("#{id}"),
         :ok <- ensure_tables(),
         {:ok, user} <- Ecto.UUID.dump(user_id),
         {:ok, map} <- Ecto.UUID.dump(map_id),
         {:ok, _} <- Repo.query("DELETE FROM al_alerts WHERE id = $1 AND user_id = $2 AND map_id = $3", [id, user, map]) do
      drop_cache(map_id)
      look_soon(map_id, [])
      {:ok, status(user_id, map_id)}
    else
      other -> failed("remove", other)
    end
  rescue
    e -> failed("remove", e)
  end

  def remove(_, _, _), do: {:error, "The alert could not be removed."}

  @doc "Switches one of the person's own alerts on or off (off = it stays in the list, finds nothing)."
  def set_active(user_id, map_id, id, on?) when is_binary(user_id) and is_binary(map_id) and is_boolean(on?) do
    with {id, ""} <- Integer.parse("#{id}"),
         %{data: data} <- Enum.find(mine(user_id, map_id), &(&1.id == id)),
         data = if(on?, do: Map.delete(data, "off"), else: Map.put(data, "off", true)),
         {:ok, user} <- Ecto.UUID.dump(user_id),
         {:ok, map} <- Ecto.UUID.dump(map_id),
         {:ok, _} <-
           Repo.query("UPDATE al_alerts SET data = $1 WHERE id = $2 AND user_id = $3 AND map_id = $4", [
             Jason.encode!(data),
             id,
             user,
             map
           ]) do
      drop_cache(map_id)
      look_soon(map_id, fresh: if(on?, do: [id], else: []))
      {:ok, status(user_id, map_id)}
    else
      other -> failed("switch", other)
    end
  rescue
    e -> failed("switch", e)
  end

  def set_active(_, _, _, _), do: {:error, "The alert could not be changed."}

  @doc "The person's Discord user number (\"\" = none)."
  def discord_get(user_id) when is_binary(user_id) do
    case lookup({:alert_discord, user_id}) do
      {:ok, id} ->
        id

      :none ->
        id =
          with :ok <- ensure_tables(),
               {:ok, user} <- Ecto.UUID.dump(user_id),
               {:ok, %{rows: [[id] | _]}} when is_binary(id) <-
                 Repo.query("SELECT discord_id FROM al_alert_users WHERE user_id = $1", [user]) do
            id
          else
            _ -> ""
          end

        insert({{:alert_discord, user_id}, id})
        id
    end
  rescue
    _ -> ""
  end

  def discord_get(_), do: ""

  @doc "Saves (or, with an empty text, removes) the person's Discord user number."
  def discord_set(user_id, text) when is_binary(user_id) do
    id = text |> to_string() |> String.replace(~r/[^0-9]/, "")

    cond do
      String.trim(to_string(text)) == "" ->
        discord_write(user_id, "")

      String.length(id) in 15..21 and String.trim(to_string(text)) == id ->
        discord_write(user_id, id)

      true ->
        {:error, "A Discord user number is 17 to 20 digits, with no letters."}
    end
  rescue
    e -> failed("discord number", e)
  end

  def discord_set(_, _), do: {:error, "The number could not be saved."}

  @doc "Sends the person one test message. :ok | {:error, text}."
  def test(user_id, map_id) do
    case {discord_get(user_id), sender_state(map_id)} do
      {"", _} ->
        {:error, "Save your Discord user number first."}

      {_, "off"} ->
        {:error, "Discord messages are switched off on this server."}

      {_, "none"} ->
        {:error, "This map has no Discord webhook yet."}

      {discord, "ok"} ->
        case post(map_id, discord, "**My system alerts** test message. Your Discord user number works.") do
          :ok -> :ok
          {:error, reason} -> {:error, "Discord did not take the message (#{reason})."}
        end
    end
  rescue
    e -> failed("test", e)
  end

  @doc "The marks the browsers show: [%{sys: id text, wants: [%{by: character name, text: the alert}]}]."
  def marks(map_id) do
    case lookup({:alert_marks, map_id}) do
      {:ok, list} ->
        list

      :none ->
        look_soon(map_id, [])
        []
    end
  end

  # ---------------------------------------------------------------------------------------------------------
  # the map changed

  @doc "Called by the map server whenever a system or a connection was added or removed. Never raises, never waits."
  def touch(map_id, character_id \\ nil), do: look_soon(map_id, character_id: character_id)

  @doc "Called when the signatures of a system changed. Looks only when somebody has a signature alert on this map."
  def touch_sigs(map_id, character_id \\ nil) do
    if map_id |> alerts_for() |> Enum.any?(&(&1.kind == "sig" and &1.data["off"] != true)),
      do: look_soon(map_id, character_id: character_id),
      else: :ok
  rescue
    _ -> :ok
  end

  defp look_soon(map_id, opts) do
    stamp = System.unique_integer()
    # a fresh alert must not be lost when another change comes right after it
    fresh =
      case lookup({:alert_dirty, map_id}) do
        {:ok, {_, old}} -> Keyword.get(old, :fresh, [])
        _ -> []
      end

    opts = Keyword.put(opts, :fresh, fresh ++ Keyword.get(opts, :fresh, []))
    insert({{:alert_dirty, map_id}, {stamp, opts}})

    Task.start(fn ->
      Process.sleep(@debounce_ms)

      case lookup({:alert_dirty, map_id}) do
        {:ok, {^stamp, opts}} ->
          :ets.delete(@ets, {:alert_dirty, map_id})
          :global.trans({{__MODULE__, map_id}, self()}, fn -> look(map_id, opts) end)

        _ ->
          :ok
      end
    end)

    :ok
  rescue
    _ -> :ok
  end

  @doc false
  def look(map_id, opts) do
    switched_on = map_id |> alerts_for() |> Enum.reject(&(&1.data["off"] == true))
    clock = DateTime.utc_now()
    alerts = Enum.filter(switched_on, &active_at?(&1, clock))
    wake_at_next_change(map_id, switched_on, clock)
    prev = lookup({:alert_state, map_id})
    had = if match?({:ok, _}, prev), do: elem(prev, 1), else: MapSet.new()
    fresh = Keyword.get(opts, :fresh, [])

    {found, chain} = if alerts == [], do: {%{}, nil}, else: find(map_id, alerts)
    now_set = found |> Map.keys() |> MapSet.new()
    insert({{:alert_state, map_id}, now_set})

    marks = build_marks(found, alerts)

    if lookup({:alert_marks, map_id}) != {:ok, marks} do
      insert({{:alert_marks, map_id}, marks})
      WandererApp.Map.Server.Impl.broadcast!(map_id, :alliance_region_pings, %{wanted: marks, now: now()})
    end

    {site_finds, other_finds} = Enum.split_with(found, fn {_key, extra} -> match?({:sigs, _}, extra) end)

    new =
      Enum.filter(other_finds, fn {{alert_id, _sys} = key, _} ->
        not MapSet.member?(had, key) and (prev != :none or alert_id in fresh) and not sent_lately?(key)
      end) ++ new_sites(site_finds, prev != :none, fresh)

    if new != [], do: send_all(map_id, new, alerts, chain, Keyword.get(opts, :character_id))

    gone = if chain, do: pinged_and_gone(had, now_set, alerts), else: []
    if gone != [], do: send_unfit(map_id, gone, alerts, chain)
    :ok
  rescue
    e ->
      Logger.error("[AllianceAlerts] look failed: #{inspect(e, limit: 8)}")
      :ok
  end

  # A signature alert tells each signature once: one that was told, or was there at the first look after a server
  # start, is never told again, also when it is taken out and put in again.
  defp new_sites(site_finds, started?, fresh) do
    t = now()

    Enum.flat_map(site_finds, fn {{alert_id, sys} = key, {:sigs, sites}} ->
      unsent = Enum.filter(sites, fn {code, _name} -> lookup({:alert_site, alert_id, sys, code}) == :none end)
      Enum.each(unsent, fn {code, _name} -> insert({{:alert_site, alert_id, sys, code}, t}) end)

      if unsent != [] and (started? or alert_id in fresh) do
        insert({{:alert_sent, alert_id, sys}, t})
        [{key, {:sigs, unsent}}]
      else
        []
      end
    end)
  end

  # Is the alert inside its own active times? "from" / "to" = minutes from 00:00 in EVE time (to before from = the
  # times cross midnight; none = any time); "we" = only on Saturday and Sunday (EVE time).
  defp active_at?(%{data: data}, clock) do
    minute = clock.hour * 60 + clock.minute
    day_ok = data["we"] != true or Date.day_of_week(clock) in [6, 7]

    time_ok =
      case {data["from"], data["to"]} do
        {from, to} when is_integer(from) and is_integer(to) and from < to -> minute >= from and minute < to
        {from, to} when is_integer(from) and is_integer(to) and from > to -> minute >= from or minute < to
        _ -> true
      end

    day_ok and time_ok
  end

  # how many minutes from now the next active time of one of the alerts starts or ends (nil = none of them has times)
  defp minutes_to_change(alerts, clock) do
    minute = clock.hour * 60 + clock.minute

    alerts
    |> Enum.flat_map(fn %{data: data} ->
      times = if is_integer(data["from"]) and is_integer(data["to"]), do: [data["from"], data["to"]], else: []
      if data["we"] == true, do: [0 | times], else: times
    end)
    |> Enum.map(&(Integer.mod(&1 - minute - 1, 1440) + 1))
    |> Enum.min(fn -> nil end)
  end

  # Looks again shortly after that moment. One waiting task per map and moment; a task whose moment is no longer the
  # next one does nothing. After a server start the first look of the map sets it up again.
  defp wake_at_next_change(map_id, alerts, clock) do
    case minutes_to_change(alerts, clock) do
      nil ->
        :ok

      wait ->
        due = div(DateTime.to_unix(clock), 60) + wait

        if lookup({:alert_wake, map_id}) != {:ok, due} do
          insert({{:alert_wake, map_id}, due})
          ms = wait * 60_000 - clock.second * 1_000 + 2_000

          Task.start(fn ->
            Process.sleep(ms)

            if lookup({:alert_wake, map_id}) == {:ok, due} do
              :ets.delete(@ets, {:alert_wake, map_id})
              look_soon(map_id, [])
            end
          end)
        end

        :ok
    end
  rescue
    _ -> :ok
  end

  # %{{alert id, solar system id} => extra words | nil} and the chain it was found in
  defp find(map_id, alerts) do
    chain = chain(map_id)
    home_ids = Enum.map(chain.homes, &elem(&1, 0))

    hubs = alerts |> hubs_of() |> Map.put(:sigs, sigs_of(chain, alerts))

    found =
      for alert <- alerts,
          base = reach(chain, starts(alert, home_ids), min_size(alert), min_life(alert)),
          {sys, _parent} <- base,
          parents = if(sys in home_ids, do: parents_for(chain, alert, home_ids, sys), else: base),
          Map.has_key?(parents, sys),
          within?(alert, parents, sys),
          {:ok, extra} <- [fits(alert, sys, hubs)],
          into: %{} do
        {{alert.id, sys}, extra}
      end

    {found, chain}
  end

  # {system of interest, jumps} => %{system => jumps from it}, for the k-space alerts
  defp hubs_of(alerts) do
    alerts
    |> Enum.filter(&(&1.kind == "hub"))
    |> Enum.map(&{&1.data["id"], &1.data["jumps"]})
    |> Enum.uniq()
    |> Map.new(fn {id, jumps} = key -> {key, near(id, jumps)} end)
  end

  # %{system => [{signature code, its name, its group}]}: every signature in the chain's systems, read only when one
  # of the alerts is about signatures
  defp sigs_of(chain, alerts) do
    if Enum.any?(alerts, &(&1.kind == "sig")) do
      solar_of = Map.new(chain.sys, fn {solar, system} -> {system.id, solar} end)

      solar_of
      |> Map.keys()
      |> WandererApp.Api.MapSystemSignature.by_system_ids!()
      |> Enum.filter(&(&1.deleted != true and is_binary(&1.eve_id)))
      |> Enum.group_by(&Map.get(solar_of, &1.system_id), &{&1.eve_id, &1.name || "", &1.group || ""})
    else
      %{}
    end
  rescue
    e ->
      Logger.error("[AllianceAlerts] signatures not read: #{inspect(e, limit: 5)}")
      %{}
  end

  # the signatures whose name or group holds the typed text (capital letters do not matter): [{code, what it is}]
  defp sig_hits(sigs, text) when is_binary(text) do
    key = String.downcase(text)

    sigs
    |> Enum.filter(fn {_code, name, group} ->
      String.contains?(String.downcase(name), key) or String.contains?(String.downcase(group), key)
    end)
    |> Enum.sort()
    |> Enum.take(@max_sites)
    |> Enum.map(fn {code, name, group} -> {code, String.slice(if(name != "", do: name, else: group), 0, 60)} end)
  end

  defp sig_hits(_sigs, _text), do: []

  defp starts(%{data: %{"home" => home}}, home_ids) when is_integer(home),
    do: if(home in home_ids, do: [home], else: home_ids)

  defp starts(_alert, home_ids), do: home_ids

  # how the system was reached (%{id => the system before it}). A Home is reached only from the OTHER Homes: with
  # none left to start from it is not reached at all
  defp parents_for(chain, alert, home_ids, sys) do
    all = starts(alert, home_ids)

    case if(sys in home_ids, do: all -- [sys], else: all) do
      [] when home_ids != [] -> %{}
      from -> reach(chain, from, min_size(alert), min_life(alert))
    end
  end

  defp within?(%{data: %{"hops" => hops}}, parents, sys) when is_integer(hops) and hops > 0,
    do: length(path(parents, sys)) - 1 <= hops

  defp within?(_alert, _parents, _sys), do: true

  defp min_size(%{data: %{"size" => size}}) when is_integer(size), do: size
  defp min_size(_alert), do: 0

  # {the lowest time rank, the highest mass state} every connection of the route may have
  defp min_life(%{data: data}), do: {Map.get(@life_need, data["life"], 0), Map.get(@mass_max, data["mass"], @mass_any)}
  defp min_life(_alert), do: {0, @mass_any}

  defp fits(%{kind: "system", data: %{"id" => id}}, sys, _hubs), do: if(id == sys, do: {:ok, nil}, else: :no)

  defp fits(%{kind: "desc", data: data}, sys, _hubs) do
    with %{class_title: class} = info <- info(sys),
         true <- class == data["class"],
         true <- data["effect"] == "any" or (info.effect_name || "none") == data["effect"],
         true <- data["statics"] -- dests_of(info.statics) == [] do
      {:ok, nil}
    else
      _ -> :no
    end
  end

  defp fits(%{kind: "hub", data: %{"id" => id, "jumps" => jumps, "name" => name}}, sys, hubs) do
    with %{system_class: class} when class in @kspace_classes <- info(sys),
         n when is_integer(n) <- hubs |> Map.get({id, jumps}, %{}) |> Map.get(sys) do
      {:ok, if(n == 0, do: nil, else: "#{n} #{if n == 1, do: "jump", else: "jumps"} from #{name}")}
    else
      _ -> :no
    end
  end

  defp fits(%{kind: "sig", data: data}, sys, hubs) do
    with %{} = info <- info(sys),
         true <- sig_class?(data["class"], info),
         true <- data["effect"] in [nil, "any"] or (Map.get(info, :effect_name) || "none") == data["effect"],
         [_ | _] = hits <- hubs |> Map.get(:sigs, %{}) |> Map.get(sys, []) |> sig_hits(data["sig"]) do
      {:ok, {:sigs, hits}}
    else
      _ -> :no
    end
  end

  defp fits(_, _, _), do: :no

  # "any" = any wormhole system, "kspace" = any k-space system, else that class
  defp sig_class?("kspace", info), do: Map.get(info, :system_class) in @kspace_classes
  defp sig_class?(class, info) when class in [nil, "any"], do: Map.get(info, :system_class) not in @kspace_classes
  defp sig_class?(class, info), do: Map.get(info, :class_title) == class

  # ---------------------------------------------------------------------------------------------------------
  # the chain

  # %{sys: %{id => map system}, adj: %{id => [{id, ship size of the connection, its time rank}]}, homes: [{id, word}]}
  defp chain(map_id) do
    systems =
      map_id
      |> WandererApp.Map.list_systems!()
      |> Enum.filter(&(Map.get(&1, :visible) != false))
      |> Map.new(&{&1.solar_system_id, &1})

    adj =
      map_id
      |> WandererApp.Map.list_connections!()
      |> Enum.reduce(%{}, fn c, acc ->
        a = c.solar_system_source
        b = c.solar_system_target

        # a stargate lets every ship through
        gate? = Map.get(c, :type) == @gate_type
        size = if gate?, do: 4, else: Map.get(c, :ship_size_type) || @default_size
        life = if gate?, do: @life_long, else: Map.get(@life_rank, Map.get(c, :time_status), @life_long)
        mass = if gate?, do: 0, else: Map.get(c, :mass_status) || 0

        if Map.has_key?(systems, a) and Map.has_key?(systems, b) do
          acc
          |> Map.update(a, [{b, size, life, mass}], &[{b, size, life, mass} | &1])
          |> Map.update(b, [{a, size, life, mass}], &[{a, size, life, mass} | &1])
        else
          acc
        end
      end)

    homes =
      systems
      |> Map.values()
      |> Enum.filter(&home?/1)
      |> Enum.map(&{&1.solar_system_id, home_word(&1)})
      |> Enum.sort()

    %{sys: systems, adj: adj, homes: homes}
  rescue
    _ -> %{sys: %{}, adj: %{}, homes: []}
  end

  defp labels_of(system) do
    case Jason.decode(Map.get(system, :labels) || "") do
      {:ok, %{} = o} -> o
      _ -> %{}
    end
  end

  defp home?(system) do
    labels = labels_of(system)
    (is_list(labels["labels"]) and @home_label in labels["labels"]) or Map.get(system, :status) == @home_status
  end

  defp home_word(system) do
    case labels_of(system)[@home_name_key] do
      word when is_binary(word) and word != "" -> "#{word} (#{sys_name(system.solar_system_id)})"
      _ -> sys_name(system.solar_system_id)
    end
  end

  # "WORD home chain (J123456)" for a Home with its own word, "J123456 home chain" without one
  defp chain_word(word, sys), do: if(word == sys, do: "#{sys} home chain", else: "#{String.replace_suffix(word, " (#{sys})", "")} home chain (#{sys})")

  # every system that can be reached from the starts over connections that allow ships of `size` or bigger and
  # have a time rank of `life` or more:
  # %{id => the system it was reached from | nil}. No start at all (a map without a Home) = every visible system.
  defp reach(%{sys: systems}, [], _size, _life), do: Map.new(systems, fn {id, _} -> {id, nil} end)

  defp reach(%{adj: adj, sys: systems}, starts, size, life) do
    starts = Enum.filter(starts, &Map.has_key?(systems, &1))
    walk(starts, adj, {size, life}, Map.new(starts, &{&1, nil}))
  end

  defp walk([], _adj, _need, seen), do: seen

  defp walk([id | rest], adj, {size, {life, mass}} = need, seen) do
    {next, seen} =
      adj
      |> Map.get(id, [])
      |> Enum.reduce({[], seen}, fn {n, conn_size, conn_life, conn_mass}, {next, seen} ->
        if conn_size < size or conn_life < life or conn_mass > mass or Map.has_key?(seen, n),
          do: {next, seen},
          else: {[n | next], Map.put(seen, n, id)}
      end)

    walk(rest ++ Enum.reverse(next), adj, need, seen)
  end

  defp path(parents, id, acc \\ []) do
    case Map.get(parents, id) do
      nil -> [id | acc]
      parent when length(acc) < 60 -> path(parents, parent, [id | acc])
      _ -> [id | acc]
    end
  end

  # ---------------------------------------------------------------------------------------------------------
  # EVE's own data (read once)

  defp all_systems do
    case WandererApp.Api.MapSolarSystem.read() do
      {:ok, systems} -> systems
      _ -> []
    end
  end

  defp info(id) do
    case WandererApp.CachedInfo.get_system_static_info(id) do
      {:ok, %{} = info} -> info
      _ -> nil
    end
  rescue
    _ -> nil
  end

  defp sys_name(id) do
    case info(id) do
      %{solar_system_name: name} when is_binary(name) -> name
      _ -> "#{id}"
    end
  end

  # name in small letters => {id, name, class number}
  defp names do
    case :persistent_term.get({__MODULE__, :names}, nil) do
      nil ->
        map = Map.new(all_systems(), &{String.downcase(&1.solar_system_name), {&1.solar_system_id, &1.solar_system_name, &1.system_class}})
        if map_size(map) > 0, do: :persistent_term.put({__MODULE__, :names}, map)
        map

      map ->
        map
    end
  end

  # the system a person means by a typed name; a wormhole system's number alone ("123456") finds "J123456"
  defp by_name(text) do
    key = text |> String.trim() |> String.downcase()
    all = names()
    Map.get(all, key) || if(key =~ ~r/^[0-9]{6}$/, do: Map.get(all, "j" <> key))
  end

  # what kind of system it is, in a few words (shown under the name box of the window)
  defp detail(id) do
    case info(id) do
      %{system_class: class} = i when class in @kspace_classes ->
        [[@kspace_words[class], i.security] |> Enum.filter(&is_binary/1) |> Enum.join(" "), i.region_name]
        |> Enum.filter(&(is_binary(&1) and &1 != ""))
        |> Enum.join(", ")

      %{} = i ->
        codes = code_dests()

        statics =
          i.statics
          |> List.wrap()
          |> Enum.map(fn code ->
            case codes |> Map.get(code, []) |> List.wrap() do
              [] -> "#{code}"
              dests -> "#{code} to #{Enum.map_join(dests, " / ", &dest_word/1)}"
            end
          end)

        statics_text =
          case statics do
            [] -> nil
            [one] -> "static #{one}"
            many -> "statics #{Enum.join(Enum.drop(many, -1), ", ")} and #{List.last(many)}"
          end

        effect = if i.effect_name in [nil, ""], do: "no effect", else: i.effect_name

        [
          i.class_title,
          if(i.class_title in @desc_classes, do: effect, else: i.region_name),
          statics_text,
          if(Map.get(i, :is_shattered) == true, do: "shattered")
        ]
        |> Enum.filter(&(is_binary(&1) and &1 != ""))
        |> Enum.join(", ")

      _ ->
        ""
    end
  rescue
    _ -> ""
  end

  # wormhole code => where it leads (["c2"], ["hs"] ...)
  defp code_dests do
    case :persistent_term.get({__MODULE__, :codes}, nil) do
      nil ->
        map =
          case WandererApp.CachedInfo.get_wormhole_types() do
            {:ok, types} when is_list(types) -> Map.new(types, &{&1.name, &1.dest || []})
            _ -> %{}
          end

        if map_size(map) > 0, do: :persistent_term.put({__MODULE__, :codes}, map)
        map

      map ->
        map
    end
  end

  defp dests_of(statics) when is_list(statics) do
    codes = code_dests()
    statics |> Enum.flat_map(&List.wrap(Map.get(codes, &1, []))) |> Enum.uniq() |> Enum.sort()
  end

  defp dests_of(_), do: []

  defp gates do
    case :persistent_term.get({__MODULE__, :gates}, nil) do
      nil ->
        map =
          case WandererApp.CachedInfo.get_solar_system_jumps() do
            {:ok, jumps} when is_list(jumps) ->
              Enum.reduce(jumps, %{}, fn j, acc ->
                a = j.from_solar_system_id
                b = j.to_solar_system_id
                acc |> Map.update(a, [b], &[b | &1]) |> Map.update(b, [a], &[a | &1])
              end)

            _ ->
              %{}
          end

        if map_size(map) > 0, do: :persistent_term.put({__MODULE__, :gates}, map)
        map

      map ->
        map
    end
  end

  # every system at most `depth` stargate jumps from `id`: %{id => jumps}
  defp near(id, depth) do
    adj = gates()

    Enum.reduce(1..max(depth, 0)//1, {[id], %{id => 0}}, fn n, {edge, seen} ->
      Enum.reduce(edge, {[], seen}, fn sys, {next, seen} ->
        adj
        |> Map.get(sys, [])
        |> Enum.reduce({next, seen}, fn to, {next, seen} ->
          if Map.has_key?(seen, to), do: {next, seen}, else: {[to | next], Map.put(seen, to, n)}
        end)
      end)
    end)
    |> elem(1)
  end

  # ---------------------------------------------------------------------------------------------------------
  # checking what the window sends

  defp clean(%{"kind" => "system", "name" => name} = p) when is_binary(name) do
    case by_name(name) do
      {_id, real, class} when class in @kspace_classes ->
        {:error, "#{real} is a k-space system. Use \"K-Space proximity\" for it."}

      {id, real, _class} ->
        {:ok, "system", %{"id" => id, "name" => real, "home" => home_of(p)}}
      nil -> {:error, "There is no system called \"#{String.slice(String.trim(name), 0, 30)}\"."}
    end
  end

  defp clean(%{"kind" => "desc", "class" => class} = p) when class in @desc_classes do
    effect = if is_binary(p["effect"]) and p["effect"] != "", do: p["effect"], else: "any"
    statics = p["statics"] |> List.wrap() |> Enum.filter(&is_binary/1) |> Enum.uniq() |> Enum.sort()

    fits =
      Enum.any?(options(), fn [c, e, dests, _n] ->
        c == class and (effect == "any" or e == effect) and statics -- dests == []
      end)

    if fits,
      do: {:ok, "desc", %{"class" => class, "effect" => effect, "statics" => statics, "home" => home_of(p)}},
      else: {:error, "No wormhole system fits that description."}
  end

  defp clean(%{"kind" => "hub", "name" => name} = p) when is_binary(name) do
    jumps =
      case Integer.parse(num_text(p["jumps"])) do
        {n, _} -> n
        _ -> 0
      end

    case by_name(name) do
      {id, real, class} when class in @kspace_classes ->
        if jumps in 1..@max_jumps,
          do: {:ok, "hub", %{"id" => id, "name" => real, "jumps" => jumps, "size" => size_of(p), "home" => home_of(p)}},
          else: {:error, "The number of jumps must be 1 to #{@max_jumps}."}

      {_, real, _} ->
        {:error, "#{real} has no stargates, so jumps to it cannot be counted."}

      nil ->
        {:error, "There is no system called \"#{String.slice(String.trim(name), 0, 30)}\"."}
    end
  end

  defp clean(%{"kind" => "sig", "sig" => sig} = p) when is_binary(sig) do
    word =
      sig
      |> String.replace(~r/[<>{}`*_~|\\]/, " ")
      |> String.replace(~r/\s+/, " ")
      |> String.trim()
      |> String.slice(0, @max_sig)

    class = if p["class"] in ["kspace" | @desc_classes], do: p["class"], else: "any"
    effect = if is_binary(p["effect"]) and p["effect"] != "" and class != "kspace", do: p["effect"], else: "any"

    hops =
      case Integer.parse(num_text(p["hops"])) do
        {n, ""} -> n
        _ -> 0
      end

    exists =
      (class in ["any", "kspace"] and effect == "any") or
        Enum.any?(options(), fn [c, e, _dests, _n] -> (class == "any" or c == class) and (effect == "any" or e == effect) end)

    cond do
      String.length(word) < 3 -> {:error, "Type at least 3 letters of the signature's name."}
      hops not in 1..@max_hops -> {:error, "Pick the number of wormhole connections from Home."}
      not exists -> {:error, "No wormhole system has that class and effect."}
      true -> {:ok, "sig", %{"sig" => word, "class" => class, "effect" => effect, "home" => home_of(p)}}
    end
  end

  defp clean(_), do: {:error, "The alert could not be saved."}

  # whether the system found gets the mark everyone sees
  defp with_mark(data, %{"mark" => mark}) when is_boolean(mark), do: Map.put(data, "mark", mark)
  defp with_mark(data, _params), do: data

  defp mark?(%{data: %{"mark" => mark}}) when is_boolean(mark), do: mark
  defp mark?(%{kind: kind}), do: kind != "sig"

  # a number the window sent, as text; anything that is not a number or a text counts as nothing
  defp num_text(v) when is_integer(v) or is_binary(v), do: "#{v}"
  defp num_text(_), do: ""

  defp home_of(p) do
    case Integer.parse(num_text(p["home"])) do
      {id, ""} -> id
      _ -> nil
    end
  end

  defp size_of(p) do
    case Integer.parse(num_text(p["size"])) do
      {size, ""} when size in 1..4 -> size
      _ -> 0
    end
  end

  # the smallest ship size every connection must allow, for the kinds that do not carry it already
  defp with_size(%{"size" => _} = data, _params), do: data

  defp with_size(data, params) do
    case size_of(params) do
      0 -> data
      size -> Map.put(data, "size", size)
    end
  end

  # a named system that is the Home of the very home chain it should be found in can never be found
  defp not_own_home("system", %{"id" => id, "home" => id}) when is_integer(id),
    do: {:error, "You cannot get an alert for a home chain's own Home."}

  defp not_own_home(_kind, _data), do: :ok

  defp with_hops(data, params) do
    case Integer.parse(num_text(params["hops"])) do
      {hops, ""} when hops in 1..@max_hops -> Map.put(data, "hops", hops)
      _ -> data
    end
  end

  # a person has one alert for a named system, whatever else is asked of the route
  defp one_per_system(existing, "system", %{"id" => id, "name" => name}) do
    case Enum.find(existing, &(&1.kind == "system" and &1.data["id"] == id)) do
      %{id: old} -> {:clash, old, name}
      _ -> :ok
    end
  end

  defp one_per_system(_existing, _kind, _data), do: :ok

  defp with_mass(data, params) do
    case Integer.parse(num_text(params["mass"])) do
      {mass, ""} when is_map_key(@mass_max, mass) -> Map.put(data, "mass", mass)
      _ -> data
    end
  end

  defp with_life(data, params) do
    case Integer.parse(num_text(params["life"])) do
      {life, ""} when is_map_key(@life_need, life) -> Map.put(data, "life", life)
      _ -> data
    end
  end

  # the times of day the alert is active between (minutes from 00:00, EVE time) and "only at the weekend"
  defp with_times(data, params) do
    data = if params["we"] == true, do: Map.put(data, "we", true), else: data

    case {day_minute(params["from"]), day_minute(params["to"])} do
      {from, to} when is_integer(from) and is_integer(to) and from != to -> data |> Map.put("from", from) |> Map.put("to", to)
      _ -> data
    end
  end

  defp times_differ(params) do
    case {day_minute(params["from"]), day_minute(params["to"])} do
      {same, same} when is_integer(same) -> {:error, "The two times must be different."}
      _ -> :ok
    end
  end

  defp day_minute(value) do
    case Integer.parse(num_text(value)) do
      {minute, ""} when minute in 0..1439 -> minute
      _ -> nil
    end
  end

  # the person's own few words about why they want it (kept free of the marks the hover text uses)
  defp with_note(data, %{"note" => text}) when is_binary(text) do
    note =
      text
      |> String.replace(~r/[<>{}]/, " ")
      |> String.replace(~r/\s+/, " ")
      |> String.trim()
      |> String.slice(0, @max_note)

    if note == "", do: data, else: Map.put(data, "note", note)
  end

  defp with_note(data, _params), do: data

  defp note(%{data: %{"note" => text}}) when is_binary(text), do: text
  defp note(_alert), do: ""

  defp clean_by(by) when is_binary(by), do: by |> String.trim() |> String.slice(0, 60)
  defp clean_by(_), do: ""

  # ---------------------------------------------------------------------------------------------------------
  # words

  @doc "The alert in words (what the list, the mark and the Discord message say)."
  def text(%{data: data} = alert) when is_map(data), do: words(alert) <> route_text(alert) <> hops_text(alert)
  def text(_), do: "Alert"

  defp hops_text(%{data: %{"hops" => 1}}), do: ", 1 wormhole connection from Home"

  defp hops_text(%{data: %{"hops" => hops}}) when is_integer(hops),
    do: ", up to #{hops} wormhole connections from Home"

  defp hops_text(_alert), do: ""

  # what every connection of the route from Home must be
  defp route_text(%{data: data}) do
    size = size_need(data["size"])

    life = if @life_words[data["life"]], do: "with #{@life_words[data["life"]]}"

    case Enum.reject([size, life, @mass_words[data["mass"]]], &is_nil/1) do
      [] -> ""
      [one] -> ", every connection #{one}"
      many -> ", every connection #{Enum.join(Enum.drop(many, -1), ", ")} and #{List.last(many)}"
    end
  end

  # the smallest ship size an alert asks of every connection, in words (nil = any size)
  defp size_need(size) do
    case @size_words[size] do
      nil -> nil
      "Capital" -> "Capital size"
      word -> "#{word} size or bigger"
    end
  end

  defp words(%{kind: "system", data: %{"name" => name}}), do: "System #{name}"

  defp words(%{kind: "desc", data: %{"class" => class, "effect" => effect, "statics" => statics}}) do
    effect_text =
      case effect do
        "any" -> "any effect"
        "none" -> "no effect"
        name -> name
      end

    statics_text =
      case Enum.map(statics, &dest_word/1) do
        [] -> "any statics"
        [one] -> "a static to #{one}"
        many -> "statics to #{Enum.join(Enum.drop(many, -1), ", ")} and #{List.last(many)}"
      end

    "#{class}, #{effect_text}, #{statics_text}"
  end

  defp words(%{kind: "hub", data: %{"name" => name, "jumps" => jumps}}),
    do: "K-space up to #{jumps} gate #{if jumps == 1, do: "jump", else: "jumps"} from #{name}"

  defp words(%{kind: "sig", data: %{"sig" => sig} = data}) do
    where =
      case {data["class"], data["effect"]} do
        {"kspace", _effect} -> "a k-space system"
        {class, effect} when class in [nil, "any"] and effect in [nil, "any"] -> "any wormhole system"
        {class, "none"} when class in [nil, "any"] -> "a wormhole system with no effect"
        {class, effect} when class in [nil, "any"] -> "a #{effect} system"
        {class, effect} when effect in [nil, "any"] -> "a #{class}"
        {class, "none"} -> "a #{class} with no effect"
        {class, effect} -> "a #{class} #{effect}"
      end

    "Signature \"#{sig}\" in #{where}"
  end

  defp words(_), do: "Alert"

  defp dest_word("hs"), do: "high-sec"
  defp dest_word("ls"), do: "low-sec"
  defp dest_word("ns"), do: "null-sec"
  defp dest_word(other), do: String.upcase("#{other}")

  defp view(alert),
    do: %{
      id: alert.id,
      kind: alert.kind,
      text: text(alert),
      note: note(alert),
      on: alert.data["off"] != true,
      data: Map.drop(alert.data, ["off"]),
      home: if(is_integer(alert.data["home"]), do: "#{alert.data["home"]}", else: nil)
    }

  defp build_marks(found, alerts) do
    by_id = Map.new(alerts, &{&1.id, &1})

    found
    |> Map.keys()
    |> Enum.sort()
    |> Enum.group_by(&elem(&1, 1), &elem(&1, 0))
    |> Enum.map(fn {sys, ids} ->
      # only the alerts whose owner wants the mark
      wants =
        ids
        |> Enum.map(&by_id[&1])
        |> Enum.reject(&(is_nil(&1) or not mark?(&1)))
        |> Enum.map(&%{by: &1.by, text: text(&1), note: note(&1), kind: &1.kind})

      %{sys: "#{sys}", wants: wants}
    end)
    |> Enum.reject(&(&1.wants == []))
    |> Enum.sort_by(& &1.sys)
  end

  # ---------------------------------------------------------------------------------------------------------
  # Discord

  defp sender_state(map_id) do
    cond do
      not WandererApp.Env.webhooks_enabled?() -> "off"
      webhook(map_id) == :none -> "none"
      true -> "ok"
    end
  rescue
    _ -> "none"
  end

  defp webhook(map_id) do
    case WandererApp.Api.MapDiscordNotification.by_map(map_id, load: [:webhook_url]) do
      {:ok, %{webhook_url: url}} when is_binary(url) and url != "" -> {:ok, url}
      _ -> :none
    end
  rescue
    _ -> :none
  end

  defp send_all(map_id, new, alerts, chain, character_id) do
    by_id = Map.new(alerts, &{&1.id, &1})
    who = finder(character_id)
    home_ids = Enum.map(chain.homes, &elem(&1, 0))
    words = Map.new(chain.homes)

    new
    |> Enum.group_by(fn {{alert_id, _}, _} -> by_id[alert_id] && by_id[alert_id].user_id end)
    |> Enum.each(fn
      {nil, _} ->
        :ok

      {user_id, finds} ->
        blocks =
          Enum.map(finds, fn {{alert_id, sys}, extra} ->
            alert = by_id[alert_id]
            parents = parents_for(chain, alert, home_ids, sys)
            names = parents |> path(sys) |> Enum.map(&Map.get(words, &1, sys_name(&1)))

            [
              "**Alert:** #{text(alert)}",
              if(note(alert) != "", do: "**Info:** #{note(alert)}"),
              "**Found:** #{sys_name(sys)}#{extra_text(extra)}",
              if(length(names) > 1, do: "**Chain:** #{Enum.join(names, " > ")}"),
              if(who, do: "**Found by:** #{who}")
            ]
            |> Enum.reject(&is_nil/1)
            |> Enum.join("\n")
          end)

        case discord_get(user_id) do
          "" ->
            :ok

          discord ->
            body = Enum.join(["**My system alerts**" | blocks], "\n\n")

            case post(map_id, discord, body) do
              :ok -> :ok
              {:error, reason} -> Logger.warning("[AllianceAlerts] Discord message not sent: #{reason}")
            end
        end
    end)
  end

  defp extra_text(nil), do: ""

  defp extra_text({:sigs, sites}),
    do: " (" <> Enum.map_join(sites, ", ", fn {code, name} -> String.trim("#{code} #{name}") end) <> ")"

  defp extra_text(text), do: " (#{text})"

  # finds that fitted at the last look, do not fit now, and were pinged less than an hour ago (the alert is still
  # there and switched on)
  defp pinged_and_gone(had, now_set, alerts) do
    ids = MapSet.new(alerts, & &1.id)
    t = now()

    had
    |> MapSet.difference(now_set)
    |> Enum.filter(fn {alert_id, sys} ->
      MapSet.member?(ids, alert_id) and match?({:ok, at} when t - at < @unfit_ms, lookup({:alert_sent, alert_id, sys}))
    end)
  end

  # one second message per person for the finds that stopped fitting because a connection of the route changed.
  # A find that left for any other reason (the system or a connection is gone) gets none.
  defp send_unfit(map_id, gone, alerts, chain) do
    by_id = Map.new(alerts, &{&1.id, &1})
    home_ids = Enum.map(chain.homes, &elem(&1, 0))
    words = Map.new(chain.homes)
    hubs = alerts |> hubs_of() |> Map.put(:sigs, sigs_of(chain, alerts))

    gone
    |> Enum.flat_map(fn {alert_id, sys} ->
      alert = by_id[alert_id]

      case why_unfit(chain, alert, home_ids, sys, hubs, words) do
        [] ->
          []

        lines ->
          # so that it pings again at once when it fits again, and never sends this message twice
          :ets.delete(@ets, {:alert_sent, alert_id, sys})
          [{alert, lines}]
      end
    end)
    |> Enum.group_by(fn {alert, _lines} -> alert.user_id end)
    |> Enum.each(fn {user_id, list} ->
      case discord_get(user_id) do
        "" ->
          :ok

        discord ->
          blocks =
            Enum.map(list, fn {alert, lines} ->
              "Your System Alert (#{text(alert)}) no longer meets your criteria!\n```diff\n" <>
                Enum.map_join(lines, "\n", &("- " <> &1)) <> "\n```"
            end)

          case post(map_id, discord, Enum.join(["**My system alerts**" | blocks], "\n\n")) do
            :ok -> :ok
            {:error, reason} -> Logger.warning("[AllianceAlerts] Discord message not sent: #{reason}")
          end
      end
    end)
  end

  # what changed, one line per connection of the route from Home that no longer allows what the alert asks
  # ([] = the find did not leave because of that)
  defp why_unfit(chain, alert, home_ids, sys, hubs, words) do
    all = starts(alert, home_ids)

    loose =
      case if(sys in home_ids, do: all -- [sys], else: all) do
        [] when home_ids != [] -> %{}
        from -> reach(chain, from, 0, {0, @mass_any})
      end

    with true <- Map.has_key?(chain.sys, sys),
         true <- Map.has_key?(loose, sys),
         {:ok, _} <- fits(alert, sys, hubs) do
      size = min_size(alert)
      {life, mass} = min_life(alert)

      loose
      |> path(sys)
      |> Enum.chunk_every(2, 1, :discard)
      |> Enum.flat_map(fn [a, b] ->
        conns = for {^b, s, l, m} <- Map.get(chain.adj, a, []), do: {s, l, m}

        if conns == [] or Enum.any?(conns, fn {s, l, m} -> s >= size and l >= life and m <= mass end) do
          []
        else
          {s, l, m} = hd(conns)
          name = "Connection #{Map.get(words, a, sys_name(a))} > #{Map.get(words, b, sys_name(b))}"

          [
            if(s < size, do: "#{name} is now #{@size_now[s]} size (your alert needs #{size_need(size)})"),
            if(l < life, do: "#{name} #{@life_now[l]} (your alert needs #{@life_words[alert.data["life"]]})"),
            if(m > mass, do: "#{name} is now #{@mass_now[m]} (your alert needs #{@mass_words[alert.data["mass"]]})")
          ]
          |> Enum.reject(&is_nil/1)
        end
      end)
    else
      _ -> []
    end
  end

  defp finder(nil), do: nil

  defp finder(character_id) do
    case WandererApp.Character.get_character(character_id) do
      {:ok, %{name: name}} when is_binary(name) -> name
      _ -> nil
    end
  rescue
    _ -> nil
  end

  # one message that pings only this person; one more try after Discord's own "slow down"
  defp post(map_id, discord, text, tries \\ 2) do
    with true <- WandererApp.Env.webhooks_enabled?() || {:error, "switched off on this server"},
         {:ok, url} <- webhook(map_id) do
      body = %{
        "content" => String.slice("<@#{discord}> " <> text, 0, @max_content),
        "allowed_mentions" => %{"users" => [discord]}
      }

      case WandererApp.ExternalEvents.Discord.HttpClient.post(url, body) do
        {:ok, status, _headers} when status in 200..299 ->
          :ok

        {:ok, 429, headers} when tries > 1 ->
          wait_and_retry(map_id, discord, text, tries, headers, nil)

        {:ok, 429, headers, resp} when tries > 1 ->
          wait_and_retry(map_id, discord, text, tries, headers, resp)

        {:ok, 404, _headers} ->
          {:error, "the map's webhook no longer exists"}

        {:ok, status, _headers} ->
          {:error, "answer #{status}"}

        {:ok, status, _headers, _body} ->
          {:error, "answer #{status}"}

        {:error, _} ->
          {:error, "no connection"}
      end
    else
      :none -> {:error, "the map has no webhook"}
      {:error, reason} -> {:error, reason}
    end
  rescue
    _ -> {:error, "no connection"}
  end

  defp wait_and_retry(map_id, discord, text, tries, headers, resp) do
    ms = WandererApp.ExternalEvents.Discord.HttpClient.retry_after_ms(headers, resp)
    Process.sleep(min(ms, 10_000))
    post(map_id, discord, text, tries - 1)
  end

  defp sent_lately?({alert_id, sys}) do
    key = {:alert_sent, alert_id, sys}
    t = now()

    case lookup(key) do
      {:ok, at} when t - at < @resend_ms ->
        true

      _ ->
        insert({key, t})
        false
    end
  end

  # ---------------------------------------------------------------------------------------------------------
  # the database and its cache

  defp mine(user_id, map_id), do: map_id |> alerts_for() |> Enum.filter(&(&1.user_id == user_id))

  defp alerts_for(map_id) do
    case lookup({:alerts, map_id}) do
      {:ok, list} ->
        list

      :none ->
        list = read_alerts(map_id)
        insert({{:alerts, map_id}, list})
        list
    end
  end

  defp drop_cache(map_id) do
    :ets.delete(@ets, {:alerts, map_id})
  rescue
    _ -> :ok
  end

  defp read_alerts(map_id) do
    with :ok <- ensure_tables(),
         {:ok, map} <- Ecto.UUID.dump(map_id),
         {:ok, %{rows: rows}} <-
           Repo.query("SELECT id, user_id, by_name, kind, data FROM al_alerts WHERE map_id = $1 ORDER BY id", [map]) do
      Enum.flat_map(rows, fn [id, user, by, kind, data] ->
        with {:ok, user_id} <- Ecto.UUID.load(user),
             {:ok, %{} = data} <- Jason.decode(data) do
          [%{id: id, user_id: user_id, by: by, kind: kind, data: data}]
        else
          _ -> []
        end
      end)
    else
      _ -> []
    end
  rescue
    _ -> []
  end

  defp discord_write(user_id, id) do
    with :ok <- ensure_tables(),
         {:ok, user} <- Ecto.UUID.dump(user_id),
         {:ok, _} <-
           (if id == "" do
              Repo.query("DELETE FROM al_alert_users WHERE user_id = $1", [user])
            else
              Repo.query(
                "INSERT INTO al_alert_users (user_id, discord_id, updated_at) VALUES ($1, $2, now()) " <>
                  "ON CONFLICT (user_id) DO UPDATE SET discord_id = EXCLUDED.discord_id, updated_at = now()",
                [user, id]
              )
            end) do
      insert({{:alert_discord, user_id}, id})
      {:ok, id}
    else
      other -> failed("discord number", other)
    end
  end

  defp ensure_tables do
    case lookup(:alerts_table_ready) do
      {:ok, true} ->
        :ok

      _ ->
        with {:ok, _} <-
               Repo.query(
                 "CREATE TABLE IF NOT EXISTS al_alerts (id bigserial PRIMARY KEY, user_id uuid NOT NULL, " <>
                   "map_id uuid NOT NULL, by_name text NOT NULL DEFAULT '', kind text NOT NULL, data text NOT NULL, " <>
                   "created_at timestamp NOT NULL DEFAULT now())",
                 []
               ),
             {:ok, _} <- Repo.query("CREATE INDEX IF NOT EXISTS al_alerts_map_id ON al_alerts (map_id)", []),
             {:ok, _} <-
               Repo.query(
                 "CREATE TABLE IF NOT EXISTS al_alert_users (user_id uuid PRIMARY KEY, discord_id text NOT NULL, " <>
                   "updated_at timestamp NOT NULL DEFAULT now())",
                 []
               ) do
          insert({:alerts_table_ready, true})
          :ok
        else
          {:error, reason} ->
            Logger.warning("[AllianceAlerts] tables not made: #{inspect(reason)}")
            {:error, reason}
        end
    end
  rescue
    e -> {:error, Exception.message(e)}
  end

  defp failed(what, reason) do
    Logger.warning("[AllianceAlerts] #{what} failed: #{inspect(reason, limit: 5)}")
    {:error, "That did not work. Please try again."}
  end

  defp now, do: System.system_time(:millisecond)

  defp lookup(key) do
    case :ets.lookup(@ets, key) do
      [{_, value}] -> {:ok, value}
      _ -> :none
    end
  rescue
    _ -> :none
  end

  defp insert(row) do
    :ets.insert(@ets, row)
  rescue
    _ -> false
  end
end
