defmodule WandererApp.Map.PositionCalculator do
  @moduledoc false
  require Logger

  @ddrt Application.compile_env(:wanderer_app, :ddrt)

  # Node height
  @h 34
  # Node weight
  @w 130
  # Nodes margin
  @m_x 50
  @m_y 41

  @start_x 0
  @start_y 0

  # Alliance Map theme: extra "keep clear" check against the systems that are
  # really on the map (not just the cached spatial index, which can miss
  # systems — lost on simultaneous updates or evicted from the cache — and
  # then a new system lands exactly on top of an old one, usually at the
  # 3 o'clock spot). Box height 40 = Alliance box (110x40); width stays 130.
  @clear_h 40
  @pad_x 10
  @pad_y 8

  def get_system_bounding_rect(%{position_x: x, position_y: y} = _system) do
    [{x, x + @w}, {y, y + @h}]
  end

  def get_system_bounding_rect(_system), do: [{0, 0}, {0, 0}]

  # Alliance Map theme: boxes of the visible systems on the map, leaving out the
  # system that is about to be placed.
  def occupied_rects(systems, exclude_solar_system_id \\ nil) do
    systems
    |> Enum.filter(fn system ->
      Map.get(system, :visible, true) != false and
        Map.get(system, :solar_system_id) != exclude_solar_system_id and
        is_number(Map.get(system, :position_x)) and is_number(Map.get(system, :position_y))
    end)
    |> Enum.map(fn %{position_x: x, position_y: y} ->
      [{x, x + @w}, {y, y + @clear_h}]
    end)
  end

  def get_new_system_position(old_system, rtree_name, opts, occupied \\ [])

  def get_new_system_position(nil, rtree_name, opts, occupied) do
    {:ok, {x, y}} =
      rtree_name |> check_system_available_positions(@start_x, @start_y, 1, opts, occupied)

    %{x: x, y: y}
  end

  def get_new_system_position(
        %{position_x: start_x, position_y: start_y} = _old_system,
        rtree_name,
        opts,
        occupied
      ) do
    {:ok, {x, y}} =
      rtree_name |> check_system_available_positions(start_x, start_y, 1, opts, occupied)

    %{x: x, y: y}
  end

  defp check_system_available_positions(_rtree_name, _start_x, _start_y, 100, _opts, _occupied),
    do: {:ok, {@start_x, @start_y}}

  defp check_system_available_positions(rtree_name, start_x, start_y, level, opts, occupied) do
    possible_positions = get_available_positions(level, start_x, start_y, opts)

    case get_available_position(possible_positions, rtree_name, occupied) do
      {:ok, nil} ->
        rtree_name
        |> check_system_available_positions(start_x, start_y, level + 1, opts, occupied)

      {:ok, position} ->
        {:ok, position}
    end
  end

  defp get_available_position([], _rtree_name, _occupied), do: {:ok, nil}

  defp get_available_position([position | rest], rtree_name, occupied) do
    if is_available_position(position, rtree_name, occupied) do
      {:ok, position}
    else
      get_available_position(rest, rtree_name, occupied)
    end
  end

  defp is_available_position({x, y} = _position, rtree_name, occupied) do
    # Alliance Map theme: the real systems on the map win over the cached index.
    clear_rect = [{x - @pad_x, x + @w + @pad_x}, {y - @pad_y, y + @clear_h + @pad_y}]

    if Enum.any?(occupied, &rects_overlap?(clear_rect, &1)) do
      false
    else
      case @ddrt.query(get_system_bounding_rect(%{position_x: x, position_y: y}), rtree_name) do
        {:ok, []} ->
          true

        {:ok, _} ->
          false

        _ ->
          true
      end
    end
  end

  # Alliance Map theme
  defp rects_overlap?([{ax1, ax2}, {ay1, ay2}], [{bx1, bx2}, {by1, by2}]) do
    ax1 < bx2 and bx1 < ax2 and ay1 < by2 and by1 < ay2
  end

  def get_available_positions(level, x, y, opts),
    do: adjusted_coordinates(1 + level * 2, x, y, opts)

  defp edge_coordinates(n, _opts) when n > 1 do
    min = -div(n, 2)
    max = div(n, 2)
    # Top edge
    top_edge = for x <- min..max, do: {x, min}
    # Right edge
    right_edge = for y <- min..max, do: {max, y}
    # Bottom edge
    bottom_edge = for x <- max..min, do: {x, max}
    # Left edge
    left_edge = for y <- max..min, do: {min, y}

    # Combine all edges in clockwise order
    (right_edge ++ bottom_edge ++ left_edge ++ top_edge)
    |> Enum.uniq()
  end

  defp sorted_edge_coordinates(n, opts) when n > 1 do
    coordinates = edge_coordinates(n, opts)
    start_index = get_start_index(n, opts[:layout])

    Enum.slice(coordinates, start_index, length(coordinates) - start_index) ++
      Enum.slice(coordinates, 0, start_index)
  end

  defp get_start_index(n, "left_to_right"), do: div(n, 2)

  defp get_start_index(n, "top_to_bottom"), do: div(n, 2) + n - 1

  # Default to left_to_right when layout is nil
  defp get_start_index(n, nil), do: div(n, 2)

  # Alliance Map theme: any other layout (e.g. "straight_chains") uses left_to_right for the ring fallback
  defp get_start_index(n, _layout), do: div(n, 2)

  defp adjusted_coordinates(n, start_x, start_y, opts) when n > 1 do
    sorted_coords = sorted_edge_coordinates(n, opts)

    Enum.map(sorted_coords, fn {x, y} ->
      {
        start_x + x * (@w + @m_x),
        start_y + y * (@h + @m_y)
      }
    end)
  end

  # ---------------------------------------------------------------------------
  # Alliance Map theme (bug 168): "Straight-line chains" layout.
  # A system added by a jump continues the chain in a straight line, away from home:
  #  - jumping from a home system: beside it, left or right (the side with fewer systems first),
  #    then stacked above/below in those columns, then straight above it;
  #  - jumping from any other system: the side opposite the line that leads back towards the nearest
  #    home (no path back: opposite its newest line), then stacked in that column (above, below, further
  #    out) or row (right, left, further out);
  #  - nothing free there: the nearest clear spot, leaning towards the straight-on direction;
  #  - no connections at all / nothing found: Wanderer's own ring.
  # Home = the "al-home" label (Home system tick box) or Wanderer's old Home status (1).
  # ---------------------------------------------------------------------------
  # Wanderer's own spacing (130 + 50 sideways, 34 + 41 up/down) less two snap steps (30) sideways and one (15)
  # up/down. The Thera star is one snap step wider sideways. STEP_X in AllianceWhPredictMap.tsx = @step_x.
  @step_x @w + @m_x - 30
  @step_y @h + @m_y - 15
  @face_gap 20
  @stack_max 6
  @near_max 8

  def straight_chain_position(old_system, systems, connections, rtree_name, opts, occupied \\ [])

  def straight_chain_position(nil, _systems, _connections, rtree_name, opts, occupied),
    do: get_new_system_position(nil, rtree_name, opts, occupied)

  def straight_chain_position(old_system, systems, connections, rtree_name, opts, occupied) do
    spots =
      try do
        chain_spots(old_system, systems, connections)
      rescue
        e ->
          Logger.warning("[AllianceChainLayout] #{inspect(e)}")
          []
      end

    case Enum.find(spots, &is_available_position(&1, rtree_name, occupied)) do
      {x, y} -> %{x: x, y: y}
      nil -> get_new_system_position(old_system, rtree_name, opts, occupied)
    end
  end

  # the spots to try, best first (pure: no map lookups, so it can be tested on its own)
  def chain_spots(
        %{solar_system_id: from_id, position_x: bx, position_y: by},
        systems,
        connections
      )
      when is_number(bx) and is_number(by) do
    pos =
      systems
      |> Enum.filter(fn s ->
        Map.get(s, :visible, true) != false and is_number(Map.get(s, :position_x)) and
          is_number(Map.get(s, :position_y))
      end)
      |> Map.new(fn s -> {s.solar_system_id, {s.position_x, s.position_y}} end)
      |> Map.put(from_id, {bx, by})

    homes =
      systems
      |> Enum.filter(&(Map.has_key?(pos, &1.solar_system_id) and home_system?(&1)))
      |> MapSet.new(& &1.solar_system_id)

    links =
      connections
      |> Enum.map(fn c ->
        {Map.get(c, :solar_system_source), Map.get(c, :solar_system_target), c}
      end)
      |> Enum.filter(fn {a, b, _} -> a != b and Map.has_key?(pos, a) and Map.has_key?(pos, b) end)

    nbrs =
      Enum.reduce(links, %{}, fn {a, b, _}, acc ->
        acc |> Map.update(a, [b], &[b | &1]) |> Map.update(b, [a], &[a | &1])
      end)

    # a stack in a column (or row) stops at the first system that is not joined to the system jumped from
    # (no leapfrogging another branch's system - its line would cross ours)
    ctx = stack_ctx(pos, from_id, MapSet.new(Map.get(nbrs, from_id, [])))

    if MapSet.member?(homes, from_id) do
      home_spots(bx, by, pos, ctx)
    else
      case back_neighbour(from_id, homes, nbrs) || newest_neighbour(from_id, links) do
        nil ->
          []

        n ->
          dir = opposite(face_towards({bx, by}, Map.fetch!(pos, n)))
          straight_spots(bx, by, dir, ctx) ++ nearest_spots(bx, by, dir)
      end
    end
  end

  def chain_spots(_old_system, _systems, _connections), do: []

  def home_system?(system) do
    Map.get(system, :status) == 1 or "al-home" in label_list(Map.get(system, :labels))
  end

  defp label_list(labels) when is_binary(labels) and labels != "" do
    case Jason.decode(labels) do
      {:ok, %{"labels" => list}} when is_list(list) -> list
      {:ok, _} -> []
      _ -> String.split(labels, ",")
    end
  end

  defp label_list(_labels), do: []

  # first step on the shortest path (through the map's lines) from `from` to the nearest home
  defp back_neighbour(from, homes, nbrs) do
    if MapSet.size(homes) == 0,
      do: nil,
      else: bfs_back([{from, nil}], MapSet.new([from]), homes, nbrs)
  end

  defp bfs_back([], _seen, _homes, _nbrs), do: nil

  defp bfs_back([{node, first} | rest], seen, homes, nbrs) do
    {next, seen} =
      nbrs
      |> Map.get(node, [])
      |> Enum.sort()
      |> Enum.reduce({[], seen}, fn n, {acc, s} ->
        if MapSet.member?(s, n), do: {acc, s}, else: {[{n, first || n} | acc], MapSet.put(s, n)}
      end)

    case Enum.find(Enum.reverse(next), fn {n, _} -> MapSet.member?(homes, n) end) do
      {_, f} -> f
      nil -> bfs_back(rest ++ Enum.reverse(next), seen, homes, nbrs)
    end
  end

  defp newest_neighbour(from, links) do
    links
    |> Enum.filter(fn {a, b, _} -> a == from or b == from end)
    |> Enum.max_by(fn {_, _, c} -> stamp(Map.get(c, :inserted_at)) end, fn -> nil end)
    |> case do
      nil -> nil
      {a, b, _} -> if a == from, do: b, else: a
    end
  end

  defp stamp(%DateTime{} = t), do: DateTime.to_unix(t, :microsecond)

  defp stamp(%NaiveDateTime{} = t),
    do: NaiveDateTime.diff(t, ~N[1970-01-01 00:00:00], :microsecond)

  defp stamp(_), do: 0

  # which side of the box at `a` a line to the box at `b` leaves from - the same rule the Alliance map
  # uses to draw the lines (any clear side-to-side gap = left/right, only stacked boxes = top/bottom)
  def face_towards({ax, ay}, {bx, by}) do
    gap_x = abs(bx - ax) - @w
    gap_y = abs(by - ay) - @clear_h

    if gap_x >= @face_gap or gap_x >= gap_y do
      if bx >= ax, do: :e, else: :w
    else
      if by >= ay, do: :s, else: :n
    end
  end

  defp opposite(:e), do: :w
  defp opposite(:w), do: :e
  defp opposite(:n), do: :s
  defp opposite(:s), do: :n

  defp unit(:e), do: {1, 0}
  defp unit(:w), do: {-1, 0}
  defp unit(:n), do: {0, -1}
  defp unit(:s), do: {0, 1}

  # straight on, then the same column (above, below, further out) or row (right, left, further out).
  # ctx (stack_ctx/3) knows where the trunk's own branches are: every step is taken from exactly where the last
  # branch already is (older systems may use other spacing, or have been dragged a little). Each direction stops at the first system that is not one of the trunk's branches (no leapfrogging).
  def straight_spots(bx, by, dir, ctx \\ %{})

  def straight_spots(bx, by, dir, ctx) when dir in [:e, :w] do
    {dx, _} = unit(dir)
    spot = {bx + dx * @step_x, by}
    {x, y} = branch_at(ctx, spot) || spot
    [{x, y} | stack({x, y}, {0, -@step_y}, {0, @step_y}, ctx)]
  end

  def straight_spots(bx, by, dir, ctx) do
    {_, dy} = unit(dir)
    spot = {bx, by + dy * @step_y}
    {x, y} = branch_at(ctx, spot) || spot
    [{x, y} | stack({x, y}, {@step_x, 0}, {-@step_x, 0}, ctx)]
  end

  # both directions together, nearest first (a tie: the first direction - above, or right)
  defp stack({x, y}, one_way, other_way, ctx) do
    a = walk({x, y}, one_way, ctx, @stack_max) |> Enum.map(&{&1, 0})
    b = walk({x, y}, other_way, ctx, @stack_max) |> Enum.map(&{&1, 1})

    (a ++ b)
    |> Enum.sort_by(fn {{sx, sy}, way} -> {abs(sx - x) + abs(sy - y), way} end)
    |> Enum.map(&elem(&1, 0))
  end

  defp walk(_at, _step, _ctx, 0), do: []

  defp walk({x, y}, {dx, dy} = step, ctx, n) do
    spot = {x + dx, y + dy}

    cond do
      blocked_at?(ctx, spot) ->
        []

      branch = branch_at(ctx, spot) ->
        # the trunk's own branch: carry on from exactly where it is (its sideways and up/down position),
        # so the next one sits straight under / above / beside it
        walk(branch, step, ctx, n - 1)

      true ->
        [spot | walk(spot, step, ctx, n - 1)]
    end
  end

  # where the trunk's branches and the other systems are (the trunk itself left out)
  def stack_ctx(pos, from_id, branches) do
    {mine, others} =
      pos
      |> Enum.reject(fn {id, _} -> id == from_id end)
      |> Enum.split_with(fn {id, _} -> MapSet.member?(branches, id) end)

    %{branches: Enum.map(mine, &elem(&1, 1)), others: Enum.map(others, &elem(&1, 1))}
  end

  defp near?({x, y}, {ox, oy}), do: abs(ox - x) < @w + @pad_x and abs(oy - y) < @clear_h + @pad_y

  defp blocked_at?(ctx, spot), do: Enum.any?(Map.get(ctx, :others, []), &near?(spot, &1))

  defp branch_at(ctx, {x, y} = spot) do
    ctx
    |> Map.get(:branches, [])
    |> Enum.filter(&near?(spot, &1))
    |> Enum.min_by(fn {ox, oy} -> abs(ox - x) + abs(oy - y) end, fn -> nil end)
  end

  # from a home: beside it (fewer systems on that side first), then stacked in those columns, then above
  def home_spots(bx, by, pos, ctx \\ %{}) do
    left = Enum.count(pos, fn {_, {x, _}} -> x < bx end)
    right = Enum.count(pos, fn {_, {x, _}} -> x > bx end)
    [first, second] = if left < right, do: [:w, :e], else: [:e, :w]
    [b1 | s1] = straight_spots(bx, by, first, ctx)
    [b2 | s2] = straight_spots(bx, by, second, ctx)
    [b1, b2] ++ s1 ++ s2 ++ [{bx, by - @step_y}] ++ nearest_spots(bx, by, first)
  end

  # every grid spot round the system, nearest first; about the same distance -> the one more straight on
  def nearest_spots(bx, by, dir) do
    {ux, uy} = unit(dir)

    for i <- -@near_max..@near_max, j <- -@near_max..@near_max, {i, j} != {0, 0} do
      dist = :math.sqrt(:math.pow(i * @step_x, 2) + :math.pow(j * @step_y, 2))
      {round(dist / @step_y), -(i * ux + j * uy), abs(j), {bx + i * @step_x, by + j * @step_y}}
    end
    |> Enum.sort()
    |> Enum.map(fn {_, _, _, spot} -> spot end)
  end
end
