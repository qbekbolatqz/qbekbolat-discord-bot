const t = require('node:test'), a = require('node:assert');
const { hasBadWord: h, levelOf, xpFor, parseFeed } = require('./lib');
const { badWords: b, quiz, gameRoles } = require('./config');
t('сүзгі', () => {
  for (const s of ['сука', 'СУУУКА!', 'cyка', 'ты пиздец', 'fuck you', 'қотақбас']) a.ok(h(s, b), s);
  for (const s of ['сәлем достар', 'Minecraft ойнайық', 'хлеб', 'суық күн', 'себет', 'ammo', 'котлета']) a.ok(!h(s, b), s);
});
t('деңгей', () => { for (let l = 0; l < 50; l++) a.equal(levelOf(xpFor(l)), l); });
t('feed', () => a.deepEqual(parseFeed('<feed><published>2020-01-01T00:00:00Z</published><entry><yt:videoId>abc</yt:videoId><published>2026-01-01T00:00:00+00:00</published></entry></feed>'), [{ id: 'abc', published: Date.parse('2026-01-01') }]));
t('командалар', () => { a.equal(require('./commands').length, 10); a.ok(gameRoles.length <= 5); for (const q of quiz) a.equal(new Set(q.a).size, 4); });
