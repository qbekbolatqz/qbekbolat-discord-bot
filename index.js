const http = require('node:http');
const { Client, GatewayIntentBits: I, PermissionFlagsBits: P, ChannelType: T, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags } = require('discord.js');
const cfg = require('./config');
const { norm, hasInvite, muteFor, spamTracker, hasBadWord, levelOf, xpFor, parseFeed, shuffle } = require('./lib');
const commands = require('./commands');
const { welcomeBanner } = require('./banner');

const { DISCORD_TOKEN, GUILD_ID, PORT = 3000 } = process.env;
if (!DISCORD_TOKEN || !GUILD_ID) { console.error('DISCORD_TOKEN және GUILD_ID айнымалыларын қой.'); process.exit(1); }

const client = new Client({
  intents: [I.Guilds, I.GuildMembers, I.GuildMessages, I.MessageContent],
  allowedMentions: { parse: ['users'] },
});
http.createServer((_, res) => { res.writeHead(200); res.end(client.isReady() ? 'ok' : 'starting'); }).listen(PORT);

// ---- Дерек: Render тегін дискісі өшіп тұратындықтан, жабық bot-data каналында сақталады
let data = { users: {}, videos: {} };
let dirty = false, loaded = false;
const user = (id) => (data.users[id] ??= { xp: 0, warns: 0 });
const guild = () => client.guilds.cache.get(GUILD_ID);
const TEXT = [T.GuildText, T.GuildAnnouncement];
const byName = (name) => name && guild()?.channels.cache.find((c) => TEXT.includes(c.type) && norm(c.name) === norm(name));
const channel = (key) => byName(cfg.channels[key]);
const role = (name) => guild()?.roles.cache.find((r) => r.name === name);

let background = null; // /banner арқылы қойылған сурет
async function fetchImage(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}
async function ensureStore(g) {
  return byName('bot-data') ?? g.channels.create({
    name: 'bot-data', type: T.GuildText,
    parent: g.channels.cache.find((c) => c.type === T.GuildCategory && norm(c.name) === norm(cfg.adminCategory))?.id,
    permissionOverwrites: [
      { id: g.id, deny: [P.ViewChannel] },
      { id: client.user.id, allow: [P.ViewChannel, P.SendMessages, P.AttachFiles, P.ReadMessageHistory] },
    ],
  });
}
async function load() {
  const store = byName('bot-data');
  if (store) {
    const msgs = await store.messages.fetch({ limit: 20 });
    const mine = (name) => msgs.find((m) => m.author.id === client.user.id && m.attachments.first()?.name.startsWith(name))?.attachments.first().url;
    const bg = mine('banner');
    if (bg) background = await fetchImage(bg).catch((e) => { console.error('баннер:', e.message); return null; });
    const url = mine('data');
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
    for (const m of [...old.filter((m) => m.author.id === client.user.id && m.attachments.first()?.name === 'data.json').values()].slice(2)) await m.delete();
  } catch (e) { dirty = true; console.error('сақтау қатесі', e.message); }
}

// ---- /setup
async function setup(g) {
  await g.channels.fetch(); await g.roles.fetch();
  for (const r of [...cfg.gameRoles, ...cfg.levelRoles]) if (!role(r.name)) await g.roles.create({ name: r.name, colors: { primaryColor: r.color }, permissions: [] });
  const me = client.user.id;
  await ensureStore(g);
  const out = channel('roles');
  if (out && cfg.gameRoles.length) {
    const post = {
      embeds: [new EmbedBuilder().setTitle('🎮 Қай ойынды ойнайсың?').setColor(0x2ecc71).setDescription('Батырманы бассаң рөл беріледі, қайта бассаң алынады.')],
      components: [new ActionRowBuilder().addComponents(cfg.gameRoles.map((r, i) => new ButtonBuilder().setCustomId(`role:${i}`).setLabel(r.name).setEmoji(r.emoji).setStyle(ButtonStyle.Secondary)))],
    };
    const old = (await out.messages.fetch({ limit: 50 })).find((m) => m.author.id === me && m.components.length);
    await (old ? old.edit(post) : out.send(post));
  }
  dirty = true; await save();
  const lines = Object.entries(cfg.channels).filter(([k]) => k !== 'roles' || cfg.gameRoles.length).map(([k, n]) => `${channel(k) ? '✅' : '❌'} ${n}`);
  const top = g.members.me.roles.highest;
  const auto = role(cfg.autoRole);
  if (auto?.permissions.any(risky)) lines.push(`⚠️ «${auto.name}» рөлінде басқару құқығы бар, сондықтан автоматты берілмейді`);
  if (!auto) lines.push(`❌ автороль табылмады: ${cfg.autoRole}`);
  else lines.push(top.comparePositionTo(auto) > 0 ? `✅ автороль: ${auto.name}` : `⚠️ Сервер баптауы → Рөлдер: «${top.name}» рөлін «${auto.name}» рөлінен жоғары қой`);
  return lines.join('\n');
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
const isSpam = spamTracker(cfg.spam);
const DAY = 86_400_000;
const span = (min) => (min >= 1440 ? `${Math.round(min / 1440)} күн` : min >= 60 ? `${Math.round(min / 60)} сағат` : `${min} минут`);
async function modlog(title, target, by, reason, color = 0xe67e22) {
  await channel('modlog')?.send({ embeds: [new EmbedBuilder().setTitle(title).setColor(color).setTimestamp()
    .addFields({ name: 'Кім', value: `${target}`, inline: true }, { name: 'Кім берді', value: `${by}`, inline: true }, { name: 'Себебі', value: (reason || 'көрсетілмеген').slice(0, 1000) })], allowedMentions: { parse: [] } });
}
// Ескерту қосып, керек болса мут береді. Чатқа жазылатын мәтінді қайтарады.
async function punish(member, reason, by = client.user) {
  const u = user(member.id);
  if (Date.now() - (u.last ?? 0) > cfg.warnsExpireDays * DAY) u.warns = 0;
  u.warns++; u.last = Date.now(); dirty = true;
  const min = muteFor(u.warns, cfg.warnsBeforeMute, cfg.muteMinutes);
  if (min && member.moderatable) {
    await member.timeout(min * 60_000, reason);
    await modlog(`🔇 Мут: ${span(min)}`, member, by, `${reason} (${u.warns}-ескерту)`, 0xe74c3c);
    return `🔇 ${member}, ${span(min)} мут. Себебі: ${reason}`;
  }
  await modlog(`⚠️ ${u.warns}-ескерту`, member, by, min ? `${reason}. Мут берілмеді: бот рөлі төмен` : reason);
  return `⚠️ ${member}, ${u.warns}-ескерту. Себебі: ${reason}`;
}
async function moderate(m, edited = false) {
  if (!m.member || m.member.permissions.has(P.ManageMessages)) return false;
  let reason;
  if (hasBadWord(m.content, cfg.badWords)) reason = 'боқтық сөз';
  else if (hasInvite(m.content) && !cfg.inviteAllowedIn.some((n) => norm(n) === norm(m.channel.name))) reason = 'рұқсатсыз сервер сілтемесі';
  else if (m.mentions.users.size >= cfg.spam.mentions) reason = 'көп адамды белгілеу';
  else if (!edited && isSpam(m.author.id)) reason = 'спам';
  if (!reason) return false;
  await m.delete().catch(() => {});
  const note = await m.channel.send(await punish(m.member, reason));
  setTimeout(() => note.delete().catch(() => {}), 10_000);
  return true;
}

// ---- YouTube
async function checkVideos() {
  if (!loaded) return;
  for (const { id, channel: name } of cfg.youtube) {
    const out = byName(name);
    if (!out) continue;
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
// Қате баптаудан қорғау: басқару құқығы бар рөл автоматты түрде берілмейді
const risky = [P.Administrator, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.ManageMessages, P.BanMembers, P.KickMembers, P.ModerateMembers];
// қош-келдің каналын бір рет «тек оқу» режиміне қояды. Кейін қолмен өзгертсең, бот қайта тиіспейді.
async function lockWelcome(g) {
  const ch = channel('welcome');
  if (!ch) return;
  if (!data.welcomeLocked) {
    await ch.permissionOverwrites.edit(client.user.id, { ViewChannel: true, SendMessages: true, EmbedLinks: true, AttachFiles: true });
    await ch.permissionOverwrites.edit(g.id, { SendMessages: false, SendMessagesInThreads: false, CreatePublicThreads: false, CreatePrivateThreads: false });
    data.welcomeLocked = true; dirty = true;
  }
  const can = (r, p) => ch.permissionsFor(r)?.has(p);
  console.log(`[қош-келдің] бәрі көреді: ${can(g.id, P.ViewChannel) ? 'иә' : 'жоқ'} | бәрі жаза алады: ${can(g.id, P.SendMessages) ? 'иә' : 'жоқ'} | бот жаза алады: ${can(g.members.me, P.SendMessages) ? 'иә' : 'жоқ'} | жаза алатын рөлдер: ${g.roles.cache.filter((r) => r.id !== g.id && can(r, P.SendMessages)).map((r) => r.name).join(', ') || 'жоқ'}`);
}
let started = false;
async function start() {
  const g = guild();
  if (!g || started) return;
  started = true;
  await g.channels.fetch(); await g.roles.fetch();
  await g.commands.set(commands);
  await load();
  await catchUp(g).catch((e) => console.error('сәлемдесу:', e.message));
  await lockWelcome(g).catch((e) => console.error('қош-келдің құлпы:', e.message));
  await save();
  setInterval(save, 5 * 60_000);
  setInterval(checkVideos, 5 * 60_000);
  await checkVideos();
  const top = g.members.me?.roles.highest;
  for (const r of [...g.roles.cache.values()].sort((x, y) => y.position - x.position)) console.log(`[рөл] ${r.position} ${r.name}${r.managed ? ' (бот)' : ''} | бере алады: ${!r.managed && r.id !== g.id && top?.comparePositionTo(r) > 0 ? 'иә' : 'жоқ'} | басқару құқығы: ${r.permissions.any(risky) ? 'бар' : 'жоқ'}`);
  console.log('Сақтау каналы:', byName('bot-data') ? 'бар' : 'ЖОҚ, /setup жазылмаған');
  console.log('Бот дайын:', client.user.tag, Object.entries(cfg.channels).map(([k, n]) => `${k}=${channel(k)?.name ?? 'ЖОҚ ' + n}`).join(' '));
}
client.once('clientReady', safe(async () => {
  if (!guild()) console.log(`Бот серверде жоқ. Қосу: https://discord.com/oauth2/authorize?client_id=${client.user.id}&scope=bot+applications.commands&permissions=8`);
  await start();
}));
client.on('guildCreate', safe(start));

async function greeting(m) {
  const pick = cfg.gameRoles.length && channel('roles');
  const content = `👋 Қош келдің, ${m}!${pick ? ` Ойын рөлін мына жерден таңда: ${pick}.` : ''} Біз қазір **${m.guild.memberCount}** адамбыз.`;
  try {
    const avatar = await fetchImage(m.displayAvatarURL({ extension: 'png', size: 256, forceStatic: true })).catch(() => null);
    const png = await welcomeBanner({ name: m.displayName, server: m.guild.name, count: m.guild.memberCount, avatar, background });
    return { content, files: [{ attachment: png, name: 'qosh-keldin.png' }] };
  } catch (e) { console.error('баннер:', e.message); return { content }; }
}
async function welcome(m) {
  const auto = role(cfg.autoRole);
  if (auto && !auto.permissions.any(risky)) await m.roles.add(auto).catch((e) => console.error('автороль:', e.message));
  const out = channel('welcome');
  if (out) await out.send(await greeting(m)); else console.error('қош-келдің каналы табылмады');
  data.greeted = Math.max(data.greeted ?? 0, m.joinedTimestamp ?? Date.now()); dirty = true;
  console.log('Сәлемдесу жіберілді');
}
// Бот өшіп тұрғанда кіргендермен қосылған соң амандасады
async function catchUp(g) {
  if (!data.greeted) { data.greeted = Date.now(); dirty = true; return; }
  const since = data.greeted;
  const missed = [...(await g.members.fetch()).values()].filter((m) => !m.user.bot && m.joinedTimestamp > since).sort((a, b) => a.joinedTimestamp - b.joinedTimestamp);
  for (const m of missed.slice(-10)) await welcome(m).catch((e) => console.error('сәлемдесу:', e.message));
}
client.on('guildMemberAdd', safe(async (m) => {
  if (m.guild.id !== GUILD_ID || m.user.bot || !loaded) return;
  await welcome(m); await save();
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
  await moderate(m, true);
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
      return i.editReply(`Дайын. Бұрынғы каналдарыңа тиген жоқпын.\n${await setup(i.guild)}`);
    }
    case 'welcometest': {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      return i.editReply(await greeting(i.member));
    }
    case 'banner': {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const file = i.options.getAttachment('image');
      if (file && (!/^image\/(png|jpeg|webp)$/.test(file.contentType ?? '') || file.size > 8_000_000 || file.width * file.height > 16_000_000)) return i.editReply('PNG, JPG не WEBP сурет жібер, 8 МБ-тан аспасын.');
      const img = file && await fetchImage(file.url);
      const store = await ensureStore(i.guild);
      const old = (await store.messages.fetch({ limit: 20 })).filter((m) => m.author.id === client.user.id && m.attachments.first()?.name.startsWith('banner'));
      if (img) await store.send({ files: [{ attachment: img, name: 'banner.png' }] });
      for (const m of old.values()) await m.delete();
      background = img ?? null;
      const g = await greeting(i.member);
      return i.editReply({ ...g, content: `${img ? '✅ Баннер фоны ауысты.' : '✅ Бастапқы фон қайтарылды.'} Көрінісі мынадай:` });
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
    case 'warn': case 'mute': case 'unmute': {
      const m = i.options.getMember('user'), reason = i.options.getString('reason') ?? 'модератор шешімі';
      if (!m || m.user.bot) return i.reply(hush('Бұл адамға қолдануға болмайды.'));
      if (i.user.id !== i.guild.ownerId && i.member.roles.highest.comparePositionTo(m.roles.highest) <= 0) return i.reply(hush('Оның рөлі сенікінен төмен емес.'));
      if (i.commandName === 'warn') return i.reply(await punish(m, reason, i.user));
      if (!m.moderatable) return i.reply(hush('Бот рөлі төмен. Сервер баптауында бот рөлін жоғары көтер.'));
      if (i.commandName === 'unmute') { await m.timeout(null); await modlog('🔊 Мут алынды', m, i.user, reason, 0x2ecc71); return i.reply(hush(`${m} муты алынды.`)); }
      const min = i.options.getInteger('minutes');
      await m.timeout(min * 60_000, reason);
      await modlog(`🔇 Мут: ${span(min)}`, m, i.user, reason, 0xe74c3c);
      return i.reply(`🔇 ${m}, ${span(min)} мут. Себебі: ${reason}`);
    }
    case 'warns': return i.reply(hush(`${target}: ${user(target.id).warns} ескерту`));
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
