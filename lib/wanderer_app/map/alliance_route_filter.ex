defmodule WandererApp.Map.AllianceRouteFilter do
  @moduledoc """
  Alliance Map: the route setting "Avoid IMM and IMM?".

  A connection set to IMM is left out by the database filter (`get_link_pairs_advanced`). This module leaves
  out the connections the map shows as "IMM?": on 1H, with 15 minutes or less of their hour left (the same
  rule as the browser: 45 minutes after the hour started).
  """

  @time_status_1h 1
  @probably_imm_after_minutes 45

  def drop_probably_imm(connections, map_id, %{avoid_imm: true}) when is_list(connections) do
    now = DateTime.utc_now()
    Enum.reject(connections, &probably_imm?(&1, map_id, now))
  end

  def drop_probably_imm(connections, _map_id, _routes_settings), do: connections

  # read straight from the cache: get_start_time/2 would write "now" for a connection that has no start time
  defp probably_imm?(%{id: connection_id, time_status: @time_status_1h}, map_id, now) do
    case WandererApp.Cache.get("map_#{map_id}:conn_#{connection_id}:start_time") do
      %DateTime{} = start_time ->
        DateTime.diff(now, start_time, :minute) >= @probably_imm_after_minutes

      _ ->
        false
    end
  end

  defp probably_imm?(_connection, _map_id, _now), do: false

  @doc """
  The public Thera holes come from EVE Scout's own list. For a hole that is on the map, the map's connection
  decides (it starts on EVE Scout's time, and a person may have corrected it), so its pair is taken out of
  EVE Scout's list here: it is in the route only if the map's own connection passed the route settings.
  A hole that is not on the map stays, on EVE Scout's time.
  """
  def drop_on_map([_ | _] = pairs, map_id) do
    on_map =
      %{map_id: map_id, include_mass_crit: true, include_frig: true, avoid_1h: false, avoid_imm: false}
      |> WandererApp.Api.MapConnection.get_link_pairs_advanced!()
      |> MapSet.new(&pair_key(&1.solar_system_source, &1.solar_system_target))

    Enum.reject(pairs, fn %{first: first, second: second} ->
      MapSet.member?(on_map, pair_key(first, second))
    end)
  end

  def drop_on_map(pairs, _map_id), do: pairs

  defp pair_key(a, b), do: {min(a, b), max(a, b)}
end
