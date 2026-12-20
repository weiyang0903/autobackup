import mysql, { type RowDataPacket } from "mysql2/promise";
import fs from "node:fs";
import type { DatabaseInfo, SystemStatus } from "@/types";

const system = new Set(["information_schema", "performance_schema", "mysql", "sys", "phpmyadmin"]);

export const dumpPath = () => process.env.MYSQLDUMP_PATH || "C:\\xampp\\mysql\\bin\\mysqldump.exe";
export const defaultBackupDir = () => process.env.DEFAULT_BACKUP_DIR || "./backups";

export function getDbConfig() {
  const port = Number(process.env.DB_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid DB_PORT");
  return {
    host: process.env.DB_HOST || "127.0.0.1", port, user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "", connectTimeout: 5000,
  };
}

export async function checkSystemStatus(): Promise<SystemStatus> {
  const config = getDbConfig();
  const mysqldumpPath = dumpPath();
  let errorMessage = null;
  let connection;
  try {
    connection = await mysql.createConnection(config);
    await connection.ping();
  } catch (err) {
    const error = err as NodeJS.ErrnoException;
    errorMessage = error.code === "ECONNREFUSED"
      ? `Cannot connect to MySQL at ${config.host}:${config.port}. Check MySQL in XAMPP Control Panel.`
      : error.code === "ER_ACCESS_DENIED_ERROR"
      ? `Access denied for user '${config.user}'. Check DB_PASSWORD in .env.`
      : error.message || "Database connection failed";
  } finally {
    await connection?.end();
  }
  return {
    mysqlConnected: !errorMessage, errorMessage, dbHost: config.host, dbPort: config.port, dbUser: config.user,
    mysqldumpPath, mysqldumpAvailable: !!fs.statSync(/* turbopackIgnore: true */ mysqldumpPath,
      { throwIfNoEntry: false })?.isFile(), defaultBackupDir: defaultBackupDir(),
  };
}

export async function listDatabases(includeSystem = false): Promise<DatabaseInfo[]> {
  const connection = await mysql.createConnection(getDbConfig());
  try {
    const [rows] = await connection.query<RowDataPacket[]>("SHOW DATABASES");
    const databases = rows.map(({ Database: name }) => ({
      name, isSystem: system.has(name.toLowerCase()), tableCount: 0, sizeBytes: 0,
    })).filter(db => includeSystem || !db.isSystem);
    if (!databases.length) return [];
    try {
      const [stats] = await connection.query<RowDataPacket[]>(
        `SELECT TABLE_SCHEMA AS db, COUNT(*) AS total, SUM(DATA_LENGTH + INDEX_LENGTH) AS bytes
         FROM information_schema.tables WHERE TABLE_SCHEMA IN (?) GROUP BY TABLE_SCHEMA`,
        [databases.map(db => db.name)]
      );
      const byName = new Map(stats.map(row => [row.db, row]));
      for (const db of databases) {
        const row = byName.get(db.name);
        db.tableCount = Number(row?.total) || 0;
        db.sizeBytes = Number(row?.bytes) || 0;
      }
    } catch {
      // Metadata may be unavailable while SHOW DATABASES is allowed.
    }
    return databases;
  } finally {
    await connection.end();
  }
}
