// Осы файлды еркін өзгерте бер.
module.exports = {
  autoRole: 'Көрермен',
  gameRoles: [
    { name: 'Minecraft', emoji: '⛏️', color: 0x57a639 },
    { name: 'Roblox', emoji: '🟥', color: 0xe2231a },
    { name: "Garry's Mod", emoji: '🔧', color: 0x1194f0 },
    { name: "Who's Your Daddy", emoji: '🍼', color: 0xf5b041 },
  ],
  // Деңгейге жеткенде берілетін рөлдер
  levelRoles: [
    { level: 5, name: 'Белсенді', color: 0x3498db },
    { level: 15, name: 'Ардагер', color: 0x9b59b6 },
    { level: 30, name: 'Аңыз', color: 0xf1c40f },
  ],
  // readOnly: тек бот пен админ жазады
  layout: [
    { category: '📌 АҚПАРАТ', channels: [
      { key: 'welcome', name: 'қош-келдің', readOnly: true },
      { key: 'rules', name: 'ережелер', readOnly: true },
      { key: 'roles', name: 'рөл-таңдау', readOnly: true },
      { key: 'videos', name: 'жаңа-видео', readOnly: true },
    ] },
    { category: '💬 ҚАУЫМДАСТЫҚ', channels: [
      { key: 'chat', name: 'жалпы-чат' },
      { key: 'ideas', name: 'видео-идеялар' },
      { key: 'games', name: 'мини-ойындар' },
    ] },
    { category: '🔊 ДАУЫСТЫҚ', channels: [
      { key: 'lobby', name: '➕ Бөлме ашу', type: 'voice' },
    ] },
  ],
  rules: [
    'Бір-біріңді сыйла, қорлама.',
    'Боқтық сөз жазба: бот өшіріп, ескерту береді.',
    'Спам мен рұқсатсыз жарнама жасама.',
    'Жеке мәліметіңді ешкімге берме.',
  ],
  warnsBeforeMute: 3,
  muteMinutes: 10,
  // Сөздің БАСЫ осылай басталса ұсталады. Керегін қос, артығын өшір.
  badWords: ['хуй', 'хуе', 'хуё', 'пизд', 'ебан', 'ебат', 'бляд', 'блять', 'сука', 'мудак', 'пидор', 'қотақ', 'котак', 'көтақ', 'сігей', 'fuck', 'bitch'],
  // Бірінші жауап дұрыс, бот оларды өзі араластырады
  quiz: [
    { q: 'Minecraft-та алмас кенін қазу үшін ең кемі қандай кетпен керек?', a: ['Темір', 'Тас', 'Ағаш', 'Алтын'] },
    { q: 'Крипер неден қорқады?', a: ['Мысықтан', 'Иттен', 'Сиырдан', 'Тауықтан'] },
    { q: 'Незерге портал неден жасалады?', a: ['Обсидианнан', 'Темірден', 'Кварцтан', 'Алмастан'] },
    { q: "Garry's Mod қай қозғалтқышта жасалған?", a: ['Source', 'Unity', 'Unreal Engine', 'Godot'] },
    { q: 'Roblox ойындары қай тілде жазылады?', a: ['Luau', 'Python', 'Java', 'PHP'] },
    { q: 'Roblox ішіндегі ақша қалай аталады?', a: ['Robux', 'V-Bucks', 'Minecoins', 'Gems'] },
  ],
};
