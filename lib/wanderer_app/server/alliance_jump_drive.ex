defmodule WandererApp.Server.AllianceJumpDrive do
  @moduledoc false
  # Alliance Map theme - a jump to a cyno is not a wormhole (21 Dec 2026).
  # Wanderer takes every move between two k-space systems without a gate between them as a wormhole and draws
  # a connection. A jump drive jump, or a jump through a bridge, looks the same to it. jump?/4 says "this was a
  # jump drive jump" only when ALL FOUR hold. Anything that is not known counts as "no", so that a real wormhole
  # is missed as rarely as possible:
  #   1. both systems are k-space with no gate between them, and the new system is low-sec or null-sec;
  #   2. the distance is within the jump range (Jump Drive Calibration at level 5) of the ship of check 3;
  #   3. the character is in a jump capable ship, or a tracked character of the map in such a ship is online in
  #      the old system or left it in the last @recent_ms;
  #   4. a tracked character of the map in a ship with a cyno fitted (read from EVE, or the hand-set "c") is
  #      online in the new system or left it in the last @recent_ms.
  # Then everyone on the map is told, inside the pings event (key jump_drive): a jump range shown from the old
  # system moves to the new one in the browser of the person whose character jumped.
  # Kept: where each character last left from and in which ship, in the cache for 10 minutes. Never raises.
  #
  # The clean-up: a move that passes checks 1 and 2 (for the longest jump range there is) but not 3 and 4 gets
  # its connection as before. If the character's login can read jump fatigue, EVE is then asked up to three
  # times (EVE keeps its own answer for 5 minutes) when that character last made a jump drive or bridge jump.
  # A wormhole or a filament never changes that time. When it falls on this move, the connection this move made
  # is deleted again, with the systems this move put on the map if nothing else is connected to them.
  #
  # Filaments: a filament takes a whole group into one null-sec system at the same moment, and nothing in EVE's
  # data says so. The connection is made as before. @group_check_ms later it is deleted again when at least
  # @group_size characters of the map made the same move and all were seen within @group_ms of the first one,
  # and nobody made it in the 10 minutes before. A scout who goes first (15 seconds ahead at the least) makes it
  # a wormhole. A connection that was there before the move is never deleted.
  require Logger

  alias WandererApp.Map.Server.{ConnectionsImpl, SystemsImpl}

  @recent_ms :timer.minutes(3)
  @left_keep :timer.minutes(10)
  # the longest jump range there is (a Jump Freighter at level 5)
  @longest 10.0
  # the clean-up asks EVE this long after the move was seen, then this much later, and once more
  @reads [30_000, 120_000, 180_000]
  # EVE's time of the jump may be this long before the move was seen, and this long after (clocks)
  @seen_late_ms 120_000
  @seen_early_ms 30_000
  # a filament group: this many characters, seen within this long of the first one, looked at this much later
  @group_size 3
  @group_ms 8_000
  @group_check_ms 20_000
  # one character cannot make two moves this close together: the same move, seen by two maps
  @same_move_ms 5_000
  @hs 7
  @ls 8
  @ns 9
  # Cynosural Field Generator I, Covert Cynosural Field Generator I, Industrial Cynosural Field Generator
  @cyno_types [21096, 28646, 52694]
  @marks_table :al_region_pings

  # ship name => jump range in light years with Jump Drive Calibration at level 5 (made from the Jump Planner's
  # ship list and the region map's ship classes)
  @ranges %{
    "Aeon" => 6.0,
    "Anshar" => 10.0,
    "Apostle" => 7.0,
    "Archon" => 7.0,
    "Ark" => 10.0,
    "Avatar" => 6.0,
    "Azariel" => 6.0,
    "Bane" => 8.0,
    "Caiman" => 7.0,
    "Chemosh" => 7.0,
    "Chimera" => 7.0,
    "Dagon" => 7.0,
    "Erebus" => 6.0,
    "Gaia" => 7.5,
    "Hel" => 6.0,
    "Hubris" => 8.0,
    "Karura" => 8.0,
    "Komodo" => 6.0,
    "Leviathan" => 6.0,
    "Lif" => 7.0,
    "Loggerhead" => 7.0,
    "Marshal" => 8.0,
    "Minokawa" => 7.0,
    "Molok" => 6.0,
    "Moros" => 7.0,
    "Moros Navy Issue" => 7.0,
    "Naglfar" => 7.0,
    "Naglfar Fleet Issue" => 7.0,
    "Nidhoggur" => 7.0,
    "Ninazu" => 7.0,
    "Nomad" => 10.0,
    "Nyx" => 6.0,
    "Panther" => 8.0,
    "Phoenix" => 7.0,
    "Phoenix Navy Issue" => 7.0,
    "Python" => 8.0,
    "Ragnarok" => 6.0,
    "Redeemer" => 8.0,
    "Revelation" => 7.0,
    "Revelation Navy Issue" => 7.0,
    "Revenant" => 6.0,
    "Rhea" => 10.0,
    "Rorqual" => 10.0,
    "Salvation" => 7.5,
    "Sarathiel" => 7.0,
    "Simurgh" => 7.5,
    "Sin" => 8.0,
    "Thanatos" => 7.0,
    "Valravn" => 8.0,
    "Vanquisher" => 6.0,
    "Vehement" => 7.0,
    "Vendetta" => 6.0,
    "Widow" => 8.0,
    "Wyvern" => 6.0,
    "Ymir" => 7.5,
    "Zirnitra" => 7.0
  }

  @doc """
  true = the move of this character from old_location to location was a jump drive jump (see above): the caller
  adds no system and no connection for it. Also notes where the character left from.
  """
  def jump?(map_id, character_id, %{solar_system_id: from}, %{solar_system_id: to})
      when is_integer(from) and is_integer(to) and from != to do
    now = System.system_time(:millisecond)

    case WandererApp.Character.get_character(character_id) do
      {:ok, %{} = me} ->
        note_left(character_id, me, from, now)
        note_move(map_id, character_id, from, to, now)

        possible = cyno_possible?(from, to)
        ly = if possible, do: light_years(from, to)

        with true <- is_number(ly),
             others = others(map_id, character_id),
             range when is_number(range) <- drive_range(me, others, from, now),
             true <- ly <= range,
             true <- cyno_at?(map_id, others, to, now) do
          Logger.info(
            "[AllianceJumpDrive] #{me.name}: #{from} to #{to} is #{Float.round(ly, 2)} light years, " <>
              "jump range #{range}, a cyno ship is there: counted as a jump drive jump, no connection made"
          )

          tell(map_id, me, from, to)
          true
        else
          _ ->
            if is_number(ly) and ly <= @longest, do: watch_fatigue(map_id, me, from, to, now)
            if possible and class_of(to) == @ns, do: watch_group(map_id, from, to, now)
            false
        end

      _ ->
        false
    end
  rescue
    e ->
      Logger.warning("[AllianceJumpDrive] check failed: #{Exception.message(e)}")
      false
  catch
    kind, value ->
      Logger.warning("[AllianceJumpDrive] check failed: #{kind} #{inspect(value, limit: 5)}")
      false
  end

  def jump?(_map_id, _character_id, _old_location, _location), do: false

  # check 1
  defp cyno_possible?(from, to),
    do:
      ConnectionsImpl.is_kspace_wormhole_connection?(from, to) and
        class_of(from) in [@hs, @ls, @ns] and class_of(to) in [@ls, @ns]

  defp class_of(system_id) do
    case WandererApp.CachedInfo.get_system_static_info(system_id) do
      {:ok, %{system_class: class}} -> class
      _ -> nil
    end
  end

  # check 2: the straight line between the two systems in light years, nil when a position is not known
  defp light_years(from, to) do
    pos = positions()

    with [x1, y1, z1] <- Map.get(pos, "#{from}"),
         [x2, y2, z2] <- Map.get(pos, "#{to}") do
      :math.sqrt((x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2) + (z1 - z2) * (z1 - z2))
    else
      _ -> nil
    end
  end

  # system id (text) => [x, y, z] in light years, the same file the region map's jump range reads
  defp positions do
    case :persistent_term.get({__MODULE__, :pos}, nil) do
      nil ->
        pos =
          :wanderer_app
          |> :code.priv_dir()
          |> Path.join("static/assets/alliance-jump-pos.json")
          |> File.read!()
          |> Jason.decode!()
          |> Map.get("pos", %{})

        :persistent_term.put({__MODULE__, :pos}, pos)
        pos

      pos ->
        pos
    end
  end

  # check 3: the longest jump range among the jump capable ships that can have made or opened this jump,
  # nil when there is none
  defp drive_range(me, others, from, now) do
    [range_of(Map.get(me, :ship)) | Enum.map(others, &range_of(ship_in(&1, from, now)))]
    |> Enum.filter(&is_number/1)
    |> Enum.max(fn -> nil end)
  end

  # check 4
  defp cyno_at?(map_id, others, to, now) do
    Enum.any?(others, fn c ->
      cond do
        here?(c, to) -> cyno?(map_id, c, Map.get(c, :ship), Map.get(c, :ship_item_id))
        left = left_from(c, to, now) -> cyno?(map_id, c, left.ship, left.item)
        true -> false
      end
    end)
  end

  # the ship type of a character that is online in this system, or left it a moment ago; nil for anyone else
  defp ship_in(c, system_id, now) do
    cond do
      here?(c, system_id) -> Map.get(c, :ship)
      left = left_from(c, system_id, now) -> left.ship
      true -> nil
    end
  end

  defp here?(c, system_id), do: Map.get(c, :online) == true and Map.get(c, :solar_system_id) == system_id

  defp left_from(c, system_id, now) do
    case WandererApp.Cache.lookup!(left_key(Map.get(c, :id))) do
      %{sys: ^system_id, at: at} = left when now - at <= @recent_ms -> left
      _ -> nil
    end
  end

  defp note_left(character_id, me, from, now) do
    WandererApp.Cache.insert(
      left_key(character_id),
      %{sys: from, ship: Map.get(me, :ship), item: Map.get(me, :ship_item_id), at: now},
      ttl: @left_keep
    )

    # every move of the last 10 minutes, for the clean-up
    WandererApp.Cache.insert(moves_key(character_id), [now | moves(character_id, now)], ttl: @left_keep)
  end

  defp left_key(character_id), do: "al_jump_left:#{character_id}"
  defp moves_key(character_id), do: "al_jump_moves:#{character_id}"

  defp moves(character_id, now) do
    case WandererApp.Cache.lookup!(moves_key(character_id)) do
      list when is_list(list) -> Enum.filter(list, &(now - &1 <= @left_keep))
      _ -> []
    end
  end

  defp tell(map_id, c, from, to),
    do:
      WandererApp.Map.Server.Impl.broadcast!(map_id, :alliance_region_pings, %{
        jump_drive: %{eve_id: "#{c.eve_id}", from: "#{from}", to: "#{to}"}
      })

  # ---- the clean-up ----
  defp watch_fatigue(map_id, me, from, to, seen) do
    if WandererApp.Server.AllianceAssets.can_read_fatigue?(me) and not connected?(map_id, from, to) do
      # the systems that are on the map before this move adds anything
      before = Enum.filter([from, to], &on_map?(map_id, &1))
      Task.start(fn -> clean_up(map_id, me.id, from, to, seen, before, @reads) end)
    end

    :ok
  end

  defp clean_up(_map_id, _character_id, _from, _to, _seen, _before, []), do: :ok

  defp clean_up(map_id, character_id, from, to, seen, before, [wait | rest]) do
    Process.sleep(wait)

    with {:ok, %{} = c} <- WandererApp.Character.get_character(character_id),
         {:ok, %{} = body} <-
           WandererApp.Esi.ApiClient.get_character_fatigue(c.eve_id,
             access_token: c.access_token,
             character_id: character_id
           ),
         last when is_binary(last) <- body["last_jump_date"] || body[:last_jump_date],
         {:ok, time, _} <- DateTime.from_iso8601(last),
         jumped = DateTime.to_unix(time, :millisecond),
         true <- this_move?(character_id, seen, jumped) do
      why = "#{c.name}: EVE says a jump drive jump #{div(seen - jumped, 1000)} s before the move was seen"
      if remove(map_id, from, to, before, why), do: tell(map_id, c, from, to)
      :ok
    else
      _ -> clean_up(map_id, character_id, from, to, seen, before, rest)
    end
  rescue
    e -> Logger.warning("[AllianceJumpDrive] clean-up failed: #{Exception.message(e)}")
  catch
    kind, value -> Logger.warning("[AllianceJumpDrive] clean-up failed: #{kind} #{inspect(value, limit: 5)}")
  end

  # EVE's jump time falls on this move, and not on an earlier move of the same character
  defp this_move?(character_id, seen, jumped) do
    seen - jumped <= @seen_late_ms and jumped - seen <= @seen_early_ms and
      not Enum.any?(moves(character_id, seen), &(&1 < seen - @same_move_ms and &1 >= jumped - @seen_early_ms))
  end

  # ---- filaments ----
  defp note_move(map_id, character_id, from, to, now),
    do: WandererApp.Cache.insert(move_key(map_id, character_id), %{from: from, to: to, at: now}, ttl: @left_keep)

  defp move_key(map_id, character_id), do: "al_jump_move:#{map_id}:#{character_id}"

  # The first character of the group starts the check. The characters of a map are handled at the same time, so
  # put_new decides who is first; what is on the map is read before that, when nobody has added anything yet.
  defp watch_group(map_id, from, to, seen) do
    if not connected?(map_id, from, to) do
      before = Enum.filter([from, to], &on_map?(map_id, &1))

      if WandererApp.Cache.put_new("al_jump_group:#{map_id}:#{from}:#{to}", seen, ttl: @group_check_ms + @group_ms),
        do: Task.start(fn -> group_check(map_id, from, to, seen, before) end)
    end

    :ok
  end

  defp group_check(map_id, from, to, seen, before) do
    Process.sleep(@group_check_ms)

    # how long after the first one each character was seen in the new system, in milliseconds
    times =
      for %{id: id} <- WandererApp.Map.list_characters(map_id),
          %{from: ^from, to: ^to, at: at} <- [WandererApp.Cache.lookup!(move_key(map_id, id))],
          do: at - seen

    if length(times) > 1 do
      Logger.info(
        "[AllianceJumpDrive] #{length(times)} characters went #{from} to #{to}, seen after (seconds): " <>
          Enum.map_join(Enum.sort(times), ", ", &"#{Float.round(&1 / 1000, 1)}")
      )
    end

    if filament?(times), do: remove(map_id, from, to, before, "#{length(times)} characters together, a filament")
    :ok
  rescue
    e -> Logger.warning("[AllianceJumpDrive] filament check failed: #{Exception.message(e)}")
  catch
    kind, value -> Logger.warning("[AllianceJumpDrive] filament check failed: #{kind} #{inspect(value, limit: 5)}")
  end

  # nobody well before the first one (a scout), and enough characters right after
  defp filament?(times),
    do:
      not Enum.any?(times, &(&1 < -@group_ms)) and
        Enum.count(times, &(&1 <= @group_ms)) >= @group_size

  # true = there was a connection and it is deleted
  defp remove(map_id, from, to, before, why) do
    if connected?(map_id, from, to) do
      ConnectionsImpl.delete_connection(map_id, %{solar_system_source_id: from, solar_system_target_id: to})

      if connected?(map_id, from, to),
        do: ConnectionsImpl.delete_connection(map_id, %{solar_system_source_id: to, solar_system_target_id: from})

      alone =
        for s <- [from, to],
            s not in before,
            on_map?(map_id, s),
            WandererApp.Map.find_connections(map_id, s) == [],
            do: s

      if alone != [], do: SystemsImpl.delete_systems(map_id, alone, nil, nil)

      Logger.info(
        "[AllianceJumpDrive] #{from} to #{to}: #{why}: the connection is deleted again " <>
          "(systems taken off the map: #{inspect(alone)})"
      )

      true
    else
      false
    end
  end

  defp connected?(map_id, a, b),
    do:
      not is_nil(WandererApp.Map.get_connection(map_id, a, b)) or
        not is_nil(WandererApp.Map.get_connection(map_id, b, a))

  defp on_map?(map_id, system_id),
    do: not is_nil(WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: system_id}))

  defp range_of(nil), do: nil

  defp range_of(ship_type_id) do
    case WandererApp.CachedInfo.get_ship_type(ship_type_id) do
      {:ok, %{name: name}} -> Map.get(@ranges, name)
      _ -> nil
    end
  end

  defp others(map_id, character_id),
    do:
      map_id
      |> WandererApp.Map.list_characters()
      |> Enum.filter(&(is_map(&1) and Map.get(&1, :id) != character_id))

  # a cyno on this ship: the "c" set by hand for this ship type, or a cyno module read from EVE in a high slot
  defp cyno?(map_id, c, ship_type_id, ship_item_id),
    do: hand_mark?(map_id, c, ship_type_id) or eve_cyno?(c, ship_item_id)

  defp hand_mark?(_map_id, _c, nil), do: false

  defp hand_mark?(map_id, c, ship_type_id) do
    with ref when ref != :undefined <- :ets.whereis(@marks_table),
         [{_, %{} = marks}] <- :ets.lookup(@marks_table, {:cyno_marks, map_id}),
         %{ship: ship} <- Map.get(marks, "#{Map.get(c, :eve_id)}") do
      "#{ship}" == "#{ship_type_id}"
    else
      _ -> false
    end
  end

  defp eve_cyno?(_c, nil), do: false

  defp eve_cyno?(c, ship_item_id) do
    case WandererApp.Server.AllianceAssets.ship_mass_mods(c, ship_item_id) do
      {:ok, mods, _read_ms} when is_list(mods) -> Enum.any?(mods, &(&1 in @cyno_types))
      _ -> false
    end
  end
end
