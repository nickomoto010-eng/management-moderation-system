# Veylora Cafe Moderation and Support Bot

This is a separate Veylora application inside the MMS repository. Existing MMS files are not modified.

## First milestone: secure sign-in foundation
- Discord OAuth2 verifies the actual Discord account; users cannot gain access by typing another username.
- The backend checks that account's membership in the configured Veylora server.
- Access is granted only when the server member has at least one configured allowed role ID.
- Role checks happen server-side. The browser never decides whether a user is authorized.
- Sessions are stored in PostgreSQL. Bot token and OAuth secret remain server-side.

## Configure
1. Copy `.env.example` to `.env` inside this folder.
2. Set a long random `SESSION_SECRET`, PostgreSQL `DATABASE_URL`, Discord client secret, and bot token.
3. Set `VEYLoRA_ACCESS_ROLE_IDS` to the Discord role IDs that should access the dashboard. Set `VEYLoRA_ADMIN_ROLE_IDS` for full dashboard access.
4. In the Discord Developer Portal, add the exact `DISCORD_REDIRECT_URI` as an OAuth2 redirect.
5. Invite the bot to the Veylora server with permission to view members. Enable Server Members Intent in the Developer Portal.
6. Run `npm install` and `npm start` from this folder.

The Discord bot token must only be entered in the hosting provider's private environment-variable settings, never committed to GitHub or pasted into chat.

## Next milestones
- Management dashboard shell and role-aware navigation.
- Ticket setup builder and ticket panel publishing.
- Ticket lifecycle, staff assignment, transcripts, and audit logs.
- Moderation tools and configurable permissions.
