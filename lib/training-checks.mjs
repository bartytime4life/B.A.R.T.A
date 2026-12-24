import { DatabaseSync } from 'node:sqlite';
import { Board } from './board.mjs';
import { requireThat } from './problem.mjs';

// Every run has a dedicated login session. Never accept a production board
// or a database path from a caller, even for cleanup.
export function trainingTests(lifetime = 120_000) {
  const runs = new Map();
  function close(key) {
    const run = runs.get(key);
    if (!run) return;
    clearTimeout(run.timer);
    run.db.close();
    runs.delete(key);
  }
  function open(key) {
    requireThat(!runs.has(key), 'A test is already running.', 409);
    requireThat(runs.size < 8, 'Too many simultaneous tests.', 429);
    const db = new DatabaseSync(':memory:');
    try {
      const board = new Board(db);
      const timer = setTimeout(() => close(key), lifetime).unref();
      runs.set(key, {db, board, timer});
    } catch (error) {
      db.close();
      throw error;
    }
  }
  function get(key) {
    const run = runs.get(key);
    requireThat(run, 'Training test expired or missing.', 410);
    return run.board;
  }
  return {open, get, close, busy:() => runs.size > 0, dispose() { for (const key of runs.keys()) close(key); }};
}
