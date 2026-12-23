const http = require('node:http');
const { Client, GatewayIntentBits: I, PermissionFlagsBits: P, ChannelType: T, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags } = require('discord.js');
const cfg = require('./config');
const { hasBadWord, levelOf, xpFor, parseFeed, shuffle } = require('./lib');
const commands = require('./commands');

const { DISCORD_TOKEN, GUILD_ID, YOUTUBE_CHANNELS = '', PORT = 3000 } = process.env;
if (!DISCORD_TOKEN || !GUILD_ID) { console.error('DISCORD_TOKEN және GUILD_ID айнымалыларын қой.'); process.exit(1); }

const client = new Client({
  intents: [I.Guilds, I.GuildMembers, I.GuildMessages, I.MessageContent, I.GuildVoiceStates],
  allowedMentions: { parse: ['users'] },
});
http.createServer((_, res) => { res.writeHead(200); res.end(client.isReady() ? 'ok' : 'starting'); }).listen(PORT);

// ---- Дерек: Render тегін дискісі өшіп тұратындықтан, жабық bot-data каналында сақталады
let data = { users: {}, videos: {} };
let dirty = false, loaded = false;
const user = (id) => (data.users[id] ??= { xp: 0, warns: 0 });
const guild = () => client.guilds.cache.get(GUILD_ID);
const byName = (name) => guild()?.channels.cache.find((c) => c.name === name);
const keyName = (key) => cfg.layout.flatMap((l) => l.channels).find((c) => c.key === key).name;
const channel = (key) => byName(keyName(key));
const role = (name) => guild()?.roles.cache.find((r) => r.name === name);

async function load() {
  const store = byName('bot-data');
  if (store) {
    const msgs = await store.messages.fetch({ limit: 20 });
    const url = msgs.find((m) => m.author.id === client.user.id && m.attachments.size)?.attachments.first().url;
    if (url) {
      const r = await fetch(url);
      if (!r.ok) throw new Error('дерек жүктелмеді: ' + r.status);
      data = await r.json();
    }
  }
  loaded = true;
}
async function save() {
  const store = byName('bot-data');
  if (!loaded || !dirty || !store) return;
  dirty = false;
  try {
    const sent = await store.send({ files: [{ attachment: Buffer.from(JSON.stringify(data)), name: 'data.json' }] });
    const old = await store.messages.fetch({ limit: 20, before: sent.id });
    for (const m of [...old.filter((m) => m.author.id === client.user.id).values()].slice(2)) await m.delete();
  } catch (e) { dirty = true; console.error('сақтау қатесі', e.message); }
}

// ---- /setup
async function setup(g) {
  await g.channels.fetch(); await g.roles.fetch();
  const wanted = [{ name: cfg.autoRole, color: 0x95a5a6 }, ...cfg.gameRoles, ...cfg.levelRoles];
  for (const r of wanted) if (!role(r.name)) await g.roles.create({ name: r.name, colors: { primaryColor: r.color }, permissions: [] });
  const me = client.user.id;
  const fresh = new Set();
  if (!byName('bot-data')) await g.channels.create({ name: 'bot-data', type: T.GuildText, permissionOverwrites: [
    { id: g.id, deny: [P.ViewChannel] },
    { id: me, allow: [P.ViewChannel, P.SendMessages, P.AttachFiles, P.ReadMessageHistory] },
  ] });
  for (const group of cfg.layout) {
    let cat = g.channels.cache.find((c) => c.type === T.GuildCategory && c.name === group.category);
    for (const ch of group.channels) {
      if (byName(ch.name)) continue;
      cat ??= await g.channels.create({ name: group.category, type: T.GuildCategory });
      await g.channels.create({
        name: ch.name, parent: cat.id, type: ch.type === 'voice' ? T.GuildVoice : T.GuildText,
        permissionOverwrites: ch.readOnly ? [
          { id: g.id, deny: [P.SendMessages] },
          { id: me, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks] },
        ] : [],
      });
      fresh.add(ch.key);
    }
  }
  if (fresh.has('rules')) await channel('rules').send({ embeds: [new EmbedBuilder().setTitle('📜 Ережелер').setColor(0xe67e22).setDescription(cfg.rules.map((r, i) => `**${i + 1}.** ${r}`).join('\n'))] });
  if (fresh.has('roles')) await channel('roles').send({
    embeds: [new EmbedBuilder().setTitle('🎮 Қай ойынды ойнайсың?').setColor(0x2ecc71).setDescription('Батырманы бассаң рөл беріледі, қайта бассаң алынады.')],
    components: [new ActionRowBuilder().addComponents(cfg.gameRoles.map((r, i) => new ButtonBuilder().setCustomId(`role:${i}`).setLabel(r.name).setEmoji(r.emoji).setStyle(ButtonStyle.Secondary)))],
  });
  dirty = true; await save();
  return fresh.size;
}

// ---- Деңгей
const cooldown = new Map();
async function addXp(member, amount) {
  const u = user(member.id), before = levelOf(u.xp);
  u.xp += amount; dirty = true;
  const now = levelOf(u.xp);
  if (now <= before) return;
  for (const r of cfg.levelRoles) if (now >= r.level && role(r.name)) await member.roles.add(role(r.name));
  await channel('games')?.send(`🎉 ${member} **${now}-деңгейге** жетті!`);
}

// ---- Модерация
async function moderate(m) {
  if (m.member?.permissions.has(P.ManageMessages) || !hasBadWord(m.content, cfg.badWords)) return false;
  await m.delete().catch(() => {});
  const u = user(m.author.id); u.warns++; dirty = true;
  let text = `⚠️ ${m.author}, боқтық сөз жазба! Ескерту: ${u.warns}/${cfg.warnsBeforeMute}`;
  if (u.warns >= cfg.warnsBeforeMute) {
    u.warns = 0;
    if (m.member?.moderatable) { await m.member.timeout(cfg.muteMinutes * 60_000, 'Боқтық сөз'); text = `🔇 ${m.author} ${cfg.muteMinutes} минутқа мут алды.`; }
  }
  const note = await m.channel.send(text);
  setTimeout(() => note.delete().catch(() => {}), 10_000);
  return true;
}

// ---- YouTube
async function checkVideos() {
  const out = channel('videos');
  if (!loaded || !out) return;
  for (const id of YOUTUBE_CHANNELS.split(',').map((s) => s.trim()).filter(Boolean)) {
    try {
      const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const vids = parseFeed(await r.text());
      if (!vids.length) continue;
      const last = data.videos[id];
      // Алғашқы қосылғанда ескі видеолар жіберілмейді
      if (last) for (const v of vids.filter((v) => v.published > last).sort((a, b) => a.published - b.published)) await out.send(`🔥 Жаңа видео шықты!\nhttps://www.youtube.com/watch?v=${v.id}`);
      const newest = Math.max(...vids.map((v) => v.published));
      if (!last || newest > last) { data.videos[id] = newest; dirty = true; await save(); }
    } catch (e) { console.error('YouTube', id, e.message); }
  }
}

// ---- Оқиғалар
const safe = (fn) => (...a) => fn(...a).catch((e) => console.error(e));
client.once('clientReady', safe(async () => {
  const g = await client.guilds.fetch(GUILD_ID).catch(() => null);
  const perms = [P.ManageChannels, P.ManageRoles, P.ModerateMembers, P.ManageMessages, P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles, P.ReadMessageHistory, P.Connect, P.MoveMembers].reduce((a, b) => a | b, 0n);
  console.log(`Шақыру сілтемесі: https://discord.com/oauth2/authorize?client_id=${client.user.id}&scope=bot+applications.commands&permissions=${perms}`);
  if (!g) return console.error('Бот серверде жоқ. Жоғарыдағы сілтемемен қосып, қайта іске қос.');
  await g.channels.fetch(); await g.roles.fetch();
  await g.commands.set(commands);
  await load();
  setInterval(save, 5 * 60_000);
  setInterval(checkVideos, 5 * 60_000);
  await checkVideos();
  console.log('Бот дайын:', client.user.tag);
  // Баптауға көмек: сервердегі каналдар мен рөлдер тізімі
  const cats = g.channels.cache.filter((c) => c.parentId === null).sort((x, y) => x.rawPosition - y.rawPosition);
  for (const c of cats.values()) {
    console.log(`[құрылым] ${c.type} ${JSON.stringify(c.name)}`);
    for (const k of g.channels.cache.filter((k) => k.parentId === c.id).sort((x, y) => x.rawPosition - y.rawPosition).values()) console.log(`[құрылым]    ${k.type} ${JSON.stringify(k.name)}`);
  }
  console.log('[рөлдер]', JSON.stringify(g.roles.cache.sort((x, y) => y.position - x.position).map((r) => `${r.name}${r.managed ? ' (бот)' : ''}`)));
}));

client.on('guildMemberAdd', safe(async (m) => {
  if (m.guild.id !== GUILD_ID || m.user.bot) return;
  if (role(cfg.autoRole)) await m.roles.add(role(cfg.autoRole));
  await channel('welcome')?.send(`👋 Қош келдің, ${m}! Ойын рөлін мына жерден таңда: ${channel('roles') ?? 'рөл-таңдау'}. Біз қазір **${m.guild.memberCount}** адамбыз.`);
}));

const guesses = new Map();
client.on('messageCreate', safe(async (m) => {
  if (m.author.bot || m.guildId !== GUILD_ID || !loaded) return;
  if (await moderate(m)) return;
  const target = guesses.get(m.channelId);
  if (target && /^\d{1,3}$/.test(m.content)) {
    const n = Number(m.content);
    if (n === target) { guesses.delete(m.channelId); await m.reply(`🏆 Таптың! Сан: ${n}. +50 XP`); return addXp(m.member, 50); }
    return m.reply(n < target ? '⬆️ Үлкенірек' : '⬇️ Кішірек');
  }
  if (Date.now() - (cooldown.get(m.author.id) ?? 0) < 60_000) return;
  cooldown.set(m.author.id, Date.now());
  await addXp(m.member, 15 + Math.floor(Math.random() * 11));
}));
client.on('messageUpdate', safe(async (_, m) => {
  if (m.partial || m.author?.bot || m.guildId !== GUILD_ID || !loaded) return;
  await moderate(m);
}));

// Жеке дауыстық бөлмелер
const rooms = new Set();
client.on('voiceStateUpdate', safe(async (a, b) => {
  if (b.guild.id !== GUILD_ID) return;
  const lobby = channel('lobby');
  if (lobby && b.channelId === lobby.id && a.channelId !== b.channelId) {
    const room = await b.guild.channels.create({ name: `🎮 ${b.member.displayName}`.slice(0, 100), type: T.GuildVoice, parent: lobby.parentId });
    rooms.add(room.id);
    await b.setChannel(room).catch(() => {});
    setTimeout(() => { if (rooms.has(room.id) && !room.members.size) { rooms.delete(room.id); room.delete().catch(() => {}); } }, 5000);
  }
  if (a.channelId && a.channelId !== b.channelId && rooms.has(a.channelId) && !a.channel?.members.size) { rooms.delete(a.channelId); await a.channel?.delete(); }
}));

const quizzes = new Map();
const RPS = ['🪨 Тас', '✂️ Қайшы', '📄 Қағаз'];
const row = (items) => new ActionRowBuilder().addComponents(items.map(([id, label]) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(ButtonStyle.Primary)));
const hush = (content) => ({ content, flags: MessageFlags.Ephemeral });

async function onButton(i) {
  const [kind, x] = i.customId.split(':');
  if (kind === 'role') {
    const r = role(cfg.gameRoles[x]?.name);
    if (!r) return i.reply(hush('Рөл табылмады, админ /setup жасасын.'));
    const had = i.member.roles.cache.has(r.id);
    await (had ? i.member.roles.remove(r) : i.member.roles.add(r));
    return i.reply(hush(`${had ? '➖ Алынды' : '✅ Берілді'}: ${r.name}`));
  }
  if (kind === 'rps') {
    const bot = Math.floor(Math.random() * 3), me = Number(x), d = (bot - me + 3) % 3;
    await i.reply(`${i.user}: ${RPS[me]}, мен: ${RPS[bot]}. ${d === 0 ? 'Тең!' : d === 1 ? '🏆 Сен жеңдің!' : '🤖 Мен жеңдім!'}`);
  }
  if (kind === 'quiz') {
    const q = quizzes.get(i.message.id);
    if (!q) return i.reply(hush('Бұл сұрақ аяқталды.'));
    if (q.tried.has(i.user.id)) return i.reply(hush('Сен жауап беріп қойдың.'));
    q.tried.add(i.user.id);
    if (q.options[x] !== q.right) return i.reply(hush('❌ Қате!'));
    quizzes.delete(i.message.id);
    await i.update({ content: `${i.message.content}\n🏆 ${i.user} тапты: **${q.right}** (+30 XP)`, components: [] });
    await addXp(i.member, 30);
  }
}

async function onCommand(i) {
  const target = i.options.getUser('user') ?? i.user;
  switch (i.commandName) {
    case 'setup': {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const n = await setup(i.guild);
      return i.editReply(`✅ Дайын. Жаңа канал саны: ${n}. Бұрынғы каналдарға тиген жоқпын.`);
    }
    case 'rank': { const { xp } = user(target.id), l = levelOf(xp); return i.reply(`📊 ${target.displayName}: **${l}-деңгей**, ${xp} XP. Келесіге ${xpFor(l + 1) - xp} XP қалды.`); }
    case 'top': {
      const top = Object.entries(data.users).filter(([, u]) => u.xp).sort((a, b) => b[1].xp - a[1].xp).slice(0, 10);
      return i.reply({ embeds: [new EmbedBuilder().setTitle('🏆 Үздік 10').setColor(0xf1c40f).setDescription(top.map(([id, u], n) => `**${n + 1}.** <@${id}>: ${levelOf(u.xp)}-деңгей, ${u.xp} XP`).join('\n') || 'Әзірге бос')] });
    }
    case 'quiz': {
      const q = cfg.quiz[Math.floor(Math.random() * cfg.quiz.length)], options = shuffle(q.a);
      await i.reply({ content: `❓ **${q.q}**`, components: [row(options.map((o, n) => [`quiz:${n}`, o]))] });
      const msg = await i.fetchReply();
      return void quizzes.set(msg.id, { right: q.a[0], options, tried: new Set() });
    }
    case 'guess': guesses.set(i.channelId, 1 + Math.floor(Math.random() * 100)); return i.reply('🔢 1 мен 100 арасында сан ойладым. Чатқа жазып табыңдар!');
    case 'rps': return i.reply({ content: 'Таңда:', components: [row(RPS.map((r, n) => [`rps:${n}`, r]))] });
    case 'coin': return i.reply(Math.random() < 0.5 ? '🪙 Бүркіт!' : '🪙 Сан!');
    case 'dice': return i.reply(`🎲 ${1 + Math.floor(Math.random() * 6)}`);
    case 'warns': return i.reply(hush(`${target}: ${user(target.id).warns}/${cfg.warnsBeforeMute}`));
    case 'clearwarns': user(target.id).warns = 0; dirty = true; return i.reply(hush(`${target} ескертулері өшірілді.`));
  }
}
client.on('interactionCreate', async (i) => {
  try {
    if (i.guildId !== GUILD_ID) return;
    if (!loaded) return void (i.isRepliable() && await i.reply(hush('Бот әлі қосылып жатыр, сәл күт.')));
    if (i.isButton()) await onButton(i); else if (i.isChatInputCommand()) await onCommand(i);
  } catch (e) {
    console.error(e);
    const msg = '❌ Қате шықты. Боттың рұқсаттарын тексер.';
    if (i.deferred) await i.editReply(msg).catch(() => {}); else if (!i.replied) await i.reply(hush(msg)).catch(() => {});
  }
});
client.on('error', (e) => console.error(e));
process.on('SIGTERM', async () => { await save(); process.exit(0); });
client.login(DISCORD_TOKEN).catch((e) => { console.error('Кіру қатесі:', e.message); process.exit(1); });
