const LOOK = { a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у', k: 'к', '0': 'о', '3': 'з', '@': 'а' };
const words = (s) => s.toLowerCase().split(/[^\p{L}\p{N}@]+/u).filter(Boolean);
const toCyr = (w) => [...w].map((c) => LOOK[c] ?? c).join('');
const squash = (w) => w.replace(/(.)\1+/gu, '$1');
function hasBadWord(text, list) {
  const bad = list.map((w) => squash(w.toLowerCase()));
  return words(text).some((w) => [squash(w), squash(toCyr(w))].some((v) => bad.some((b) => v.startsWith(b))));
}
const levelOf = (xp) => Math.floor(Math.sqrt(xp / 100));
const xpFor = (level) => level * level * 100;
function parseFeed(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => ({
    id: m[1].match(/<yt:videoId>(.*?)</)?.[1],
    published: Date.parse(m[1].match(/<published>(.*?)</)?.[1]),
  })).filter((v) => v.id && v.published);
}
function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
module.exports = { hasBadWord, levelOf, xpFor, parseFeed, shuffle };
