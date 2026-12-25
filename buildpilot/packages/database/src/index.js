async function loadDatabaseSync() {
  try {
    const sqlite = await import("node:sqlite");
    return sqlite.DatabaseSync;
  } catch (error) {
    throw new Error(
      "@buildpilot/database requires Node.js 22.5 or newer with node:sqlite support.",
      { cause: error },
    );
  }
}

function validateStatement(statement, parameters) {
  if (typeof statement !== "string" || statement.trim() === "") {
    throw new TypeError("SQL statements must be non-empty strings.");
  }
  if (!Array.isArray(parameters)) {
    throw new TypeError("SQL parameters must be provided as an array.");
  }
}

export async function openSQLite({ filename = ":memory:", DatabaseSync } = {}) {
  if (typeof filename !== "string" || filename.length === 0) {
    throw new TypeError("SQLite filename must be a non-empty string.");
  }

  const Database = DatabaseSync ?? (await loadDatabaseSync());
  if (typeof Database !== "function") {
    throw new TypeError("DatabaseSync must be a constructor.");
  }

  const connection = new Database(filename);
  let closed = false;

  function ensureOpen() {
    if (closed) {
      throw new Error("The SQLite connection is closed.");
    }
  }

  function query(statement, parameters = []) {
    ensureOpen();
    validateStatement(statement, parameters);
    return connection.prepare(statement).all(...parameters);
  }

  function execute(statement, parameters = []) {
    ensureOpen();
    validateStatement(statement, parameters);
    return connection.prepare(statement).run(...parameters);
  }

  return Object.freeze({
    query,
    execute,
    checkConnection() {
      const result = query("SELECT 1 AS connected");
      return result[0]?.connected === 1;
    },
    close() {
      ensureOpen();
      connection.close();
      closed = true;
    },
  });
}
