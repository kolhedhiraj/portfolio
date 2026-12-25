import assert from "node:assert/strict";
import test from "node:test";
import { openSQLite } from "../src/index.js";

test("opens SQLite, parameterizes queries, and detects a live connection", async (context) => {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = await import("node:sqlite"));
  } catch {
    context.skip("node:sqlite requires Node.js 22.5 or newer");
    return;
  }

  const database = await openSQLite({ DatabaseSync });
  database.execute("CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT)");
  database.execute("INSERT INTO notes (text) VALUES (?)", ["hello"]);

  assert.equal(
    database.query("SELECT text FROM notes WHERE id = ?", [1])[0].text,
    "hello",
  );
  assert.equal(database.checkConnection(), true);
  database.close();
  assert.throws(() => database.query("SELECT 1"), /connection is closed/);
});

test("validates filenames and parameter arrays", async () => {
  await assert.rejects(openSQLite({ filename: "" }), /non-empty string/);
  const database = await openSQLite({
    DatabaseSync: class {
      prepare() {
        return { all: () => [], run: () => ({ changes: 0 }) };
      }
      close() {}
    },
  });

  assert.throws(() => database.query("SELECT 1", "unsafe"), /array/);
  database.close();
});
