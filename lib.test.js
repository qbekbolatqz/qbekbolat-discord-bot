const t = require('node:test'), a = require('node:assert');
const { norm, hasInvite, muteFor, spamTracker, hasBadWord: h, levelOf, xpFor, parseFeed } = require('./lib');
const { badWords: b, quiz, gameRoles } = require('./config');
t('сүзгі', () => {
  for (const s of ['сука', 'СУУУКА!', 'cyка', 'ты пиздец', 'fuck you', 'қотақбас']) a.ok(h(s, b), s);
  for (const s of ['сәлем достар', 'Minecraft ойнайық', 'хлеб', 'суық күн', 'себет', 'ammo', 'котлета']) a.ok(!h(s, b), s);
});
t('деңгей', () => { for (let l = 0; l < 50; l++) a.equal(levelOf(xpFor(l)), l); });
t('feed', () => a.deepEqual(parseFeed('<feed><published>2020-01-01T00:00:00Z</published><entry><yt:videoId>abc</yt:videoId><published>2026-01-01T00:00:00+00:00</published></entry></feed>'), [{ id: 'abc', published: Date.parse('2026-01-01') }]));
t('командалар', () => { a.equal(require('./commands').length, 15); a.ok(gameRoles.length <= 5); for (const q of quiz) a.equal(new Set(q.a).size, 4); });
t('канал аттары', () => {
  a.equal(norm('😽・қош-келдің'), norm('қош-келдің')); a.equal(norm('━━━ 🛡️ ӘКІМШІЛІК ━━━'), norm('ӘКІМШІЛІК'));
  a.notEqual(norm('🤖・бот-командалары'), norm('командалар'));
});
t('шақыру', () => { a.ok(hasInvite('кір https://discord.gg/abc')); a.ok(!hasInvite('https://youtube.com/watch?v=1')); });
t('мут баспалдағы', () => a.deepEqual([1, 2, 3, 4, 6, 9, 12].map((n) => muteFor(n, 3, [10, 60, 1440])), [0, 0, 10, 0, 60, 1440, 1440]));
t('спам', () => {
  const f = spamTracker({ messages: 3, seconds: 5 });
  a.deepEqual([0, 1000, 2000].map((x) => f('a', x)), [false, false, true]);
  a.deepEqual([0, 4000, 8000].map((x) => f('b', x)), [false, false, false]);
});
