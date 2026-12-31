require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { canModerate, isBotAdder } = require('./permissions');
const { logAction, getHistory } = require('./db');
const client = new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers]});
const access = {warn:'moderator',timeout:'moderator',kick:'hr',ban:'executive',history:'hr'};
async function dm(user, action, guild, reason, issuer, duration) { try { await user.send(`Management Moderation System — ${action.toUpperCase()}\nServer: ${guild.name}\nReason: ${reason}\nIssued by: ${issuer}${duration ? `\nDuration: ${duration}` : ''}\n\nContact server management if you believe this action was made in error.`); return 'sent'; } catch { return 'failed'; } }
client.once('ready',()=>console.log(`MMS online as ${client.user.tag}`));
client.on('interactionCreate',async i=>{
 if(!i.isChatInputCommand()) return; const required=access[i.commandName]; if(!required) return;
 if(!canModerate(i.member,required)) return i.reply({content:'You do not have permission to use this action.',ephemeral:true});
 await i.deferReply({ephemeral:true});
 try {
  const user=i.options.getUser('member',true); const target=await i.guild.members.fetch(user.id); const reason=i.options.getString('reason')||'No reason supplied.';
  if(target.id===i.user.id||target.id===client.user.id) throw new Error('You cannot moderate yourself or the bot.');
  if(i.commandName==='history') { const rows=await getHistory(i.guildId,target.id); const e=new EmbedBuilder().setTitle(`Moderation history: ${user.tag}`).setColor(0x2878d0).setDescription(rows.length?rows.map(r=>`**${r.action_type.toUpperCase()}** — ${r.reason}\nBy ${r.moderator_tag} • <t:${Math.floor(new Date(r.created_at).getTime()/1000)}:R>`).join('\n\n'):'No records found.'); return i.editReply({embeds:[e]}); }
  if(!i.guild.members.me.permissions.has(PermissionFlagsBits.ModerateMembers)&&i.commandName==='timeout') throw new Error('Bot needs Moderate Members permission.');
  if(target.roles.highest.position>=i.guild.members.me.roles.highest.position) throw new Error('Move the bot role above the target member.');
  if(target.roles.highest.position>=i.member.roles.highest.position&&!isBotAdder(i.member)) throw new Error('You cannot moderate an equal or higher-ranked member.');
  let durationSeconds=null; let duration=''; const action=i.commandName;
  if(action==='timeout'){const mins=i.options.getInteger('minutes',true);durationSeconds=mins*60;duration=`${mins} minutes`;await target.timeout(durationSeconds*1000,reason);}
  if(action==='kick') await target.kick(reason);
  if(action==='ban') await target.ban({reason});
  const dmStatus=await dm(user,action,i.guild,reason,i.user.tag,duration);
  await logAction({guildId:i.guildId,targetId:user.id,targetTag:user.tag,moderatorId:i.user.id,moderatorTag:i.user.tag,actionType:action,reason,durationSeconds,dmStatus});
  await i.editReply(`Recorded ${action} for ${user.tag}. DM delivery: ${dmStatus}.`);
 } catch(e){console.error(e);await i.editReply(`Action failed: ${e.message}`);}
});
if(!process.env.DISCORD_TOKEN) throw new Error('DISCORD_TOKEN is required.');
client.login(process.env.DISCORD_TOKEN);