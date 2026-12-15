defmodule WandererApp.Server.AllianceTraining do
  @moduledoc false
  # Alliance Map theme — training marks on the portraits (14 Dec 2026).
  #
  # For the characters whose login has the three permissions below (on the assets EVE app, config "assets_scope"):
  #   - whether the character is training: the end of its skill queue, read from EVE
  #   - whether it is in its training clone: the implants of the clone it is in now are the same set as the
  #     set its owner picked on the Characters page ("Training clones" window)
  #
  # EVE keeps its own answers for 120 seconds, so an online character is read again when its answer is a little
  # older than that, and only when someone asks (the map page asks once a minute). A character that went offline
  # is read once more a little over two minutes after it was first seen offline (a clone jump just before logging
  # off is caught then) and after that every 30 minutes.
  #
  # The picked set is kept in our OWN small database table al_training_clones (character_id, implants,
  # updated_at), made by this module the first time it is needed (no migration step). Everything else is in the
  # ETS table :al_assets (made by WandererApp.Server.AllianceKspaceStats), in memory only:
  #   {{:training, character_id}, %{queue_end: iso | nil, implants: [type_id] | nil, error: boolean}, at_ms}
  #   {{:training_busy, character_id}, started_ms}
  #   {{:training_off, character_id}, first_seen_offline_ms}
  #   {{:tclone, character_id}, [type_id] | :none}     - the picked set (sorted)
  #   {{:tclones, character_id}, [option], at_ms}      - the choices of the "Training clones" window, kept 2 minutes
  #   {{:implant, type_id}, %{name, bonus: [{attribute word, number}]}}
  #   {:implant_attrs, %{dogma_attribute_id => attribute word}}
  #   {:tclone_table_ready, true}
  require Logger
  alias WandererApp.Repo

  @table :al_assets
  @esi "https://esi.evetech.net"
  @user_agent "AllianceMap/1.0 (Wanderer fork, EVE alliance wormhole map)"
  @scopes ["esi-skills.read_skillqueue.v1", "esi-clones.read_implants.v1", "esi-clones.read_clones.v1"]
  @eve_keep :timer.seconds(125)
  @off_wait :timer.seconds(130)
  @off_keep :timer.minutes(30)
  @err_keep :timer.seconds(60)
  @busy_max :timer.seconds(40)
  @choices_keep :timer.seconds(120)
  # EVE's names of the five attribute bonuses of an implant, in the order they are shown
  @attr_words [
    {"perceptionBonus", "Perception"},
    {"memoryBonus", "Memory"},
    {"willpowerBonus", "Willpower"},
    {"intelligenceBonus", "Intelligence"},
    {"charismaBonus", "Charisma"}
  ]
  @attr_ids [175, 176, 177, 178, 179]

  # ---------------------------------------------------------------------------------------------------------
  # public

  def permitted?(%{scopes: scopes}) when is_binary(scopes) do
    have = String.split(scopes, " ")
    Enum.all?(@scopes, &(&1 in have))
  end

  def permitted?(_), do: false

  @doc """
  {:ok, %{queue_end: iso | nil, implants: [type_id] | nil, error: boolean}} | :pending | :no_permission.
  An answer that is too old starts a new read in the background and still answers until the new one is there.
  """
  def state(%{id: character_id} = character, online?) do
    if permitted?(character) do
      now = now_ms()
      off_since = off_since(character_id, online?, now)

      case lookup({:training, character_id}) do
        {_, rec, at} ->
          if stale?(rec, at, online?, off_since, now), do: start_read(character)
          {:ok, rec}

        _ ->
          start_read(character)
          :pending
      end
    else
      :no_permission
    end
  end

  def state(_, _), do: :no_permission

  @doc "true when the implants of the clone the character is in now are the set picked as its training clone"
  def in_training_clone?(character_id, %{implants: implants}) when is_list(implants) do
    case picked(character_id) do
      set when is_list(set) -> set == implants
      _ -> false
    end
  end

  def in_training_clone?(_, _), do: false

  @doc "the picked set of a character: a sorted list of implant type ids, or nil when none is picked"
  def picked(character_id) when is_binary(character_id) do
    case lookup({:tclone, character_id}) do
      {_, :none} ->
        nil

      {_, set} when is_list(set) ->
        set

      _ ->
        set = read_db(character_id)
        safe_insert({{:tclone, character_id}, set || :none})
        set
    end
  end

  def picked(_), do: nil

  @doc "saves the picked set from a choice key (\"\" = none picked). Returns :ok | {:error, reason}"
  def set_picked(character_id, key) when is_binary(character_id) and is_binary(key) do
    set = set_of_key(key)

    with :ok <- ensure_table(),
         {:ok, uuid} <- Ecto.UUID.dump(character_id),
         {:ok, _} <- write_db(uuid, set) do
      safe_insert({{:tclone, character_id}, set || :none})
      :ok
    else
      :error -> {:error, :bad_character}
      {:error, reason} -> {:error, reason}
    end
  rescue
    e -> {:error, Exception.message(e)}
  end

  def set_picked(_, _), do: {:error, :bad_character}

  @doc """
  The choices of the "Training clones" window for one character, read from EVE now (kept 2 minutes):
  %{state: "ok" | "no_permission" | "error", picked: key, options: [%{key, label}]}.
  key = "" for none picked, else "s" and the sorted implant type ids joined with commas. training = the set
  gives a bonus to an attribute; home = the clone is in a system marked Home on a map of this server
  (those come first).
  """
  def choices(%{id: character_id} = character) do
    cond do
      not permitted?(character) ->
        %{state: "no_permission", picked: "", options: []}

      true ->
        options =
          case lookup({:tclones, character_id}) do
            {_, opts, at} ->
              if now_ms() - at < @choices_keep, do: opts, else: read_choices(character)

            _ ->
              read_choices(character)
          end

        picked_key = key_of_set(picked(character_id))

        case options do
          nil ->
            %{state: "error", picked: picked_key, options: earlier_option(picked_key, [])}

          opts ->
            %{state: "ok", picked: picked_key, options: opts ++ earlier_option(picked_key, opts)}
        end
    end
  rescue
    e ->
      Logger.warning("[AllianceTraining] clones not listed: #{Exception.message(e)}")
      %{state: "error", picked: "", options: []}
  end

  def choices(_), do: %{state: "no_permission", picked: "", options: []}

  def key_of_set(nil), do: ""
  def key_of_set(set) when is_list(set), do: "s" <> Enum.join(set, ",")

  def set_of_key("s" <> rest) do
    rest
    |> String.split(",", trim: true)
    |> Enum.flat_map(fn t ->
      case Integer.parse(t) do
        {n, ""} when n > 0 -> [n]
        _ -> []
      end
    end)
    |> Enum.uniq()
    |> Enum.sort()
    |> Enum.take(30)
  end

  def set_of_key(_), do: nil

  # ---------------------------------------------------------------------------------------------------------
  # the regular read: skill queue + the implants of the clone the character is in now

  defp off_since(character_id, true, _now) do
    :ets.delete(@table, {:training_off, character_id})
    nil
  rescue
    _ -> nil
  end

  defp off_since(character_id, _offline, now) do
    case lookup({:training_off, character_id}) do
      {_, since} ->
        since

      _ ->
        safe_insert({{:training_off, character_id}, now})
        now
    end
  end

  @doc false
  def stale?(%{error: true}, at, _online?, _off_since, now), do: now - at >= @err_keep
  def stale?(_rec, at, true, _off_since, now), do: now - at >= @eve_keep

  def stale?(_rec, at, _offline, off_since, now) when is_integer(off_since) do
    settle = off_since + @off_wait
    (at < settle and now >= settle) or now - at >= @off_keep
  end

  def stale?(_rec, at, _offline, _off_since, now), do: now - at >= @off_keep

  defp start_read(%{id: character_id, eve_id: eve_id, name: name}) do
    now = now_ms()

    case lookup({:training_busy, character_id}) do
      {_, started} when now - started < @busy_max ->
        :ok

      _ ->
        safe_insert({{:training_busy, character_id}, now})

        Task.start(fn ->
          try do
            {:ok, %{access_token: token}} = WandererApp.Character.get_character(character_id)
            opts = [access_token: token, character_id: character_id]

            with {:ok, queue} when is_list(queue) <- WandererApp.Esi.ApiClient.get_character_skillqueue(eve_id, opts),
                 {:ok, implants} when is_list(implants) <- WandererApp.Esi.ApiClient.get_character_implants(eve_id, opts) do
              rec = %{queue_end: queue_end(queue), implants: clean_ids(implants), error: false}
              safe_insert({{:training, character_id}, rec, now_ms()})
            else
              other ->
                Logger.warning("[AllianceTraining] not read for #{name}: #{inspect(other, limit: 5)}")
                keep_with_error(character_id)
            end
          rescue
            e ->
              Logger.warning("[AllianceTraining] not read for #{name}: #{Exception.message(e)}")
              keep_with_error(character_id)
          catch
            kind, value ->
              Logger.warning("[AllianceTraining] not read for #{name}: #{kind} #{inspect(value, limit: 5)}")
              keep_with_error(character_id)
          end

          :ets.delete(@table, {:training_busy, character_id})
        end)

        :ok
    end
  end

  # a read that failed keeps what was known and is tried again after a minute
  defp keep_with_error(character_id) do
    old =
      case lookup({:training, character_id}) do
        {_, %{} = rec, _at} -> rec
        _ -> %{queue_end: nil, implants: nil}
      end

    safe_insert({{:training, character_id}, Map.put(old, :error, true), now_ms()})
  end

  @doc "the latest finish date of the skill queue (nil = empty or paused: a paused queue has no dates)"
  def queue_end(queue) when is_list(queue) do
    queue
    |> Enum.flat_map(fn
      %{"finish_date" => d} when is_binary(d) -> [d]
      %{finish_date: d} when is_binary(d) -> [d]
      _ -> []
    end)
    |> Enum.max_by(&iso_ms/1, fn -> nil end)
  end

  def queue_end(_), do: nil

  defp iso_ms(iso) do
    case DateTime.from_iso8601(iso) do
      {:ok, dt, _} -> DateTime.to_unix(dt, :millisecond)
      _ -> 0
    end
  end

  defp clean_ids(list), do: list |> Enum.filter(&is_integer/1) |> Enum.uniq() |> Enum.sort()

  # ---------------------------------------------------------------------------------------------------------
  # the choices of the "Training clones" window

  defp read_choices(%{id: character_id, eve_id: eve_id, name: name}) do
    {:ok, %{access_token: token} = tracked} = WandererApp.Character.get_character(character_id)
    opts = [access_token: token, character_id: character_id]
    homes = home_systems()

    with {:ok, implants} when is_list(implants) <- WandererApp.Esi.ApiClient.get_character_implants(eve_id, opts),
         {:ok, %{} = clones} <- WandererApp.Esi.ApiClient.get_character_clones(eve_id, opts) do
      jump_clones = clones["jump_clones"] || clones[:jump_clones] || []

      sets =
        [{current_where(tracked, token), clean_ids(implants), Map.get(tracked, :solar_system_id)}] ++
          Enum.map(jump_clones, fn jc ->
            {place, sys} = place(jc["location_id"], jc["location_type"], token)
            own = jc["name"]
            where = if is_binary(own) and own != "", do: ~s(#{place} "#{own}"), else: place
            {where, clean_ids(jc["implants"] || []), sys}
          end)

      infos = implant_infos(sets |> Enum.flat_map(&elem(&1, 1)) |> Enum.uniq())

      options =
        sets
        |> Enum.uniq_by(&elem(&1, 1))
        |> Enum.map(fn {where, set, sys} ->
          %{
            key: key_of_set(set),
            label: "#{where}: #{summary(set, infos)}",
            training: training_set?(set, infos),
            home: is_integer(sys) and MapSet.member?(homes, sys)
          }
        end)
        |> Enum.sort_by(&if(&1.home, do: 0, else: 1))

      safe_insert({{:tclones, character_id}, options, now_ms()})
      options
    else
      other ->
        Logger.warning("[AllianceTraining] clones not read for #{name}: #{inspect(other, limit: 5)}")
        nil
    end
  rescue
    e ->
      Logger.warning("[AllianceTraining] clones not read for #{name}: #{Exception.message(e)}")
      nil
  end

  # "Current clone, PLACE": the station or structure the character is docked in, else the system it is in
  defp current_where(tracked, token) do
    station = Map.get(tracked, :station_id)
    structure = Map.get(tracked, :structure_id)
    sys = Map.get(tracked, :solar_system_id)

    cond do
      is_integer(station) -> "Current clone, #{elem(place(station, "station", token), 0)}"
      is_integer(structure) -> "Current clone, #{elem(place(structure, "structure", token), 0)}"
      is_integer(sys) -> "Current clone, in space in #{system_name(sys)}"
      true -> "Current clone"
    end
  rescue
    _ -> "Current clone"
  end

  defp system_name(sys) do
    case WandererApp.CachedInfo.get_system_static_info(sys) do
      {:ok, %{solar_system_name: n}} when is_binary(n) -> n
      _ -> to_string(sys)
    end
  rescue
    _ -> to_string(sys)
  end

  # the picked set when no clone has it any more, so the window can still show what is saved
  defp earlier_option("", _opts), do: []

  defp earlier_option(key, opts) do
    if Enum.any?(opts, &(&1.key == key)) do
      []
    else
      set = set_of_key(key) || []
      infos = implant_infos(set)

      [
        %{
          key: key,
          label: "Picked earlier, no clone has it now: #{summary(set, infos)}",
          training: training_set?(set, infos),
          home: false
        }
      ]
    end
  end

  @doc "true when the set gives a bonus to any of the five attributes (one such implant is enough)"
  def training_set?(set, infos) do
    set
    |> Enum.flat_map(fn id -> (infos[id] || %{})[:bonus] || [] end)
    |> Enum.map(&elem(&1, 0))
    |> Enum.uniq()
    |> length() >= 1
  end

  # the systems marked Home on any map of this server (the Home tick box, or Wanderer's old Home status)
  defp home_systems do
    case lookup({:tclone_homes}) do
      {_, set, at} when is_integer(at) ->
        if now_ms() - at < 60_000, do: set, else: read_home_systems()

      _ ->
        read_home_systems()
    end
  end

  defp read_home_systems do
    set =
      case Repo.query(
             "SELECT DISTINCT solar_system_id FROM map_system_v1 " <>
               "WHERE visible = true AND (labels LIKE '%al-home%' OR status = 1)",
             []
           ) do
        {:ok, %{rows: rows}} -> rows |> Enum.map(&hd/1) |> Enum.filter(&is_integer/1) |> MapSet.new()
        _ -> MapSet.new()
      end

    safe_insert({{:tclone_homes}, set, now_ms()})
    set
  rescue
    _ -> MapSet.new()
  end

  @doc """
  The implants of a clone in words: every attribute bonus by name, the larger numbers first ("+5 Perception,
  +5 Memory, +4 Charisma and 2 other implants"); without any: "4 implants" or the names of one or two; "no
  implants".
  """
  def summary([], _infos), do: "no implants"

  def summary(set, infos) do
    bonuses =
      set
      |> Enum.flat_map(fn id -> (infos[id] || %{})[:bonus] || [] end)
      |> Enum.reduce(%{}, fn {word, n}, acc -> Map.update(acc, word, n, &(&1 + n)) end)

    with_bonus = Enum.count(set, fn id -> ((infos[id] || %{})[:bonus] || []) != [] end)
    others = length(set) - with_bonus
    words = for {_, word} <- @attr_words, Map.has_key?(bonuses, word), do: word

    cond do
      words == [] and others <= 2 ->
        set |> Enum.map(&((infos[&1] || %{})[:name] || "Implant #{&1}")) |> Enum.join(", ")

      words == [] ->
        "#{others} implants"

      true ->
        # sort_by is stable, so equal numbers keep the usual order of the attributes
        attrs = words |> Enum.sort_by(&(-bonuses[&1])) |> Enum.map_join(", ", &"+#{bonuses[&1]} #{&1}")

        case others do
          0 -> attrs
          1 -> attrs <> " and 1 other implant"
          n -> attrs <> " and #{n} other implants"
        end
    end
  end

  # %{type_id => %{name, bonus: [{word, whole number}]}}
  defp implant_infos(ids) do
    words = attr_words()

    Map.new(ids, fn id ->
      info =
        case lookup({:implant, id}) do
          {_, %{} = known} ->
            known

          _ ->
            case http_get(@esi <> "/universe/types/#{id}/") do
              {:ok, %{status: 200, body: %{"name" => n} = body}} when is_binary(n) ->
                bonus =
                  for %{"attribute_id" => a, "value" => v} <- body["dogma_attributes"] || [],
                      is_number(v) and v > 0,
                      word = words[a],
                      do: {word, round(v)}

                fresh = %{name: n, bonus: bonus}
                # kept only when the attribute words were read too, so a later ask can still fill them in
                if map_size(words) > 0, do: safe_insert({{:implant, id}, fresh})
                fresh

              _ ->
                %{name: "Implant #{id}", bonus: []}
            end
        end

      {id, info}
    end)
  end

  # %{dogma attribute id => "Perception" …}: the ids are checked against EVE's own names of the attributes
  defp attr_words do
    case lookup({:implant_attrs}) do
      {_, %{} = words} ->
        words

      _ ->
        by_name = Map.new(@attr_words)

        words =
          @attr_ids
          |> Enum.flat_map(fn id ->
            case http_get(@esi <> "/dogma/attributes/#{id}/") do
              {:ok, %{status: 200, body: %{"name" => n}}} when is_map_key(by_name, n) -> [{id, by_name[n]}]
              _ -> []
            end
          end)
          |> Map.new()

        if map_size(words) == 5, do: safe_insert({{:implant_attrs}, words})
        words
    end
  end

  # the same rows as WandererApp.Server.AllianceAssets keeps: {{:loc, id}, %{kind, name, system_id}}
  # {name, solar system id | nil}
  defp place(id, type, token) when is_integer(id) do
    case lookup({:loc, id}) do
      {_, %{name: n} = info} when is_binary(n) ->
        {n, info[:system_id]}

      _ ->
        {url, kind, sys_key, tok} =
          if type == "structure" or id >= 1_000_000_000_000,
            do: {"/universe/structures/#{id}/", "structure", "solar_system_id", token},
            else: {"/universe/stations/#{id}/", "station", "system_id", nil}

        case http_get(@esi <> url, tok) do
          {:ok, %{status: 200, body: %{"name" => n} = body}} when is_binary(n) ->
            safe_insert({{:loc, id}, %{kind: kind, name: n, system_id: body[sys_key]}})
            {n, body[sys_key]}

          _ ->
            {if(kind == "structure", do: "Unknown structure (no docking access)", else: "Unknown station"), nil}
        end
    end
  end

  defp place(_, _, _), do: {"Unknown place", nil}

  # ---------------------------------------------------------------------------------------------------------
  # the picked set in the database

  defp write_db(uuid, nil), do: Repo.query("DELETE FROM al_training_clones WHERE character_id = $1", [uuid])

  defp write_db(uuid, set) do
    Repo.query(
      "INSERT INTO al_training_clones (character_id, implants, updated_at) VALUES ($1, $2, now()) " <>
        "ON CONFLICT (character_id) DO UPDATE SET implants = EXCLUDED.implants, updated_at = now()",
      [uuid, Enum.join(set, ",")]
    )
  end

  defp read_db(character_id) do
    with :ok <- ensure_table(),
         {:ok, uuid} <- Ecto.UUID.dump(character_id),
         {:ok, %{rows: [[text] | _]}} when is_binary(text) <-
           Repo.query("SELECT implants FROM al_training_clones WHERE character_id = $1", [uuid]) do
      set_of_key("s" <> text)
    else
      _ -> nil
    end
  rescue
    _ -> nil
  end

  defp ensure_table do
    case lookup({:tclone_table_ready}) do
      {_, true} ->
        :ok

      _ ->
        case Repo.query(
               "CREATE TABLE IF NOT EXISTS al_training_clones (" <>
                 "character_id uuid PRIMARY KEY, implants text NOT NULL, updated_at timestamp NOT NULL DEFAULT now())",
               []
             ) do
          {:ok, _} ->
            safe_insert({{:tclone_table_ready}, true})
            :ok

          {:error, reason} ->
            Logger.warning("[AllianceTraining] table not made: #{inspect(reason)}")
            {:error, reason}
        end
    end
  rescue
    e -> {:error, Exception.message(e)}
  end

  # ---------------------------------------------------------------------------------------------------------

  defp lookup(key) do
    case :ets.lookup(@table, key) do
      [row | _] -> row
      _ -> nil
    end
  rescue
    _ -> nil
  end

  defp safe_insert(row) do
    :ets.insert(@table, row)
  rescue
    _ -> false
  end

  defp http_get(url, token \\ nil) do
    headers =
      [{"user-agent", @user_agent}] ++ if(token, do: [{"authorization", "Bearer #{token}"}], else: [])

    Req.get(url, finch: WandererApp.Finch, headers: headers, retry: false, receive_timeout: 20_000)
  rescue
    e -> {:error, Exception.message(e)}
  end

  defp now_ms, do: System.system_time(:millisecond)
end
