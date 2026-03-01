// scripts/db.js
// Database setup and helpers for Engram.
// Uses sqlite-vec for KNN vector search alongside standard SQLite metadata.

import * as sqliteVec from "sqlite-vec";
import Database from "better-sqlite3";
import { homedir } from "os";
import { join } from "path";
import { mkdirSync } from "fs";

const ENGRAM_DIR = process.env.ENGRAM_DIR || join(homedir(), ".engram");
const DB_PATH = join(ENGRAM_DIR, "index.db");
const EMBEDDING_DIM = 768; // gte-base dimensions

let _db = null;

export function getDB() {
  if (_db) return _db;

  // Ensure directory exists before opening DB (deferred from module load)
  mkdirSync(ENGRAM_DIR, { recursive: true });

  _db = new Database(DB_PATH);

  // Load sqlite-vec extension
  sqliteVec.load(_db);

  // Enable WAL mode for better concurrent write performance
  _db.pragma("journal_mode = WAL");

  // Create tables if they don't exist
  _db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id              TEXT PRIMARY KEY,
      cwd             TEXT,
      title           TEXT,
      summary         TEXT,
      tags            TEXT,         -- JSON array e.g. ["redis","caching"]
      turn_count      INTEGER,
      indexed_at      INTEGER,      -- unix timestamp
      transcript_path TEXT,
      transcript_exists INTEGER DEFAULT 1  -- 0 if original file deleted
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_indexed_at
      ON sessions(indexed_at DESC);
  `);

  // vec0 virtual table — metadata column (not partition key) since we search
  // across ALL sessions and have 1 vector per session
  _db.exec(
    `CREATE VIRTUAL TABLE IF NOT EXISTS vec_sessions USING vec0(
      session_id  text,
      embedding   float[${EMBEDDING_DIM}]
    );`
  );

  return _db;
}

export function isIndexed(sessionId) {
  const db = getDB();
  const row = db.prepare("SELECT 1 FROM sessions WHERE id = ?").get(sessionId);
  return !!row;
}

export function insertSession({ id, cwd, title, summary, tags, turnCount, transcriptPath }) {
  const db = getDB();
  db.prepare(`
    INSERT OR REPLACE INTO sessions
      (id, cwd, title, summary, tags, turn_count, indexed_at, transcript_path)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    cwd,
    title,
    summary,
    JSON.stringify(tags),
    turnCount,
    Math.floor(Date.now() / 1000),
    transcriptPath
  );
}

export function insertEmbedding(sessionId, embedding) {
  const db = getDB();
  try {
    db.transaction(() => {
      db.prepare("DELETE FROM vec_sessions WHERE session_id = ?").run(sessionId);
      db.prepare("INSERT INTO vec_sessions(session_id, embedding) VALUES (?, ?)")
        .run(sessionId, new Float32Array(embedding));
    })();
  } catch (err) {
    console.error(`[engram] Failed to store embedding for ${sessionId}:`, err.message);
    throw err;
  }
}

export function searchSessions(queryEmbedding, limit = 5) {
  const db = getDB();
  try {
    return db.prepare(`
      SELECT
        s.id,
        s.cwd,
        s.title,
        s.summary,
        s.tags,
        s.turn_count,
        s.indexed_at,
        s.transcript_path,
        s.transcript_exists,
        v.distance
      FROM vec_sessions v
      JOIN sessions s ON s.id = v.session_id
      WHERE v.embedding MATCH ? AND v.k = ?
      ORDER BY v.distance
    `).all(new Float32Array(queryEmbedding), limit);
  } catch (err) {
    // sqlite-vec throws when k > number of indexed rows — return empty for that case.
    // For other errors (corruption, permission issues), log so the user can investigate.
    if (!err.message?.includes("no results")) {
      console.error("[engram] Search error:", err.message);
    }
    return [];
  }
}

export function getStats() {
  const db = getDB();
  const { count } = db.prepare("SELECT COUNT(*) as count FROM sessions").get();
  const { last } = db.prepare("SELECT MAX(indexed_at) as last FROM sessions").get();
  return { count, lastIndexed: last ? new Date(last * 1000) : null, dbPath: DB_PATH };
}
