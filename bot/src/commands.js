const { SlashCommandBuilder } = require('discord.js');
const commands = [
 new SlashCommandBuilder().setName('warn').setDescription('Issue a formal warning.').addUserOption(o=>o.setName('member').setDescription('Server member').setRequired(true)).addStringOption(o=>o.setName('reason').setDescription('Reason').setRequired(true)),
 new SlashCommandBuilder().setName('timeout').setDescription('Temporarily timeout a member.').addUserOption(o=>o.setName('member').setDescription('Server member').setRequired(true)).addIntegerOption(o=>o.setName('minutes').setDescription('Duration in minutes').setMinValue(1).setMaxValue(40320).setRequired(true)).addStringOption(o=>o.setName('reason').setDescription('Reason').setRequired(true)),
 new SlashCommandBuilder().setName('kick').setDescription('Kick a member.').addUserOption(o=>o.setName('member').setDescription('Server member').setRequired(true)).addStringOption(o=>o.setName('reason').setDescription('Reason').setRequired(true)),
 new SlashCommandBuilder().setName('ban').setDescription('Ban a member.').addUserOption(o=>o.setName('member').setDescription('Server member').setRequired(true)).addStringOption(o=>o.setName('reason').setDescription('Reason').setRequired(true)),
 new SlashCommandBuilder().setName('history').setDescription('View moderation history.').addUserOption(o=>o.setName('member').setDescription('Server member').setRequired(true))
].map(c=>c.toJSON());
module.exports = { commands };