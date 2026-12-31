require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const { Pool } = require('pg');
const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, Events, PermissionFlagsBits } = require('discord.js');

const app = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined });
const PORT = Number(process.env.PORT || 3000);
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;
const REDIRECT_URI = process.env.DISCORD_REDIRECT_URI;
const GUILD_ID = process.env.DISCORD_GUILD_ID;
const BOT_TOKEN = process.env.DISCORD_TOKEN;
const adminRoles = (process.env.VEYLoRA_ADMIN_ROLE_IDS || '').split(',').map(x => x.trim()).filter(Boolean);
const banRoles = ['1585898474547970210','1585898403320037377','1585898551689347183','1585898636804497418'];
const bot = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildModeration] });
let botReady = false;

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(session({
  store: new PgSession({ pool, tableName: 'veylora_sessions', createTableIfMissing: true }),
  name: 'veylora.sid',
  secret: process.env.SESSION_SECRET || 'development-only-change-this-secret',
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public')));

async function initDb() {
  await pool.query(`CREATE TABLE IF NOT EXISTS veylora_settings (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    minimum_panel_role_id TEXT,
    moderation_channel_id TEXT,
    moderation_message_id TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS veylora_moderation_cases (
    id BIGSERIAL PRIMARY KEY, action TEXT NOT NULL, target_id TEXT NOT NULL,
    moderator_id TEXT NOT NULL, reason TEXT NOT NULL, duration_minutes INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query('INSERT INTO veylora_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING');
}
function requireConfig(res) {
  const missing=[];
  for (const [k,v] of Object.entries({DISCORD_CLIENT_ID:CLIENT_ID,DISCORD_CLIENT_SECRET:CLIENT_SECRET,DISCORD_REDIRECT_URI:REDIRECT_URI,DISCORD_GUILD_ID:GUILD_ID,DISCORD_TOKEN:BOT_TOKEN,DATABASE_URL:process.env.DATABASE_URL,SESSION_SECRET:process.env.SESSION_SECRET})) if(!v) missing.push(k);
  if(!adminRoles.length) missing.push('VEYLoRA_ADMIN_ROLE_IDS');
  if(missing.length){res.status(503).json({error:'Dashboard setup is incomplete.',missing});return false;}
  return true;
}
function safeEqual(a,b){const aa=Buffer.from(a||''),bb=Buffer.from(b||'');return aa.length===bb.length&&crypto.timingSafeEqual(aa,bb);}
async function guild(){return bot.guilds.fetch(GUILD_ID);}
async function fetchGuildMember(userId){
  const r=await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${userId}`,{headers:{Authorization:`Bot ${BOT_TOKEN}`}});
  if(r.status===404)return null;
  if(!r.ok)throw new Error(`Discord member verification failed (${r.status}).`);
  return r.json();
}
async function roleAccess(memberRoles, minimumRoleId, g) {
  // Explicit dashboard administrators always retain access, regardless of the selected threshold.
  if(memberRoles.some(id=>adminRoles.includes(id))) return true;
  if(!minimumRoleId) return false;
  const roles=await g.roles.fetch();
  const minimum=roles.get(minimumRoleId);
  if(!minimum) return memberRoles.some(id=>adminRoles.includes(id));
  return memberRoles.some(id=>{const role=roles.get(id);return role && role.position>=minimum.position;});
}
async function loadUser(req,res,next){
  if(!req.session.user)return res.status(401).json({error:'Please sign in with Discord.'});
  try{
    const member=await fetchGuildMember(req.session.user.id);
    if(!member)return req.session.destroy(()=>res.status(403).json({error:'You are no longer a server member.'}));
    const settings=(await pool.query('SELECT * FROM veylora_settings WHERE id=1')).rows[0];
    const g=await guild();
    const access=await roleAccess(member.roles||[],settings.minimum_panel_role_id,g);
    const isAdmin=(member.roles||[]).some(id=>adminRoles.includes(id));
    if(!access)return req.session.destroy(()=>res.status(403).json({error:'Your role is below the configured panel access level.'}));
    req.session.user={...req.session.user,roles:member.roles||[],isAdmin};
    req.discordMember=member; req.settings=settings; next();
  }catch(e){console.error('Role verification:',e.message);res.status(503).json({error:'Could not verify Discord roles.'});}
}
function requireAdmin(req,res,next){if(!req.session.user?.isAdmin)return res.status(403).json({error:'Administrator permission required.'});next();}
function hasBanRole(roles){return roles.some(id=>banRoles.includes(id));}

app.get('/auth/discord',(req,res)=>{
  if(!requireConfig(res))return;
  const state=crypto.randomBytes(24).toString('hex');req.session.oauthState=state;
  const params=new URLSearchParams({client_id:CLIENT_ID,response_type:'code',redirect_uri:REDIRECT_URI,scope:'identify',state});
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});
app.get('/auth/discord/callback',async(req,res)=>{
  try{
    if(!requireConfig(res))return;
    if(!req.query.code||!safeEqual(req.query.state,req.session.oauthState))return res.status(400).send('Sign-in could not be verified.');
    delete req.session.oauthState;
    const body=new URLSearchParams({client_id:CLIENT_ID,client_secret:CLIENT_SECRET,grant_type:'authorization_code',code:req.query.code,redirect_uri:REDIRECT_URI});
    const tr=await fetch('https://discord.com/api/v10/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
    const td=await tr.json();if(!tr.ok)throw new Error('Discord OAuth failed.');
    const pr=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:`Bearer ${td.access_token}`}});
    if(!pr.ok)throw new Error('Could not verify Discord account.');
    const profile=await pr.json();const member=await fetchGuildMember(profile.id);
    if(!member)return res.status(403).send('Join the Veylora Cafe server first.');
    const settings=(await pool.query('SELECT * FROM veylora_settings WHERE id=1')).rows[0];
    const access=await roleAccess(member.roles||[],settings.minimum_panel_role_id,await guild());
    const isAdmin=(member.roles||[]).some(id=>adminRoles.includes(id));
    if(!access)return res.status(403).send('Your role does not meet the configured panel access level.');
    req.session.regenerate(err=>{if(err)return res.status(500).send('Could not create session.');req.session.user={id:profile.id,username:profile.username,globalName:profile.global_name||profile.username,avatar:profile.avatar,roles:member.roles||[],isAdmin};res.redirect('/dashboard');});
  }catch(e){console.error('OAuth callback:',e.message);res.status(500).send('Discord verification failed.');}
});
app.get('/api/session',(req,res)=>res.json({authenticated:Boolean(req.session.user),user:req.session.user||null}));
app.get('/api/health',(req,res)=>res.json({service:'Veylora Cafe Dashboard',status:'online',botReady}));
app.post('/auth/logout',loadUser,(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get('/api/dashboard',loadUser,(req,res)=>res.json({user:req.session.user,settings:req.settings}));
app.get('/dashboard',loadUser,(req,res)=>res.sendFile(path.join(__dirname,'public','dashboard.html')));

app.get('/api/moderation/config',loadUser,requireAdmin,async(req,res)=>{
  try{const g=await guild();const channels=await g.channels.fetch();const roles=await g.roles.fetch();
    res.json({channels:[...channels.values()].filter(c=>c?.isTextBased()&&c.guildId===GUILD_ID).map(c=>({id:c.id,name:c.name})).sort((a,b)=>a.name.localeCompare(b.name)),roles:[...roles.values()].filter(r=>r.id!==GUILD_ID&&!r.managed).map(r=>({id:r.id,name:r.name,position:r.position})).sort((a,b)=>b.position-a.position),settings:req.settings,botReady});
  }catch(e){console.error(e);res.status(503).json({error:'Could not load server channels and roles. Check bot permissions.'});}
});
app.post('/api/moderation/config',loadUser,requireAdmin,async(req,res)=>{
  const {minimumRoleId,channelId}=req.body||{};
  try{const g=await guild();const roles=await g.roles.fetch();const channels=await g.channels.fetch();
    if(!roles.has(minimumRoleId)||!channels.has(channelId)||!channels.get(channelId).isTextBased())return res.status(400).json({error:'Choose a valid server role and text channel.'});
    await pool.query('UPDATE veylora_settings SET minimum_panel_role_id=$1, moderation_channel_id=$2, updated_at=NOW() WHERE id=1',[minimumRoleId,channelId]);
    res.json({ok:true});
  }catch(e){res.status(503).json({error:'Could not save moderation settings.'});}
});
app.post('/api/moderation/deploy',loadUser,requireAdmin,async(req,res)=>{
  try{
    if(!botReady)return res.status(503).json({error:'Discord bot is not connected yet.'});
    const s=(await pool.query('SELECT * FROM veylora_settings WHERE id=1')).rows[0];
    if(!s.moderation_channel_id)return res.status(400).json({error:'Select a moderation channel first.'});
    const channel=await bot.channels.fetch(s.moderation_channel_id);
    if(!channel?.isTextBased())return res.status(400).json({error:'Configured channel is unavailable.'});
    const embed=new EmbedBuilder().setColor(0x9c7baf).setTitle('VEYLoRA CAFÉ  •  MODERATION').setDescription('Use the controls below to open a moderation workflow. Actions are recorded in the moderation case log.').addFields({name:'Access',value:'Your server role must meet the configured minimum role.'},{name:'Ban permission',value:'Restricted to the four specifically authorized roles.'}).setFooter({text:'Veylora Cafe • Staff Operations'});
    const row=new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('vmod:warn').setLabel('Warn').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('vmod:timeout').setLabel('Timeout').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('vmod:kick').setLabel('Kick').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('vmod:ban').setLabel('Ban').setStyle(ButtonStyle.Danger)
    );
    let message=null;
    if(s.moderation_message_id){try{message=await channel.messages.fetch(s.moderation_message_id);await message.edit({embeds:[embed],components:[row]});}catch{}}
    if(!message)message=await channel.send({embeds:[embed],components:[row]});
    await pool.query('UPDATE veylora_settings SET moderation_channel_id=$1,moderation_message_id=$2,updated_at=NOW() WHERE id=1',[channel.id,message.id]);
    res.json({ok:true,messageId:message.id,channelName:channel.name});
  }catch(e){console.error('Panel deploy:',e.message);res.status(500).json({error:'Could not publish the panel. Check the bot channel permissions.'});}
});

bot.on(Events.InteractionCreate,async interaction=>{
  try{
    if(interaction.isButton()&&interaction.customId.startsWith('vmod:')){
      const member=await interaction.guild.members.fetch(interaction.user.id).catch(()=>null);
      if(!member)return interaction.reply({content:'You must be a server member to use this panel.',ephemeral:true});
      const s=(await pool.query('SELECT * FROM veylora_settings WHERE id=1')).rows[0];
      const min=s?.minimum_panel_role_id;const g=interaction.guild;
      const allowed=await roleAccess(member.roles.cache.map(r=>r.id),min,g);
      if(!allowed)return interaction.reply({content:'Your role does not have access to this panel.',ephemeral:true});
      const action=interaction.customId.split(':')[1];
      if(action==='ban'&&!hasBanRole(member.roles.cache.map(r=>r.id)))return interaction.reply({content:'Ban is restricted to the four authorized roles.',ephemeral:true});
      const modal=new ModalBuilder().setCustomId(`vmodform:${action}`).setTitle(`${action.toUpperCase()} MEMBER`);
      const target=new TextInputBuilder().setCustomId('target').setLabel('Target Discord user ID').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(25);
      const reason=new TextInputBuilder().setCustomId('reason').setLabel('Reason').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(500);
      const components=[new ActionRowBuilder().addComponents(target),new ActionRowBuilder().addComponents(reason)];
      if(action==='timeout'){const duration=new TextInputBuilder().setCustomId('duration').setLabel('Duration in minutes (1–40320)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(5);components.push(new ActionRowBuilder().addComponents(duration));}
      modal.addComponents(...components);return interaction.showModal(modal);
    }
    if(interaction.isModalSubmit()&&interaction.customId.startsWith('vmodform:')){
      const action=interaction.customId.split(':')[1];
      const member=await interaction.guild.members.fetch(interaction.user.id).catch(()=>null);
      if(!member)return interaction.reply({content:'Server membership required.',ephemeral:true});
      const s=(await pool.query('SELECT * FROM veylora_settings WHERE id=1')).rows[0];
      if(!await roleAccess(member.roles.cache.map(r=>r.id),s?.minimum_panel_role_id,interaction.guild))return interaction.reply({content:'Your panel access has been removed.',ephemeral:true});
      if(action==='ban'&&!hasBanRole(member.roles.cache.map(r=>r.id)))return interaction.reply({content:'You are not authorized to ban.',ephemeral:true});
      const targetId=interaction.fields.getTextInputValue('target').trim();
      const reason=interaction.fields.getTextInputValue('reason').trim();
      if(!/^\d{17,20}$/.test(targetId))return interaction.reply({content:'Enter a valid Discord user ID.',ephemeral:true});
      let duration=null;if(action==='timeout'){duration=Number(interaction.fields.getTextInputValue('duration'));if(!Number.isInteger(duration)||duration<1||duration>40320)return interaction.reply({content:'Duration must be between 1 and 40320 minutes.',ephemeral:true});}
      await interaction.reply({content:'Confirm this action? Target: `'+targetId+'` • Action: **'+action.toUpperCase()+'** • Reason: '+reason,ephemeral:true,components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`vmodconfirm:${action}:${targetId}:${duration||0}`).setLabel('Confirm action').setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId('vmodcancel').setLabel('Cancel').setStyle(ButtonStyle.Secondary))]});
      return;
    }
    if(interaction.isButton()&&(interaction.customId.startsWith('vmodconfirm:')||interaction.customId==='vmodcancel')){
      if(interaction.customId==='vmodcancel')return interaction.update({content:'Action cancelled.',components:[]});
      const [,action,targetId,dur]=interaction.customId.split(':');
      const moderator=await interaction.guild.members.fetch(interaction.user.id).catch(()=>null);
      if(!moderator)return interaction.update({content:'Server membership required.',components:[]});
      const s=(await pool.query('SELECT * FROM veylora_settings WHERE id=1')).rows[0];
      if(!await roleAccess(moderator.roles.cache.map(r=>r.id),s?.minimum_panel_role_id,interaction.guild))return interaction.update({content:'Panel access denied.',components:[]});
      if(action==='ban'&&!hasBanRole(moderator.roles.cache.map(r=>r.id)))return interaction.update({content:'Ban permission denied.',components:[]});
      const reasonMatch=interaction.message.content.match(/Reason: ([\s\S]+)$/);const reason=reasonMatch?.[1]||'No reason supplied';
      const target=await interaction.guild.members.fetch(targetId).catch(()=>null);
      if(!target)return interaction.update({content:'Target member was not found in this server.',components:[]});
      if(target.id===moderator.id)return interaction.update({content:'You cannot moderate yourself.',components:[]});
      if(action==='warn'){
        await target.send(`You have received a warning in ${interaction.guild.name}. Reason: ${reason}`).catch(()=>{});
      }else if(action==='timeout'){
        if(!moderator.permissions.has(PermissionFlagsBits.ModerateMembers))return interaction.update({content:'The bot-side moderator permission is missing.',components:[]});
        await target.timeout(Number(dur)*60000,reason);
      }else if(action==='kick'){
        if(!moderator.permissions.has(PermissionFlagsBits.KickMembers))return interaction.update({content:'The bot-side moderator permission is missing.',components:[]});
        await target.kick(reason);
      }else if(action==='ban'){
        if(!moderator.permissions.has(PermissionFlagsBits.BanMembers))return interaction.update({content:'The bot-side moderator permission is missing.',components:[]});
        await interaction.guild.members.ban(targetId,{reason});
      }else return interaction.update({content:'Unknown action.',components:[]});
      await pool.query('INSERT INTO veylora_moderation_cases(action,target_id,moderator_id,reason,duration_minutes) VALUES($1,$2,$3,$4,$5)',[action,targetId,moderator.id,reason,dur&&Number(dur)>0?Number(dur):null]);
      return interaction.update({content:`Completed: **${action.toUpperCase()}** for <@${targetId}>. Case recorded.`,components:[]});
    }
  }catch(e){console.error('Moderation interaction:',e);if(interaction.isRepliable()&&!interaction.replied&&!interaction.deferred)await interaction.reply({content:'The action failed. Check bot permissions and role hierarchy.',ephemeral:true}).catch(()=>{});else if(interaction.isRepliable())await interaction.followUp({content:'The action failed. Check bot permissions and role hierarchy.',ephemeral:true}).catch(()=>{});}
});
bot.once(Events.ClientReady,()=>{botReady=true;console.log(`Veylora bot connected as ${bot.user.tag}`);});
async function start(){await initDb();if(BOT_TOKEN)await bot.login(BOT_TOKEN);app.listen(PORT,()=>console.log(`Veylora dashboard listening on port ${PORT}`));}
start().catch(e=>{console.error('Startup failed:',e);process.exit(1);});
