# Management Moderation System (MMS)

A Discord moderation bot with a rank-restricted management dashboard.

## Current repository status
This is the initial project scaffold. The Discord bot and dashboard still need application secrets, database credentials, hosting, and server configuration before they can go live.

## Planned modules
- Discord bot with slash commands and an interactive in-server management panel.
- Web dashboard with Discord OAuth and server-membership verification.
- Configurable role-based permissions. The Bot Adder role is a protected full-access role.
- Member profiles, warnings, strikes, timeouts, kicks, bans, unbans, staff notes, and audit history.
- Editable punishment DM templates and delivery status.

## Security
Never commit bot tokens, OAuth secrets, or database credentials. Moderation actions must be authorized server-side, not merely hidden in the UI. Test in a private Discord server before production deployment.

## Next setup requirements
Node.js 20+, a PostgreSQL database, a Discord application/bot, and a hosting provider for the persistent bot process. Vercel can host the web dashboard, but not a continuously running Discord gateway bot.