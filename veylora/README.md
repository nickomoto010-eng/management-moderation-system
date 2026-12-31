# Veylora Cafe Moderation and Support Bot

Veylora is isolated in this folder. Existing MMS files are not modified.

## Implemented in this milestone
- Discord OAuth login with server-side guild membership and role verification.
- Configurable minimum panel-access role. Members holding that role or any role above it in the Discord hierarchy can access the protected panel.
- Dashboard administrators are the four approved role IDs in `VEYLoRA_ADMIN_ROLE_IDS`.
- Dashboard administrators can choose a text channel and publish/update a persistent Discord moderation panel.
- Discord-native buttons open modal forms for Warn, Timeout, Kick, and Ban. Actions require a second confirmation and are written to PostgreSQL case history.
- Ban authorization is hard-coded server-side to role IDs `1585898474547970210`, `1585898403320037377`, `1585898551689347183`, and `1585898636804497418`. Changing the dashboard access threshold does not grant ban permission.
- No slash commands are registered or used.

## Required environment
Copy `.env.example` to `.env` and configure all values privately in your host:
- `DATABASE_URL`, `SESSION_SECRET`
- `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`
- `DISCORD_TOKEN`

Never commit secrets or paste the bot token into chat. Set the OAuth redirect URI to `https://YOUR-HOST/auth/discord/callback`.

## Discord setup
1. Invite the bot to guild `1585897572747317250`.
2. Enable **Server Members Intent** in the Developer Portal.
3. Grant the bot View Channels, Send Messages, Embed Links, Read Message History, Moderate Members, Kick Members, and Ban Members as appropriate.
4. Place the bot's highest role above members it must moderate.
5. The hosting process must run from this folder; the server uses absolute paths for public assets.

## Run
`npm install` then `npm start` from `veylora/`.

The application has not been deployed or connected to hosting by this commit. The bot and dashboard will only become live after private environment variables and PostgreSQL are configured.

## Important
Warn is recorded in the case database and attempts to DM the target. Timeout, kick, and ban additionally require Discord's bot permissions and role hierarchy. The bot does not register slash commands.
