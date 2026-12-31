# Veylora Cafe Moderation and Support Bot

This is a separate Veylora application inside the MMS repository. Existing MMS files are not modified.

## First milestone: secure sign-in foundation
- Discord OAuth2 verifies the actual Discord account; users cannot gain access by typing another username.
- The backend checks that account's membership in the configured Veylora server.
- Access is granted only when the server member has at least one configured authorized role ID.
- The four role IDs supplied for Veylora are configured as both dashboard-access roles and full administrator roles.
- Role checks happen server-side. The browser never decides whether a user is authorized.
- Sessions are stored in PostgreSQL. Bot token and OAuth secret remain server-side.
- The backend rechecks current Discord roles on protected requests, so removing an authorized role revokes dashboard access.

## Configure
1. Copy `.env.example` to `.env` inside this folder.
2. Set a long random `SESSION_SECRET`, PostgreSQL `DATABASE_URL`, Discord client secret, and bot token.
3. The four supplied role IDs are prefilled in both `VEYLoRA_ACCESS_ROLE_IDS` and `VEYLoRA_ADMIN_ROLE_IDS`. Keep both values aligned if permissions change.
4. In the Discord Developer Portal, add the exact `DISCORD_REDIRECT_URI` as an OAuth2 redirect.
5. Invite the bot to the Veylora server with permission to view members. Enable Server Members Intent in the Developer Portal.
6. Run `npm install` and `npm start` from this folder.

The Discord bot token must only be entered in the hosting provider's private environment-variable settings, never committed to GitHub or pasted into chat. The `.env.example` intentionally leaves all secrets blank.

## Next milestones
- Management dashboard shell and role-aware navigation.
- Ticket setup builder and ticket panel publishing.
- Ticket lifecycle, staff assignment, transcripts, and audit logs.
- Moderation tools and configurable permissions.
