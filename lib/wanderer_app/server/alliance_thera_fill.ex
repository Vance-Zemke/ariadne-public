defmodule WandererApp.Server.AllianceTheraFill do
  @moduledoc false
  # Alliance Map theme — Thera as a real wormhole system on the wormhole map.
  #
  # Runs for every map with Wanderer's own 5-minute connection clean-up (ConnectionsImpl.cleanup_connections).
  # When someone connects to Thera, or to a system that has a Thera hole listed on EVE Scout, Thera and every
  # EVE Scout exit are added to the map as real systems with real wormhole connections, so they get
  # signatures, bubbles, 'eyes' and notes like any other system. While Thera stays on the map, new EVE Scout
  # holes are added at each run.
  #
  # It only ever ADDS:
  #   - each connection starts at the lifetime band that matches EVE Scout's time left, so Wanderer's own
  #     lifetime clean-up removes it, and Wanderer's system clean-up removes an exit left with no connections;
  #   - a hole EVE Scout no longer lists is marked closed in the connection's custom_info ("al_scout"), shown
  #     grey with "?closed? (eve scout)" in the browser; people remove it;
  #   - an exit system already on the map is left alone, only the connection is added.
  # A signature in Thera whose id matches EVE Scout's signature in Thera is linked to its exit.
  # Bug 169: every hole also gets a real signature on both sides, description "from eve scout" (add_scout_sigs).
  #
  # What was added is remembered in our own small table al_thera_added (created the first time, no migration),
  # so a hole a person removed is not added again, also after a restart. When Thera comes back onto a map
  # after it was gone, the map's list is cleared and everything is filled in again.
  require Logger

  alias WandererApp.Repo
  alias WandererApp.Map.Server.Impl
  alias WandererApp.Map.Server.SystemsImpl
  alias WandererApp.Map.Server.ConnectionsImpl
  alias WandererApp.Api.MapSystemSignature

  @thera 31_000_005
  @url "https://api.eve-scout.com/v2/public/signatures"
  @holes_key :al_thera_fill_holes
  @busy_key :al_thera_fill_busy
  @table_key :al_thera_fill_table
  @prune_key :al_thera_fill_pruned
  # EVE Scout is read at most once a minute, shared by every map
  @read_ms 60_000
  # an older list is not used at all (nothing added, nothing marked closed)
  @keep_ms 600_000
  @wormhole 0
  @info "al_scout"
  @keep_days 3

  # space kept free round each box when placing exits (Wanderer box 130 x 34, ours 110 x 40)
  @box_w 130
  @box_h 40
  @cell_x 170
  @cell_y 64
  @max_level 8

  @doc """
  One run for one map. Never raises; quick when nothing is to be done.
  populate? = started by the "Populate connections" button: holes someone deleted are added again (bug 156).
  """
  def run(map_id, populate? \\ false) do
    busy = "al_thera_busy_#{map_id}"

    if is_nil(WandererApp.Cache.get(busy)) do
      WandererApp.Cache.put(busy, true, ttl: 60_000)

      try do
        do_run(map_id, populate?)
      after
        WandererApp.Cache.delete(busy)
      end
    end

    :ok
  rescue
    e ->
      Logger.warning("[AllianceTheraFill] map #{map_id}: #{Exception.message(e)}")
      :ok
  catch
    kind, reason ->
      Logger.warning("[AllianceTheraFill] map #{map_id}: #{inspect({kind, reason}, limit: 5)}")
      :ok
  end

  @doc """
  Called by Wanderer's character tracking after a character changes system. Starts a run straight away
  (in the background) when the character arrived in Thera or in a system with a Thera hole.
  """
  def after_jump(map_id, solar_system_id) do
    holes =
      case WandererApp.Cache.get(@holes_key) do
        %{holes: list} -> list
        _ -> []
      end

    if solar_system_id == @thera or Enum.any?(holes, &(&1.other == solar_system_id)) do
      Task.start(fn ->
        # bug 166: an exit a character has been in is never moved or deleted by the map
        if solar_system_id != @thera and ensure_table() == :ok, do: db_visit(map_id, solar_system_id)
        run(map_id)
      end)
    end

    :ok
  rescue
    _ -> :ok
  end

  @doc """
  Called by Wanderer when a system is removed from a map (by a person or by Wanderer's clean-up). When it is
  Thera, the map's list of added holes is cleared, so the next time Thera comes back everything is filled in again.
  """
  def removed(map_id, @thera) do
    if ensure_table() == :ok, do: db_clear(map_id)
    :ok
  rescue
    _ -> :ok
  end

  def removed(_map_id, _solar_system_id), do: :ok

  @doc """
  The "Populate connections" button on Thera: a run straight away, in the background. Everything EVE Scout
  lists comes back, also exits and connections someone deleted (bug 156); the 5-minute check and jumps don't.
  """
  def populate(map_id) do
    Task.start(fn -> run(map_id, true) end)
    :ok
  end

  @doc """
  Called by Wanderer after signatures were pasted or changed in a system (bug 153). When it is Thera or a
  system with a Thera hole, the signatures are linked to the other end straight away (in the background).
  """
  def sigs_changed(map_id, solar_system_id) do
    holes =
      case WandererApp.Cache.get(@holes_key) do
        %{holes: list} -> list
        _ -> []
      end

    if solar_system_id == @thera or Enum.any?(holes, &(&1.other == solar_system_id)) do
      Task.start(fn -> link_now(map_id) end)
    end

    :ok
  rescue
    _ -> :ok
  end

  defp link_now(map_id) do
    case holes() do
      {:ok, holes} -> link_signatures(map_id, holes)
      _ -> :ok
    end
  rescue
    e ->
      Logger.warning("[AllianceTheraFill] map #{map_id}: #{Exception.message(e)}")
      :ok
  end

  defp do_run(map_id, populate?) do
    seen_key = "al_thera_seen_#{map_id}"
    ids = visible_ids(map_id)
    seen = WandererApp.Cache.get(seen_key)
    new_ids = if is_nil(seen), do: MapSet.new(), else: MapSet.difference(ids, seen)
    thera_on? = MapSet.member?(ids, @thera)

    if thera_on? or MapSet.size(new_ids) > 0 do
      case holes() do
        {:ok, holes} ->
          hole_systems = MapSet.new(holes, & &1.other)

          triggered? =
            MapSet.member?(new_ids, @thera) or
              Enum.any?(new_ids, &MapSet.member?(hole_systems, &1))

          if thera_on? or triggered? do
            # Thera was not on the map at the last run: start the map's list again
            # "Populate connections": the list is started again too, so deleted holes come back (bug 156)
            fresh? = populate? or (not is_nil(seen) and not MapSet.member?(seen, @thera))
            trigger = Enum.find(new_ids, &MapSet.member?(hole_systems, &1))
            fill(map_id, holes, fresh?, trigger)
          end

          WandererApp.Cache.put(seen_key, visible_ids(map_id))

        :none ->
          # EVE Scout not read yet / failed: keep the old list so new systems still count next time
          if is_nil(seen), do: WandererApp.Cache.put(seen_key, ids)
      end
    else
      WandererApp.Cache.put(seen_key, ids)
    end

    maybe_prune()
    :ok
  end

  defp visible_ids(map_id) do
    map_id
    |> WandererApp.Map.list_systems!()
    |> Enum.filter(&(&1.visible == true))
    |> MapSet.new(& &1.solar_system_id)
  end

  # ---------------------------------------------------------------------------------------------------------
  # filling in

  defp fill(map_id, holes, fresh?, trigger) do
    with :ok <- ensure_table() do
      if fresh?, do: db_clear(map_id)
      if fresh?, do: WandererApp.Cache.delete(sigs_key(map_id))

      with {:ok, thera} <- ensure_thera(map_id, trigger) do
        # first fill-in (no EVE Scout line on Thera yet): Thera moves to a free area big enough for a star
        # of its exits; later holes go in the nearest free spot round Thera, wherever people put it
        first? =
          not Enum.any?(WandererApp.Map.find_connections(map_id, @thera), &match?({:ok, _, _}, scout_info(&1.custom_info)))

        # bug 216: what EVE Scout no longer lists goes first, so the new exits can use the places it leaves
        drop_scout_sigs(map_id, holes)
        clean_closed(map_id, holes)
        drop_lone_exits(map_id, holes)

        added = db_keys(map_id)
        systems = WandererApp.Map.list_systems!(map_id) |> Enum.filter(&(&1.visible == true))
        on_map = MapSet.new(systems, & &1.solar_system_id)

        todo =
          holes
          |> Enum.reject(&(MapSet.member?(added, &1.key) or &1.other == @thera))
          |> Enum.uniq_by(& &1.other)

        # exits not on the map yet get a place round Thera
        need =
          todo
          |> Enum.reject(&MapSet.member?(on_map, &1.other))
          |> Enum.sort_by(&{type_rank(&1.other), &1.region || "", &1.name || ""})

        # exits already on the map: they get a line to Thera too (bug 154)
        linked = todo |> Enum.filter(&MapSet.member?(on_map, &1.other)) |> Enum.map(& &1.other)

        spots =
          case first? and need != [] and star_place(map_id, thera, systems, length(need), linked) do
            {x, y, star, moves} ->
              Enum.each(moves, fn {id, mx, my} ->
                SystemsImpl.update_system_position(map_id, %{solar_system_id: id, position_x: mx, position_y: my})
              end)

              if {x, y} != {thera.position_x, thera.position_y} do
                SystemsImpl.update_system_position(map_id, %{solar_system_id: @thera, position_x: x, position_y: y})
              end

              star

            _ ->
              tidy_spots(map_id, thera, systems, need)
          end

        places = Enum.zip(Enum.map(need, & &1.other), spots) |> Map.new()

        Enum.each(todo, fn hole -> add_hole(map_id, hole, Map.get(places, hole.other)) end)

        link_signatures(map_id, holes)
        add_scout_sigs(map_id, holes)
      end
    end

    :ok
  end

  defp ensure_thera(map_id, trigger) do
    case WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: @thera}) do
      %{} = thera ->
        {:ok, thera}

      nil ->
        coords = thera_spot(map_id, trigger)
        info = %{solar_system_id: @thera}
        info = if coords, do: Map.put(info, :coordinates, coords), else: info
        SystemsImpl.add_system(map_id, info, nil, nil, [])

        case WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: @thera}) do
          %{} = thera -> {:ok, thera}
          nil -> {:error, :thera_not_added}
        end
    end
  end

  # next to the system that has the hole (Wanderer's own free-spot search)
  defp thera_spot(_map_id, nil), do: nil

  defp thera_spot(map_id, trigger) do
    with %{} = sys <- WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: trigger}),
         {:ok, %{map_opts: opts}} <- WandererApp.Map.get_map_state(map_id) do
      occupied =
        map_id
        |> WandererApp.Map.list_systems!()
        |> WandererApp.Map.PositionCalculator.occupied_rects(@thera)

      %{x: x, y: y} =
        WandererApp.Map.PositionCalculator.get_new_system_position(sys, "rtree_#{map_id}", opts, occupied)

      %{"x" => x, "y" => y}
    else
      _ -> nil
    end
  end

  defp add_hole(map_id, hole, place) do
    exists? =
      case WandererApp.Map.find_connection(map_id, @thera, hole.other) do
        {:ok, %{}} -> true
        _ -> false
      end

    cond do
      exists? ->
        # a person's own connection: left as it is, only remembered
        db_add(map_id, hole)

      true ->
        if is_nil(WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: hole.other})) do
          info = %{solar_system_id: hole.other}
          info = if place, do: Map.put(info, :coordinates, place), else: info
          SystemsImpl.add_system(map_id, info, nil, nil, [])
        end

        if WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: hole.other}) do
          case add_connection(map_id, hole) do
            :ok -> db_add(map_id, hole)
            _ -> :ok
          end
        end
    end
  end

  defp add_connection(map_id, hole) do
    now = DateTime.utc_now()
    left = hole.left
    band = band_for(left)

    {:ok, connection} =
      WandererApp.MapConnectionRepo.create(%{
        map_id: map_id,
        solar_system_source: @thera,
        solar_system_target: hole.other,
        type: @wormhole,
        ship_size_type: hole.size,
        time_status: band,
        mass_status: 0,
        locked: false,
        custom_info: Jason.encode!(%{@info => %{"k" => hole.key}})
      })

    # start time chosen so the band runs out when EVE Scout says the hole ends
    start =
      case band_minutes(band) do
        nil -> now
        minutes -> DateTime.add(now, (left - minutes) * 60, :second)
      end

    ConnectionsImpl.set_start_time(map_id, connection.id, start)

    if band == 1 do
      WandererApp.Cache.put("map_#{map_id}:conn_#{connection.id}:mark_eol_time", now)
    end

    WandererApp.Map.add_connection(map_id, connection)
    WandererApp.Server.AllianceAlerts.touch(map_id)
    Impl.broadcast!(map_id, :add_connection, connection)

    WandererApp.ExternalEvents.broadcast(map_id, :connection_added, %{
      connection_id: connection.id,
      solar_system_source_id: @thera,
      solar_system_target_id: hole.other,
      type: @wormhole,
      ship_size_type: connection.ship_size_type,
      mass_status: connection.mass_status,
      time_status: connection.time_status
    })

    WandererApp.User.ActivityTracker.track_map_event(:map_connection_added, %{
      character_id: nil,
      user_id: nil,
      map_id: map_id,
      solar_system_source_id: @thera,
      solar_system_target_id: hole.other
    })

    :ok
  end

  # Wanderer's lifetime bands (time_status => minutes): the smallest one that still holds the time left
  def band_for(left) when is_integer(left) do
    cond do
      left <= 60 -> 1
      left <= 240 -> 2
      left <= 270 -> 3
      left <= 960 -> 4
      left <= 1440 -> 5
      left <= 2880 -> 6
      true -> 0
    end
  end

  def band_minutes(1), do: 60
  def band_minutes(2), do: 240
  def band_minutes(3), do: 270
  def band_minutes(4), do: 960
  def band_minutes(5), do: 1440
  def band_minutes(6), do: 2880
  def band_minutes(_), do: nil

  # our connections whose hole EVE Scout no longer lists (bug 166): the line is deleted, and its exit system with
  # it, unless people did something with the exit or the line (kept?/3) - then the line is only marked closed
  # ("?closed? (eve scout)", grey) and a person decides. An empty EVE Scout list deletes nothing (a bad read).
  defp clean_closed(_map_id, []), do: :ok

  defp clean_closed(map_id, holes) do
    keys = MapSet.new(holes, & &1.key)
    visited = db_visited(map_id)

    map_id
    |> WandererApp.Map.find_connections(@thera)
    |> Enum.each(fn conn ->
      case scout_info(conn.custom_info) do
        {:ok, obj, %{"k" => k} = mine} when is_binary(k) ->
          if not MapSet.member?(keys, k) do
            other =
              if conn.solar_system_source == @thera,
                do: conn.solar_system_target,
                else: conn.solar_system_source

            sys = WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: other})

            if untouched_line?(conn) and (is_nil(sys) or not kept?(map_id, sys, visited)) do
              ConnectionsImpl.delete_connection(map_id, %{
                solar_system_source_id: conn.solar_system_source,
                solar_system_target_id: conn.solar_system_target
              })

              if sys, do: SystemsImpl.delete_systems(map_id, [other], nil, nil)
            else
              if mine["closed"] != true do
                text = Jason.encode!(Map.put(obj, @info, Map.put(mine, "closed", true)))

                ConnectionsImpl.update_connection_custom_info(map_id, %{
                  solar_system_source_id: conn.solar_system_source,
                  solar_system_target_id: conn.solar_system_target,
                  custom_info: text
                })
              end
            end
          end

        _ ->
          :ok
      end
    end)
  end

  # Bug 216: an exit we added whose line is already gone (Wanderer's lifetime clean-up deletes the line and leaves
  # the system to its own system clean-up, later) and whose hole EVE Scout no longer lists goes now, so it doesn't
  # stand in the columns as something in the way. Never an exit people did something with (kept?/3). An empty
  # EVE Scout list deletes nothing (a bad read).
  defp drop_lone_exits(_map_id, []), do: :ok

  defp drop_lone_exits(map_id, holes) do
    keys = MapSet.new(holes, & &1.key)
    listed = MapSet.new(holes, & &1.other)
    visited = db_visited(map_id)

    ids =
      map_id
      |> db_others()
      |> Enum.reject(fn {k, id} ->
        MapSet.member?(keys, k) or not is_integer(id) or id == @thera or MapSet.member?(listed, id)
      end)
      |> Enum.map(fn {_k, id} -> id end)
      |> Enum.uniq()
      |> Enum.filter(fn id ->
        case WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: id}) do
          %{} = sys ->
            Map.get(sys, :visible) == true and Enum.empty?(WandererApp.Map.find_connections(map_id, id)) and
              not kept?(map_id, sys, visited)

          _ ->
            false
        end
      end)

    if ids != [], do: SystemsImpl.delete_systems(map_id, ids, nil, nil)
    :ok
  rescue
    e ->
      Logger.warning("[AllianceTheraFill] exits without a line, map #{map_id}: #{Exception.message(e)}")
      :ok
  end

  # ---------------------------------------------------------------------------------------------------------
  # bug 166: what people did to an exit decides whether the map may move or delete it by itself. Kept when a
  # character has been in it (or is in it now), someone added signatures, a chain runs through it (a connection
  # that is not our untouched EVE Scout line), someone put bubbles / 'eyes' on its line, typed a name, tag,
  # note or label, set a status, or locked it. Only being dragged doesn't count.
  def kept?(map_id, sys, visited) do
    id = sys.solar_system_id

    MapSet.member?(visited, id) or
      Map.get(sys, :locked) == true or
      typed?(sys) or
      not Enum.all?(WandererApp.Map.find_connections(map_id, id), &untouched_line?/1) or
      people_in?(map_id, id) or
      Enum.any?(MapSystemSignature.by_system_id!(sys.id), &(not ours?(&1)))
  rescue
    _ -> true
  end

  defp typed?(sys) do
    Enum.any?(
      [Map.get(sys, :custom_name), Map.get(sys, :tag), Map.get(sys, :description), Map.get(sys, :temporary_name)],
      &filled?/1
    ) or Map.get(sys, :status) not in [nil, 0] or labels?(Map.get(sys, :labels))
  end

  defp filled?(v), do: is_binary(v) and String.trim(v) != ""

  defp labels?(text) when is_binary(text) do
    case Jason.decode(text) do
      {:ok, %{} = obj} -> filled?(obj["customLabel"]) or (is_list(obj["labels"]) and obj["labels"] != [])
      {:ok, _} -> false
      _ -> filled?(text)
    end
  end

  defp labels?(_), do: false

  # our own EVE Scout line with nothing a person added (bubbles / 'eyes' are kept in the same custom_info)
  def untouched_line?(conn) do
    case scout_info(conn.custom_info) do
      {:ok, obj, %{"k" => k}} when is_binary(k) -> map_size(obj) == 1
      _ -> false
    end
  end

  defp people_in?(map_id, id) do
    case WandererApp.Map.get_system_characters(map_id, id) do
      list when is_list(list) -> list != []
      _ -> false
    end
  end

  def scout_info(text) when is_binary(text) do
    case Jason.decode(text) do
      {:ok, %{} = obj} ->
        case obj[@info] do
          %{} = mine -> {:ok, obj, mine}
          _ -> :none
        end

      _ ->
        :none
    end
  end

  def scout_info(_), do: :none

  # a scanned signature with EVE Scout's id for a hole is linked to the other end: in Thera to its exit, and
  # (bug 153) in the exit system to Thera, as Wanderer's own "link signature" window did after a jump
  defp link_signatures(map_id, holes) do
    in_thera =
      holes
      |> Enum.filter(&sig?(&1.thera_sig))
      |> Map.new(&{String.upcase(&1.thera_sig), &1.other})

    link_in(map_id, @thera, in_thera, true)

    holes
    |> Enum.filter(&sig?(Map.get(&1, :other_sig)))
    |> Enum.group_by(& &1.other)
    |> Enum.each(fn {other, list} ->
      link_in(map_id, other, Map.new(list, &{String.upcase(&1.other_sig), @thera}), false)
    end)

    :ok
  end

  defp sig?(text), do: is_binary(text) and text != ""

  # ---------------------------------------------------------------------------------------------------------
  # bug 169: every EVE Scout hole gets a real signature on both sides - in Thera (leads to the exit) and in the
  # exit system (leads to Thera) - with group Wormhole, the wormhole type and description "from eve scout".
  # Ours are marked with {"al_scout": {"k": <the hole's EVE Scout id>}} in the signature's custom_info. A signature
  # with the same id that a person made is never touched or doubled. Ours don't count as "someone added
  # signatures" (kept?/3). When EVE Scout drops a hole, our two signatures are deleted (also when its line is
  # only marked closed). What we made is remembered per map ({hole id, solar system, signature id}), so one a
  # person deleted is not added again - until a restart or "Populate connections".
  @sig_note "from eve scout"
  @sig_char "0"

  defp sigs_key(map_id), do: "al_thera_sigs_#{map_id}"

  defp made_sigs(map_id) do
    case WandererApp.Cache.get(sigs_key(map_id)) do
      list when is_list(list) -> list
      _ -> []
    end
  end

  def ours?(sig), do: not is_nil(our_key(sig)) or Map.get(sig, :description) == @sig_note

  def our_key(sig) do
    case scout_info(Map.get(sig, :custom_info)) do
      {:ok, _obj, %{"k" => k}} when is_binary(k) -> k
      _ -> nil
    end
  end

  defp add_scout_sigs(map_id, holes) do
    with %{} = thera <- WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: @thera}) do
      {made, changed} =
        Enum.reduce(holes, {made_sigs(map_id), MapSet.new()}, fn hole, acc ->
          case WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: hole.other}) do
            %{} = exit ->
              acc
              |> add_sig(map_id, thera, hole.thera_sig, Map.get(hole, :type_thera), exit, hole.key)
              |> add_sig(map_id, exit, Map.get(hole, :other_sig), Map.get(hole, :type_other), thera, hole.key)

            _ ->
              acc
          end
        end)

      WandererApp.Cache.put(sigs_key(map_id), made)
      Enum.each(changed, &Impl.broadcast!(map_id, :signatures_updated, &1))
    end

    :ok
  rescue
    e ->
      Logger.warning("[AllianceTheraFill] signatures, map #{map_id}: #{Exception.message(e)}")
      :ok
  end

  defp add_sig({made, changed} = acc, map_id, sys, eve_id, type, target, key) do
    here = sys.solar_system_id

    cond do
      not sig?(eve_id) ->
        acc

      Enum.any?(made, fn {k, s, _} -> k == key and s == here end) ->
        acc

      true ->
        id = String.upcase(eve_id)

        taken? =
          sys.id
          |> MapSystemSignature.by_system_id_all!()
          |> Enum.any?(&(is_binary(&1.eve_id) and String.upcase(&1.eve_id) == id))

        if taken? do
          # a person's own signature (or one we made before a restart): left as it is
          {[{key, here, id} | made], changed}
        else
          MapSystemSignature.create!(%{
            system_id: sys.id,
            eve_id: id,
            character_eve_id: @sig_char,
            name: "Unstable Wormhole",
            description: @sig_note,
            kind: "Cosmic Signature",
            group: "Wormhole",
            type: type,
            custom_info: Jason.encode!(%{@info => %{"k" => key}}),
            deleted: false,
            linked_system_id: target.solar_system_id
          })

          # as Wanderer's own linking does: the exit notes the signature that leads into it from Thera
          if here == @thera and is_nil(target.linked_sig_eve_id) do
            SystemsImpl.update_system_linked_sig_eve_id(map_id, %{
              solar_system_id: target.solar_system_id,
              linked_sig_eve_id: id
            })
          end

          {[{key, here, id} | made], MapSet.put(changed, here)}
        end
    end
  end

  # holes EVE Scout no longer lists: our signatures go, on both sides. An empty list deletes nothing (a bad read).
  defp drop_scout_sigs(_map_id, []), do: :ok

  defp drop_scout_sigs(map_id, holes) do
    keys = MapSet.new(holes, & &1.key)
    {gone, kept} = Enum.split_with(made_sigs(map_id), fn {k, _, _} -> not MapSet.member?(keys, k) end)

    # also ours in Thera that the list doesn't know (made before a restart), and their exits
    thera_extra =
      case WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: @thera}) do
        %{} = thera ->
          thera.id
          |> MapSystemSignature.by_system_id!()
          |> Enum.filter(&(ours?(&1) and not MapSet.member?(keys, our_key(&1) || "")))
          |> Enum.flat_map(fn s -> [@thera | if(s.linked_system_id, do: [s.linked_system_id], else: [])] end)

        _ ->
          []
      end

    places = Enum.uniq(Enum.map(gone, fn {_, s, _} -> s end) ++ thera_extra)
    gone_ids = MapSet.new(gone, fn {_, s, id} -> {s, id} end)

    Enum.each(places, fn solar_id ->
      with %{} = sys <- WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: solar_id}) do
        doomed =
          sys.id
          |> MapSystemSignature.by_system_id!()
          |> Enum.filter(fn sig ->
            k = our_key(sig)

            (is_binary(k) and not MapSet.member?(keys, k)) or
              (is_nil(k) and ours?(sig) and MapSet.member?(gone_ids, {solar_id, String.upcase(sig.eve_id || "")}))
          end)

        Enum.each(doomed, fn sig ->
          if sig.linked_system_id do
            case WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: sig.linked_system_id}) do
              %{linked_sig_eve_id: l} when is_binary(l) and l == sig.eve_id ->
                SystemsImpl.update_system_linked_sig_eve_id(map_id, %{
                  solar_system_id: sig.linked_system_id,
                  linked_sig_eve_id: nil
                })

              _ ->
                :ok
            end
          end

          MapSystemSignature.destroy!(sig)
        end)

        if doomed != [], do: Impl.broadcast!(map_id, :signatures_updated, solar_id)
      end
    end)

    WandererApp.Cache.put(sigs_key(map_id), kept)
    :ok
  rescue
    e ->
      Logger.warning("[AllianceTheraFill] signatures, map #{map_id}: #{Exception.message(e)}")
      :ok
  end

  # one system's signatures: links = signature id (upper case) => solar system at the other end of the hole.
  # Only signatures not linked yet, and only when the other end is on the map. set_target? = also note the
  # signature on the other end (Wanderer's linked_sig_eve_id; only for an exit, Thera has many)
  defp link_in(map_id, solar_id, links, set_target?) do
    with true <- links != %{},
         %{} = sys <- WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: solar_id}) do
      changed =
        sys.id
        |> MapSystemSignature.by_system_id!()
        |> Enum.filter(&(is_nil(&1.linked_system_id) and is_binary(&1.eve_id)))
        |> Enum.reduce(false, fn sig, changed ->
          other = Map.get(links, String.upcase(sig.eve_id))

          target =
            other && WandererApp.Map.find_system_by_location(map_id, %{solar_system_id: other})

          if target do
            sig
            |> MapSystemSignature.update_group!(%{group: "Wormhole"})
            |> MapSystemSignature.update_linked_system(%{linked_system_id: other})

            if set_target? and is_nil(target.linked_sig_eve_id) do
              SystemsImpl.update_system_linked_sig_eve_id(map_id, %{
                solar_system_id: other,
                linked_sig_eve_id: sig.eve_id
              })
            end

            true
          else
            changed
          end
        end)

      if changed, do: Impl.broadcast!(map_id, :signatures_updated, solar_id)
    end

    :ok
  end

  # ---------------------------------------------------------------------------------------------------------
  # places round Thera: free grid spots nearest to Thera first, then given out in angle order
  # (exits are sorted by region, so a region's exits sit together)

  # ---------------------------------------------------------------------------------------------------------
  # star: Thera in the middle, exits in a column on its left and a column on its right (half each), and
  # one straight below Thera when the number is odd (level with the bottom row, at least 80 below Thera).
  # Given out in one loop (left column down, the one below, right column up), so a group stays together. Positions are the boxes' top left corners.
  @star_w 110
  @star_h 40
  @star_dx 165
  @star_dy 60
  @star_gap 24
  @star_tries 40
  # the map snaps systems every 15: Thera's own place is put on a snap point, so the whole star is on them
  @snap 15

  # dir :up (bug 155) = Thera sits above the system joined to it: the odd one goes straight ABOVE Thera instead,
  # so it isn't on the line down to the joined system
  def star_slots(n, dir \\ :down) do
    rows = div(n, 2)
    top = -(rows - 1) * @star_dy / 2

    side = fn dx -> for r <- 0..(rows - 1)//1, do: {dx, round(top + r * @star_dy)} end

    extra =
      cond do
        rem(n, 2) == 0 -> []
        dir == :up -> [{0, round(min(top, -90))}]
        true -> [{0, round(max(top + (rows - 1) * @star_dy, 90))}]
      end

    side.(-@star_dx) ++ extra ++ Enum.reverse(side.(@star_dx))
  end

  # Where Thera goes, next to the system it is joined to, so that the whole star touches no system on the map
  # and the line from the joined system to Thera crosses no system and none of the star's own exits. Straight
  # below and straight above are tried first (a step further each time), because the sides are where a chain
  # usually grows; then the four corners, then the sides. Below / above: when only the line is blocked (a system
  # sits between the joined system and the star), the joined system swaps places with the blocking system
  # nearest the star, so the line runs free.
  # linked_ids (bug 154) = exits already on the map that will get a line to Thera. When nothing is joined to
  # Thera yet, the first of them counts as the joined system and the lines from the others must run free too.
  # Returns {thera_x, thera_y, exit_spots, moves} (moves = [{solar_system_id, x, y}]) or nil.
  def star_place(map_id, thera, systems, n, linked_ids \\ []) do
    down = star_slots(n)
    up = star_slots(n, :up)
    {x0, y0, x1, _} = star_box(down)
    {_, _, _, y1} = star_box(up)

    joined =
      map_id
      |> WandererApp.Map.find_connections(@thera)
      |> Enum.map(&if(&1.solar_system_source == @thera, do: &1.solar_system_target, else: &1.solar_system_source))
      |> Enum.map(fn id -> Enum.find(systems, &(&1.solar_system_id == id)) end)
      |> Enum.find(& &1)

    linked =
      linked_ids
      |> Enum.map(fn id -> Enum.find(systems, &(&1.solar_system_id == id)) end)
      |> Enum.filter(fn s -> s != nil and is_number(s.position_x) and is_number(s.position_y) end)

    anchor = joined || List.first(linked)
    extra_lines = if joined, do: [], else: Enum.drop(linked, 1)

    {ax, ay} =
      case anchor do
        %{position_x: x, position_y: y} -> {x, y}
        _ -> {thera.position_x, thera.position_y}
      end

    placed =
      systems
      |> Enum.reject(&(&1.solar_system_id == @thera))
      |> Enum.filter(&(is_number(&1.position_x) and is_number(&1.position_y)))

    occupied = Enum.map(placed, &{&1.position_x, &1.position_y})
    others = Enum.reject(occupied, &(&1 == {ax, ay}))

    below = fn s -> ay + @star_h + @star_gap - y0 + s * @star_dy end
    above = fn s -> ay - @star_gap - y1 - s * @star_dy end
    left = fn s -> ax - @star_gap - x1 - s * 2 * @star_dy end
    right = fn s -> ax + @star_w + @star_gap - x0 + s * 2 * @star_dy end

    steps = 0..@star_tries

    # Thera with nothing joined to it (added by hand): the star first tries Thera's own spot, so a Thera that
    # was moved somewhere with room stays where it is (bug 151)
    own =
      if joined,
        do: [],
        else: [{thera.position_x, thera.position_y, :other}]

    candidates =
      own ++
        Enum.flat_map(steps, fn s -> [{ax, below.(s), :below}, {ax, above.(s), :above}] end) ++
        Enum.flat_map(steps, fn s ->
          [
            {right.(s), below.(s), :other},
            {left.(s), below.(s), :other},
            {right.(s), above.(s), :other},
            {left.(s), above.(s), :other}
          ]
        end) ++
        Enum.flat_map(steps, fn s -> [{right.(s), ay, :other}, {left.(s), ay, :other}] end)

    # no line to check when nothing is (or will be) joined to Thera
    line_ok = fn from, to, occ -> is_nil(anchor) or line_free?(from, to, occ) end

    candidates
    |> Enum.find_value(fn {tx, ty, way} ->
      slots = if anchor && ty < ay, do: up, else: down
      exits = Enum.map(slots, fn {dx, dy} -> {tx + dx, ty + dy} end)

      cond do
        not star_free?(tx, ty, star_box(slots), occupied) ->
          nil

        not line_ok.({ax, ay}, {tx, ty}, exits) ->
          nil

        not Enum.all?(extra_lines, fn %{position_x: lx, position_y: ly} ->
              line_free?({lx, ly}, {tx, ty}, Enum.reject(occupied, &(&1 == {lx, ly})) ++ exits)
            end) ->
          nil

        line_ok.({ax, ay}, {tx, ty}, others) ->
          {tx, ty, slots, []}

        way == :other ->
          nil

        true ->
          case swap_for(anchor, placed, {ax, ay}, {tx, ty}, way) do
            {_, _, moves} -> {tx, ty, slots, moves}
            _ -> nil
          end
      end
    end)
    |> case do
      {tx, ty, slots, moves} ->
        tx = round(tx / @snap) * @snap
        ty = round(ty / @snap) * @snap
        {tx, ty, Enum.map(slots, fn {dx, dy} -> %{"x" => tx + dx, "y" => ty + dy} end), moves}

      nil ->
        nil
    end
  end

  # the joined system swaps places with the system on the line that is nearest the star, but only when every
  # system on the line is part of a stack straight below / above it (2, 3, 4 ... systems in a column)
  defp swap_for(%{solar_system_id: a_id} = anchor, placed, {ax, ay}, {tx, ty}, way) do
    blockers =
      placed
      |> Enum.reject(&(&1.solar_system_id == a_id))
      |> Enum.reject(&line_free?({ax, ay}, {tx, ty}, [{&1.position_x, &1.position_y}]))

    nearest =
      case way do
        :below -> Enum.max_by(blockers, & &1.position_y, fn -> nil end)
        :above -> Enum.min_by(blockers, & &1.position_y, fn -> nil end)
      end

    # only a stack straight below / above the joined system (each blocker within 30 of its left edge)
    stacked? = blockers != [] and Enum.all?(blockers, &(abs(&1.position_x - ax) <= 30))

    with true <- stacked?,
         %{} = b when b.locked != true and anchor.locked != true <- nearest do
      bx = b.position_x
      by = b.position_y

      rest =
        placed
        |> Enum.reject(&(&1.solar_system_id in [a_id, b.solar_system_id]))
        |> Enum.map(&{&1.position_x, &1.position_y})

      if line_free?({bx, by}, {tx, ty}, [{ax, ay} | rest]),
        do: {tx, ty, [{a_id, bx, by}, {b.solar_system_id, ax, ay}]},
        else: nil
    else
      _ -> nil
    end
  end

  defp swap_for(_anchor, _placed, _a, _t, _way), do: nil

  # the star's box relative to Thera's top left corner (Thera included)
  defp star_box(slots) do
    pts = [{0, 0} | slots]
    xs = Enum.map(pts, &elem(&1, 0))
    ys = Enum.map(pts, &elem(&1, 1))
    {Enum.min(xs), Enum.min(ys), Enum.max(xs) + @star_w, Enum.max(ys) + @star_h}
  end

  # the straight line between the two boxes' middles touches no other box (checked every 8 map units)
  def line_free?({ax, ay}, {tx, ty}, occupied) do
    {x1, y1} = {ax + @star_w / 2, ay + @star_h / 2}
    {x2, y2} = {tx + @star_w / 2, ty + @star_h / 2}
    steps = max(1, round(:math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1)) / 8))

    Enum.all?(0..steps, fn i ->
      px = x1 + (x2 - x1) * i / steps
      py = y1 + (y2 - y1) * i / steps

      Enum.all?(occupied, fn {ox, oy} ->
        px < ox - 6 or px > ox + @star_w + 6 or py < oy - 6 or py > oy + @star_h + 6
      end)
    end)
  end

  defp star_free?(tx, ty, {x0, y0, x1, y1}, occupied) do
    g = @star_gap

    Enum.all?(occupied, fn {ox, oy} ->
      ox + @star_w + g <= tx + x0 or ox >= tx + x1 + g or oy + @star_h + g <= ty + y0 or oy >= ty + y1 + g
    end)
  end

  # ---------------------------------------------------------------------------------------------------------
  # bug 166: later holes keep the star tidy. The star is read from where Thera and its exits are NOW (a star
  # dragged somewhere else carries on). Left column: high-sec at the top, then low-sec; right column: wormhole
  # space at the top, then null-sec (as the first star). A new hole goes into the free spot of its column nearest Thera (bug 185),
  # else in at the end of its group nearest the far side; the columns only grow AWAY from the chain (up when the
  # chain is below Thera, down when it is above) - the exits on the far side shift one spot, but only exits the
  # map may move (kept?/3). The middle spot beyond both columns is used last and stays beyond them. A hole that
  # doesn't fit goes in the nearest free spot round Thera (as before).
  @row_near 50
  @col_near 120
  @in_col 40

  def tidy_spots(map_id, thera, systems, need) do
    visited = db_visited(map_id)
    exit_ids = scout_exit_ids(map_id)
    {tx, ty} = {thera.position_x, thera.position_y}
    away = away_from_chain(map_id, thera, systems, exit_ids)

    items =
      systems
      |> Enum.filter(&(is_number(&1.position_x) and is_number(&1.position_y)))
      |> Enum.map(fn s ->
        exit? = MapSet.member?(exit_ids, s.solar_system_id)

        %{
          id: s.solar_system_id,
          x: s.position_x,
          y: s.position_y,
          exit?: exit?,
          move?: exit? and not kept?(map_id, s, visited),
          rank: if(exit?, do: type_rank(s.solar_system_id), else: nil)
        }
      end)

    items =
      Enum.reduce(need, items, fn hole, items ->
        rank = type_rank(hole.other)
        new = fn x, y -> %{id: hole.other, x: x, y: y, exit?: true, move?: true, rank: rank} end

        case place_in_group(items, tx, ty, away, rank) do
          {:ok, x, y, items} ->
            [new.(x, y) | items]

          :fail ->
            case column_spot(items, tx, ty, away, rank) || middle_spot(items, tx, ty, away) do
              {x, y} -> [new.(x, y) | items]
              nil -> items
            end
        end
      end)
      |> keep_middle_out(tx, ty, away)
      |> close_gaps(tx, ty, away)

    # systems already on the map that had to shift
    before = Map.new(systems, &{&1.solar_system_id, {&1.position_x, &1.position_y}})

    Enum.each(items, fn %{id: id, x: x, y: y} ->
      case Map.get(before, id) do
        {ox, oy} when {ox, oy} != {x, y} ->
          SystemsImpl.update_system_position(map_id, %{
            solar_system_id: id,
            position_x: round(x),
            position_y: round(y)
          })

        _ ->
          :ok
      end
    end)

    placed = Map.new(items, &{&1.id, {&1.x, &1.y}})
    left_over = Enum.reject(need, &Map.has_key?(placed, &1.other))

    as_systems = Enum.map(items, &%{solar_system_id: &1.id, position_x: &1.x, position_y: &1.y})
    extra = Enum.zip(Enum.map(left_over, & &1.other), ring_spots(thera, as_systems, length(left_over))) |> Map.new()

    Enum.map(need, fn hole ->
      case Map.get(placed, hole.other) do
        {x, y} -> %{"x" => round(x), "y" => round(y)}
        nil -> Map.get(extra, hole.other)
      end
    end)
  end

  defp scout_exit_ids(map_id) do
    map_id
    |> WandererApp.Map.find_connections(@thera)
    |> Enum.filter(&match?({:ok, _, %{"k" => _}}, scout_info(&1.custom_info)))
    |> MapSet.new(&if(&1.solar_system_source == @thera, do: &1.solar_system_target, else: &1.solar_system_source))
  end

  # :up = the chain (Thera's own connection) is below Thera, so the star grows upward; :down = the other way.
  # Bug 207 (19 Nov 2026): when Thera has only EVE Scout lines, the side where most of the other systems are
  # counts as the chain (it used to be taken as below Thera, so the star grew up into a chain above it)
  def away_from_chain(map_id, %{position_y: ty}, systems, exit_ids \\ MapSet.new()) do
    joined =
      map_id
      |> WandererApp.Map.find_connections(@thera)
      |> Enum.filter(&(scout_info(&1.custom_info) == :none))
      |> Enum.map(&if(&1.solar_system_source == @thera, do: &1.solar_system_target, else: &1.solar_system_source))
      |> Enum.map(fn id -> Enum.find(systems, &(&1.solar_system_id == id)) end)
      |> Enum.find(&(&1 != nil and is_number(&1.position_y)))

    case joined do
      %{position_y: y} when y < ty ->
        :down

      %{} ->
        :up

      nil ->
        ys =
          systems
          |> Enum.reject(&(&1.solar_system_id == @thera or MapSet.member?(exit_ids, &1.solar_system_id)))
          |> Enum.map(& &1.position_y)
          |> Enum.filter(&is_number/1)
          |> Enum.sort()

        if ys != [] and Enum.at(ys, div(length(ys), 2)) < ty, do: :down, else: :up
    end
  end

  def place_in_group(items, tx, ty, away, rank) do
    {lx, rx} = {tx - @star_dx, tx + @star_dx}

    col_of = fn cx ->
      items |> Enum.filter(&(&1.exit? and abs(&1.x - cx) <= @in_col)) |> Enum.sort_by(& &1.y)
    end

    {lcol, rcol} = {col_of.(lx), col_of.(rx)}
    nl = Enum.count(lcol, &(&1.rank == rank))
    nr = Enum.count(rcol, &(&1.rank == rank))

    # asc? = ranks go up from top to bottom (left column); the right column goes the other way
    {col, cx, asc?} =
      cond do
        nl > nr -> {lcol, lx, true}
        nr > nl -> {rcol, rx, false}
        rank in [0, 1] -> {lcol, lx, true}
        true -> {rcol, rx, false}
      end

    at_or_after = fn m -> if asc?, do: m.rank >= rank, else: m.rank <= rank end
    at_or_before = fn m -> if asc?, do: m.rank <= rank, else: m.rank >= rank end
    step = if away == :up, do: -@star_dy, else: @star_dy

    # no free spot in its own column: a free spot in the other column comes before making a column longer
    {ocol, ox} = if cx == lx, do: {rcol, rx}, else: {lcol, lx}

    span = col_span(lcol ++ rcol, ty)

    case any_gap(col, cx, tx, ty, items, span) || any_gap(ocol, ox, tx, ty, items, span) do
      {x, y} ->
        {:ok, x, y, items}

      nil ->
        target =
          cond do
            col == [] ->
              ty

            away == :up ->
              case Enum.find(col, at_or_after) do
                %{y: y} -> y - @star_dy
                nil -> List.last(col).y
              end

            true ->
              case col |> Enum.reverse() |> Enum.find(at_or_before) do
                %{y: y} -> y + @star_dy
                nil -> List.first(col).y
              end
          end

        case push(items, cx, target, step, 0) do
          {:ok, items} -> {:ok, cx, target, items}
          :fail -> :fail
        end
    end
  end

  # Bug 185: a spot a deleted hole left free anywhere in the column, the one nearest Thera first, whatever type
  # its neighbours are - so the column only gets longer when it has no free spot left
  defp any_gap(col, cx, tx, ty, items, span) do
    col
    |> Enum.chunk_every(2, 1, :discard)
    |> Enum.flat_map(fn [a, b] ->
      n = round((b.y - a.y) / @star_dy) - 1
      for i <- 1..n//1, do: a.y + i * @star_dy
    end)
    |> Kernel.++(thera_side(col, ty))
    |> Kernel.++(inside_star(col, span, items, cx, tx))
    |> Enum.sort_by(&abs(&1 - ty))
    |> Enum.find_value(fn y -> if near(items, cx, y) == [], do: {cx, y} end)
  end

  # Bug 216: the spots at a column's end next to Thera's row that closed holes left free - from the exit nearest
  # that row up to it (at most half a row past it, for a column that stands half a row off)
  # Bug 216: the spots beyond a column's two ends that are still inside the star - no further above or below
  # Thera's row than the exits of the two columns reach now, on either side of that row. A hole deleted at an
  # end of a column comes back there, and the star doesn't get taller. From each end the spots are taken one by
  # one and stop at the first that is not free, or that would bring the column level with (or past) one of the
  # map's own systems beside or beyond the star - the star never steps into the chain.
  def inside_star([], _span, _items, _cx, _tx), do: []
  def inside_star(_col, nil, _items, _cx, _tx), do: []

  def inside_star(col, {lo, hi}, items, cx, tx) do
    ys = Enum.map(col, & &1.y)
    {top, bottom} = {Enum.min(ys), Enum.max(ys)}

    walls =
      items
      |> Enum.filter(&(not &1.exit? and &1.id != @thera and abs(&1.x - tx) <= @star_dx + @col_near))
      |> Enum.map(& &1.y)

    up =
      for(i <- 1..round((top - lo) / @star_dy)//1, do: top - i * @star_dy)
      |> Enum.take_while(fn y ->
        near(items, cx, y) == [] and not Enum.any?(walls, &(&1 < top and &1 > y - @row_near))
      end)

    down =
      for(i <- 1..round((hi - bottom) / @star_dy)//1, do: bottom + i * @star_dy)
      |> Enum.take_while(fn y ->
        near(items, cx, y) == [] and not Enum.any?(walls, &(&1 > bottom and &1 < y + @row_near))
      end)

    up ++ down
  end

  def col_span([], _ty), do: nil

  def col_span(exits, ty) do
    reach = exits |> Enum.map(&abs(&1.y - ty)) |> Enum.max()
    {ty - reach, ty + reach}
  end

  def thera_side([], _ty), do: []

  def thera_side(col, ty) do
    %{y: y} = Enum.min_by(col, &abs(&1.y - ty))
    dir = if y > ty, do: -1, else: 1
    for i <- 1..round(abs(y - ty) / @star_dy)//1, do: y + dir * i * @star_dy
  end

  defp nonempty([]), do: nil
  defp nonempty(list), do: list

  defp near(items, x, y), do: Enum.filter(items, &(abs(&1.x - x) < @col_near and abs(&1.y - y) < @row_near))

  # make room at (cx, y): an exit the map may move, in the same column, shifts one spot further (step), and so on
  def push(_items, _cx, _y, _step, depth) when depth > 60, do: :fail

  def push(items, cx, y, step, depth) do
    case near(items, cx, y) do
      [] ->
        {:ok, items}

      [%{exit?: true, move?: true, x: ox} = o] when abs(ox - cx) <= @in_col ->
        rest = Enum.reject(items, &(&1.id == o.id))

        case push(rest, cx, y + step, step, depth + 1) do
          {:ok, rest} -> {:ok, [%{o | x: cx, y: y + step} | rest]}
          :fail -> :fail
        end

      _ ->
        :fail
    end
  end

  # Bug 177: a new hole that cannot go into its own group (an exit the map may not move is in the way) takes a free
  # spot in one of the two columns instead of stacking up in the middle, where its line would run through the
  # exits below it: a spot a deleted hole left free, else the spot beyond the far end of the column - the column
  # of its own type first, then the other one; the ends nearest the chain last.
  def column_spot(items, tx, ty, away, rank) do
    step = if away == :up, do: -@star_dy, else: @star_dy
    cols = if rank in [0, 1], do: [tx - @star_dx, tx + @star_dx], else: [tx + @star_dx, tx - @star_dx]
    col_of = fn cx -> items |> Enum.filter(&(&1.exit? and abs(&1.x - cx) <= @in_col)) |> Enum.sort_by(& &1.y) end
    free = fn cx, ys -> Enum.find_value(ys, fn y -> if near(items, cx, y) == [], do: {cx, y} end) end

    gaps = fn cx ->
      col_of.(cx)
      |> Enum.chunk_every(2, 1, :discard)
      |> Enum.flat_map(fn [a, b] ->
        n = round((b.y - a.y) / @star_dy) - 1
        for i <- 1..n//1, do: a.y + i * @star_dy
      end)
      |> Enum.sort_by(&abs(&1 - ty))
    end

    far = fn cx ->
      case col_of.(cx) do
        [] -> [ty]
        col -> [if(away == :up, do: List.first(col).y, else: List.last(col).y) + step]
      end
    end

    near_end = fn cx ->
      case col_of.(cx) do
        [] -> []
        col -> [if(away == :up, do: List.last(col).y, else: List.first(col).y) - step]
      end
    end

    Enum.find_value(cols, fn cx -> free.(cx, gaps.(cx) ++ far.(cx)) end) ||
      Enum.find_value(cols, fn cx -> free.(cx, near_end.(cx)) end)
  end

  # the middle spot beyond the ends of both columns (above them when the chain is below Thera)
  def middle_spot(items, tx, ty, away) do
    star = Enum.filter(items, &(&1.exit? and Enum.any?([tx - @star_dx, tx, tx + @star_dx], fn cx -> abs(&1.x - cx) <= @in_col end)))
    ys = Enum.map(star, & &1.y)

    start =
      case away do
        :up -> min(Enum.min(ys, fn -> ty end) - @star_dy, ty - 90)
        :down -> max(Enum.max(ys, fn -> ty end) + @star_dy, ty + 90)
      end

    step = if away == :up, do: -@star_dy, else: @star_dy

    # bug 207: never past a system of the map that sits beyond Thera on that side (it used to walk through a chain)
    walls =
      items
      |> Enum.filter(&(not &1.exit? and abs(&1.x - tx) < @col_near and (&1.y - ty) * step > 0))
      |> Enum.map(& &1.y)

    before_wall? = fn y -> Enum.all?(walls, fn w -> (w - y) * step >= @row_near end) end

    Enum.find_value(0..20, fn i ->
      y = start + i * step
      if near(items, tx, y) == [] and before_wall?.(y), do: {tx, y}
    end)
  end

  # Bug 207 (19 Nov 2026): the star shrinks back. Exits nobody has used (move?) move into the free spots nearest
  # Thera that closed holes left in the columns, the farthest first, each within its own column. Exits straight
  # above / below Thera on the chain's side (where the old middle spot could put them) move into a column too.
  # Runs each time EVE Scout is read; it only moves something when a nearer spot is free.
  def close_gaps(items, tx, ty, away), do: close_gaps(items, tx, ty, away, 0)

  defp close_gaps(items, _tx, _ty, _away, n) when n > 80, do: items

  defp close_gaps(items, tx, ty, away, n) do
    sign = if away == :up, do: -1, else: 1
    chain_side? = fn y -> (y - ty) * sign < 0 end
    {lx, rx} = {tx - @star_dx, tx + @star_dx}
    col_x = fn i -> Enum.find([lx, rx], &(abs(i.x - &1) <= @in_col)) end
    stray? = fn i -> abs(i.x - tx) <= @in_col and chain_side?.(i.y) end
    dist = fn y -> {abs(y - ty), if(chain_side?.(y), do: 1, else: 0)} end

    # the spot beyond the column's end on the far side (away from the chain): a column can shift away from the chain
    far_end = fn others, cx ->
      case others |> Enum.filter(&(&1.exit? and abs(&1.x - cx) <= @in_col)) |> Enum.map(& &1.y) do
        [] -> []
        ys -> [if(sign > 0, do: Enum.max(ys), else: Enum.min(ys)) + sign * @star_dy]
      end
    end

    # bug 216: the spots from the column's exit nearest Thera's row up to that row (holes that closed at that end
    # left the column standing away from Thera); an empty column starts on Thera's row
    to_thera = fn others, cx ->
      col = Enum.filter(others, &(&1.exit? and abs(&1.x - cx) <= @in_col))

      if col == [], do: [ty], else: thera_side(col, ty)
    end

    gaps = fn others, cx ->
      others
      |> Enum.filter(&(&1.exit? and abs(&1.x - cx) <= @in_col))
      |> Enum.sort_by(& &1.y)
      |> Enum.chunk_every(2, 1, :discard)
      |> Enum.flat_map(fn [a, b] ->
        k = round((b.y - a.y) / @star_dy) - 1
        for i <- 1..k//1, do: a.y + i * @star_dy
      end)
      |> Kernel.++(far_end.(others, cx))
      |> Kernel.++(to_thera.(others, cx))
      |> Kernel.++(
        inside_star(
          Enum.filter(others, &(&1.exit? and abs(&1.x - cx) <= @in_col)),
          col_span(Enum.filter(others, &(&1.exit? and (abs(&1.x - lx) <= @in_col or abs(&1.x - rx) <= @in_col))), ty),
          others,
          cx,
          tx
        )
      )
      |> Enum.filter(&(near(others, cx, &1) == []))
      |> Enum.map(&{cx, &1})
    end

    movers =
      items
      |> Enum.filter(&(&1.exit? and &1.move? and (col_x.(&1) != nil or stray?.(&1))))
      |> Enum.sort_by(&{if(stray?.(&1), do: 0, else: 1), dist.(&1.y)}, :desc)
      |> Enum.sort_by(&if(stray?.(&1), do: 0, else: 1))

    move =
      Enum.find_value(movers, fn m ->
        others = Enum.reject(items, &(&1.id == m.id))

        {spots, better?} =
          case col_x.(m) do
            nil ->
              pref = if m.rank in [0, 1], do: [lx, rx], else: [rx, lx]
              {Enum.find_value(pref, [], &(gaps.(others, &1) |> nonempty())), fn _ -> true end}

            cx ->
              {gaps.(others, cx), fn y -> dist.(y) < dist.(m.y) end}
          end

        case Enum.min_by(spots, fn {_x, y} -> dist.(y) end, fn -> nil end) do
          {x, y} -> if better?.(y), do: [%{m | x: x, y: y} | others]
          nil -> nil
        end
      end)

    if move, do: close_gaps(move, tx, ty, away, n + 1), else: items
  end

  # exits in the middle on the far side stay beyond the ends of both columns as the columns grow
  def keep_middle_out(items, tx, ty, away) do
    sign = if away == :up, do: -1, else: 1
    far? = fn y -> (y - ty) * sign > 0 end
    col? = fn i -> i.exit? and (abs(i.x - (tx - @star_dx)) <= @in_col or abs(i.x - (tx + @star_dx)) <= @in_col) end
    mid? = fn i -> i.exit? and abs(i.x - tx) <= @in_col and far?.(i.y) end

    col_ys = items |> Enum.filter(col?) |> Enum.map(& &1.y)

    if col_ys == [] do
      items
    else
      col_end = if away == :up, do: Enum.min(col_ys), else: Enum.max(col_ys)
      limit = col_end + sign * @star_dy

      items
      |> Enum.filter(mid?)
      |> Enum.sort_by(&abs(&1.y - ty))
      |> Enum.reduce({items, limit}, fn m, {items, limit} ->
        beyond? = (m.y - limit) * sign >= 0

        cond do
          beyond? ->
            {items, m.y + sign * @star_dy}

          m.move? ->
            others = Enum.reject(items, &(&1.id == m.id))

            y =
              Enum.find_value(0..20, fn i ->
                y = limit + i * sign * @star_dy
                if near(others, tx, y) == [], do: y
              end)

            if y,
              do: {[%{m | x: tx, y: y} | others], y + sign * @star_dy},
              else: {items, limit}

          true ->
            {items, limit}
        end
      end)
      |> elem(0)
    end
  end

  def ring_spots(_thera, _systems, 0), do: []

  def ring_spots(%{position_x: tx, position_y: ty}, systems, n) do
    occupied =
      systems
      |> Enum.reject(&(&1.solar_system_id == @thera))
      |> Enum.map(&{&1.position_x, &1.position_y})
      |> Enum.filter(fn {x, y} -> is_number(x) and is_number(y) end)

    cells =
      for i <- -@max_level..@max_level,
          j <- -(@max_level * 2)..(@max_level * 2),
          {i, j} != {0, 0},
          do: {i, j}

    {chosen, _} =
      cells
      |> Enum.map(fn {i, j} ->
        dx = i * @cell_x
        dy = j * @cell_y
        {dx * dx + dy * dy, :math.atan2(dy, dx), {tx + dx, ty + dy}}
      end)
      |> Enum.sort()
      |> Enum.reduce_while({[], occupied}, fn {_d, angle, {x, y} = p}, {acc, occ} ->
        if length(acc) >= n do
          {:halt, {acc, occ}}
        else
          if free?(p, occ),
            do: {:cont, {[{angle, x, y} | acc], [p | occ]}},
            else: {:cont, {acc, occ}}
        end
      end)

    chosen
    |> Enum.sort()
    |> Enum.map(fn {_a, x, y} -> %{"x" => round(x), "y" => round(y)} end)
  end

  def ring_spots(_thera, _systems, _n), do: []

  defp free?({x, y}, occupied) do
    Enum.all?(occupied, fn {ox, oy} ->
      abs(ox - x) >= @box_w + 20 or abs(oy - y) >= @box_h + 14
    end)
  end

  # ---------------------------------------------------------------------------------------------------------
  # EVE Scout (read here, at most once a minute for all maps; Wanderer's own Thera reader keeps no signatures)

  defp holes do
    cached = WandererApp.Cache.get(@holes_key)
    age = if is_map(cached), do: now_ms() - cached.at, else: nil

    cond do
      is_integer(age) and age < @read_ms ->
        {:ok, cached.holes}

      is_nil(WandererApp.Cache.get(@busy_key)) ->
        WandererApp.Cache.put(@busy_key, true, ttl: 20_000)

        result =
          case fetch() do
            {:ok, holes} ->
              WandererApp.Cache.put(@holes_key, %{at: now_ms(), holes: holes})
              {:ok, holes}

            e ->
              Logger.warning("[AllianceTheraFill] EVE Scout not read: #{inspect(e, limit: 5)}")
              :none
          end

        WandererApp.Cache.delete(@busy_key)

        case result do
          {:ok, _} -> result
          :none -> old_or_none(cached, age)
        end

      true ->
        old_or_none(cached, age)
    end
  end

  defp old_or_none(cached, age) do
    if is_integer(age) and age < @keep_ms, do: {:ok, cached.holes}, else: :none
  end

  defp fetch do
    case Req.get(@url,
           params: [system_name: "thera"],
           retry: false,
           connect_options: [timeout: 10_000],
           receive_timeout: 10_000
         ) do
      {:ok, %{status: 200, body: list}} when is_list(list) -> {:ok, Enum.flat_map(list, &row/1)}
      {:ok, %{status: status}} -> {:error, status}
      {:error, e} -> {:error, e}
    end
  rescue
    e -> {:error, Exception.message(e)}
  end

  def row(s, now \\ DateTime.utc_now())

  def row(%{} = s, now) do
    out_id = to_int(s["out_system_id"])
    in_id = to_int(s["in_system_id"])

    # thera_sig = the signature in Thera, other_sig = the signature in the exit system
    {other, thera_sig, other_sig, name, region} =
      cond do
        out_id == @thera ->
          {in_id, s["out_signature"], s["in_signature"], s["in_system_name"], s["in_region_name"]}

        in_id == @thera ->
          {out_id, s["in_signature"], s["out_signature"], s["out_system_name"], s["out_region_name"]}

        true ->
          {nil, nil, nil, nil, nil}
      end

    if not is_integer(other) or other == @thera or s["signature_type"] not in [nil, "wormhole"] or
         is_nil(s["id"]) do
      []
    else
      [
        %{
          key: "#{s["id"]}",
          other: other,
          thera_sig: thera_sig,
          other_sig: other_sig,
          name: name,
          region: region,
          size: size_of(s["max_ship_size"]),
          left: minutes_left(s, now),
          type_thera: side_type(s, out_id == @thera),
          type_other: side_type(s, out_id != @thera)
        }
      ]
    end
  end

  def row(_, _), do: []

  # bug 169: EVE Scout's wh_type sits on the in_system side when wh_exits_outward is true, else on the out_system
  # side (checked 14 Nov 2026: Thera's own types T458/M164/L031/F135 come with false, the k-space types
  # Q063/V898/E587 with true); the other side is a K162. out_side? = this side is EVE Scout's out_system.
  def side_type(s, out_side?) do
    case s["wh_type"] do
      t when is_binary(t) and t != "" ->
        if (s["wh_exits_outward"] == true) != out_side?, do: t, else: "K162"

      _ ->
        nil
    end
  end

  defp to_int(v) when is_integer(v), do: v

  defp to_int(v) when is_binary(v) do
    case Integer.parse(v) do
      {n, ""} -> n
      _ -> nil
    end
  end

  defp to_int(_), do: nil

  # star order: high-sec, low-sec, null-sec, then wormhole space (Thera's exits grouped by type)
  def type_rank(solar_system_id) do
    case WandererApp.CachedInfo.get_system_static_info(solar_system_id) do
      {:ok, %{system_class: 7}} -> 0
      {:ok, %{system_class: 8}} -> 1
      {:ok, %{system_class: 9}} -> 2
      _ -> 3
    end
  rescue
    _ -> 3
  end

  # Wanderer's ship sizes: 0 small, 1 medium, 2 large, 3 freighter (XL), 4 capital
  defp size_of("small"), do: 0
  defp size_of("medium"), do: 1
  defp size_of("large"), do: 2
  defp size_of("xlarge"), do: 3
  defp size_of("capital"), do: 4
  defp size_of(_), do: 2

  defp minutes_left(s, now) do
    with t when is_binary(t) <- s["expires_at"],
         {:ok, exp, _} <- DateTime.from_iso8601(t) do
      max(DateTime.diff(exp, now, :minute), 1)
    else
      _ ->
        case s["remaining_hours"] do
          h when is_number(h) -> max(round(h * 60), 1)
          _ -> 960
        end
    end
  end

  defp now_ms, do: System.system_time(:millisecond)

  # ---------------------------------------------------------------------------------------------------------
  # our own table

  defp ensure_table do
    case WandererApp.Cache.get(@table_key) do
      true ->
        :ok

      _ ->
        with {:ok, _} <-
               Repo.query(
                 "CREATE TABLE IF NOT EXISTS al_thera_added (" <>
                   "map_id text NOT NULL, hole_key text NOT NULL, other_id bigint, " <>
                   "added_at timestamp NOT NULL DEFAULT now(), PRIMARY KEY (map_id, hole_key))",
                 []
               ),
             # bug 166: exits a character has been in (never moved or deleted by the map)
             {:ok, _} <-
               Repo.query(
                 "CREATE TABLE IF NOT EXISTS al_thera_visited (" <>
                   "map_id text NOT NULL, solar_system_id bigint NOT NULL, " <>
                   "at timestamp NOT NULL DEFAULT now(), PRIMARY KEY (map_id, solar_system_id))",
                 []
               ) do
          WandererApp.Cache.put(@table_key, true)
          :ok
        else
          {:error, reason} ->
            Logger.warning("[AllianceTheraFill] table not made: #{inspect(reason, limit: 5)}")
            {:error, reason}
        end
    end
  end

  defp db_visited(map_id) do
    with :ok <- ensure_table(),
         {:ok, %{rows: rows}} <-
           Repo.query("SELECT solar_system_id FROM al_thera_visited WHERE map_id = $1", ["#{map_id}"]) do
      MapSet.new(rows, fn [id] -> id end)
    else
      _ -> MapSet.new()
    end
  end

  defp db_visit(map_id, solar_system_id) do
    Repo.query(
      "INSERT INTO al_thera_visited (map_id, solar_system_id) VALUES ($1, $2) " <>
        "ON CONFLICT (map_id, solar_system_id) DO UPDATE SET at = now()",
      ["#{map_id}", solar_system_id]
    )

    :ok
  end

  defp db_keys(map_id) do
    case Repo.query("SELECT hole_key FROM al_thera_added WHERE map_id = $1", ["#{map_id}"]) do
      {:ok, %{rows: rows}} -> MapSet.new(rows, fn [k] -> k end)
      _ -> MapSet.new()
    end
  end

  defp db_others(map_id) do
    case Repo.query("SELECT hole_key, other_id FROM al_thera_added WHERE map_id = $1", ["#{map_id}"]) do
      {:ok, %{rows: rows}} -> Enum.map(rows, fn [k, id] -> {k, id} end)
      _ -> []
    end
  end

  defp db_add(map_id, hole) do
    Repo.query(
      "INSERT INTO al_thera_added (map_id, hole_key, other_id) VALUES ($1, $2, $3) " <>
        "ON CONFLICT (map_id, hole_key) DO NOTHING",
      ["#{map_id}", hole.key, hole.other]
    )

    :ok
  end

  defp db_clear(map_id) do
    Repo.query("DELETE FROM al_thera_added WHERE map_id = $1", ["#{map_id}"])
    :ok
  end

  # old rows go once an hour (EVE Scout ids are never used again, holes live less than 2 days)
  defp maybe_prune do
    if is_nil(WandererApp.Cache.get(@prune_key)) and WandererApp.Cache.get(@table_key) == true do
      WandererApp.Cache.put(@prune_key, true, ttl: 3_600_000)

      Repo.query(
        "DELETE FROM al_thera_added WHERE added_at < now() - interval '#{@keep_days} days'",
        []
      )

      Repo.query("DELETE FROM al_thera_visited WHERE at < now() - interval '#{@keep_days} days'", [])
    end

    :ok
  end
end
