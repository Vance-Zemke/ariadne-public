defmodule WandererApp.Server.AllianceAssets do
  @moduledoc false
  # Alliance Map theme — bug 99 assets, part 1 (5 Nov 2026).
  #
  # Reads a character's assets from EVE ONLY when someone asks (ticking Assets / the wormhole card menu), and only
  # for characters added with the "Access to character assets" tick box (their own EVE app, see config "assets_scope").
  # Light on the server: nothing on disk or in the database. EVE's full item list is summed up and thrown away at
  # once; only a small summary per character (a few KB) is kept in the ETS table :al_assets (made by
  # WandererApp.Server.AllianceKspaceStats). A server restart forgets everything.
  #
  # Rows in :al_assets:
  #   {{:sum, character_id}, summary}                - the last read (kept until a refresh)
  #   {{:busy, character_id}, started_ms}            - a read is on its way
  #   {{:err, character_id}, reason, at_ms}          - the last read failed (kept 2 minutes)
  #   {:prices, %{type_id => isk}, at_ms}            - EVE's average prices, read when first needed, reused 1 hour
  #   {{:loc, location_id}, %{name, system_id}}      - a station's / structure's name and system (never changes)
  #   {{:type, type_id}, %{vol, packaged, group_id, name}} - an item type's volume, group and name from EVE (bug 112)
  #   {{:grp, group_id}, category_id}                - an item group's category from EVE (bug 112)
  #
  # Prices (5 Nov 2026): NOT read every hour — only the first time someone asks for assets, then reused for an
  # hour. A refresh of a character is allowed once an hour (EVE itself only updates the list once an hour).
  require Logger

  @table :al_assets
  @esi "https://esi.evetech.net"
  @user_agent "AllianceMap/1.0 (Wanderer fork, EVE alliance wormhole map)"
  @hour :timer.hours(1)
  @err_keep :timer.minutes(2)
  @busy_max :timer.minutes(5)
  @max_pages 60

  # ---------------------------------------------------------------------------------------------------------
  # public

  @doc "true when the server has the assets EVE app set up (otherwise the tick box and everything else stays hidden)"
  def enabled? do
    config = Application.get_env(:ueberauth, WandererApp.Ueberauth.Strategy.Eve.OAuth, [])
    id = config[:client_id_with_assets]
    secret = config[:client_secret_with_assets]
    is_binary(id) and id != "" and is_binary(secret) and secret != ""
  end

  @doc """
  The summary for one character (a WandererApp.Api.Character, already checked to belong to the asking user).
  Returns {:ok, summary} | :pending | :no_permission | {:error, reason}. Starts a read in the background when
  there is nothing yet.
  """
  def get(%{id: character_id} = character) do
    cond do
      not permitted?(character) ->
        :no_permission

      true ->
        case lookup({:sum, character_id}) do
          {_, summary} ->
            {:ok, summary}

          nil ->
            case :ets.lookup(@table, {:err, character_id}) do
              [{_, reason, at}] ->
                if now_ms() - at < @err_keep do
                  {:error, reason}
                else
                  :ets.delete(@table, {:err, character_id})
                  start_read(character_id)
                end

              _ ->
                start_read(character_id)
            end
        end
    end
  end

  @doc "Read again (button \"Refresh assets\"): allowed once an hour. Returns :pending | {:too_soon, next_ms} | :no_permission"
  def refresh(%{id: character_id} = character) do
    cond do
      not permitted?(character) ->
        :no_permission

      true ->
        case lookup({:sum, character_id}) do
          {_, %{next_refresh_ms: next}} ->
            if now_ms() >= next do
              :ets.delete(@table, {:sum, character_id})
              start_read(character_id)
            else
              {:too_soon, next}
            end

          _ ->
            :ets.delete(@table, {:err, character_id})
            start_read(character_id)
        end
    end
  end

  # ---------------------------------------------------------------------------------------------------------
  # fleet fuel in the jump range (13 Dec 2026): what the fit of a ship adds to its mass, for the cost of sending
  # it through a covert bridge. The only fitted things that change a ship's mass while switched off are armour
  # plates and Higgs Anchor rigs; a Strategic Cruiser's covert subsystem is listed too (it decides whether the
  # ship can take the bridge). Type ids from EVE's static data.
  @mass_mod_types MapSet.new([
    11279, 11293, 11295, 11297, 11299, 11309, 11311, 11317, 11319, 11325, 11327, 11341, 11343, 11349,
    11351, 20345, 20347, 20349, 20351, 20353, 23783, 23785, 23787, 23789, 23791, 23793, 28778, 28780,
    28782, 28784, 28786, 31896, 31898, 31900, 31902, 31904, 31906, 31908, 31910, 31916, 31918, 34266,
    34268, 34306, 34308, 40348, 40349, 40350, 40351, 41456, 41457, 41458, 45586, 45589, 45592, 45595
  ])

  @doc """
  The mass changing things fitted to one ship of a character: {:ok, [type_id] | nil, read_ms} (nil = that ship
  was not in the last read) | :pending | :no_permission | {:error, reason}. Reads the character's assets by
  itself when there is no read yet, and again when the last read is over an hour old (the old read answers
  until the new one is there), so nobody has to open the Assets window.
  """
  def ship_mass_mods(%{id: character_id} = character, ship_item_id) do
    cond do
      not permitted?(character) ->
        :no_permission

      true ->
        case lookup({:sum, character_id}) do
          {_, summary} ->
            if now_ms() >= Map.get(summary, :next_refresh_ms, 0), do: start_read(character_id)
            {:ok, summary |> Map.get(:mass_mods, %{}) |> Map.get(ship_item_id), Map.get(summary, :read_ms)}

          nil ->
            case :ets.lookup(@table, {:err, character_id}) do
              [{_, reason, at}] ->
                if now_ms() - at < @err_keep do
                  {:error, reason}
                else
                  :ets.delete(@table, {:err, character_id})
                  start_read(character_id)
                end

              _ ->
                start_read(character_id)
            end
        end
    end
  end

  # cyno fitted (13 Dec 2026): the three cyno modules (Cynosural Field Generator I, Covert Cynosural Field
  # Generator I, Industrial Cynosural Field Generator). One counts only when it sits in a high slot.
  @cyno_types MapSet.new([21096, 28646, 52694])

  # ship item id => the mass changing types fitted to it, and a cyno module's type when one sits in a high slot
  # (an empty list for a fitted ship without any)
  defp mass_mods_of(items) do
    items
    |> Enum.filter(fn i -> is_binary(i["location_flag"]) and fitted_flag?(i["location_flag"]) end)
    |> Enum.group_by(& &1["location_id"], &{&1["type_id"], &1["location_flag"]})
    |> Map.new(fn {ship, fitted} ->
      {ship,
       for(
         {type, flag} <- fitted,
         MapSet.member?(@mass_mod_types, type) or
           (MapSet.member?(@cyno_types, type) and String.starts_with?(flag, "HiSlot")),
         do: type
       )}
    end)
  end

  # ---------------------------------------------------------------------------------------------------------
  # bug 113 part 2 "Fetch skill level" (7 Nov 2026): a character's freighter skill, read from EVE only when
  # the button is clicked. Needs the scope esi-skills.read_skills.v1 on the assets EVE app (config "assets_scope"),
  # so a character added before that has no permission until it is added again. Only the 5 freighter skills can be
  # asked for. All of a character's levels are kept in memory for 5 minutes, nothing on disk:
  #   {{:skills, character_id}, %{skill_id => {active_level, trained_level}}, at_ms}

  @skills_scope "esi-skills.read_skills.v1"
  # Amarr, Caldari, Gallente, Minmatar Freighter, ORE Freighter
  @freighter_skills [20524, 20526, 20527, 20528, 34327]
  @skills_keep :timer.minutes(5)

  def can_read_skills?(%{scopes: scopes}) when is_binary(scopes),
    do: scopes |> String.split(" ") |> Enum.member?(@skills_scope)

  def can_read_skills?(_), do: false

  # bug 118 (7 Nov 2026): ONE flag everywhere ("assets too" on the Characters page) = added with the CURRENT
  # "Access to character assets" tick (assets + skills). A character added with the old tick counts as having no
  # asset permission until it is added again ("otherwise it's useless and confusing").
  def permitted?(character),
    do: WandererApp.Character.can_read_assets?(character) and can_read_skills?(character)

  @doc "{:ok, active_level, trained_level} | :no_permission | {:error, reason}"
  def skill_level(%{id: character_id} = character, skill_id) do
    cond do
      skill_id not in @freighter_skills ->
        {:error, "not a freighter skill"}

      not can_read_skills?(character) ->
        :no_permission

      true ->
        levels =
          case lookup({:skills, character_id}) do
            {_, l, at} when is_map(l) ->
              if now_ms() - at < @skills_keep, do: {:ok, l}, else: read_skills(character)

            _ ->
              read_skills(character)
          end

        case levels do
          {:ok, l} ->
            {a, t} = Map.get(l, skill_id, {0, 0})
            {:ok, a, t}

          {:error, r} ->
            {:error, r}
        end
    end
  rescue
    e -> {:error, Exception.message(e)}
  end

  defp read_skills(%{id: character_id, eve_id: eve_id, name: name}) do
    {:ok, %{access_token: token}} = WandererApp.Character.get_character(character_id)

    case WandererApp.Esi.ApiClient.get_character_skills(eve_id,
           access_token: token,
           character_id: character_id
         ) do
      {:ok, %{} = body} ->
        list = body["skills"] || body[:skills] || []

        l =
          Map.new(list, fn s ->
            {s["skill_id"] || s[:skill_id],
             {s["active_skill_level"] || s[:active_skill_level] || 0,
              s["trained_skill_level"] || s[:trained_skill_level] || 0}}
          end)

        :ets.insert(@table, {{:skills, character_id}, l, now_ms()})
        Logger.info("[AllianceAssets] #{name}: skills read (#{map_size(l)} skills)")
        {:ok, l}

      {:error, reason} ->
        Logger.warning("[AllianceAssets] skills not read for #{name}: #{inspect(reason, limit: 5)}")
        {:error, to_string_reason(reason)}

      other ->
        Logger.warning("[AllianceAssets] skills not read for #{name}: #{inspect(other, limit: 5)}")
        {:error, to_string_reason(other)}
    end
  end

  # ---------------------------------------------------------------------------------------------------------
  # jump fatigue (13 Dec 2026): when a character's jump fatigue runs out and when it last jumped, read from EVE
  # for the characters whose login has the scope esi-characters.read_fatigue.v1 (on the assets EVE app, config
  # "assets_scope"; a character added before that has no permission until it is added again). EVE keeps its own
  # answer for 5 minutes, so one answer per character is kept that long, in memory only:
  #   {{:fatigue, character_id}, %{expire: iso | nil, last_jump: iso | nil}, at_ms}
  #   {{:fatigue_busy, character_id}, started_ms}

  @fatigue_scope "esi-characters.read_fatigue.v1"
  @fatigue_keep :timer.minutes(5)
  @fatigue_busy_max :timer.seconds(30)

  def can_read_fatigue?(%{scopes: scopes}) when is_binary(scopes),
    do: scopes |> String.split(" ") |> Enum.member?(@fatigue_scope)

  def can_read_fatigue?(_), do: false

  @doc """
  {:ok, %{expire: iso | nil, last_jump: iso | nil}} | :pending | :no_permission. An answer older than 5 minutes
  starts a new read in the background and still answers until the new one is there.
  """
  def fatigue(%{id: character_id} = character) do
    if can_read_fatigue?(character) do
      case lookup({:fatigue, character_id}) do
        {_, f, at} ->
          if now_ms() - at >= @fatigue_keep, do: start_fatigue_read(character)
          {:ok, f}

        _ ->
          start_fatigue_read(character)
          :pending
      end
    else
      :no_permission
    end
  end

  def fatigue(_), do: :no_permission

  defp start_fatigue_read(%{id: character_id, eve_id: eve_id, name: name}) do
    now = now_ms()

    case :ets.lookup(@table, {:fatigue_busy, character_id}) do
      [{_, started}] when now - started < @fatigue_busy_max ->
        :ok

      _ ->
        :ets.insert(@table, {{:fatigue_busy, character_id}, now})

        Task.start(fn ->
          try do
            {:ok, %{access_token: token}} = WandererApp.Character.get_character(character_id)

            case WandererApp.Esi.ApiClient.get_character_fatigue(eve_id,
                   access_token: token,
                   character_id: character_id
                 ) do
              {:ok, %{} = body} ->
                f = %{
                  expire: body["jump_fatigue_expire_date"] || body[:jump_fatigue_expire_date],
                  last_jump: body["last_jump_date"] || body[:last_jump_date]
                }

                :ets.insert(@table, {{:fatigue, character_id}, f, now_ms()})

              other ->
                Logger.warning("[AllianceAssets] jump fatigue not read for #{name}: #{inspect(other, limit: 5)}")
                # kept like an answer, so a read that fails is not tried again at once
                :ets.insert(@table, {{:fatigue, character_id}, %{expire: nil, last_jump: nil, error: true}, now_ms()})
            end
          rescue
            e -> Logger.warning("[AllianceAssets] jump fatigue not read for #{name}: #{Exception.message(e)}")
          catch
            kind, value ->
              Logger.warning("[AllianceAssets] jump fatigue not read for #{name}: #{kind} #{inspect(value, limit: 5)}")
          end

          :ets.delete(@table, {:fatigue_busy, character_id})
        end)

        :ok
    end
  end

  # ---------------------------------------------------------------------------------------------------------
  # reading in the background

  defp start_read(character_id) do
    now = now_ms()

    case :ets.lookup(@table, {:busy, character_id}) do
      [{_, started}] when now - started < @busy_max ->
        :pending

      _ ->
        :ets.insert(@table, {{:busy, character_id}, now})

        Task.start(fn ->
          result =
            try do
              read(character_id)
            rescue
              e -> {:error, Exception.message(e)}
            catch
              kind, value -> {:error, "#{kind} #{inspect(value, limit: 5)}"}
            end

          case result do
            {:ok, summary} ->
              # bug 150: the item list for the search is kept apart, so the normal assets reply never copies it
              {search_items, summary} = Map.pop(summary, :search, [])
              :ets.insert(@table, {{:items, character_id}, search_items})
              :ets.insert(@table, {{:sum, character_id}, summary})

            {:error, reason} ->
              Logger.warning("[AllianceAssets] assets not read for character #{character_id}: #{inspect(reason, limit: 5)}")
              :ets.insert(@table, {{:err, character_id}, to_string_reason(reason), now_ms()})
          end

          :ets.delete(@table, {:busy, character_id})
        end)

        :pending
    end
  end

  defp read(character_id) do
    started = now_ms()

    with {:ok, %{eve_id: eve_id} = character} when not is_nil(eve_id) <-
           WandererApp.Character.get_character(character_id),
         {:ok, prices} <- prices(),
         {:ok, items} <- read_pages(eve_id, character_id) do
      # the login may have been refreshed while reading the pages — use the newest token for structure names
      token =
        case WandererApp.Character.get_character(character_id) do
          {:ok, %{access_token: t}} when is_binary(t) -> t
          _ -> character.access_token
        end

      ships = ship_types()
      custom = custom_names(eve_id, token, items, ships)
      summary = summarise(items, prices, ships, token, character.name, custom)
      # bug 150: item names for the asset search, looked up now so a search is instant
      type_names(items |> Enum.map(& &1["type_id"]) |> Enum.uniq())
      read_at = now_ms()

      Logger.info(
        "[AllianceAssets] #{character.name}: #{length(items)} item stacks read, #{length(summary.locations)} places, " <>
          "total #{round(summary.total)} ISK (#{read_at - started} ms)"
      )

      {:ok,
       summary
       |> Map.merge(%{read_ms: read_at, next_refresh_ms: read_at + @hour, mass_mods: mass_mods_of(items)})}
    else
      {:ok, _} -> {:error, :no_character}
      {:error, reason} -> {:error, reason}
      other -> {:error, other}
    end
  end

  # EVE gives the assets in pages of up to 1,000 stacks; a page with fewer means it was the last one
  defp read_pages(eve_id, character_id, page \\ 1, acc \\ []) do
    {:ok, %{access_token: token}} = WandererApp.Character.get_character(character_id)

    case WandererApp.Esi.ApiClient.get_character_assets(eve_id,
           params: %{datasource: "tranquility", page: page},
           access_token: token,
           character_id: character_id
         ) do
      {:ok, list} when is_list(list) ->
        acc = acc ++ list

        if length(list) >= 1000 and page < @max_pages,
          do: read_pages(eve_id, character_id, page + 1, acc),
          else: {:ok, acc}

      # asked for one page too many
      {:error, :not_found} when page > 1 ->
        {:ok, acc}

      {:error, reason} ->
        {:error, reason}

      other ->
        {:error, other}
    end
  end

  # ---------------------------------------------------------------------------------------------------------
  # adding up

  # Each stack sits in a place (station / structure / in space) or inside another of the character's items (a ship,
  # a container); follow that chain up to the place. A ship = an assembled ship hull (is_singleton) whose type is in
  # Wanderer's ship list; everything else (incl. what is fitted to or inside a ship) counts as "items".
  # Blueprint copies are worth 0 (EVE's average price of a blueprint is the original's).
  defp summarise(items, prices, ships, token, owner, custom) do
    by_item = Map.new(items, fn i -> {i["item_id"], i} end)

    # bug 112 volume (6 Nov 2026): only what has to be hauled or flown out counts. What is fitted to or
    # carried inside an assembled ship is left out (it leaves with the ship).
    # shuttles and capsules (assembled or packaged) are not counted either (6 Nov 2026: "do not count
    # shuttles", "dont count capsules")
    shuttles = shuttle_types()

    counted =
      Enum.reject(items, fn i ->
        MapSet.member?(shuttles, i["type_id"]) or in_assembled_ship?(i, by_item, ships, 0)
      end)

    counted_ids = MapSet.new(counted, & &1["item_id"])
    infos = type_infos(counted |> Enum.map(& &1["type_id"]) |> Enum.uniq())
    cats = group_categories(infos |> Map.values() |> Enum.map(& &1.group_id) |> Enum.uniq())

    # bug 113 suitcases (7 Nov 2026): the assembled freighters here, what is already inside them, what is
    # fitted to them (cargo expanders), the cargo inside other assembled ships (a Bowhead's bay can't take it) + pods
    freighter_ids =
      counted
      |> Enum.filter(fn i ->
        i["is_singleton"] == true and Map.has_key?(ships, i["type_id"]) and
          # same groups as @freighter_groups (defined further down, so not usable here)
          match?(%{group_id: g} when g in [513, 902], Map.get(infos, i["type_id"]))
      end)
      |> MapSet.new(& &1["item_id"])

    in_freighter =
      items
      |> Enum.flat_map(fn i ->
        case freighter_of(i, by_item, freighter_ids, 0) do
          nil -> []
          f -> [{i["item_id"], f}]
        end
      end)
      |> Map.new()

    other_ship_ids =
      counted
      |> Enum.filter(fn i ->
        i["is_singleton"] == true and Map.has_key?(ships, i["type_id"]) and
          not MapSet.member?(freighter_ids, i["item_id"])
      end)
      |> MapSet.new(& &1["item_id"])

    ship_cargo =
      Enum.filter(items, fn i ->
        MapSet.member?(other_ship_ids, i["location_id"]) and not bay_ok_flag?(i["location_flag"] || "")
      end)

    extra_types =
      (Enum.filter(items, &Map.has_key?(in_freighter, &1["item_id"])) ++ ship_cargo)
      |> Enum.map(& &1["type_id"])
      |> Enum.uniq()
      |> Enum.reject(&Map.has_key?(infos, &1))

    infos = Map.merge(infos, type_infos(extra_types))

    cats =
      Map.merge(
        cats,
        group_categories(
          infos |> Map.values() |> Enum.map(& &1.group_id) |> Enum.uniq() |> Enum.reject(&Map.has_key?(cats, &1))
        )
      )

    suit_by_place = suitcases(items, freighter_ids, in_freighter, by_item, infos, prices, ships, owner)
    # 5 Dec 2026: what sits directly inside each item, and the item names, for each ship's fit as text
    kids = Enum.group_by(items, & &1["location_id"])
    names = type_names(items |> Enum.map(& &1["type_id"]) |> Enum.uniq())

    # the fitted modules' kind (faction, deadspace, officer, abyssal), shown in colour in a ship's fit window
    mod_infos =
      items
      |> Enum.filter(&(&1["is_singleton"] == true and fitted_flag?(&1["location_flag"] || "")))
      |> Enum.map(& &1["type_id"])
      |> Enum.uniq()
      |> type_infos()

    # a name the names read above did not bring (EVE refused that ask) is taken from the type's own data
    names =
      (Map.to_list(infos) ++ Map.to_list(mod_infos))
      |> Enum.reduce(names, fn {t, info}, acc ->
        n = Map.get(info, :name)
        if is_binary(n) and not String.starts_with?(n, "Item type "), do: Map.put_new(acc, t, n), else: acc
      end)

    metas =
      mod_infos
      |> Map.new(fn {t, info} -> {t, kind_word(info)} end)
    extra_by_place = hull_extras(counted, other_ship_ids, ship_cargo, by_item, infos, cats, ships)
    pods_by_place = pods(items, by_item, prices)

    groups =
      Enum.reduce(items, %{}, fn i, acc ->
        {place, place_type} = root(i, by_item, 0)
        type_id = i["type_id"]
        qty = i["quantity"] || 1
        price = if i["is_blueprint_copy"] == true, do: 0.0, else: Map.get(prices, type_id, 0.0)
        value = price * qty
        ship_name = if i["is_singleton"] == true, do: Map.get(ships, type_id), else: nil

        g =
          Map.get(acc, place, %{
            type: place_type,
            total: 0.0,
            ships: [],
            ships_value: 0.0,
            items_count: 0,
            items_value: 0.0,
            ships_volume: 0.0,
            other_volume: 0.0,
            volume_missing: 0,
            hulls: %{},
            stuff: %{}
          })

        is_counted = MapSet.member?(counted_ids, i["item_id"])
        # the counted assembled ship this stack is fitted to or inside (nil = none)
        in_ship = if is_counted, do: nil, else: owning_ship(i, by_item, counted_ids, ships, 0)

        # bug 112: assembled ship hull = its assembled volume; everything else = packaged volume x quantity
        g =
          cond do
            is_counted -> add_volume(g, i, Map.get(infos, type_id), cats, ship_name, qty, value)
            in_ship -> add_to_ship_value(g, in_ship, value)
            true -> g
          end

        # 5 Dec 2026: what is fitted to or inside a ship counts as that ship (its value), not as items
        g =
          cond do
            in_ship ->
              %{g | ships_value: g.ships_value + value}

            ship_name ->
              %{g | ships: [{i["item_id"], ship_name, value} | g.ships], ships_value: g.ships_value + value}

            true ->
              %{g | items_count: g.items_count + 1, items_value: g.items_value + value}
          end

        Map.put(acc, place, %{g | total: g.total + value})
      end)

    locations =
      groups
      |> Enum.map(fn {place, g} ->
        info = place_info(place, g.type, token)

        # 5 Dec 2026: each ship with its own value (hull + what is fitted to it + what is inside it), dearest first
        ship_list =
          g.ships
          |> Enum.map(fn {id, n, hull} ->
            full =
              case Map.get(g.hulls, id) do
                {c, _, val, _} when c > 0 -> val
                {_, _, val, _} -> hull + val
                _ -> hull
              end

            {ship_label(n, Map.get(custom, id)), full}
          end)
          |> Enum.sort_by(fn {_, v} -> -v end)

        ship_names = Map.new(g.ships, fn {id, n, _} -> {id, n} end)

        # one row per assembled ship for the "Details" window
        hull_rows =
          for {id, {c, v, val, f}} <- g.hulls, c > 0, into: %{} do
            n = Map.get(ship_names, id)
            own = Map.get(custom, id)
            ship = Map.get(by_item, id)
            # the hull's own kind (tech 2, faction…) for the first row of its fit window
            hull_kind = kind_word(Map.get(infos, ship["type_id"]))
            {fit, fit_rows} = fit_of(ship, n, own, kids, names, prices, metas, hull_kind)

            {id,
             %{
               name: n,
               own: own,
               owner: owner,
               # the station or structure the ship is in
               place: info.name,
               # 7 Dec 2026: its own number, so the browser can end a route there
               place_id: if(info.kind in ["station", "structure"], do: to_string(place)),
               volume: v,
               value: val,
               freighter: f,
               fit: fit,
               fit_rows: fit_rows
             }}
          end

        %{
          id: place,
          kind: info.kind,
          name: info.name,
          system_id: info.system_id,
          total: round(g.total),
          ships_count: length(g.ships),
          ships_value: round(g.ships_value),
          ships: Enum.map(ship_list, fn {n, _} -> n end),
          items_count: g.items_count,
          items_value: round(g.items_value),
          ships_volume: Float.round(g.ships_volume * 1.0, 1),
          other_volume: Float.round(g.other_volume * 1.0, 1),
          volume_missing: g.volume_missing,
          # bug 112: kept in memory for the "Details" window, never sent with the normal assets reply
          detail: %{
            hulls: hull_rows,
            stuff: g.stuff,
            suitcases: Map.get(suit_by_place, place, []),
            hull_extra: Map.get(extra_by_place, place, %{}),
            pods: Map.get(pods_by_place, place, {0, 0.0})
          }
        }
      end)
      |> Enum.sort_by(&(-&1.total))

    # bug 150 asset search (13 Nov 2026): every stack (also fitted, in a cargo hold or in a container), kept in
    # memory only for its owner's own search: {type_id, quantity, ISK, place id, type of what it's inside, EVE flag,
    # the name its owner gave it, the name its owner gave what it's inside, the item id when it is an assembled ship}
    # (the two names: bug 163, 16 Nov 2026; the ship's id: 6 Dec 2026), its kind (EVE's category name, lower case)
    # 6 Dec 2026: EVE's own name of each category (ship, module, subsystem, charge, drone, implant, blueprint...),
    # lower case, for a search like <subsystem>
    cat_names = category_names(cats |> Map.values() |> Enum.uniq())

    search =
      Enum.map(items, fn i ->
        {place, _} = root(i, by_item, 0)
        type_id = i["type_id"]
        qty = i["quantity"] || 1
        price = if i["is_blueprint_copy"] == true, do: 0.0, else: Map.get(prices, type_id, 0.0)
        parent = Map.get(by_item, i["location_id"])
        # 6 Dec 2026: + the item id of an assembled ship (nil for everything else), so each ship is its own row
        ship_id = if i["is_singleton"] == true and Map.has_key?(ships, type_id), do: i["item_id"]

        # the kind of thing it is, for a search like <ship> (nil = none of the kinds that can be searched for)
        info = Map.get(infos, type_id)
        flag = i["location_flag"] || ""

        kind =
          cond do
            Map.has_key?(ships, type_id) -> "ship"
            i["is_blueprint_copy"] == true -> "blueprint"
            not is_nil(info) and Map.has_key?(cat_names, Map.get(cats, info.group_id)) ->
              Map.get(cat_names, Map.get(cats, info.group_id))
            String.starts_with?(flag, "SubSystem") -> "subsystem"
            fitted_flag?(flag) -> "module"
            flag == "DroneBay" -> "drone"
            String.starts_with?(flag, "Fighter") -> "fighter"
            true -> nil
          end

        # 15 Dec 2026: the item id of the ship this is fitted to or inside (the same one whose value it is part of)
        in_ship =
          if not MapSet.member?(counted_ids, i["item_id"]),
            do: owning_ship(i, by_item, counted_ids, ships, 0)

        {type_id, qty, price * qty, place, parent && parent["type_id"], i["location_flag"], Map.get(custom, i["item_id"]),
         parent && Map.get(custom, parent["item_id"]), ship_id, kind, in_ship && in_ship["item_id"]}
      end)

    %{total: Enum.reduce(locations, 0, &(&1.total + &2)), locations: locations, search: search}
  end

  # ---------------------------------------------------------------------------------------------------------
  # bug 150 asset search (13 Nov 2026)

  @search_max 500

  @doc "the asset search list of one character (empty until its assets have been read)"
  def search_items(character_id) do
    case lookup({:items, character_id}) do
      {_, list} when is_list(list) -> list
      _ -> []
    end
  end

  @doc """
  bug 150: search the given characters' assets. owned = [{character name, summary, search_items}] - the caller
  passes ONLY the asking user's own characters. The same item of the same character in the same spot is one row.
  Returns %{rows: [...], more: rows left out over 500}.

  bug 163 (16 Nov 2026): the words are looked for in everything a row shows (item name, the names the owner gave
  his ships and containers, system, station / structure, what the item is inside, character). opts: query2 = a
  second set of words, op = "and" / "or" / "not" between the two, system_id = instead of query2: only that system.
  """
  def search(owned, query, opts \\ %{}) do
    q1 = search_words(query)
    sys = search_system(Map.get(opts, :system_id))
    q2 = if sys, do: nil, else: search_words(Map.get(opts, :query2))
    op = if Map.get(opts, :op) in ["or", "not"], do: Map.get(opts, :op), else: "and"

    if is_nil(q1) and is_nil(q2) and is_nil(sys) do
      %{rows: [], more: 0}
    else
      owned = Enum.map(owned, fn {who, s, list} -> {who, s, Enum.map(list, &with_ship_id/1)} end)

      # 6 Dec 2026: each assembled ship's row of the "Details" window (its full value and its fit), by its item id
      hull_of =
        for {_, s, _} <- owned,
            l <- s.locations,
            Map.has_key?(l, :detail),
            {id, h} <- Map.get(l.detail, :hulls, %{}),
            into: %{},
            do: {id, h}

      ids =
        owned
        |> Enum.flat_map(fn {_, _, list} -> Enum.flat_map(list, &[elem(&1, 0), elem(&1, 4)]) end)
        |> Enum.reject(&is_nil/1)
        |> Enum.uniq()

      names = type_names(ids)
      names_low = Map.new(names, fn {id, n} -> {id, String.downcase(n)} end)

      # the same place can be in several characters' lists; a character without docking access to a structure has it
      # without a system (16 Nov 2026: only one character's things showed "in" a wormhole system) - keep the one
      # that knows its system
      place_of =
        for {_, s, _} <- owned, l <- s.locations, reduce: %{} do
          acc ->
            case Map.get(acc, l.id) do
              %{system_id: sys} when not is_nil(sys) -> acc
              _ -> Map.put(acc, l.id, l)
            end
        end

      sys_names =
        place_of
        |> Map.values()
        |> Enum.map(&Map.get(&1, :system_id))
        |> Enum.reject(&is_nil/1)
        |> Enum.uniq()
        |> Map.new(fn s -> {s, system_name(s)} end)

      place_low =
        Map.new(place_of, fn {id, l} ->
          {id, String.downcase("#{Map.get(l, :name)} #{Map.get(sys_names, Map.get(l, :system_id))}")}
        end)

      # one set of words -> a check for one stack
      words_check = fn q0 ->
        # 6 Dec 2026: a kind in pointed brackets, e.g. <ship>, alone or beside other words
        {kind, q} =
          case Regex.run(~r/<\s*([^<>]+?)\s*>/, q0) do
            [whole, k] -> {k, q0 |> String.replace(whole, " ") |> String.trim()}
            _ -> {nil, q0}
          end

        q = if String.length(q) < 2, do: nil, else: q

        types = for {id, n} <- names_low, q && String.contains?(n, q), into: MapSet.new(), do: id
        places = for {id, n} <- place_low, q && String.contains?(n, q), into: MapSet.new(), do: id

        fn who_low, {t, _, _, place, ptype, flag, own, pname, _ship_id, its_kind, _in_ship} ->
          (is_nil(kind) or (is_binary(its_kind) and (its_kind == kind or its_kind <> "s" == kind))) and
            (is_nil(q) or MapSet.member?(types, t) or (not is_nil(ptype) and MapSet.member?(types, ptype)) or
               MapSet.member?(places, place) or String.contains?(who_low, q) or
               has_words?(own, q) or has_words?(pname, q) or has_words?(inside_word(flag, ptype), q))
        end
      end

      check1 = q1 && words_check.(q1)

      check2 =
        cond do
          sys ->
            in_sys = for {id, l} <- place_of, Map.get(l, :system_id) == sys, into: MapSet.new(), do: id
            fn _who_low, stack -> MapSet.member?(in_sys, elem(stack, 3)) end

          q2 ->
            words_check.(q2)

          true ->
            nil
        end

      keep? = fn who_low, stack ->
        a = is_nil(check1) or check1.(who_low, stack)
        b = is_nil(check2) or check2.(who_low, stack)

        case op do
          "or" -> (not is_nil(check1) and a) or (not is_nil(check2) and b)
          "not" -> a and (is_nil(check2) or not b)
          _ -> a and b
        end
      end

      kept =
        for {who, _, list} <- owned,
            who_low = String.downcase(to_string(who)),
            stack <- list,
            keep?.(who_low, stack),
            do: {who, stack}

      # 15 Dec 2026: the ships found. Each counts in the totals with its full value (hull, fit and cargo), so what is
      # fitted to it or inside it, when found too, is not added a second time
      ships_found =
        for {_, stack} <- kept, id = elem(stack, 8), Map.has_key?(hull_of, id), into: MapSet.new(), do: id

      # per row: how many, its own value, and the part of that value that still has to be added to the totals
      grouped =
        Enum.reduce(kept, %{}, fn {who, {t, qty, value, place, ptype, flag, own, pname, ship_id, _kind, in_ship}}, acc ->
          key = {who, t, place, ptype, inside_word(flag, ptype), own, pname, ship_id}
          add = if MapSet.member?(ships_found, in_ship), do: 0, else: value
          Map.update(acc, key, {qty, value, add}, fn {a, b, c} -> {a + qty, b + value, c + add} end)
        end)

      rows =
        grouped
        |> Enum.map(fn {{who, t, place, ptype, word, own, pname, ship_id}, {qty, value, add}} ->
          l = Map.get(place_of, place, %{})
          sys_id = Map.get(l, :system_id)
          name = Map.get(names, t, "Item type #{t}")
          hull = ship_id && Map.get(hull_of, ship_id)

          %{
            # an assembled ship is named like in the "Details" window: Nighthawk "its own name" / "no name"
            item: if(ship_id, do: ~s(#{name} "#{own || "no name"}"), else: with_own_name(name, own)),
            is_ship: not is_nil(ship_id),
            # value stays the stack's own value (the hull); the ship's full value (hull, fit and cargo) and its fit
            # go beside it
            ship:
              hull &&
                %{
                  id: to_string(ship_id),
                  name: hull.name,
                  own: hull.own,
                  owner: hull.owner,
                  place: hull.place,
                  place_id: Map.get(hull, :place_id),
                  fit: hull.fit,
                  fit_rows: hull.fit_rows,
                  count: 1,
                  volume: Float.round(hull.volume * 1.0, 1),
                  value: round(hull.value),
                  freighter: hull.freighter
                },
            qty: qty,
            value: round(value),
            # what this row adds to the totals (not sent to the browser)
            add: if(hull, do: round(hull.value), else: round(add)),
            character: who,
            place: Map.get(l, :name),
            kind: Map.get(l, :kind, "other"),
            # 7 Dec 2026: the station's or structure's own number, so the browser can end a route there
            place_id: if(Map.get(l, :kind) in ["station", "structure"], do: to_string(place)),
            system_id: sys_id && to_string(sys_id),
            system: sys_id && Map.get(sys_names, sys_id),
            inside: inside_text(word, ptype && with_own_name(Map.get(names, ptype, "Item type #{ptype}"), pname))
          }
        end)
        # same system together (by name, no system last), then by character, then biggest value first
        # 6 Dec 2026: a character's assembled ships first, so what is fitted to them does not sit between them
        |> Enum.sort_by(
          &{is_nil(&1.system), &1.system || "", &1.character, not &1.is_ship, -((&1.ship && &1.ship.value) || &1.value)}
        )

      # 16 Nov 2026: the totals count EVERY row found, also those over the 500 shown (Jita showed 105b of 118b)
      sys_totals =
        rows
        |> Enum.group_by(& &1.system_id)
        |> Map.new(fn {sys_id, l} -> {sys_id || "none", Enum.reduce(l, 0, &(&1.add + &2))} end)

      # how many items (the "How many" column added up), also of EVERY row found
      sys_qty =
        rows
        |> Enum.group_by(& &1.system_id)
        |> Map.new(fn {sys_id, l} -> {sys_id || "none", Enum.reduce(l, 0, &(&1.qty + &2))} end)

      %{
        rows: rows |> Enum.take(@search_max) |> Enum.map(&Map.delete(&1, :add)),
        more: max(length(rows) - @search_max, 0),
        total: Enum.reduce(rows, 0, &(&1.add + &2)),
        sys_totals: sys_totals,
        total_qty: Enum.reduce(rows, 0, &(&1.qty + &2)),
        sys_qty: sys_qty
      }
    end
  end

  # a search stack kept from before 6 Dec 2026 has no ship id and no kind yet
  defp with_ship_id({a, b, c, d, e, f, g, h}), do: {a, b, c, d, e, f, g, h, nil, nil, nil}
  defp with_ship_id({a, b, c, d, e, f, g, h, i}), do: {a, b, c, d, e, f, g, h, i, nil, nil}
  defp with_ship_id({a, b, c, d, e, f, g, h, i, j}), do: {a, b, c, d, e, f, g, h, i, j, nil}
  defp with_ship_id(stack), do: stack


  # the words of one search box, lower case; nil = fewer than 2 letters
  defp search_words(q) do
    q = q |> to_string() |> String.trim() |> String.downcase()
    if String.length(q) < 2, do: nil, else: q
  end

  defp search_system(nil), do: nil
  defp search_system(id) when is_integer(id), do: id

  defp search_system(id) do
    case Integer.parse(to_string(id)) do
      {n, ""} -> n
      _ -> nil
    end
  end

  defp has_words?(nil, _q), do: false
  defp has_words?(text, q), do: String.contains?(String.downcase(text), q)

  # "Large Secure Container 'the name its owner gave it'"
  defp with_own_name(name, nil), do: name
  defp with_own_name(name, own), do: "#{name} '#{own}'"

  # bug 163 (16 Nov 2026): the names a character gave its own ships and containers, %{item_id => name}, for the
  # asset search. EVE: POST /characters/{id}/assets/names/ (the same permission as the assets, up to 1,000 ids
  # per ask). Asked only for assembled ships and for things that hold other items. Should EVE refuse a whole ask
  # (an id in it that cannot have a name), the ask is split in two and tried again - at most @names_asks asks per
  # read, and none once EVE's error allowance runs low. Whatever is not read simply has no name.
  @names_asks 6

  defp custom_names(eve_id, token, items, ships) do
    parents = MapSet.new(items, & &1["location_id"])

    ids =
      items
      |> Enum.filter(fn i ->
        i["is_singleton"] == true and
          (Map.has_key?(ships, i["type_id"]) or MapSet.member?(parents, i["item_id"]))
      end)
      |> Enum.map(& &1["item_id"])
      |> Enum.uniq()

    {found, _} =
      ids
      |> Enum.chunk_every(1000)
      |> Enum.reduce({%{}, @names_asks}, fn chunk, {acc, left} ->
        {got, left} = custom_names_chunk(eve_id, token, chunk, left)
        {Map.merge(acc, got), left}
      end)

    found
  rescue
    e ->
      Logger.info("[AllianceAssets] names of ships and containers not read: #{Exception.message(e)}")
      %{}
  end

  defp custom_names_chunk(_eve_id, _token, [], left), do: {%{}, left}
  defp custom_names_chunk(_eve_id, _token, _ids, left) when left <= 0, do: {%{}, 0}

  defp custom_names_chunk(eve_id, token, ids, left) do
    reply = custom_names_from_eve(eve_id, token, ids)
    left = if errors_low?(reply), do: 0, else: left - 1

    case reply do
      {:ok, %{status: 200, body: list}} when is_list(list) ->
        got =
          list
          |> Enum.flat_map(fn
            %{"item_id" => id, "name" => n} when is_binary(n) ->
              n = String.trim(n)
              if n in ["", "None"], do: [], else: [{id, n}]

            _ ->
              []
          end)
          |> Map.new()

        {got, left}

      {:ok, %{status: status}} when status in [400, 404] and length(ids) > 1 ->
        {a, b} = Enum.split(ids, div(length(ids), 2))
        {got_a, left} = custom_names_chunk(eve_id, token, a, left)
        {got_b, left} = custom_names_chunk(eve_id, token, b, left)
        {Map.merge(got_a, got_b), left}

      other ->
        Logger.info("[AllianceAssets] names of ships and containers not read from EVE: #{short(other)}")
        {%{}, left}
    end
  end

  # EVE allows 100 failed asks a minute for the whole server - stop well before that
  defp errors_low?({:ok, %{headers: headers}}) do
    case headers |> Map.new() |> Map.get("x-esi-error-limit-remain") do
      [v | _] -> errors_low_number?(v)
      v when is_binary(v) -> errors_low_number?(v)
      _ -> false
    end
  rescue
    _ -> false
  end

  defp errors_low?(_), do: false

  defp errors_low_number?(v) do
    case Integer.parse(v) do
      {n, _} -> n < 50
      _ -> false
    end
  end

  defp custom_names_from_eve(eve_id, token, ids) do
    Req.post(@esi <> "/characters/#{eve_id}/assets/names/",
      json: ids,
      finch: WandererApp.Finch,
      headers: [{"user-agent", @user_agent}, {"authorization", "Bearer #{token}"}],
      retry: false,
      receive_timeout: 30_000
    )
  rescue
    e -> {:error, Exception.message(e)}
  end

  # what the EVE flag says about where an item sits inside its parent (a ship or a container)
  defp inside_word(_flag, nil), do: nil

  defp inside_word(flag, _ptype) do
    f = to_string(flag)

    cond do
      String.contains?(f, "Slot") -> "fitted to"
      f == "Cargo" -> "in the cargo of"
      f == "DroneBay" -> "in the drone bay of"
      String.starts_with?(f, "Fighter") -> "in the fighter bay of"
      f == "ShipHangar" -> "in the ship bay of"
      f == "FleetHangar" -> "in the fleet hangar of"
      String.starts_with?(f, "Specialized") -> "in a special hold of"
      String.starts_with?(f, "CorpSAG") -> "in the corporation hangar of"
      true -> "in"
    end
  end

  defp inside_text(nil, _name), do: nil
  defp inside_text(word, name), do: "#{word} #{article(name)} #{name}"

  defp article(name) do
    if String.match?(to_string(name), ~r/^[AEIOUaeiou]/), do: "an", else: "a"
  end

  defp system_name(sys) do
    case WandererApp.CachedInfo.get_system_static_info(sys) do
      {:ok, %{solar_system_name: n}} when is_binary(n) -> n
      _ -> to_string(sys)
    end
  rescue
    _ -> to_string(sys)
  end

  # bug 150: item type names %{type_id => name}: from our caches first, then EVE's /universe/names/ (up to 1,000
  # ids per ask, no login needed); kept until the server restarts
  def type_names(ids) do
    {known, missing} =
      Enum.reduce(ids, {%{}, []}, fn id, {k, m} ->
        case lookup({:tname, id}) || lookup({:type, id}) do
          {_, n} when is_binary(n) -> {Map.put(k, id, n), m}
          {_, %{name: n}} when is_binary(n) -> {Map.put(k, id, n), m}
          _ -> {k, [id | m]}
        end
      end)

    fetched =
      missing
      |> Enum.chunk_every(1000)
      |> Enum.flat_map(fn chunk ->
        case names_from_eve(chunk) do
          {:ok, %{status: 200, body: list}} when is_list(list) ->
            for %{"id" => id, "name" => n} <- list, is_binary(n) do
              :ets.insert(@table, {{:tname, id}, n})
              {id, n}
            end

          other ->
            Logger.info("[AllianceAssets] item names not read from EVE: #{short(other)}")
            []
        end
      end)
      |> Map.new()

    if missing != [] do
      Logger.info("[AllianceAssets] item names read from EVE: #{map_size(fetched)} of #{length(missing)} new ones")
    end

    Map.merge(known, fetched)
  end

  defp names_from_eve(ids) do
    Req.post(@esi <> "/universe/names/",
      json: ids,
      finch: WandererApp.Finch,
      headers: [{"user-agent", @user_agent}],
      retry: false,
      receive_timeout: 30_000
    )
  rescue
    e -> {:error, Exception.message(e)}
  end

  # ---------------------------------------------------------------------------------------------------------
  # bug 113 suitcases (7 Nov 2026)

  defp item_value(i, prices),
    do:
      if(i["is_blueprint_copy"] == true,
        do: 0.0,
        else: Map.get(prices, i["type_id"], 0.0) * (i["quantity"] || 1)
      )

  # fitted (high / mid / low / rig / subsystem slots)
  defp fitted_flag?(flag), do: String.contains?(flag, "Slot")

  # what may stay inside a ship in a ship maintenance bay: fitted modules, drones, fighters (charges are checked
  # by category). Everything else in it = cargo (not checked in EVE's own data, forum posts only)
  defp bay_ok_flag?(flag),
    do: fitted_flag?(flag) or flag == "DroneBay" or String.starts_with?(flag, "Fighter")

  # the assembled freighter this item is inside (any depth), or nil
  defp freighter_of(i, by_item, fids, depth) do
    parent = Map.get(by_item, i["location_id"])

    cond do
      is_nil(parent) or depth >= 12 -> nil
      MapSet.member?(fids, parent["item_id"]) -> parent["item_id"]
      true -> freighter_of(parent, by_item, fids, depth + 1)
    end
  end

  # %{place => [suitcase]}: one per assembled freighter
  defp suitcases(items, freighter_ids, in_freighter, by_item, infos, prices, ships, owner) do
    items
    |> Enum.filter(&MapSet.member?(freighter_ids, &1["item_id"]))
    |> Enum.map(fn f ->
      fid = f["item_id"]
      info = Map.get(infos, f["type_id"]) || %{}

      acc =
        items
        |> Enum.filter(&(Map.get(in_freighter, &1["item_id"]) == fid))
        |> Enum.reduce(%{mult: 1.0, cargo: 0.0, bay: 0.0, value: 0.0}, fn k, a ->
          direct = k["location_id"] == fid
          flag = k["location_flag"] || ""
          ki = Map.get(infos, k["type_id"])

          cond do
            direct and fitted_flag?(flag) ->
              %{a | mult: a.mult * ((ki && ki[:cmult]) || 1.0)}

            direct and flag == "ShipHangar" ->
              %{a | bay: a.bay + ((ki && ki.vol) || 0.0), value: a.value + item_value(k, prices)}

            direct ->
              vol =
                cond do
                  is_nil(ki) -> 0.0
                  k["is_singleton"] == true -> ki.vol
                  true -> (ki.packaged || ki.vol) * (k["quantity"] || 1)
                end

              %{a | cargo: a.cargo + vol, value: a.value + item_value(k, prices)}

            # inside something that is inside the freighter (a ship in the bay…): only its value
            true ->
              %{a | value: a.value + item_value(k, prices)}
          end
        end)

      {place, _} = root(f, by_item, 0)

      {place,
       %{
         id: to_string(fid),
         type_id: f["type_id"],
         name: Map.get(ships, f["type_id"]),
         owner: owner,
         cap: Map.get(info, :cap) || 0.0,
         smb: Map.get(info, :smb) || 0.0,
         mult: Float.round(acc.mult, 6),
         loaded_cargo: Float.round(acc.cargo, 1),
         loaded_bay: Float.round(acc.bay, 1),
         loaded_value: round(acc.value)
       }}
    end)
    |> Enum.group_by(fn {p, _} -> p end, fn {_, s} -> s end)
  end

  # %{place => %{ship item id => %{packaged, cargo_units}}} for the other assembled ships
  defp hull_extras(counted, other_ship_ids, ship_cargo, by_item, infos, cats, _ships) do
    with_cargo =
      ship_cargo
      |> Enum.reject(fn i ->
        case Map.get(infos, i["type_id"]) do
          %{group_id: g} -> Map.get(cats, g) == 8
          _ -> false
        end
      end)
      |> MapSet.new(& &1["location_id"])

    counted
    |> Enum.filter(&MapSet.member?(other_ship_ids, &1["item_id"]))
    |> Enum.reduce(%{}, fn s, acc ->
      {place, _} = root(s, by_item, 0)
      info = Map.get(infos, s["type_id"])
      packaged = if info, do: info.packaged || info.vol, else: nil
      c = if MapSet.member?(with_cargo, s["item_id"]), do: 1, else: 0
      e = %{packaged: packaged, cargo_units: c}

      Map.update(acc, place, %{s["item_id"] => e}, &Map.put(&1, s["item_id"], e))
    end)
  end

  # %{place => {capsules, ISK}}: capsules + everything inside them (7 Nov 2026: a separate value)
  defp pods(items, by_item, prices) do
    caps = capsule_types()

    items
    |> Enum.filter(fn i -> MapSet.member?(caps, i["type_id"]) or under_capsule?(i, by_item, caps, 0) end)
    |> Enum.reduce(%{}, fn i, acc ->
      {place, _} = root(i, by_item, 0)
      n = if MapSet.member?(caps, i["type_id"]), do: i["quantity"] || 1, else: 0
      Map.update(acc, place, {n, item_value(i, prices)}, fn {c, v} -> {c + n, v + item_value(i, prices)} end)
    end)
  end

  defp under_capsule?(i, by_item, caps, depth) do
    parent = Map.get(by_item, i["location_id"])

    cond do
      is_nil(parent) or depth >= 12 -> false
      MapSet.member?(caps, parent["type_id"]) -> true
      true -> under_capsule?(parent, by_item, caps, depth + 1)
    end
  end

  # bug 112: what is fitted to / carried inside an assembled ship adds to that ship's value in the Details window
  # (6 Nov 2026: "that ship is a collection of items not just a hull"). The ship = the outermost counted
  # assembled ship up the chain (a ship inside a carrier adds to the carrier). Inside a shuttle / capsule: nothing.
  # 5 Dec 2026: kept per ship (its item id), not per hull type, so two ships of one type each have their own value.
  defp add_to_ship_value(g, ship, value) do
    id = ship["item_id"]
    {n, v, val, f} = Map.get(g.hulls, id, {0, 0.0, 0.0, false})
    %{g | hulls: Map.put(g.hulls, id, {n, v, val + value, f})}
  end

  # Nighthawk "Ratter"; without a name of its own just the type
  defp ship_label(name, nil), do: name
  defp ship_label(name, own), do: ~s(#{name} "#{own}")

  # 5 Dec 2026: one assembled ship's fit as EFT text (pyfa's "Import from clipboard" and EVE's fitting window read
  # it): low, mid, high slots, rigs, subsystems (a loaded charge after its module), then drones, fighters, cargo.
  # From the EVE flag of each stack directly inside the ship. In a slot the module is the assembled one, a charge
  # the stack (not checked in EVE's own data).
  @fit_racks ["LoSlot", "MedSlot", "HiSlot", "RigSlot", "SubSystemSlot"]

  # Returns {the EFT text, the same fit as rows for the fit window}: rows = a list of sections (hull, each rack,
  # each bay), each row %{n: its line, v: its ISK (a module with its loaded charge), m: the module's kind or nil}.
  defp fit_of(ship, hull_name, own, kids, names, prices, metas, hull_kind) do
    inside = Map.get(kids, ship["item_id"], [])
    name_of = fn i -> Map.get(names, i["type_id"]) || "Item type #{i["type_id"]}" end
    isk = fn list -> list |> Enum.map(&item_value(&1, prices)) |> Enum.sum() |> round() end

    racks =
      @fit_racks
      |> Enum.map(fn rack ->
        inside
        |> Enum.filter(&String.starts_with?(&1["location_flag"] || "", rack))
        |> Enum.group_by(& &1["location_flag"])
        |> Enum.sort_by(fn {flag, _} -> slot_number(flag, rack) end)
        |> Enum.flat_map(fn {_, in_slot} ->
          case Enum.split_with(in_slot, &(&1["is_singleton"] == true)) do
            {[m | _], [c | _]} ->
              [%{n: "#{name_of.(m)}, #{name_of.(c)}", v: isk.([m, c]), m: Map.get(metas, m["type_id"])}]

            {[m | _], []} ->
              [%{n: name_of.(m), v: isk.([m]), m: Map.get(metas, m["type_id"])}]

            _ ->
              []
          end
        end)
      end)

    stacks = fn wanted ->
      inside
      |> Enum.filter(fn i -> wanted.(i["location_flag"] || "") end)
      |> Enum.group_by(name_of)
      |> Enum.map(fn {n, list} ->
        %{n: "#{n} x#{list |> Enum.map(&(&1["quantity"] || 1)) |> Enum.sum()}", v: isk.(list), m: nil}
      end)
      |> Enum.sort_by(& &1.n)
    end

    bays = [
      stacks.(&(&1 == "DroneBay")),
      stacks.(&String.starts_with?(&1, "Fighter")),
      stacks.(&(&1 == "Cargo"))
    ]

    section = fn lists ->
      lists
      |> Enum.reject(&(&1 == []))
      |> Enum.map(fn rows -> rows |> Enum.map(& &1.n) |> Enum.join("\n") end)
      |> Enum.join("\n\n")
    end

    text =
      ["[#{hull_name}, #{own || hull_name}]\n" <> section.(racks), section.(bays)]
      |> Enum.reject(&(&1 == ""))
      |> Enum.join("\n\n\n")

    {text, [[%{n: hull_name, v: isk.([ship]), m: hull_kind}] | Enum.reject(racks ++ bays, &(&1 == []))]}
  end

  # the kind of a module or hull from its type data (nil = nothing special). An officer module is known by its
  # name ("…'s Modified …"): for some of them EVE's meta group number (dogma 1692) says faction, although EVE's
  # own type data and the game say officer. Tech 2 comes from the tech level when there is no meta group.
  defp kind_word(nil), do: nil

  defp kind_word(info) do
    cond do
      Regex.match?(~r/['’]s Modified /u, Map.get(info, :name) || "") -> "officer"
      w = meta_word(Map.get(info, :meta)) -> w
      Map.get(info, :tech) == 2.0 -> "t2"
      true -> nil
    end
  end

  # EVE's meta groups: 2 tech 2 (orange corner), 3 storyline and 4 faction (green tag), 5 officer (purple),
  # 6 deadspace (blue), 15 abyssal (red)
  defp meta_word(m) when is_number(m) do
    case trunc(m) do
      2 -> "t2"
      3 -> "storyline"
      4 -> "faction"
      5 -> "officer"
      6 -> "deadspace"
      15 -> "abyssal"
      _ -> nil
    end
  end

  defp meta_word(_), do: nil

  defp slot_number(flag, rack) do
    case Integer.parse(String.replace_prefix(flag, rack, "")) do
      {n, _} -> n
      _ -> 0
    end
  end

  defp owning_ship(i, by_item, counted_ids, ships, depth) do
    parent = Map.get(by_item, i["location_id"])

    cond do
      is_nil(parent) or depth >= 12 ->
        nil

      parent["is_singleton"] == true and Map.has_key?(ships, parent["type_id"]) and
          MapSet.member?(counted_ids, parent["item_id"]) ->
        parent

      true ->
        owning_ship(parent, by_item, counted_ids, ships, depth + 1)
    end
  end

  # bug 112: is this stack fitted to / inside an assembled ship (anywhere up its chain of parents)?
  defp in_assembled_ship?(i, by_item, ships, depth) do
    parent = Map.get(by_item, i["location_id"])

    cond do
      is_nil(parent) or depth >= 12 -> false
      parent["is_singleton"] == true and Map.has_key?(ships, parent["type_id"]) -> true
      true -> in_assembled_ship?(parent, by_item, ships, depth + 1)
    end
  end

  # bug 112: containers (EVE category 2) don't count themselves, only what is inside them (6 Nov 2026)
  @container_category 2
  @gas_groups [711, 4168]
  # freighters + jump freighters: shown red in the Details window (6 Nov 2026)
  @freighter_groups [513, 902]

  # unknown type: counted as missing, listed in the Details window with no volume
  defp add_volume(g, i, nil, _cats, _ship_name, qty, value) do
    t = i["type_id"]

    %{
      g
      | volume_missing: g.volume_missing + 1,
        stuff: bump(g.stuff, t, "Unknown (EVE gave no data)", "Item type #{t}", qty, 0.0, value)
    }
  end

  defp add_volume(g, i, info, cats, ship_name, qty, value) do
    cat = Map.get(cats, info.group_id)

    cond do
      cat == @container_category ->
        g

      ship_name ->
        id = i["item_id"]
        {n, v, val, _} = Map.get(g.hulls, id, {0, 0.0, 0.0, false})

        %{
          g
          | ships_volume: g.ships_volume + info.vol,
            hulls: Map.put(g.hulls, id, {n + 1, v + info.vol, val + value, info.group_id in @freighter_groups})
        }

      true ->
        # a singleton (assembled) item uses its normal volume, a stack its packaged volume x quantity
        vol = if i["is_singleton"] == true, do: info.vol, else: (info.packaged || info.vol) * qty

        %{
          g
          | other_volume: g.other_volume + vol,
            stuff: bump(g.stuff, i["type_id"], bucket(info.group_id, cat), info.name, qty, vol, value)
        }
    end
  end

  # value = ISK (EVE's average price), shown on hover in the Details window (6 Nov 2026)
  defp bump(stuff, t, b, name, qty, vol, value),
    do:
      Map.update(stuff, t, {b, name, qty, vol, value}, fn {b0, n0, q, v, x} ->
        {b0, n0, q + qty, v + vol, x + value}
      end)

  # the groups shown in the Details window (6 Nov 2026: gas / P0-P3 / modules / implants / ammunition etc.)
  defp bucket(gid, cat) do
    cond do
      cat == 6 -> "Packaged ships"
      gid in @gas_groups -> "Gas"
      cat == 42 -> "P0 (raw planetary)"
      gid == 1042 -> "P1"
      gid == 1034 -> "P2"
      gid == 1040 -> "P3"
      gid == 1041 -> "P4"
      cat == 43 -> "P(other)"
      cat == 4 -> "Minerals & materials"
      cat == 25 -> "Ore & ice"
      cat in [7, 32, 66] -> "Modules"
      cat == 20 -> "Implants"
      cat == 8 -> "Ammunition & charges"
      cat in [18, 87] -> "Drones & fighters"
      cat == 9 -> "Blueprints"
      true -> "Other"
    end
  end

  @doc """
  bug 112: the volume breakdown of one solar system, the given summaries (one per character) added together.
  Same places as the map (ships in space left out). Returns %{hulls: [...], groups: [...]}.
  """
  def detail_for_system(summaries, system_id) do
    sys = if is_binary(system_id), do: String.to_integer(system_id), else: system_id

    places =
      for s <- summaries,
          l <- s.locations,
          l.system_id == sys and l.kind != "space" and Map.has_key?(l, :detail),
          do: l.detail

    # bug 113
    extra =
      places
      |> Enum.flat_map(&Map.to_list(Map.get(&1, :hull_extra, %{})))
      |> Map.new()

    {pod_n, pod_v} =
      Enum.reduce(places, {0, 0.0}, fn p, {n, v} ->
        {n1, v1} = Map.get(p, :pods, {0, 0.0})
        {n + n1, v + v1}
      end)

    hulls =
      places
      |> Enum.flat_map(&Map.to_list(&1.hulls))
      # 5 Dec 2026: one row per assembled ship (a hull EVE gave no data for is left out when the rows are made)
      |> Enum.map(fn {id, h} ->
        e = Map.get(extra, id, %{packaged: nil, cargo_units: 0})

        %{
          id: to_string(id),
          name: h.name,
          own: h.own,
          owner: h.owner,
          place: h.place,
          place_id: Map.get(h, :place_id),
          fit: h.fit,
          fit_rows: h.fit_rows,
          count: 1,
          volume: Float.round(h.volume * 1.0, 1),
          value: round(h.value),
          freighter: h.freighter,
          packaged: e.packaged,
          cargo_units: e.cargo_units
        }
      end)
      # biggest first; ships of one type together, the dearest of them first
      |> Enum.sort_by(&{-&1.volume, &1.name, -&1.value})

    groups =
      places
      |> Enum.flat_map(&Map.to_list(&1.stuff))
      |> Enum.reduce(%{}, fn {t, {b, n, q, v, x}}, acc ->
        Map.update(acc, t, {b, n, q, v, x}, fn {b0, n0, q0, v0, x0} -> {b0, n0, q0 + q, v0 + v, x0 + x} end)
      end)
      |> Map.values()
      |> Enum.group_by(fn {b, _, _, _, _} -> b end)
      |> Enum.map(fn {b, list} ->
        items =
          list
          |> Enum.map(fn {_, n, q, v, x} -> %{name: n, qty: q, volume: Float.round(v * 1.0, 1), value: round(x)} end)
          |> Enum.sort_by(&{-&1.volume, &1.name})

        %{
          name: b,
          volume: Float.round(Enum.reduce(items, 0.0, &(&1.volume + &2)), 1),
          value: Enum.reduce(items, 0, &(&1.value + &2)),
          items: items
        }
      end)
      |> Enum.sort_by(&{-&1.volume, &1.name})

    %{
      hulls: hulls,
      groups: groups,
      suitcases: Enum.flat_map(places, &Map.get(&1, :suitcases, [])),
      pods: %{count: pod_n, value: round(pod_v)},
      freighter_types: freighter_types()
    }
  end

  # bug 113 "Add a freighter": Providence, Charon, Obelisk, Fenrir, Bowhead, Rhea, Nomad, Anshar, Ark — sizes from EVE
  @freighter_type_ids [20183, 20185, 20187, 20189, 34328, 28844, 28846, 28848, 28850]
  defp freighter_types do
    type_infos(@freighter_type_ids)
    |> Enum.map(fn {t, i} -> %{type_id: t, name: i.name, cap: Map.get(i, :cap) || 0.0, smb: Map.get(i, :smb) || 0.0} end)
    |> Enum.sort_by(& &1.name)
  end

  # bug 112: each item type's volume, group and name from EVE, asked once per type, kept until the server restarts
  # returns %{type_id => %{vol, packaged, group_id, name}}; a type EVE didn't answer for is left out
  defp type_infos(type_ids) do
    fetched_from_eve(type_ids, :type, "item types", fn t ->
      case http_get(@esi <> "/universe/types/#{t}/") do
        {:ok, %{status: 200, body: %{"volume" => v} = body}} when is_number(v) ->
          pv = body["packaged_volume"]

          %{
            vol: v * 1.0,
            packaged: if(is_number(pv), do: pv * 1.0, else: nil),
            group_id: body["group_id"],
            name: body["name"] || "Item type #{t}",
            # bug 113 suitcases: cargo hold, ship maintenance bay (dogma 908), cargo multiplier of a module (dogma 149)
            cap: if(is_number(body["capacity"]), do: body["capacity"] * 1.0, else: 0.0),
            smb: dogma(body, 908),
            cmult: dogma(body, 149),
            # 5 Dec 2026: EVE's meta group (dogma 1692) for the colours in a ship's fit window
            meta: dogma(body, 1692),
            # tech level (dogma 422): 2 = tech 2, for types EVE gives no meta group
            tech: dogma(body, 422)
          }

        _ ->
          nil
      end
    end)
  end

  defp dogma(body, attr) do
    case Enum.find(body["dogma_attributes"] || [], &(&1["attribute_id"] == attr)) do
      %{"value" => v} when is_number(v) -> v * 1.0
      _ -> nil
    end
  end

  # 6 Dec 2026: %{category_id => EVE's name of that category, lower case}
  defp category_names(cat_ids) do
    fetched_from_eve(Enum.reject(cat_ids, &is_nil/1), :catname, "item categories", fn cid ->
      case http_get(@esi <> "/universe/categories/#{cid}/") do
        {:ok, %{status: 200, body: %{"name" => n}}} when is_binary(n) -> String.downcase(n)
        _ -> nil
      end
    end)
  end

  # bug 112: %{group_id => category_id}
  defp group_categories(group_ids) do
    fetched_from_eve(Enum.reject(group_ids, &is_nil/1), :grp, "item groups", fn gid ->
      case http_get(@esi <> "/universe/groups/#{gid}/") do
        {:ok, %{status: 200, body: %{"category_id" => c}}} when is_integer(c) -> c
        _ -> nil
      end
    end)
  end

  # looks each id up in :al_assets first ({{key, id}, value}); asks EVE (10 at a time) for the rest and keeps them
  defp fetched_from_eve(ids, key, what, ask) do
    {known, missing} =
      Enum.reduce(ids, {%{}, []}, fn id, {k, m} ->
        case lookup({key, id}) do
          {_, v} -> {Map.put(k, id, v), m}
          nil -> {k, [id | m]}
        end
      end)

    fetched =
      missing
      |> Task.async_stream(
        fn id ->
          try do
            case ask.(id) do
              nil ->
                {id, nil}

              val ->
                :ets.insert(@table, {{key, id}, val})
                {id, val}
            end
          rescue
            _ -> {id, nil}
          end
        end,
        max_concurrency: 10,
        timeout: 35_000,
        on_timeout: :kill_task
      )
      |> Enum.reduce(%{}, fn
        {:ok, {id, val}}, acc when not is_nil(val) -> Map.put(acc, id, val)
        _, acc -> acc
      end)

    if missing != [] do
      Logger.info("[AllianceAssets] #{what} read from EVE: #{map_size(fetched)} of #{length(missing)} new ones")
    end

    Map.merge(known, fetched)
  end

  defp root(i, by_item, depth) do
    parent = Map.get(by_item, i["location_id"])

    if parent && depth < 12,
      do: root(parent, by_item, depth + 1),
      else: {i["location_id"], i["location_type"]}
  end

  # ---------------------------------------------------------------------------------------------------------
  # names + systems of places

  defp place_info(id, "solar_system", _token),
    do: %{kind: "space", name: nil, system_id: id}

  defp place_info(id, _type, _token) when id >= 60_000_000 and id < 64_000_000 do
    cached(id, fn ->
      case http_get(@esi <> "/universe/stations/#{id}/") do
        {:ok, %{status: 200, body: %{"name" => name, "system_id" => sys}}} ->
          {:ok, %{kind: "station", name: name, system_id: sys}}

        _ ->
          :error
      end
    end) || %{kind: "station", name: nil, system_id: nil}
  end

  defp place_info(id, _type, token) when id >= 1_000_000_000_000 do
    cached(id, fn ->
      case http_get(@esi <> "/universe/structures/#{id}/", token) do
        {:ok, %{status: 200, body: %{"name" => name, "solar_system_id" => sys}}} ->
          {:ok, %{kind: "structure", name: name, system_id: sys}}

        _ ->
          :error
      end
    end) || %{kind: "structure", name: "Unknown structure (no docking access)", system_id: nil}
  end

  # asset safety, ship maintenance array, … — no place on the map
  defp place_info(_id, _type, _token), do: %{kind: "other", name: nil, system_id: nil}

  defp cached(id, fun) do
    case lookup({:loc, id}) do
      {_, info} ->
        info

      nil ->
        case fun.() do
          {:ok, info} ->
            :ets.insert(@table, {{:loc, id}, info})
            info

          _ ->
            nil
        end
    end
  end

  # ---------------------------------------------------------------------------------------------------------
  # prices + ship names

  # EVE's average price of some item types (type id => ISK for one unit), from the shared list below; an empty
  # map when EVE gave no list
  def type_prices(ids) when is_list(ids) do
    case prices() do
      {:ok, map} -> Map.new(ids, fn id -> {id, Map.get(map, id, 0.0)} end)
      _ -> %{}
    end
  rescue
    _ -> %{}
  end

  # EVE's average price for every item type, one shared list (about 1 MB), reused for an hour
  defp prices do
    case :ets.lookup(@table, :prices) do
      [{_, map, at}] when is_map(map) ->
        if now_ms() - at < @hour, do: {:ok, map}, else: fetch_prices(map)

      _ ->
        fetch_prices(nil)
    end
  end

  defp fetch_prices(old) do
    case http_get(@esi <> "/markets/prices/") do
      {:ok, %{status: 200, body: body}} when is_list(body) ->
        map =
          Map.new(body, fn p ->
            {p["type_id"], (p["average_price"] || p["adjusted_price"] || 0) * 1.0}
          end)

        :ets.insert(@table, {:prices, map, now_ms()})
        Logger.info("[AllianceAssets] EVE average prices loaded: #{map_size(map)} item types")
        {:ok, map}

      other ->
        # an old list is better than nothing
        if old, do: {:ok, old}, else: {:error, {:prices, short(other)}}
    end
  end

  # Wanderer's own ship list (type id => ship name) from its database — no EVE calls
  defp ship_types do
    case WandererApp.Api.ShipTypeInfo.read() do
      {:ok, list} when is_list(list) -> Map.new(list, fn t -> {t.type_id, t.name} end)
      _ -> %{}
    end
  rescue
    _ -> %{}
  end

  # bug 112: shuttle + capsule type ids (EVE groups 31 "Shuttle", 29 "Capsule") from Wanderer's ship list — left out
  # of the volumes
  defp shuttle_types do
    case WandererApp.Api.ShipTypeInfo.read() do
      {:ok, list} when is_list(list) ->
        list |> Enum.filter(&(&1.group_id in [29, 31])) |> MapSet.new(& &1.type_id)

      _ ->
        MapSet.new()
    end
  rescue
    _ -> MapSet.new()
  end

  defp capsule_types do
    case WandererApp.Api.ShipTypeInfo.read() do
      {:ok, list} when is_list(list) ->
        list |> Enum.filter(&(&1.group_id == 29)) |> MapSet.new(& &1.type_id)

      _ ->
        MapSet.new()
    end
  rescue
    _ -> MapSet.new()
  end

  # ---------------------------------------------------------------------------------------------------------
  # helpers

  defp lookup(key) do
    case :ets.lookup(@table, key) do
      [row | _] -> row
      _ -> nil
    end
  rescue
    _ -> nil
  end

  defp http_get(url, token \\ nil) do
    headers =
      [{"user-agent", @user_agent}] ++ if(token, do: [{"authorization", "Bearer #{token}"}], else: [])

    Req.get(url, finch: WandererApp.Finch, headers: headers, retry: false, receive_timeout: 30_000)
  rescue
    e -> {:error, Exception.message(e)}
  end

  defp short({:ok, %{status: s}}), do: "status #{s}"
  defp short(other), do: inspect(other, limit: 3)

  defp to_string_reason(r) when is_binary(r), do: r
  defp to_string_reason(r), do: inspect(r, limit: 5)

  defp now_ms, do: System.system_time(:millisecond)
end
