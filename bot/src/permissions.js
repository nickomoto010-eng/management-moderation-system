const parseIds = (value = '') => value.split(',').map(v => v.trim()).filter(Boolean);
const roles = {
  botAdder: process.env.BOT_ADDER_ROLE_ID,
  owner: parseIds(process.env.OWNER_ROLE_IDS),
  executive: parseIds(process.env.EXECUTIVE_ROLE_IDS),
  hr: parseIds(process.env.HR_ROLE_IDS),
  moderator: parseIds(process.env.MODERATOR_ROLE_IDS)
};
const levels = { none: 0, moderator: 1, hr: 2, executive: 3, owner: 4, botAdder: 5 };
function getMemberLevel(member) {
  const cache = member?.roles?.cache;
  if (!cache) return 0;
  if (roles.botAdder && cache.has(roles.botAdder)) return 5;
  for (const key of ['owner', 'executive', 'hr', 'moderator']) if (roles[key].some(id => cache.has(id))) return levels[key];
  return 0;
}
function canModerate(member, required = 'moderator') { return getMemberLevel(member) >= levels[required]; }
function isBotAdder(member) { return Boolean(roles.botAdder && member?.roles?.cache?.has(roles.botAdder)); }
module.exports = { levels, getMemberLevel, canModerate, isBotAdder };