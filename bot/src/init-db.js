require('dotenv').config();
const { pool } = require('./db');
(async () => {
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS moderation_actions (id BIGSERIAL PRIMARY KEY,guild_id TEXT NOT NULL,target_id TEXT NOT NULL,target_tag TEXT NOT NULL,moderator_id TEXT NOT NULL,moderator_tag TEXT NOT NULL,action_type TEXT NOT NULL,reason TEXT NOT NULL,duration_seconds INTEGER,dm_status TEXT NOT NULL DEFAULT 'not_sent',created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()); CREATE INDEX IF NOT EXISTS moderation_actions_target_idx ON moderation_actions(guild_id,target_id,created_at DESC);`);
    console.log('MMS database is ready.');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await pool.end(); }
})();