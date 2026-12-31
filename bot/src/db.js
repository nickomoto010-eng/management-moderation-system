const { Pool } = require('pg');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined });
async function logAction(a) {
  await pool.query('INSERT INTO moderation_actions (guild_id,target_id,target_tag,moderator_id,moderator_tag,action_type,reason,duration_seconds,dm_status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [a.guildId,a.targetId,a.targetTag,a.moderatorId,a.moderatorTag,a.actionType,a.reason,a.durationSeconds ?? null,a.dmStatus ?? 'not_sent']);
}
async function getHistory(guildId, targetId) {
  const r = await pool.query('SELECT action_type,reason,moderator_tag,created_at,duration_seconds,dm_status FROM moderation_actions WHERE guild_id=$1 AND target_id=$2 ORDER BY created_at DESC LIMIT 15', [guildId,targetId]);
  return r.rows;
}
module.exports = { pool, logAction, getHistory };