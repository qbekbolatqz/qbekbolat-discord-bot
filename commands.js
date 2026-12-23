const { SlashCommandBuilder: C, PermissionFlagsBits: P } = require('discord.js');
const c = (n, d) => new C().setName(n).setDescription(d);
module.exports = [
  c('setup', 'Каналдар мен рөлдерді жасау (бар нәрсені өшірмейді)').setDefaultMemberPermissions(P.Administrator),
  c('rank', 'Деңгейіңді көру').addUserOption((o) => o.setName('user').setDescription('Кімнің деңгейі')),
  c('top', 'Ең белсенді 10 адам'),
  c('quiz', 'Ойындар туралы викторина'),
  c('guess', '1 мен 100 арасындағы санды тап'),
  c('rps', 'Тас, қайшы, қағаз'),
  c('coin', 'Тиын лақтыру'),
  c('dice', 'Сүйек лақтыру'),
  c('warns', 'Ескертулерді көру').setDefaultMemberPermissions(P.ModerateMembers).addUserOption((o) => o.setName('user').setDescription('Кім').setRequired(true)),
  c('clearwarns', 'Ескертулерді өшіру').setDefaultMemberPermissions(P.ModerateMembers).addUserOption((o) => o.setName('user').setDescription('Кім').setRequired(true)),
].map((x) => x.toJSON());
