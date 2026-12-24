const { SlashCommandBuilder: C, PermissionFlagsBits: P } = require('discord.js');
const c = (n, d) => new C().setName(n).setDescription(d);
module.exports = [
  c('setup', 'Ботты баптау және тексеру (ештеңе өшірмейді)').setDefaultMemberPermissions(P.Administrator),
  c('welcometest', 'Сәлемдесу баннерін тек өзіңе көрсету').setDefaultMemberPermissions(P.ManageGuild),
  c('banner', 'Сәлемдесу баннерінің фонын ауыстыру (сурет қоспасаң, бастапқысы қайтады)').setDefaultMemberPermissions(P.ManageGuild).addAttachmentOption((o) => o.setName('image').setDescription('Көлденең сурет, 1024×400 шамасында')),
  c('rank', 'Деңгейіңді көру').addUserOption((o) => o.setName('user').setDescription('Кімнің деңгейі')),
  c('top', 'Ең белсенді 10 адам'),
  c('quiz', 'Ойындар туралы викторина'),
  c('guess', '1 мен 100 арасындағы санды тап'),
  c('rps', 'Тас, қайшы, қағаз'),
  c('coin', 'Тиын лақтыру'),
  c('dice', 'Сүйек лақтыру'),
  c('warn', 'Ескерту беру').setDefaultMemberPermissions(P.ModerateMembers).addUserOption((o) => o.setName('user').setDescription('Кім').setRequired(true)).addStringOption((o) => o.setName('reason').setDescription('Себебі').setMaxLength(200)),
  c('mute', 'Мут беру').setDefaultMemberPermissions(P.ModerateMembers).addUserOption((o) => o.setName('user').setDescription('Кім').setRequired(true)).addIntegerOption((o) => o.setName('minutes').setDescription('Неше минут').setRequired(true).setMinValue(1).setMaxValue(40320)).addStringOption((o) => o.setName('reason').setDescription('Себебі').setMaxLength(200)),
  c('unmute', 'Мутты алып тастау').setDefaultMemberPermissions(P.ModerateMembers).addUserOption((o) => o.setName('user').setDescription('Кім').setRequired(true)),
  c('warns', 'Ескертулерді көру').setDefaultMemberPermissions(P.ModerateMembers).addUserOption((o) => o.setName('user').setDescription('Кім').setRequired(true)),
  c('clearwarns', 'Ескертулерді өшіру').setDefaultMemberPermissions(P.ModerateMembers).addUserOption((o) => o.setName('user').setDescription('Кім').setRequired(true)),
].map((x) => x.toJSON());
