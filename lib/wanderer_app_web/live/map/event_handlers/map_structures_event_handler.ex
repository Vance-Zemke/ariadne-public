defmodule WandererAppWeb.MapStructuresEventHandler do
  use WandererAppWeb, :live_component
  use Phoenix.Component
  require Logger

  alias WandererApp.Api.MapSystem
  alias WandererApp.Structure

  alias WandererAppWeb.MapCoreEventHandler

  # Alliance Map theme: tell this browser's map that a system's structures changed (icons on the map refresh)
  def handle_server_event(%{event: :structures_updated, payload: solar_system_id}, socket) do
    socket
    |> WandererAppWeb.MapEventHandler.push_map_event("structures_updated", solar_system_id)
  end

  def handle_server_event(event, socket),
    do: MapCoreEventHandler.handle_server_event(event, socket)

  def handle_ui_event(
        "get_structures",
        %{"system_id" => solar_system_id},
        %{assigns: %{map_id: map_id, map_loaded?: true}} = socket
      ) do
    case MapSystem.read_by_map_and_solar_system(%{
           map_id: map_id,
           solar_system_id: String.to_integer(solar_system_id)
         }) do
      {:ok, system} ->
        {:reply, %{structures: get_system_structures(system.id)}, socket}

      _ ->
        {:reply, %{structures: []}, socket}
    end
  end

  # Alliance Map theme: every structure on the map at once, grouped by solar system id,
  # so each system box can show its structure icons (F = Fortizar, A = Astrahus...)
  def handle_ui_event(
        "get_all_structures",
        _event,
        %{assigns: %{map_id: map_id, map_loaded?: true}} = socket
      ) do
    case MapSystem.read_visible_by_map(%{map_id: map_id}) do
      {:ok, systems} ->
        all =
          systems
          |> Enum.map(fn system ->
            {to_string(system.solar_system_id), get_system_structures(system.id)}
          end)
          |> Enum.reject(fn {_id, list} -> list == [] end)
          |> Map.new()

        {:reply, %{structures: all}, socket}

      _ ->
        {:reply, %{structures: %{}}, socket}
    end
  end

  def handle_ui_event("get_all_structures", _event, socket),
    do: {:reply, %{structures: %{}}, socket}

  # Alliance Map theme: jumps / player kills / rats for the systems on the k-space region map
  # (public EVE + zKillboard numbers, the same for everyone — see WandererApp.Server.AllianceKspaceStats)
  def handle_ui_event("get_kspace_stats", %{"system_ids" => ids}, socket) when is_list(ids),
    do: {:reply, WandererApp.Server.AllianceKspaceStats.get(Enum.take(ids, 2000)), socket}

  # Alliance Map theme: the kills of the last hour in these systems, for the rollover on a kills number
  def handle_ui_event("get_alliance_kills_list", %{"system_ids" => ids}, socket) when is_list(ids),
    do: {:reply, %{kills: WandererApp.Server.AllianceKspaceStats.kills_list(Enum.take(ids, 300))}, socket}

  def handle_ui_event("get_alliance_kills_list", _event, socket), do: {:reply, %{kills: []}, socket}

  # Alliance Map theme: "Populate connections" on Thera — Thera and its EVE Scout exits straight away
  def handle_ui_event(
        "al_thera_populate",
        _event,
        %{assigns: %{map_id: map_id, user_permissions: %{update_system: true}}} = socket
      ) do
    WandererApp.Server.AllianceTheraFill.populate(map_id)
    {:reply, %{ok: true}, socket}
  end

  def handle_ui_event("al_thera_populate", _event, socket), do: {:reply, %{ok: false}, socket}

  def handle_ui_event("get_kspace_stats", _event, socket),
    do: {:reply, %{jumps: %{}, rats: %{}, kills: %{}, kills_source: "esi"}, socket}

  def handle_ui_event(
        "get_structures",
        _event,
        socket
      ) do
    {:reply, %{structures: []}, socket}
  end

  def handle_ui_event(
        "update_structures",
        %{
          "system_id" => solar_system_id,
          "added" => added_structures,
          "updated" => updated_structures,
          "removed" => removed_structures
        },
        %{
          assigns: %{
            map_id: map_id,
            main_character_id: main_character_id,
            main_character_eve_id: main_character_eve_id,
            has_tracked_characters?: true,
            user_permissions: %{update_system: true}
          }
        } = socket
      )
      when not is_nil(main_character_id) do
    with {:ok, system} <- get_map_system(map_id, solar_system_id) do
      Logger.debug(fn ->
        "[handle_ui_event:update_structures] loaded map_system =>\n" <>
          inspect(system, pretty: true)
      end)

      Structure.update_structures(
        system,
        added_structures,
        updated_structures,
        removed_structures,
        main_character_eve_id
      )

      broadcast_structures_updated(system, map_id)

      {:reply, %{structures: get_system_structures(system.id)}, socket}
    else
      _ ->
        {:noreply, socket}
    end
  end

  def handle_ui_event(
        "get_corporation_names",
        %{"search" => search},
        %{assigns: %{current_user: current_user}} = socket
      ) do
    user_chars = current_user.characters

    case Structure.search_corporation_names(user_chars, search) do
      {:ok, results} ->
        {:reply, %{results: results}, socket}

      {:error, reason} ->
        Logger.warning("[MapStructuresEventHandler] corp search failed: #{inspect(reason)}")
        {:reply, %{results: []}, socket}

      _ ->
        {:reply, %{results: []}, socket}
    end
  end

  def handle_ui_event("get_corporation_ticker", %{"corp_id" => corp_id}, socket) do
    case WandererApp.Esi.get_corporation_info(corp_id) do
      {:ok, %{"ticker" => ticker}} ->
        {:reply, %{ticker: ticker}, socket}

      _ ->
        {:reply, %{ticker: nil}, socket}
    end
  end

  defp get_map_system(map_id, solar_system_id) do
    case MapSystem.read_by_map_and_solar_system(%{
           map_id: map_id,
           solar_system_id: String.to_integer(solar_system_id)
         }) do
      {:ok, system} -> {:ok, system}
      _ -> :error
    end
  end

  defp broadcast_structures_updated(system, map_id) do
    Phoenix.PubSub.broadcast!(
      WandererApp.PubSub,
      map_id,
      %{event: :structures_updated, payload: system.solar_system_id}
    )
  end

  def get_system_structures(system_id) do
    results =
      WandererApp.Api.MapSystemStructure.by_system_id!(system_id)
      |> Enum.map(fn record ->
        record
        |> Map.take([
          :id,
          :system_id,
          :solar_system_id,
          :solar_system_name,
          :structure_type_id,
          :character_eve_id,
          :name,
          :notes,
          :owner_name,
          :owner_ticker,
          :owner_id,
          :status,
          :end_time,
          :inserted_at,
          :updated_at,
          :structure_type
        ])
        |> Map.update!(:inserted_at, &Calendar.strftime(&1, "%Y/%m/%d %H:%M:%S"))
        |> Map.update!(:updated_at, &Calendar.strftime(&1, "%Y/%m/%d %H:%M:%S"))
      end)

    Logger.debug(fn ->
      "[get_system_structures] => returning:\n" <> inspect(results, pretty: true)
    end)

    results
  end
end
