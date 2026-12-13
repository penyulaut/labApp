import pg from "pg";

const { Pool } = pg;
const connectionString = process.env.DATABASE_URL;

export const pool = new Pool({
  connectionString,
  ssl:
    process.env.DATABASE_SSL === "false"
      ? false
      : { rejectUnauthorized: false },
  max: Number(process.env.DATABASE_POOL_SIZE || 10),
  idleTimeoutMillis: 30000,
  options: "-c timezone=Asia/Jakarta",
});

export function toPostgresPlaceholders(sql) {
  let output = "";
  let parameterIndex = 0;
  let quote = null;
  let lineComment = false;
  let blockComment = false;

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    const next = sql[index + 1];

    if (lineComment) {
      output += character;
      if (character === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      output += character;
      if (character === "*" && next === "/") {
        output += next;
        index += 1;
        blockComment = false;
      }
      continue;
    }
    if (quote) {
      output += character;
      if (character === quote) {
        if (next === quote) {
          output += next;
          index += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }
    if (character === "-" && next === "-") {
      output += character + next;
      index += 1;
      lineComment = true;
    } else if (character === "/" && next === "*") {
      output += character + next;
      index += 1;
      blockComment = true;
    } else if (character === "'" || character === '"') {
      quote = character;
      output += character;
    } else if (character === "?") {
      parameterIndex += 1;
      output += `$${parameterIndex}`;
    } else {
      output += character;
    }
  }

  return output;
}

async function executeOn(client, sql, params = []) {
  if (!connectionString) {
    const error = new Error("DATABASE_URL belum dikonfigurasi.");
    error.code = "DATABASE_NOT_CONFIGURED";
    throw error;
  }
  const result = await client.query(toPostgresPlaceholders(sql), params);
  return [
    result.rows,
    {
      affectedRows: result.rowCount,
      insertId: result.rows[0]?.id,
    },
  ];
}

export async function query(sql, params = []) {
  const [rows] = await executeOn(pool, sql, params);
  return rows;
}

export async function execute(sql, params = []) {
  return executeOn(pool, sql, params);
}

export async function inTransaction(callback) {
  if (!connectionString) {
    const error = new Error("DATABASE_URL belum dikonfigurasi.");
    error.code = "DATABASE_NOT_CONFIGURED";
    throw error;
  }
  const client = await pool.connect();
  const connection = {
    execute: (sql, params = []) => executeOn(client, sql, params),
  };
  try {
    await client.query("BEGIN");
    const result = await callback(connection);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
