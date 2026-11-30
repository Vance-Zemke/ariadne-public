defmodule WandererAppWeb.AllianceAlertsEventHandler do
  @moduledoc false
  # Alliance Map theme — "My system alerts" (bug 160): what the window and the marks on the map ask the server.
  # The work is in WandererApp.Server.AllianceAlerts. Alerts belong to the user account that is logged in; nobody
  # can read or change another person's list.
  require Logger

  alias WandererApp.Server.AllianceAlerts

  def handle_ui_event("get_alliance_alerts", _body, %{assigns: %{map_id: map_id}} = socket) do
    case user_id(socket) do
      nil -> {:reply, %{ok: false}, socket}
      user_id -> {:reply, Map.put(AllianceAlerts.status(user_id, map_id), :ok, true), socket}
    end
  end

  def handle_ui_event("get_alliance_alert_options", _body, socket),
    do: {:reply, %{options: AllianceAlerts.options()}, socket}

  def handle_ui_event("find_alliance_alert_systems", %{"text" => text} = body, socket),
    do: {:reply, %{found: AllianceAlerts.search(text, search_kind(body))}, socket}

  def handle_ui_event("get_alliance_alert_marks", _body, %{assigns: %{map_id: map_id}} = socket),
    do: {:reply, %{wanted: AllianceAlerts.marks(map_id)}, socket}

  def handle_ui_event("add_alliance_alert", body, %{assigns: %{map_id: map_id}} = socket) when is_map(body) do
    answer(socket, fn user_id -> AllianceAlerts.add(user_id, map_id, own_name(body["by"], socket), body) end)
  end

  def handle_ui_event("remove_alliance_alert", %{"id" => id}, %{assigns: %{map_id: map_id}} = socket) do
    answer(socket, fn user_id -> AllianceAlerts.remove(user_id, map_id, id) end)
  end

  def handle_ui_event("set_alliance_alert_active", %{"id" => id, "on" => on}, %{assigns: %{map_id: map_id}} = socket) do
    answer(socket, fn user_id -> AllianceAlerts.set_active(user_id, map_id, id, on == true) end)
  end

  def handle_ui_event("set_alliance_alert_discord", %{"discord_id" => text}, %{assigns: %{map_id: map_id}} = socket) do
    answer(socket, fn user_id ->
      case AllianceAlerts.discord_set(user_id, text) do
        {:ok, _} -> {:ok, AllianceAlerts.status(user_id, map_id)}
        error -> error
      end
    end)
  end

  def handle_ui_event("test_alliance_alert", _body, %{assigns: %{map_id: map_id}} = socket) do
    answer(socket, fn user_id ->
      case AllianceAlerts.test(user_id, map_id) do
        :ok -> {:ok, %{}}
        error -> error
      end
    end)
  end

  def handle_ui_event(_event, _body, socket), do: {:reply, %{ok: false}, socket}

  defp answer(socket, fun) do
    case user_id(socket) do
      nil ->
        {:reply, %{ok: false, error: "You are not logged in."}, socket}

      user_id ->
        case fun.(user_id) do
          {:ok, %{} = reply} -> {:reply, Map.put(reply, :ok, true), socket}
          {:error, text} when is_binary(text) -> {:reply, %{ok: false, error: text}, socket}
          _ -> {:reply, %{ok: false, error: "That did not work. Please try again."}, socket}
        end
    end
  rescue
    e ->
      Logger.error("[AllianceAlerts] could not answer: #{inspect(e, limit: 5)}")
      {:reply, %{ok: false, error: "That did not work. Please try again."}, socket}
  end

  # which systems a name box of the window wants listed
  defp search_kind(%{"k" => true}), do: :kspace
  defp search_kind(%{"wh" => true}), do: :wh
  defp search_kind(_body), do: :all

  defp user_id(%{assigns: %{current_user: %{id: id}}}) when not is_nil(id), do: to_string(id)
  defp user_id(_), do: nil

  # the name shown on the mark: only one of the asking user's OWN characters (else their first one)
  defp own_name(by, %{assigns: %{current_user: %{characters: chars}}}) when is_list(chars) do
    names = chars |> Enum.map(&Map.get(&1, :name)) |> Enum.filter(&is_binary/1)
    if is_binary(by) and by in names, do: by, else: List.first(names) || ""
  end

  defp own_name(_by, _socket), do: ""
end
