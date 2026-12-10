defmodule WandererApp.Server.AllianceHome do
  @moduledoc """
  Alliance Map theme: the Home mark and the Home Name of a system. Both live in the system's labels text
  (a JSON text: the mark is "al-home" in its "labels" list, the name is under "alHomeName").
  """

  @home "al-home"
  @name_key "alHomeName"

  @doc """
  The labels text `to` with the Home mark and the Home Name of the labels text `from`: whatever `to` says
  about Home is dropped. Used where a change must not touch the Home (a role that may not change it, a
  deleted system that comes back to the map).
  """
  def keep(from, to) do
    {home?, name} = home_of(from)

    case {home?, name, decode(to)} do
      {false, nil, nil} ->
        # not a JSON text: the older comma list. A Home mark in it is not let through
        if is_binary(to) and String.contains?(to, @home), do: from, else: to

      {_, _, decoded} ->
        map = decoded || %{"customLabel" => "", "labels" => []}
        list = map |> list_of() |> Enum.reject(&(&1 == @home))
        list = if home?, do: list ++ [@home], else: list
        map = Map.put(map, "labels", list)
        map = if is_binary(name), do: Map.put(map, @name_key, name), else: Map.delete(map, @name_key)
        Jason.encode!(map)
    end
  end

  defp home_of(labels) do
    case decode(labels) do
      %{} = map ->
        name = Map.get(map, @name_key)
        {@home in list_of(map), if(is_binary(name) and name != "", do: name, else: nil)}

      _ ->
        {false, nil}
    end
  end

  defp list_of(map) do
    case Map.get(map, "labels") do
      list when is_list(list) -> list
      _ -> []
    end
  end

  defp decode(labels) when is_binary(labels) do
    case Jason.decode(labels) do
      {:ok, %{} = map} -> map
      _ -> nil
    end
  end

  defp decode(_labels), do: nil
end
