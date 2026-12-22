defmodule WandererAppWeb.MapRoutesEventHandler do
  use WandererAppWeb, :live_component
  use Phoenix.Component
  require Logger

  alias WandererAppWeb.{MapEventHandler, MapCoreEventHandler}

  @alpha_routes_limit_by_type %{
    "trade_hubs" => 5,
    :trade_hubs => 5
  }
  @default_alpha_routes_limit 1
  @paid_routes_limit 15

  # Alliance Map theme — static info sent with the region map route strip
  @alliance_route_attrs [
    :system_class,
    :class_title,
    :security,
    :triglavian_invasion_status,
    :solar_system_id,
    :solar_system_name,
    :region_name,
    :is_shattered
  ]

  def handle_server_event(
        %{
          event: :routes,
          payload: {solar_system_id, %{routes: routes, systems_static_data: systems_static_data}}
        },
        socket
      ),
      do:
        socket
        |> MapEventHandler.push_map_event(
          "routes",
          %{
            solar_system_id: solar_system_id,
            loading: false,
            routes: routes,
            systems_static_data: systems_static_data
          }
        )

  def handle_server_event(
        %{
          event: :user_routes,
          payload: {solar_system_id, %{routes: routes, systems_static_data: systems_static_data}}
        },
        socket
      ),
      do:
        socket
        |> MapEventHandler.push_map_event(
          "user_routes",
          %{
            solar_system_id: solar_system_id,
            loading: false,
            routes: routes,
            systems_static_data: systems_static_data
          }
        )

  def handle_server_event(
        %{
          event: :routes_list_by,
          payload: {solar_system_id, %{routes: routes, systems_static_data: systems_static_data}}
        },
        socket
      ),
      do:
        socket
        |> MapEventHandler.push_map_event(
          "routes_list_by",
          %{
            solar_system_id: solar_system_id,
            loading: false,
            routes: routes,
            systems_static_data: systems_static_data
          }
        )

  def handle_server_event(event, socket),
    do: MapCoreEventHandler.handle_server_event(event, socket)

  def handle_ui_event(
        "get_routes",
        %{"system_id" => solar_system_id, "routes_settings" => routes_settings} = _event,
        %{assigns: %{map_id: map_id, map_loaded?: true}} = socket
      ) do
    {:ok, map} = map_id |> WandererApp.Map.get_map()
    hubs_limit = map |> Map.get(:hubs_limit, 20)

    {:ok, hubs} = map_id |> WandererApp.Map.list_hubs()

    {:ok, pings} = WandererApp.MapPingsRepo.get_by_map(map_id)

    ping_system_ids =
      pings
      |> Enum.flat_map(fn
        %{system: %{solar_system_id: solar_system_id}} -> ["#{solar_system_id}"]
        _ -> []
      end)

    route_hubs = (ping_system_ids ++ hubs) |> Enum.uniq()

    is_hubs_limit_reached = hubs |> Enum.count() > hubs_limit

    Task.async(fn ->
      {:ok, routes} =
        WandererApp.Map.Routes.find(
          map_id,
          route_hubs,
          solar_system_id,
          get_routes_settings(routes_settings),
          is_hubs_limit_reached
        )

      {:routes, {solar_system_id, routes}}
    end)

    if is_hubs_limit_reached do
      {:noreply,
       socket
       |> put_flash(
         :warning,
         "The Map hubs limit has been reached, please try to remove some hubs first, or contact the map administrators."
       )}
    else
      {:noreply, socket}
    end
  end

  def handle_ui_event(
        "get_user_routes",
        %{"system_id" => solar_system_id, "routes_settings" => routes_settings} = _event,
        %{
          assigns: %{
            map_id: map_id,
            map_loaded?: true,
            current_user: current_user,
            is_subscription_active?: is_subscription_active?
          }
        } = socket
      ) do
    {:ok, map} = map_id |> WandererApp.Map.get_map()
    hubs_limit = map |> Map.get(:hubs_limit, 20)

    {:ok, hubs} = WandererApp.MapUserSettingsRepo.get_hubs(map_id, current_user.id)

    is_hubs_limit_reached = hubs |> Enum.count() > hubs_limit

    Task.async(fn ->
      if is_subscription_active? do
        {:ok, routes} =
          WandererApp.Map.Routes.find(
            map_id,
            hubs,
            solar_system_id,
            get_routes_settings(routes_settings),
            is_hubs_limit_reached
          )

        {:user_routes, {solar_system_id, routes}}
      else
        {:user_routes, {solar_system_id, %{routes: [], systems_static_data: []}}}
      end
    end)

    if is_hubs_limit_reached do
      {:noreply,
       socket
       |> put_flash(
         :warning,
         "The user hubs limit has been reached, please try to remove some hubs first, or contact the map administrators."
       )}
    else
      {:noreply, socket}
    end
  end

  def handle_ui_event(
        "get_routes_by",
        %{"system_id" => solar_system_id, "routes_settings" => routes_settings} = event,
        %{assigns: %{map_id: map_id, map_loaded?: true}} = socket
      ) do
    routes_type = Map.get(event, "type", "blueLoot")
    security_type = Map.get(event, "securityType", "both")
    is_subscription_active? = Map.get(socket.assigns, :is_subscription_active?, false)

    routes_limit =
      if is_subscription_active? == true do
        @paid_routes_limit
      else
        Map.get(@alpha_routes_limit_by_type, routes_type, @default_alpha_routes_limit)
      end

    routes_settings =
      routes_settings
      |> get_routes_settings()
      |> Map.put(:security_type, security_type)

    Task.async(fn ->
      {:ok, routes} =
        WandererApp.Map.RoutesBy.find(
          map_id,
          solar_system_id,
          routes_settings,
          routes_type,
          routes_limit
        )

      {:routes_list_by, {solar_system_id, routes}}
    end)

    {:noreply, socket}
  end

  # Alliance Map theme — region map route strip (19 Oct 2026): ONE route from the pilot's system to
  # the clicked system, through the map's wormholes, with Wanderer's own route-service helper and the pilot's
  # Routes window settings. Replies straight away (the route service runs next to the server).
  def handle_ui_event(
        "get_alliance_route",
        %{"from" => from, "to" => to} = event,
        %{assigns: %{map_id: map_id, map_loaded?: true}} = socket
      ) do
    from = "#{from}"
    to = "#{to}"
    settings = event |> Map.get("routes_settings") |> get_routes_settings()

    {:ok, %{routes: routes, systems_static_data: statics}} =
      WandererApp.Map.Routes.find(map_id, [to], from, settings, false)

    systems =
      case Enum.find(routes, fn r -> "#{r.destination}" == to end) do
        %{has_connection: true, systems: s} -> [String.to_integer(from) | s]
        _ -> []
      end

    origin_static =
      case WandererApp.CachedInfo.get_system_static_info(String.to_integer(from)) do
        {:ok, %{} = s} -> [Map.take(s, @alliance_route_attrs)]
        _ -> []
      end

    {:reply,
     %{
       success: systems != [],
       systems: systems,
       systems_static_data: origin_static ++ Enum.reject(statics, &is_nil/1)
     }, socket}
  rescue
    e ->
      Logger.error("[AllianceRoute] could not get route: #{inspect(e)}")
      {:reply, %{success: false, systems: [], systems_static_data: [], error: true}, socket}
  end

  # Alliance Map theme — job M (19 Oct 2026): jumps from k-space systems to the trade hubs, for the
  # wormhole-exit cards. Safest route over STARGATES ONLY (avoid_wormholes: the chain is not used, so the number
  # is "from this exit by gates"), with Wanderer's own route-service helper. Several systems in one request.
  # Reply: %{hub_jumps: %{"<system id>" => %{"<hub id>" => jumps}}} — a hub with no route is left out.
  # Also hub_danger: %{"<system id>" => %{"<hub id>" => [low-sec systems, null-sec systems]}} on that route
  # (the start system is not counted; system class 8 = low-sec, 9 = null-sec).
  @alliance_trade_hubs [30_000_142, 30_002_187, 30_002_659, 30_002_510, 30_002_053]

  def handle_ui_event(
        "get_alliance_hub_jumps",
        %{"system_ids" => system_ids},
        %{assigns: %{map_id: map_id, map_loaded?: true}} = socket
      )
      when is_list(system_ids) do
    hubs = @alliance_trade_hubs |> Enum.map(&"#{&1}")
    settings = %{path_type: "secure", avoid_wormholes: true, include_thera: false}

    hub_jumps =
      system_ids
      |> Enum.map(&"#{&1}")
      |> Enum.uniq()
      |> Enum.take(200)
      |> Task.async_stream(
        fn id ->
          # a failure for one system must not stop the others (tasks are linked to this process)
          try do
            {:ok, %{routes: routes, systems_static_data: static}} =
              WandererApp.Map.Routes.find(map_id, hubs, id, settings, false)

            class_of =
              static
              |> Enum.reject(&is_nil/1)
              |> Map.new(fn s -> {s.solar_system_id, s.system_class} end)

            danger =
              routes
              |> Enum.flat_map(fn
                %{destination: dest, has_connection: true, systems: s} ->
                  [{"#{dest}", [Enum.count(s, &(class_of[&1] == 8)), Enum.count(s, &(class_of[&1] == 9))]}]

                _ ->
                  []
              end)
              |> Map.new()

            jumps =
              routes
              |> Enum.flat_map(fn
                %{destination: dest, has_connection: true, systems: s} -> [{"#{dest}", length(s)}]
                _ -> []
              end)
              |> Map.new()

            # a hub system itself: 0 jumps to its own hub
            jumps = if id in hubs, do: Map.put(jumps, id, 0), else: jumps
            {id, jumps, danger}
          rescue
            e ->
              Logger.error("[AllianceHubs] could not get hub jumps for #{id}: #{inspect(e)}")
              :failed
          end
        end,
        max_concurrency: 4,
        timeout: :timer.seconds(30),
        on_timeout: :kill_task
      )
      |> Enum.flat_map(fn
        {:ok, {id, jumps, danger}} -> [{id, jumps, danger}]
        _ -> []
      end)

    hub_danger = hub_jumps |> Map.new(fn {id, _jumps, danger} -> {id, danger} end)
    hub_jumps = hub_jumps |> Map.new(fn {id, jumps, _danger} -> {id, jumps} end)

    {:reply, %{hub_jumps: hub_jumps, hub_danger: hub_danger}, socket}
  rescue
    e ->
      Logger.error("[AllianceHubs] could not get hub jumps: #{inspect(e)}")
      {:reply, %{hub_jumps: %{}, error: true}, socket}
  end

  def handle_ui_event(
        "add_hub",
        %{"system_id" => solar_system_id} = _event,
        %{
          assigns: %{
            map_id: map_id,
            current_user: current_user,
            main_character_id: main_character_id,
            has_tracked_characters?: true,
            user_permissions: %{update_system: true}
          }
        } =
          socket
      )
      when not is_nil(main_character_id) do
    {:ok, map} = map_id |> WandererApp.Map.get_map()
    hubs_limit = map |> Map.get(:hubs_limit, 20)

    {:ok, hubs} = map_id |> WandererApp.Map.list_hubs()

    if hubs |> Enum.count() < hubs_limit do
      map_id
      |> WandererApp.Map.Server.add_hub(%{
        solar_system_id: solar_system_id
      })

      WandererApp.User.ActivityTracker.track_map_event(:hub_added, %{
        character_id: main_character_id,
        user_id: current_user.id,
        map_id: map_id,
        solar_system_id: solar_system_id
      })

      {:noreply, socket}
    else
      {:noreply,
       socket
       |> put_flash(
         :warning,
         "The Map hubs limit has been reached, please try to remove some hubs first, or contact the map administrators."
       )}
    end
  end

  def handle_ui_event(
        "delete_hub",
        %{"system_id" => solar_system_id} = _event,
        %{
          assigns: %{
            map_id: map_id,
            current_user: current_user,
            main_character_id: main_character_id,
            has_tracked_characters?: true,
            user_permissions: %{update_system: true}
          }
        } =
          socket
      )
      when not is_nil(main_character_id) do
    map_id
    |> WandererApp.Map.Server.remove_hub(%{
      solar_system_id: solar_system_id
    })

    WandererApp.User.ActivityTracker.track_map_event(:hub_removed, %{
      character_id: main_character_id,
      user_id: current_user.id,
      map_id: map_id,
      solar_system_id: solar_system_id
    })

    {:noreply, socket}
  end

  def handle_ui_event(
        "get_user_hubs",
        _event,
        %{
          assigns: %{
            map_id: map_id,
            current_user: current_user
          }
        } =
          socket
      ) do
    {:ok, hubs} = WandererApp.MapUserSettingsRepo.get_hubs(map_id, current_user.id)

    {:reply, %{hubs: hubs}, socket}
  end

  def handle_ui_event(
        "add_user_hub",
        %{"system_id" => solar_system_id} = _event,
        %{
          assigns: %{
            map_id: map_id,
            current_user: current_user
          }
        } =
          socket
      ) do
    {:ok, map} = map_id |> WandererApp.Map.get_map()
    hubs_limit = map |> Map.get(:hubs_limit, 20)

    {:ok, hubs} = WandererApp.MapUserSettingsRepo.get_hubs(map_id, current_user.id)

    if hubs |> Enum.count() < hubs_limit do
      hubs = hubs ++ ["#{solar_system_id}"]

      {:ok, _} =
        WandererApp.MapUserSettingsRepo.update_hubs(
          map_id,
          current_user.id,
          hubs
        )

      {:noreply,
       socket
       |> MapEventHandler.push_map_event(
         "map_updated",
         %{user_hubs: hubs}
       )}
    else
      {:noreply,
       socket
       |> MapEventHandler.push_map_event(
         "map_updated",
         %{user_hubs: hubs}
       )
       |> put_flash(
         :warning,
         "The user hubs limit has been reached, please try to remove some user hubs first, or contact the map administrators."
       )}
    end
  end

  def handle_ui_event(
        "delete_user_hub",
        %{"system_id" => solar_system_id} = _event,
        %{
          assigns: %{
            map_id: map_id,
            current_user: current_user
          }
        } =
          socket
      ) do
    {:ok, hubs} = WandererApp.MapUserSettingsRepo.get_hubs(map_id, current_user.id)

    case hubs |> Enum.member?("#{solar_system_id}") do
      true ->
        hubs = hubs |> Enum.reject(fn hub -> hub == "#{solar_system_id}" end)

        {:ok, _} =
          WandererApp.MapUserSettingsRepo.update_hubs(
            map_id,
            current_user.id,
            hubs
          )

        {:noreply,
         socket
         |> MapEventHandler.push_map_event(
           "map_updated",
           %{user_hubs: hubs}
         )}

      _ ->
        {:noreply,
         socket
         |> MapEventHandler.push_map_event(
           "map_updated",
           %{user_hubs: hubs}
         )}
    end
  end

  def handle_ui_event(
        "set_autopilot_waypoint",
        %{
          "character_eve_ids" => character_eve_ids,
          "add_to_beginning" => add_to_beginning,
          "clear_other_waypoints" => clear_other_waypoints,
          "destination_id" => destination_id
        } = _event,
        %{assigns: %{current_user: current_user, has_tracked_characters?: true}} = socket
      ) do
    character_eve_ids
    |> Task.async_stream(
      fn character_eve_id ->
        set_autopilot_waypoint(
          current_user,
          character_eve_id,
          add_to_beginning,
          clear_other_waypoints,
          destination_id
        )
      end,
      max_concurrency: System.schedulers_online() * 4,
      on_timeout: :kill_task,
      timeout: :timer.minutes(1)
    )
    |> Enum.each(fn _result -> :skip end)

    {:noreply, socket}
  end

  def handle_ui_event(event, body, socket),
    do: MapCoreEventHandler.handle_ui_event(event, body, socket)

  defp get_routes_settings(%{
         "path_type" => path_type,
         "include_mass_crit" => include_mass_crit,
         "include_frig" => include_frig,
         "include_cruise" => include_cruise,
         "avoid_wormholes" => avoid_wormholes,
         "avoid_pochven" => avoid_pochven,
         "avoid_edencom" => avoid_edencom,
         "avoid_triglavian" => avoid_triglavian,
         "include_thera" => include_thera,
         "avoid" => avoid
       } = routes_settings),
       do: %{
         path_type: path_type,
         include_mass_crit: include_mass_crit,
         avoid_1h: al_avoid_1h(routes_settings),
         avoid_imm: al_avoid_imm(routes_settings),
         include_frig: include_frig,
         include_cruise: include_cruise,
         avoid_wormholes: avoid_wormholes,
         avoid_pochven: avoid_pochven,
         avoid_edencom: avoid_edencom,
         avoid_triglavian: avoid_triglavian,
         include_thera: include_thera,
         include_turnur: al_include_turnur(routes_settings),
         avoid: avoid
       }

  defp get_routes_settings(_), do: %{}

  # Alliance Map: "Avoid <1Hr" and "Avoid IMM and IMM?" replace "Include EOL". A browser with settings saved
  # before that still sends include_eol: unticked there means both are avoided
  defp al_avoid_1h(%{"avoid_1h" => value}) when is_boolean(value), do: value
  defp al_avoid_1h(%{"include_eol" => false}), do: true
  defp al_avoid_1h(_), do: false

  defp al_avoid_imm(%{"avoid_imm" => value}) when is_boolean(value), do: value
  defp al_avoid_imm(_), do: true

  # Alliance Map: "Include Turnur connections". A browser that does not send it gets Wanderer's own routes
  defp al_include_turnur(%{"include_turnur" => value}) when is_boolean(value), do: value
  defp al_include_turnur(_), do: false

  defp set_autopilot_waypoint(
         current_user,
         character_eve_id,
         add_to_beginning,
         clear_other_waypoints,
         destination_id
       ) do
    case current_user.characters
         |> Enum.find(fn c -> c.eve_id == character_eve_id end) do
      nil ->
        :skip

      %{id: character_id} = _character ->
        character_id
        |> WandererApp.Character.set_autopilot_waypoint(destination_id,
          add_to_beginning: add_to_beginning,
          clear_other_waypoints: clear_other_waypoints
        )

        :skip
    end
  end
end
