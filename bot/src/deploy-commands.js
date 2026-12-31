require('dotenv').config();
const { REST, Routes } = require('discord.js');
const { commands } = require('./commands');
(async()=>{ const {DISCORD_TOKEN,DISCORD_CLIENT_ID,DISCORD_GUILD_ID}=process.env; if(!DISCORD_TOKEN||!DISCORD_CLIENT_ID||!DISCORD_GUILD_ID) throw new Error('Set Discord token, client ID, and guild ID.'); const rest=new REST({version:'10'}).setToken(DISCORD_TOKEN); await rest.put(Routes.applicationGuildCommands(DISCORD_CLIENT_ID,DISCORD_GUILD_ID),{body:commands}); console.log('MMS slash commands registered.'); })().catch(e=>{console.error(e);process.exit(1);});