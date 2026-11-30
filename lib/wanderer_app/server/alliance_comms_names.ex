defmodule WandererApp.Server.AllianceCommsNames do
  @moduledoc false
  # Alliance Map theme — bug 71 comms name (6 Nov 2026).
  #
  # Each person (user account, NOT each character) can set the name they are known by on comms (Discord), e.g.
  # "Timmy". It is shown in brackets after their characters' names ('eyes' always; Friends / rally / character
  # hovers when the Appearance tick box "Show comms name everywhere" is on).
  #
  # Stored in our OWN small database table al_comms_names (user_id, name, updated_at). The table is created by
  # this module the first time it is needed (CREATE TABLE IF NOT EXISTS), so no migration step is needed and no
  # Wanderer database file is changed. Names are kept in the ETS table :al_comms (made by AllianceKspaceStats):
  #   {{:name, user_id}, "Timmy" | ""}  - "" = none set (so the database is read once per user per server start)
  #   {:table_ready, true}
  require Logger
  alias WandererApp.Repo

  @ets :al_comms
  @max 20

  def max_length, do: @max

  @doc "The comms name of a user (user id text), \"\" when none is set or anything fails. Cheap after the first call."
  def get(nil), do: ""

  def get(user_id) when is_binary(user_id) do
    case safe_lookup({:name, user_id}) do
      {:ok, name} ->
        name

      :none ->
        name = read_db(user_id)
        safe_insert({{:name, user_id}, name})
        name
    end
  end

  def get(_), do: ""

  @doc "Saves (or, with an empty text, removes) a user's comms name. Returns {:ok, name} | {:error, reason}."
  def set(user_id, text) when is_binary(user_id) do
    name = clean(text)

    with :ok <- ensure_table(),
         {:ok, uuid} <- Ecto.UUID.dump(user_id),
         {:ok, _} <- write_db(uuid, name) do
      safe_insert({{:name, user_id}, name})
      {:ok, name}
    else
      :error -> {:error, :bad_user}
      {:error, reason} -> {:error, reason}
    end
  rescue
    e -> {:error, Exception.message(e)}
  end

  def set(_, _), do: {:error, :bad_user}

  @doc "Trims, squeezes spaces, max 20 letters."
  def clean(text) when is_binary(text) do
    text
    |> String.replace(~r/\s+/u, " ")
    |> String.trim()
    |> String.slice(0, @max)
    |> String.trim()
  end

  def clean(_), do: ""

  # ---------------------------------------------------------------------------------------------------------

  defp write_db(uuid, "") do
    Repo.query("DELETE FROM al_comms_names WHERE user_id = $1", [uuid])
  end

  defp write_db(uuid, name) do
    Repo.query(
      "INSERT INTO al_comms_names (user_id, name, updated_at) VALUES ($1, $2, now()) " <>
        "ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name, updated_at = now()",
      [uuid, name]
    )
  end

  defp read_db(user_id) do
    with :ok <- ensure_table(),
         {:ok, uuid} <- Ecto.UUID.dump(user_id),
         {:ok, %{rows: [[name] | _]}} when is_binary(name) <-
           Repo.query("SELECT name FROM al_comms_names WHERE user_id = $1", [uuid]) do
      name
    else
      _ -> ""
    end
  rescue
    _ -> ""
  end

  defp ensure_table do
    case safe_lookup(:table_ready) do
      {:ok, true} ->
        :ok

      _ ->
        case Repo.query(
               "CREATE TABLE IF NOT EXISTS al_comms_names (" <>
                 "user_id uuid PRIMARY KEY, name text NOT NULL, updated_at timestamp NOT NULL DEFAULT now())",
               []
             ) do
          {:ok, _} ->
            safe_insert({:table_ready, true})
            :ok

          {:error, reason} ->
            Logger.warning("[AllianceCommsNames] table not made: #{inspect(reason)}")
            {:error, reason}
        end
    end
  rescue
    e -> {:error, Exception.message(e)}
  end

  defp safe_lookup(key) do
    case :ets.lookup(@ets, key) do
      [{_, value}] -> {:ok, value}
      _ -> :none
    end
  rescue
    _ -> :none
  end

  defp safe_insert(row) do
    :ets.insert(@ets, row)
  rescue
    _ -> false
  end
end
