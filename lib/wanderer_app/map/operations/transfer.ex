defmodule WandererApp.Map.Operations.Transfer do
  @moduledoc """
  Export and import of map contents as a portable document.

  Unlike `WandererApp.Map.Operations.Duplication`, which copies a map inside one instance by
  writing records directly, transfer produces a plain data structure that can be stored in a file
  and replayed into any map - including on another deployment. Imports go through the map server
  so that connected clients see the systems appear as they are added.

  Only map contents are transferred: systems, connections and (optionally) signatures. Access
  lists, subscriptions and per user settings are deliberately left out - they reference accounts
  and characters that do not exist on the importing side.
  """

  require Logger

  alias WandererApp.Api.MapSystemSignature
  alias WandererApp.Map.Server

  @export_version 1

  @type stats :: %{
          systems: non_neg_integer(),
          connections: non_neg_integer(),
          signatures: non_neg_integer()
        }

  @doc """
  Builds the export document for a map.

  Options:
  - `:include_signatures` - include system signatures (default: true)
  """
  @spec export(binary(), keyword()) :: {:ok, map()} | {:error, term()}
  def export(map_id, opts \\ []) do
    include_signatures = Keyword.get(opts, :include_signatures, true)

    with {:ok, map} <- WandererApp.MapRepo.get(map_id),
         {:ok, systems} <- WandererApp.MapSystemRepo.get_visible_by_map(map_id),
         {:ok, connections} <- WandererApp.MapConnectionRepo.get_by_map(map_id) do
      {:ok,
       %{
         "version" => @export_version,
         "exported_at" => DateTime.utc_now() |> DateTime.to_iso8601(),
         "map" => %{
           "name" => map.name,
           "slug" => map.slug,
           "description" => map.description
         },
         "systems" => Enum.map(systems, &export_system/1),
         "connections" => Enum.map(connections, &export_connection/1),
         "signatures" => export_signatures(systems, include_signatures)
       }}
    end
  end

  @doc """
  Replays an export document into an existing map.

  Systems already present on the target map keep their position and attributes - an import adds
  what is missing instead of overwriting the map, so it is safe to run against a live chain.

  Options:
  - `:include_signatures` - import system signatures (default: true)
  - `:replace` - Alliance Map: make the map the same as the document (default: false). Systems,
    connections and signatures that the document does not have are removed first, and a system
    that stays takes the document's position and attributes. A Home mark and Home Name stay.
  """
  @spec import(binary(), map(), binary(), binary() | nil, keyword()) ::
          {:ok, stats()} | {:error, term()}
  def import(map_id, data, user_id, character_id, opts \\ [])

  def import(map_id, %{"version" => @export_version} = data, user_id, character_id, opts) do
    include_signatures = Keyword.get(opts, :include_signatures, true)

    systems = Map.get(data, "systems", [])
    connections = Map.get(data, "connections", [])
    signatures = if include_signatures, do: Map.get(data, "signatures", []), else: []

    # Alliance Map: "Replace what is on this map"
    replace =
      Keyword.get(opts, :replace, false) and
        al_replace_clear(map_id, systems, connections, signatures, include_signatures, user_id, character_id)

    existing_ids = existing_solar_system_ids(map_id)

    imported_systems =
      systems
      |> Enum.filter(&is_map/1)
      |> Enum.map(&import_system(map_id, &1, user_id, character_id, existing_ids, replace))
      |> Enum.count(& &1)

    imported_connections = import_connections(map_id, connections, user_id, character_id)
    imported_signatures = import_signatures(map_id, signatures, character_id)

    Logger.info(
      "Imported #{imported_systems} systems, #{imported_connections} connections, " <>
        "#{imported_signatures} signatures into map #{map_id}"
    )

    {:ok,
     %{
       systems: imported_systems,
       connections: imported_connections,
       signatures: imported_signatures
     }}
  end

  def import(_map_id, %{"version" => version}, _user_id, _character_id, _opts),
    do: {:error, {:unsupported_version, version}}

  def import(_map_id, _data, _user_id, _character_id, _opts), do: {:error, :invalid_document}

  # -- export helpers ------------------------------------------------------------------------

  defp export_system(system) do
    %{
      "solar_system_id" => system.solar_system_id,
      "position" => %{"x" => system.position_x, "y" => system.position_y},
      "name" => system.name,
      "custom_name" => system.custom_name,
      "description" => system.description,
      "labels" => system.labels,
      "status" => system.status,
      "tag" => system.tag,
      "temporary_name" => system.temporary_name,
      "locked" => system.locked
    }
  end

  defp export_connection(connection) do
    %{
      "source" => connection.solar_system_source,
      "target" => connection.solar_system_target,
      "type" => connection.type,
      "mass_status" => connection.mass_status,
      "time_status" => connection.time_status,
      "ship_size_type" => connection.ship_size_type,
      "wormhole_type" => connection.wormhole_type,
      "locked" => connection.locked
    }
  end

  defp export_signatures(_systems, false), do: []

  defp export_signatures(systems, true) do
    solar_system_ids = Map.new(systems, &{&1.id, &1.solar_system_id})

    case MapSystemSignature.by_system_ids(Map.keys(solar_system_ids)) do
      {:ok, signatures} ->
        signatures
        |> Enum.reject(& &1.deleted)
        |> Enum.map(&export_signature(&1, Map.fetch!(solar_system_ids, &1.system_id)))

      {:error, _} ->
        []
    end
  end

  defp export_signature(signature, solar_system_id) do
    %{
      "solar_system_id" => solar_system_id,
      "eve_id" => signature.eve_id,
      "name" => signature.name,
      "temporary_name" => signature.temporary_name,
      "description" => signature.description,
      "kind" => signature.kind,
      "group" => signature.group,
      "type" => signature.type,
      "custom_info" => signature.custom_info
    }
  end

  # -- import helpers ------------------------------------------------------------------------

  # Deletion on a map is a soft `visible: false`, and `Server.add_system` decides a system is
  # missing on exactly that basis. Counting the hidden rows as present would let a deleted system
  # come back stripped of everything the document carries for it.
  defp existing_solar_system_ids(map_id) do
    case WandererApp.MapSystemRepo.get_visible_by_map(map_id) do
      {:ok, systems} -> MapSet.new(systems, & &1.solar_system_id)
      _ -> MapSet.new()
    end
  end

  # Alliance Map: with "Replace what is on this map" every system of the document takes the
  # document's position and attributes, whether it was on the map or not
  defp import_system(map_id, system, user_id, character_id, _existing_ids, true) do
    with {:ok, solar_system_id} <- parse_solar_system_id(system["solar_system_id"]),
         :ok <-
           Server.add_system(
             map_id,
             %{solar_system_id: solar_system_id, coordinates: position(system["position"])},
             user_id,
             character_id
           ) do
      al_replace_system(map_id, solar_system_id, system)
      true
    else
      error ->
        Logger.warning("[Transfer] skipped system #{inspect(system)}: #{inspect(error)}")
        false
    end
  end

  defp import_system(map_id, system, user_id, character_id, existing_ids, _replace) do
    with {:ok, solar_system_id} <- parse_solar_system_id(system["solar_system_id"]),
         :ok <-
           Server.add_system(
             map_id,
             %{solar_system_id: solar_system_id, coordinates: position(system["position"])},
             user_id,
             character_id
           ) do
      # a system that was already on the map keeps whatever the map has for it
      if MapSet.member?(existing_ids, solar_system_id) do
        false
      else
        apply_system_attributes(map_id, solar_system_id, system)
        true
      end
    else
      error ->
        Logger.warning("[Transfer] skipped system #{inspect(system)}: #{inspect(error)}")
        false
    end
  end

  @system_attributes [
    {"custom_name", :custom_name, :update_system_custom_name},
    {"description", :description, :update_system_description},
    {"labels", :labels, :update_system_labels},
    {"status", :status, :update_system_status},
    {"tag", :tag, :update_system_tag},
    {"temporary_name", :temporary_name, :update_system_temporary_name},
    {"locked", :locked, :update_system_locked}
  ]

  defp apply_system_attributes(map_id, solar_system_id, system) do
    Enum.each(@system_attributes, fn {key, attribute, fun} ->
      case Map.get(system, key) do
        value when value in [nil, "", false] ->
          :ok

        value ->
          apply(Server, fun, [map_id, %{:solar_system_id => solar_system_id, attribute => value}])
      end
    end)
  end

  # -- Alliance Map: "Replace what is on this map" --------------------------------------------
  #
  # Only what differs from the document is touched: every change is sent to every open map, and a
  # few hundred of them at once keep the browsers busy for many seconds.

  # Takes off the map what the document does not have. Returns false, and touches nothing, when
  # the document names no system at all: an empty or wrong file must never empty a map.
  defp al_replace_clear(map_id, systems, connections, signatures, include_signatures, user_id, character_id) do
    file_ids = systems |> al_solar_system_ids() |> MapSet.new()

    if MapSet.size(file_ids) == 0 do
      false
    else
      visible =
        case WandererApp.MapSystemRepo.get_visible_by_map(map_id) do
          {:ok, list} -> list
          _ -> []
        end

      al_remove_connections(map_id, connections)

      if include_signatures do
        wanted = al_signature_ids(signatures)

        Enum.each(visible, fn system ->
          keep =
            if MapSet.member?(file_ids, system.solar_system_id),
              do: Map.get(wanted, system.solar_system_id, MapSet.new()),
              else: MapSet.new()

          al_remove_signatures(map_id, system, keep)
        end)
      end

      gone = Enum.reject(visible, &MapSet.member?(file_ids, &1.solar_system_id))

      # a locked system is not deleted by the map server, so the lock comes off first
      gone
      |> Enum.filter(& &1.locked)
      |> Enum.each(&Server.update_system_locked(map_id, %{solar_system_id: &1.solar_system_id, locked: false}))

      Server.delete_systems(map_id, Enum.map(gone, & &1.solar_system_id), user_id, character_id)

      Logger.info("[Transfer] replace: removed #{length(gone)} systems from map #{map_id}")
      true
    end
  end

  defp al_solar_system_ids(list) do
    list
    |> Enum.filter(&is_map/1)
    |> Enum.flat_map(fn item ->
      case parse_solar_system_id(item["solar_system_id"]) do
        {:ok, id} -> [id]
        _ -> []
      end
    end)
  end

  # solar system id => the signature ids the document has for it
  defp al_signature_ids(signatures) do
    signatures
    |> Enum.filter(&is_map/1)
    |> Enum.reduce(%{}, fn signature, acc ->
      case parse_solar_system_id(signature["solar_system_id"]) do
        {:ok, id} -> Map.update(acc, id, MapSet.new([to_string(signature["eve_id"])]), &MapSet.put(&1, to_string(signature["eve_id"])))
        _ -> acc
      end
    end)
  end

  @al_connection_keys [
    {"type", :type},
    {"mass_status", :mass_status},
    {"time_status", :time_status},
    {"ship_size_type", :ship_size_type},
    {"wormhole_type", :wormhole_type},
    {"locked", :locked}
  ]

  # A connection the document also has, with the same values, stays as it is. Any other one is
  # removed; the document's version of it is added afterwards with the rest.
  defp al_remove_connections(map_id, connections) do
    in_file =
      connections
      |> Enum.filter(&is_map/1)
      |> Map.new(&{connection_pair(&1["source"], &1["target"]), &1})

    case WandererApp.MapConnectionRepo.get_by_map(map_id) do
      {:ok, on_map} ->
        Enum.each(on_map, fn connection ->
          file = Map.get(in_file, connection_pair(connection.solar_system_source, connection.solar_system_target))

          unless al_same_connection?(connection, file) do
            Server.delete_connection(map_id, %{
              solar_system_source_id: connection.solar_system_source,
              solar_system_target_id: connection.solar_system_target
            })
          end
        end)

      _ ->
        :ok
    end
  end

  defp al_same_connection?(_connection, nil), do: false

  defp al_same_connection?(connection, file) do
    Enum.all?(@al_connection_keys, fn {key, attribute} ->
      value = Map.get(file, key)
      is_nil(value) or value == Map.get(connection, attribute) or (value == false and is_nil(Map.get(connection, attribute)))
    end)
  end

  # removes the signatures of a system that are not in `keep`
  defp al_remove_signatures(map_id, system, keep) do
    case MapSystemSignature.by_system_id_all(system.id) do
      {:ok, [_ | _] = signatures} ->
        extra = Enum.reject(signatures, &MapSet.member?(keep, to_string(&1.eve_id)))

        Enum.each(extra, fn signature ->
          try do
            MapSystemSignature.destroy!(signature)
          rescue
            e -> Logger.warning("[Transfer] replace: signature not removed: #{inspect(e)}")
          end
        end)

        if extra != [] do
          if Enum.any?(extra, &(to_string(&1.eve_id) == to_string(system.linked_sig_eve_id))) do
            Server.update_system_linked_sig_eve_id(map_id, %{
              solar_system_id: system.solar_system_id,
              linked_sig_eve_id: nil
            })
          end

          Server.Impl.broadcast!(map_id, :signatures_updated, system.solar_system_id)
        end

      _ ->
        :ok
    end
  end

  # An attribute is written when the document's value differs from the map's, an empty one too:
  # what the map had and the document does not have must go. The Home mark and Home Name are the
  # map's own and stay.
  defp al_replace_system(map_id, solar_system_id, system) do
    current =
      case WandererApp.MapSystemRepo.get_by_map_and_solar_system_id(map_id, solar_system_id) do
        {:ok, %{} = row} -> row
        _ -> %{}
      end

    case position(system["position"]) do
      %{"x" => x, "y" => y} ->
        if Map.get(current, :position_x) != x or Map.get(current, :position_y) != y do
          Server.update_system_position(map_id, %{solar_system_id: solar_system_id, position_x: x, position_y: y})
        end

      _ ->
        :ok
    end

    case system["name"] do
      name when is_binary(name) and name != "" ->
        if Map.get(current, :name) != name,
          do: Server.update_system_name(map_id, %{solar_system_id: solar_system_id, name: name})

      _ ->
        :ok
    end

    labels = WandererApp.Server.AllianceHome.keep(Map.get(current, :labels), al_text(system["labels"]))
    status = if is_integer(system["status"]), do: system["status"], else: 0

    [
      {:update_system_custom_name, :custom_name, al_text(system["custom_name"]), al_text(Map.get(current, :custom_name))},
      {:update_system_description, :description, al_text(system["description"]), al_text(Map.get(current, :description))},
      {:update_system_labels, :labels, labels, Map.get(current, :labels)},
      {:update_system_status, :status, status, Map.get(current, :status) || 0},
      {:update_system_tag, :tag, al_text(system["tag"]), al_text(Map.get(current, :tag))},
      {:update_system_temporary_name, :temporary_name, al_text(system["temporary_name"]),
       al_text(Map.get(current, :temporary_name))},
      {:update_system_locked, :locked, system["locked"] == true, Map.get(current, :locked) == true}
    ]
    |> Enum.each(fn {fun, attribute, value, now} ->
      if value != now,
        do: apply(Server, fun, [map_id, %{:solar_system_id => solar_system_id, attribute => value}])
    end)
  end

  defp al_text(value) when is_binary(value) and value != "", do: value
  defp al_text(_value), do: nil

  defp import_connections(map_id, connections, user_id, character_id) do
    existing_pairs = existing_connection_pairs(map_id)

    paste_payload =
      connections
      |> Enum.filter(&is_map/1)
      |> Enum.flat_map(fn connection ->
        with {:ok, source} <- parse_solar_system_id(connection["source"]),
             {:ok, target} <- parse_solar_system_id(connection["target"]) do
          [
            connection
            |> Map.take([
              "type",
              "mass_status",
              "time_status",
              "ship_size_type",
              "wormhole_type",
              "locked"
            ])
            |> Map.merge(%{"source" => to_string(source), "target" => to_string(target)})
            # Alliance Map: an import never opens the "Select signature to link" window
            |> Map.put("al_quiet", true)
          ]
        else
          _ -> []
        end
      end)

    Server.paste_connections(map_id, paste_payload, user_id, character_id)

    # the payload is everything the document had; only the pairs the map did not already carry
    # are new, and a document may well name the same pair twice
    paste_payload
    |> Enum.map(&connection_pair(&1["source"], &1["target"]))
    |> Enum.uniq()
    |> Enum.count(&(not MapSet.member?(existing_pairs, &1)))
  end

  defp existing_connection_pairs(map_id) do
    case WandererApp.MapConnectionRepo.get_by_map(map_id) do
      {:ok, connections} ->
        MapSet.new(connections, &connection_pair(&1.solar_system_source, &1.solar_system_target))

      _ ->
        MapSet.new()
    end
  end

  # a connection is the same connection whichever end the document names first
  defp connection_pair(source, target) do
    [to_string(source), to_string(target)] |> Enum.sort() |> List.to_tuple()
  end

  defp import_signatures(map_id, signatures, character_id) do
    character_eve_id = importing_character_eve_id(character_id)

    signatures
    |> Enum.filter(&is_map/1)
    |> Enum.group_by(& &1["solar_system_id"])
    |> Enum.reduce(0, fn {solar_system_id, system_signatures}, acc ->
      with {:ok, parsed_id} <- parse_solar_system_id(solar_system_id),
           {:ok, system} when not is_nil(system) <-
             WandererApp.MapSystemRepo.get_by_map_and_solar_system_id(map_id, parsed_id) do
        acc + create_signatures(system.id, system_signatures, character_eve_id)
      else
        _ -> acc
      end
    end)
  end

  # `create` upserts on (system_id, eve_id), so a signature the target already has comes back
  # {:ok, _} without anything having been added. Only the ones that were not there are new.
  defp create_signatures(system_id, signatures, character_eve_id) do
    existing_eve_ids = existing_signature_eve_ids(system_id, signatures)

    Enum.count(signatures, fn signature ->
      attrs =
        signature
        |> Map.take([
          "eve_id",
          "name",
          "temporary_name",
          "description",
          "kind",
          "group",
          "type",
          "custom_info"
        ])
        |> Map.new(fn {key, value} -> {String.to_existing_atom(key), value} end)
        |> Map.put(:system_id, system_id)
        |> Map.put(:character_eve_id, character_eve_id)

      case MapSystemSignature.create(attrs) do
        {:ok, _} ->
          not MapSet.member?(existing_eve_ids, to_string(signature["eve_id"]))

        {:error, reason} ->
          Logger.warning("[Transfer] skipped signature: #{inspect(reason)}")
          false
      end
    end)
  end

  defp existing_signature_eve_ids(system_id, signatures) do
    eve_ids = signatures |> Enum.map(&to_string(&1["eve_id"])) |> Enum.uniq()

    case MapSystemSignature.by_system_id_and_eve_ids(system_id, eve_ids) do
      {:ok, existing} -> MapSet.new(existing, &to_string(&1.eve_id))
      _ -> MapSet.new()
    end
  end

  # `character_eve_id` is required on a signature, and the character who scanned it on the
  # exporting side means nothing here - the import is attributed to whoever ran it.
  defp importing_character_eve_id(character_id) do
    case WandererApp.Character.get_character(character_id) do
      {:ok, %{eve_id: eve_id}} when not is_nil(eve_id) -> to_string(eve_id)
      _ -> "0"
    end
  end

  defp position(%{"x" => x, "y" => y}) when is_number(x) and is_number(y),
    do: %{"x" => round(x), "y" => round(y)}

  defp position(_), do: nil

  defp parse_solar_system_id(id) when is_integer(id), do: {:ok, id}

  defp parse_solar_system_id(id) when is_binary(id) do
    case Integer.parse(id) do
      {parsed, ""} -> {:ok, parsed}
      _ -> {:error, :invalid_solar_system_id}
    end
  end

  defp parse_solar_system_id(_), do: {:error, :invalid_solar_system_id}
end
