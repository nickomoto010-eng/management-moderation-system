require('dotenv').config();
const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const { Pool } = require('pg');
const crypto = require('crypto');

const app = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined });
const PORT = Number(process.env.PORT || 3000);
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;
const REDIRECT_URI = process.env.DISCORD_REDIRECT_URI;
const GUILD_ID = process.env.DISCORD_GUILD_ID;
const BOT_TOKEN = process.env.DISCORD_TOKEN;
const allowedRoles = (process.env.VEYLoRA_ACCESS_ROLE_IDS || '').split(',').map(x => x.trim()).filter(Boolean);
const adminRoles = (process.env.VEYLoRA_ADMIN_ROLE_IDS || '').split(',').map(x => x.trim()).filter(Boolean);

app.set('trust proxy', 1);
app.use(express.json());
app.use(session({
  store: new PgSession({ pool, tableName: 'veylora_sessions', createTableIfMissing: true }),
  name: 'veylora.sid',
  secret: process.env.SESSION_SECRET || 'development-only-change-this-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(express.static('public'));

function requireConfig(res) {
  const missing = [];
  for (const [key, value] of Object.entries({ DISCORD_CLIENT_ID: CLIENT_ID, DISCORD_CLIENT_SECRET: CLIENT_SECRET, DISCORD_REDIRECT_URI: REDIRECT_URI, DISCORD_GUILD_ID: GUILD_ID, DISCORD_TOKEN: BOT_TOKEN, DATABASE_URL: process.env.DATABASE_URL, SESSION_SECRET: process.env.SESSION_SECRET })) if (!value) missing.push(key);
  if (!allowedRoles.length) missing.push('VEYLoRA_ACCESS_ROLE_IDS');
  if (missing.length) { res.status(503).json({ error: 'Dashboard setup is incomplete.', missing }); return false; }
  return true;
}
function safeEqual(a, b) {
  const aa = Buffer.from(a || ''), bb = Buffer.from(b || '');
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
async function fetchGuildMember(userId) {
  const r = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${userId}`, { headers: { Authorization: `Bot ${BOT_TOKEN}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Discord member verification failed (${r.status}). Check the bot token, server ID, and Server Members intent.`);
  return r.json();
}

app.get('/auth/discord', (req, res) => {
  if (!requireConfig(res)) return;
  const state = crypto.randomBytes(24).toString('hex');
  req.session.oauthState = state;
  const params = new URLSearchParams({ client_id: CLIENT_ID, response_type: 'code', redirect_uri: REDIRECT_URI, scope: 'identify', state });
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});

app.get('/auth/discord/callback', async (req, res) => {
  try {
    if (!requireConfig(res)) return;
    if (!req.query.code || !safeEqual(req.query.state, req.session.oauthState)) return res.status(400).send('Sign-in could not be verified. Please try again.');
    delete req.session.oauthState;
    const body = new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: 'authorization_code', code: req.query.code, redirect_uri: REDIRECT_URI });
    const tokenResponse = await fetch('https://discord.com/api/v10/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok) throw new Error('Discord sign-in failed. Please try again.');
    const profileResponse = await fetch('https://discord.com/api/v10/users/@me', { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
    if (!profileResponse.ok) throw new Error('Could not verify your Discord account.');
    const profile = await profileResponse.json();
    const member = await fetchGuildMember(profile.id);
    if (!member) return res.status(403).send('Access denied: join the Veylora Cafe Discord server first.');
    const memberRoles = member.roles || [];
    const matchedRoles = memberRoles.filter(id => allowedRoles.includes(id));
    if (!matchedRoles.length) return res.status(403).send('Access denied: your Discord account is verified, but you do not hold an authorized Veylora management role.');
    req.session.regenerate(err => {
      if (err) return res.status(500).send('Could not start a secure session.');
      req.session.user = { id: profile.id, username: profile.username, globalName: profile.global_name || profile.username, avatar: profile.avatar, roles: memberRoles, isAdmin: matchedRoles.some(id => adminRoles.includes(id)) };
      res.redirect('/');
    });
  } catch (error) { console.error('OAuth callback:', error.message); res.status(500).send('Discord verification failed. Please contact a Veylora administrator.'); }
});

async function requireUser(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'Please sign in with Discord.' });
  try {
    const member = await fetchGuildMember(req.session.user.id);
    const currentRoles = member?.roles || [];
    const stillAuthorized = currentRoles.some(id => allowedRoles.includes(id));
    if (!stillAuthorized) {
      return req.session.destroy(() => res.status(403).json({ error: 'Your management role is no longer authorized.' }));
    }
    req.session.user.roles = currentRoles;
    req.session.user.isAdmin = currentRoles.some(id => adminRoles.includes(id));
    next();
  } catch (error) { console.error('Role recheck:', error.message); res.status(503).json({ error: 'Could not verify your Discord roles. Try again shortly.' }); }
}
app.get('/api/session', (req, res) => res.json({ authenticated: Boolean(req.session.user), user: req.session.user || null }));
app.get('/api/health', (req, res) => res.json({ service: 'Veylora Cafe Dashboard', status: 'online' }));
app.post('/auth/logout', requireUser, (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get('/api/dashboard', requireUser, (req, res) => res.json({ message: 'Veylora Cafe dashboard access verified.', user: req.session.user }));
app.get('/dashboard', requireUser, (req, res) => res.sendFile(require('path').join(__dirname, 'public', 'dashboard.html')));
app.listen(PORT, () => console.log(`Veylora dashboard listening on port ${PORT}`));
