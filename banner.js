const path = require('node:path');
const { createCanvas, GlobalFonts, loadImage } = require('@napi-rs/canvas');
GlobalFonts.registerFromPath(path.join(__dirname, 'assets/Montserrat-ExtraBold.ttf'), 'Banner');
const W = 1024, H = 400;
// Сурет берілсе соны фон қылады, әйтпесе дайын фонды салады
function backdrop(ctx, bg) {
  if (bg) {
    const s = Math.max(W / bg.width, H / bg.height), w = bg.width * s, h = bg.height * s;
    ctx.drawImage(bg, (W - w) / 2, (H - h) / 2, w, h);
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(8,10,24,.72)'); g.addColorStop(1, 'rgba(8,10,24,.35)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    return;
  }
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#1b1147'); g.addColorStop(0.55, '#3b1a78'); g.addColorStop(1, '#0c7c8c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Оң жақтағы текше төбелер
  const S = 50, tops = [1, 2, 2, 3, 4, 3, 5, 6];
  tops.forEach((n, i) => {
    for (let k = 0; k < n; k++) {
      const x = W - (tops.length - i) * S, y = H - (k + 1) * S;
      ctx.fillStyle = `rgba(${40 + k * 12},${200 - k * 14},${190 + k * 8},${0.16 + k * 0.035})`;
      ctx.fillRect(x, y, S - 3, S - 3);
      ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(x, y, S - 3, 6);
    }
  });
}
function fit(ctx, text, size, min, max) {
  for (; size > min; size -= 2) { ctx.font = `${size}px Banner`; if (ctx.measureText(text).width <= max) return text; }
  ctx.font = `${min}px Banner`;
  const chars = [...text];
  while (chars.length > 1 && ctx.measureText(chars.join('') + '…').width > max) chars.pop();
  return chars.length < [...text].length ? chars.join('') + '…' : text;
}
async function welcomeBanner({ name, server, count, avatar, background }) {
  const canvas = createCanvas(W, H), ctx = canvas.getContext('2d');
  backdrop(ctx, background ? await loadImage(background).catch(() => null) : null);
  const cx = 200, cy = H / 2, r = 112;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, r + 8, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  const img = avatar && await loadImage(avatar).catch(() => null);
  if (img) ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
  else { ctx.fillStyle = '#5865f2'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); }
  ctx.restore();
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 12;
  const x = 370, max = W - x - 40;
  ctx.fillStyle = '#ffd54a'; ctx.fillText(fit(ctx, 'Қош келдің!', 46, 30, max), x, 145);
  ctx.fillStyle = '#fff'; ctx.fillText(fit(ctx, name, 70, 34, max), x, 222);
  ctx.fillStyle = '#e3e6ff'; ctx.fillText(fit(ctx, server, 30, 20, max), x, 278);
  ctx.fillText(fit(ctx, `Сен ${count}-мүшесің`, 26, 18, max), x, 318);
  return canvas.encode('png');
}
module.exports = { welcomeBanner };
