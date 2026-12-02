// ويدجت تذكير الصلاة — لتطبيق Scriptable على الآيفون
// يعرض الصلاة القادمة مع عدّاد حي، ومواقيت اليوم، ويجدول تنبيهات الصلاة.
// ====== الإعدادات: غيّرها حسب مدينتك ======
const CITY = 'مسقط';
const LAT = 23.588;
const LNG = 58.3829;
const USE_GPS = false;           // true = يحدد موقعك تلقائيًا (يطلب إذن الموقع)
const NOTIFY = true;             // تنبيهات الصلاة
const MINUTES_BEFORE = 10;       // التنبيه قبل الصلاة بكم دقيقة (0 = بدون)
const ADJUST = { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }; // ضبط بالدقائق
const APP_URL = 'https://alrudanisaif-glitch.github.io/salati/';
// =========================================

const NAMES = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const P5 = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
// الآيفون بالعربي يقلب اتجاه الصفوف تلقائيًا (من اليمين لليسار)
const RTL = (() => { try { return /^(ar|fa|ur|he)/.test(Device.language()); } catch (e) { return false; } })();
const C = { bg1: new Color('#163424'), bg2: new Color('#0B1A13'), gold: new Color('#E4C77E'), gold2: new Color('#F1D898'), cream: new Color('#F6EFDD'), muted: new Color('#9DB0A3'), ink: new Color('#12281D') };
const DHIKR = ['سبحان الله وبحمده', 'لا إله إلا الله', 'الحمد لله', 'الله أكبر', 'أستغفر الله وأتوب إليه', 'اللهم صلّ على محمد', 'لا حول ولا قوة إلا بالله', 'حسبي الله ونعم الوكيل'];

// ---------- مكتبة المواقيت (adhan) تُحمّل مرة وتُحفظ ----------
async function loadAdhan() {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.documentsDirectory(), 'adhan-4.4.3.js');
  let js = null;
  if (fm.fileExists(path)) js = fm.readString(path);
  else {
    js = await new Request('https://cdn.jsdelivr.net/npm/adhan@4.4.3/lib/bundles/adhan.umd.min.js').loadString();
    fm.writeString(path, js);
  }
  const ex = {};
  new Function('exports', 'module', 'define', js)(ex, { exports: ex }, undefined);
  return ex;
}

async function coords() {
  if (!USE_GPS) return { lat: LAT, lng: LNG, city: CITY };
  try { Location.setAccuracyToThreeKilometers(); const l = await Location.current(); return { lat: l.latitude, lng: l.longitude, city: 'موقعي' }; }
  catch (e) { return { lat: LAT, lng: LNG, city: CITY }; }
}

function timesFor(A, c, date) {
  const p = A.CalculationMethod.Other();
  p.fajrAngle = 18; p.ishaAngle = 18; p.madhab = A.Madhab.Shafi; p.adjustments = ADJUST;
  const t = new A.PrayerTimes(new A.Coordinates(c.lat, c.lng), date, p);
  return { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const nameOf = (k, d) => (d.getDay() === 5 && k === 'dhuhr' ? 'الجمعة' : NAMES[k]);

function fmt(d) { const f = new DateFormatter(); f.locale = 'ar'; f.dateFormat = 'h:mm'; return f.string(d); }
function hijri(d) { const f = new DateFormatter(); f.locale = 'ar@calendar=islamic-umalqura'; f.dateFormat = 'd MMMM'; return f.string(d); }
function weekday(d) { const f = new DateFormatter(); f.locale = 'ar'; f.dateFormat = 'EEEE'; return f.string(d); }

// ---------- التنبيهات ----------
async function scheduleNotifications(A, c) {
  if (!NOTIFY) return;
  const now = new Date();
  const ids = [];
  for (let i = 0; i < 3; i++) {
    const d = addDays(now, i), t = timesFor(A, c, d);
    for (const k of P5) {
      const name = nameOf(k, d), key = `pr-${d.toDateString()}-${k}`;
      if (MINUTES_BEFORE > 0) {
        const at = new Date(t[k].getTime() - MINUTES_BEFORE * 60000);
        if (at > now) ids.push([key + '-b', at, `باقي ${MINUTES_BEFORE} دقائق على صلاة ${name}`, `صلاة ${name} الساعة ${fmt(t[k])} — استعد وتوضأ`]);
      }
      if (t[k] > now) ids.push([key + '-n', t[k], `حان الآن موعد صلاة ${name} 🕌`, k === 'fajr' ? 'الصلاة خير من النوم' : 'حيّ على الصلاة، حيّ على الفلاح']);
    }
  }
  for (const [id, at, title, body] of ids) {
    const n = new Notification();
    n.identifier = id; n.title = title; n.body = body; n.sound = 'default'; n.openURL = APP_URL;
    n.setTriggerDate(at);
    try { await n.schedule(); } catch (e) {}
  }
}

// ---------- الويدجت ----------
function nextInfo(A, c) {
  const now = new Date(), today = timesFor(A, c, now), tmw = timesFor(A, c, addDays(now, 1));
  for (const k of P5) if (today[k] > now) return { key: k, at: today[k], name: nameOf(k, now), times: today, day: now };
  return { key: 'fajr', at: tmw.fajr, name: NAMES.fajr, times: tmw, day: addDays(now, 1) };
}
function prevTime(A, c, n) {
  const now = new Date(), today = timesFor(A, c, now); let prev = null;
  for (const k of P5) if (today[k] <= now) prev = today[k];
  return prev || new Date(timesFor(A, c, addDays(now, -1)).isha);
}

function txt(stack, s, font, color, align = 'right') {
  const t = stack.addText(s); t.font = font; t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.6;
  if (align === 'right') t.rightAlignText(); else if (align === 'center') t.centerAlignText(); else t.leftAlignText();
  return t;
}
function timer(stack, at, size, color) {
  const d = stack.addDate(at); d.applyTimerStyle(); d.font = Font.boldMonospacedSystemFont(size); d.textColor = color; d.rightAlignText(); d.lineLimit = 1; d.minimumScaleFactor = 0.6;
  return d;
}
function bar(stack, frac, w, h) {
  const ctx = new DrawContext(); ctx.size = new Size(w, h); ctx.opaque = false; ctx.respectScreenScale = true;
  const bg = new Path(); bg.addRoundedRect(new Rect(0, 0, w, h), h / 2, h / 2); ctx.addPath(bg); ctx.setFillColor(new Color('#E4C77E', 0.18)); ctx.fillPath();
  const fw = Math.max(h, w * Math.min(1, Math.max(0, frac)));
  const fg = new Path(); fg.addRoundedRect(new Rect(w - fw, 0, fw, h), h / 2, h / 2); ctx.addPath(fg); ctx.setFillColor(C.gold); ctx.fillPath();
  const img = stack.addImage(ctx.getImage()); img.imageSize = new Size(w, h);
}
function moon(stack, size) {
  const s = SFSymbol.named('moon.stars.fill'); s.applyFont(Font.boldSystemFont(size));
  const i = stack.addImage(s.image); i.tintColor = C.gold; i.imageSize = new Size(size, size); return i;
}
function rightRow(parent) { const r = parent.addStack(); r.layoutHorizontally(); r.centerAlignContent(); if (!RTL) r.addSpacer(); return r; }

function build(A, c, family) {
  const n = nextInfo(A, c), now = new Date();
  const w = new ListWidget();
  w.url = APP_URL;
  w.refreshAfterDate = new Date(Math.min(n.at.getTime() + 1000, now.getTime() + 15 * 60000));
  const frac = (now - prevTime(A, c, n)) / (n.at - prevTime(A, c, n));

  if (family === 'accessoryInline') { const t = w.addText(`🕌 ${n.name} ${fmt(n.at)}`); return w; }
  if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    const s = w.addStack(); s.layoutVertically(); s.centerAlignContent();
    const a = s.addText(n.name); a.font = Font.boldSystemFont(11); a.centerAlignText(); a.minimumScaleFactor = 0.5;
    const d = s.addDate(n.at); d.applyTimerStyle(); d.font = Font.boldMonospacedSystemFont(11); d.centerAlignText(); d.minimumScaleFactor = 0.5;
    return w;
  }
  if (family === 'accessoryRectangular') {
    const r = rightRow(w); const t = r.addText(`🕌 ${n.name} · ${fmt(n.at)}`); t.font = Font.boldSystemFont(15); t.minimumScaleFactor = 0.6;
    const r2 = rightRow(w); const l = r2.addText('باقي '); l.font = Font.systemFont(13);
    const d = r2.addDate(n.at); d.applyTimerStyle(); d.font = Font.boldMonospacedSystemFont(18); d.rightAlignText();
    return w;
  }

  // ---------- السماء الحية ----------
  const SZ = { small: [158, 158], medium: [338, 158], large: [338, 354] }[family] || [338, 158];
  w.backgroundImage = drawSky(A, c, SZ[0], SZ[1], family, n);
  w.refreshAfterDate = new Date(Math.min(n.at.getTime() + 1000, now.getTime() + 10 * 60000));
  const glass = (st) => { st.backgroundColor = new Color('#000000', 0.22); st.cornerRadius = 12; st.setPadding(4, 10, 4, 10); };

  if (family === 'small') {
    w.setPadding(10, 10, 10, 10);
    const t = rightRow(w); const box = t.addStack(); box.layoutVertically(); glass(box);
    txt(box, n.name, Font.heavySystemFont(24), C.cream); txt(box, fmt(n.at), Font.semiboldSystemFont(13), C.gold2);
    w.addSpacer();
    const r3 = rightRow(w); const tb = r3.addStack(); glass(tb); timer(tb, n.at, 20, C.cream);
    return w;
  }

  // متوسط وكبير: الاسم والعدّاد فوق، والمواقيت مرسومة على الأرض
  w.setPadding(10, 12, 0, 12);
  const head = w.addStack(); head.layoutHorizontally(); head.centerAlignContent();
  const nameBox = () => { const b = head.addStack(); b.layoutVertically(); glass(b);
    txt(b, 'الصلاة القادمة · ' + c.city, Font.mediumSystemFont(10), new Color('#FFFFFF', 0.8));
    const r = b.addStack(); r.layoutHorizontally(); r.centerAlignContent();
    if (RTL) { txt(r, n.name, Font.heavySystemFont(22), C.cream); txt(r, '  ' + fmt(n.at), Font.semiboldSystemFont(13), C.gold2); }
    else { txt(r, fmt(n.at) + '  ', Font.semiboldSystemFont(13), C.gold2); txt(r, n.name, Font.heavySystemFont(22), C.cream); } };
  const timerBox = () => { const b = head.addStack(); glass(b); timer(b, n.at, family === 'large' ? 26 : 22, C.cream); };
  if (RTL) { nameBox(); head.addSpacer(); timerBox(); } else { timerBox(); head.addSpacer(); nameBox(); }
  w.addSpacer();
  return w;
}

// ---------- رسم السماء ----------
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, f) => { f = Math.min(1, Math.max(0, f)); const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * f).toString(16).padStart(2, '0')).join(''); };
const MIN = 60000;
// ألوان السماء [أعلى، أسفل] حسب الوقت: ليل، فجر، شروق، ضحى، ظهر، عصر، غروب، مغرب، عشاء
function skyAt(T, t) {
  const K = [
    [T.fajr - 90 * MIN, '#070B1E', '#141C3A'], [T.fajr, '#141A42', '#3A3470'], [T.sunrise - 25 * MIN, '#2B3270', '#C9767A'],
    [T.sunrise, '#4F6FB8', '#F4B183'], [+T.sunrise + 60 * MIN, '#3E86D6', '#A9D6F5'], [T.dhuhr, '#2A7BE0', '#8EC9F7'],
    [T.asr, '#3D84CF', '#D9D3A8'], [T.maghrib - 35 * MIN, '#C8705A', '#F3B57A'], [T.maghrib, '#5B3874', '#E9875A'],
    [+T.maghrib + 25 * MIN, '#28285A', '#7A4C72'], [T.isha, '#10163A', '#262C58'], [+T.isha + 90 * MIN, '#070B1E', '#141C3A']
  ].map(([k, a, b]) => [+k, a, b]);
  if (t <= K[0][0]) return [K[0][1], K[0][2]];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const f = (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]); return [mix(K[i - 1][1], K[i][1], f), mix(K[i - 1][2], K[i][2], f)]; }
  return [K[K.length - 1][1], K[K.length - 1][2]];
}
function nightOf(T, t) {
  if (t <= +T.fajr) return 1; if (t < +T.sunrise) return 1 - (t - T.fajr) / (T.sunrise - T.fajr);
  if (t <= +T.maghrib) return 0; if (t < +T.isha) return (t - T.maghrib) / (T.isha - T.maghrib); return 1;
}
function drawSky(A, c, W, H, family, n, at) {
  const now = at || new Date(), t = +now, T = timesFor(A, c, now);
  const ctx = new DrawContext(); ctx.size = new Size(W, H); ctx.opaque = true; ctx.respectScreenScale = true;
  const hz = Math.round(H * (family === 'large' ? 0.56 : family === 'small' ? 0.74 : 0.66));
  const [top, bot] = skyAt(T, t), night = nightOf(T, t);
  // تدرّج السماء
  const bands = 40;
  for (let i = 0; i < bands; i++) { ctx.setFillColor(new Color(mix(top, bot, i / (bands - 1)))); ctx.fillRect(new Rect(0, Math.floor(hz * i / bands), W, Math.ceil(hz / bands) + 1)); }
  // نجوم
  if (night > 0.05) { let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 46; i++) { const x = rnd() * W, y = rnd() * hz * 0.85, r = 0.5 + rnd() * 1.1, a = night * (0.35 + rnd() * 0.65);
      ctx.setFillColor(new Color('#FFFFFF', a)); ctx.fillEllipse(new Rect(x, y, r * 2, r * 2)); } }
  // غيوم خفيفة تتحرك بالنهار
  if (night < 0.9) { const drift = (t / 60000 / 6) % (W + 120);
    [[0.18, 0.22, 1], [0.62, 0.34, 0.8]].forEach(([fx, fy, s]) => { const x = ((fx * W + drift) % (W + 120)) - 60, y = fy * hz;
      ctx.setFillColor(new Color('#FFFFFF', 0.22 * (1 - night)));
      [[0, 6, 34, 12], [10, 0, 26, 16], [24, 4, 30, 13]].forEach(([dx, dy, ww, hh]) => ctx.fillEllipse(new Rect(x + dx * s, y + dy * s, ww * s, hh * s))); }); }
  // درب الشمس: من الشرق (يمين) إلى الغرب (يسار)
  const L = W * 0.1, R = W * 0.9, arcH = hz * (family === 'small' ? 0.62 : 0.7);
  const onArc = (f) => new Point(R - f * (R - L), hz - Math.sin(Math.PI * f) * arcH);
  const fOf = (x) => (x - T.sunrise) / (T.maghrib - T.sunrise);
  for (let i = 0; i <= 40; i += 2) { const p = onArc(i / 40); ctx.setFillColor(new Color('#FFFFFF', 0.28 - 0.12 * night)); ctx.fillEllipse(new Rect(p.x - 1, p.y - 1, 2, 2)); }
  [['dhuhr', fOf(+T.dhuhr)], ['asr', fOf(+T.asr)]].forEach(([k, f]) => { const p = onArc(f), on = n.key === k;
    ctx.setFillColor(new Color(on ? '#F1D898' : '#FFFFFF', on ? 0.95 : 0.55)); ctx.fillEllipse(new Rect(p.x - 3.5, p.y - 3.5, 7, 7)); });
  if (t >= +T.sunrise && t <= +T.maghrib) {
    const f = fOf(t), p = onArc(f), low = Math.pow(1 - Math.sin(Math.PI * f), 2), col = mix('#FFE7A0', '#FF8A4C', low), r = family === 'small' ? 11 : 13;
    [3.2, 2.4, 1.7].forEach((k, i) => { ctx.setFillColor(new Color(col, 0.10 + i * 0.07)); ctx.fillEllipse(new Rect(p.x - r * k, p.y - r * k, r * 2 * k, r * 2 * k)); });
    ctx.setFillColor(new Color(col)); ctx.fillEllipse(new Rect(p.x - r, p.y - r, r * 2, r * 2));
  } else {
    // القمر من المغرب إلى الفجر
    const Tp = timesFor(A, c, addDays(now, -1)), Tn = timesFor(A, c, addDays(now, 1));
    const f = t > +T.maghrib ? (t - T.maghrib) / (Tn.fajr - T.maghrib) : (t - Tp.maghrib) / (T.fajr - Tp.maghrib);
    const p = onArc(Math.min(1, Math.max(0, f))), r = family === 'small' ? 10 : 12;
    ctx.setFillColor(new Color('#F6EFDD', 0.12)); ctx.fillEllipse(new Rect(p.x - r * 2.2, p.y - r * 2.2, r * 4.4, r * 4.4));
    ctx.setFillColor(new Color('#F6EFDD')); ctx.fillEllipse(new Rect(p.x - r, p.y - r, r * 2, r * 2));
    ctx.setFillColor(new Color(mix(top, bot, p.y / hz))); ctx.fillEllipse(new Rect(p.x - r + r * 0.55, p.y - r - r * 0.25, r * 2, r * 2));
  }
  // الأرض: تلال ومسجد بقبة ومنارة
  const ground = mix('#0B1712', bot, 0.18), ground2 = mix('#13241B', bot, 0.25);
  const hill = new Path(); hill.move(new Point(0, hz + 4));
  hill.addCurve(new Point(W * 0.5, hz + 2), new Point(W * 0.2, hz - 10), new Point(W * 0.35, hz - 6));
  hill.addCurve(new Point(W, hz - 2), new Point(W * 0.7, hz + 8), new Point(W * 0.85, hz - 8));
  hill.addLine(new Point(W, H)); hill.addLine(new Point(0, H)); hill.closeSubpath();
  ctx.addPath(hill); ctx.setFillColor(new Color(ground2)); ctx.fillPath();
  ctx.setFillColor(new Color(ground)); ctx.fillRect(new Rect(0, hz + 2, W, H - hz));
  const mx = W * 0.16, s = family === 'small' ? 0.8 : 1;
  ctx.setFillColor(new Color(ground));
  ctx.fillRect(new Rect(mx - 22 * s, hz - 14 * s, 44 * s, 16 * s));
  ctx.fillEllipse(new Rect(mx - 15 * s, hz - 30 * s, 30 * s, 30 * s));
  ctx.fillRect(new Rect(mx - 1 * s, hz - 38 * s, 2 * s, 9 * s));
  ctx.fillRect(new Rect(mx + 26 * s, hz - 46 * s, 7 * s, 48 * s));
  ctx.fillEllipse(new Rect(mx + 24 * s, hz - 52 * s, 11 * s, 11 * s));
  ctx.fillRect(new Rect(mx + 29 * s, hz - 58 * s, 1.5 * s, 7 * s));
  if (night > 0.3) { ctx.setFillColor(new Color('#F1D898', 0.75 * night));
    [-12, -4, 4, 12].forEach((dx) => ctx.fillRect(new Rect(mx + dx * s - 1.5, hz - 9 * s, 3 * s, 5 * s))); ctx.fillRect(new Rect(mx + 28 * s, hz - 38 * s, 3 * s, 4 * s)); }
  // المواقيت على الأرض — الفجر دايمًا يمين
  if (family !== 'small') {
    const cw = (W - 16) / 5, y0 = hz + 8;
    P5.forEach((k, i) => { const x = W - 8 - cw * (i + 1), on = n.key === k, past = !on && n.times[k] < now;
      if (on) { const pth = new Path(); pth.addRoundedRect(new Rect(x + 3, y0, cw - 6, 34), 9, 9); ctx.addPath(pth); ctx.setFillColor(new Color('#E4C77E')); ctx.fillPath(); }
      ctx.setTextAlignedCenter();
      ctx.setFont(Font.boldSystemFont(11)); ctx.setTextColor(on ? C.ink : new Color('#F6EFDD', past ? 0.45 : 0.95)); ctx.drawTextInRect(nameOf(k, n.day), new Rect(x, y0 + 2, cw, 14));
      ctx.setFont(Font.boldSystemFont(12)); ctx.setTextColor(on ? C.ink : new Color('#F1D898', past ? 0.45 : 1)); ctx.drawTextInRect(fmt(n.times[k]), new Rect(x, y0 + 16, cw, 16)); });
    if (family === 'large') {
      ctx.setTextAlignedCenter();
      ctx.setFont(Font.semiboldSystemFont(13)); ctx.setTextColor(new Color('#E4C77E')); ctx.drawTextInRect(`${weekday(now)} · ${hijri(now)} · الشروق ${fmt(T.sunrise)}`, new Rect(10, y0 + 50, W - 20, 18));
      const box = new Path(); box.addRoundedRect(new Rect(16, y0 + 76, W - 32, 46), 14, 14); ctx.addPath(box); ctx.setFillColor(new Color('#F6EFDD', 0.94)); ctx.fillPath();
      ctx.setFont(Font.boldSystemFont(18)); ctx.setTextColor(C.ink); ctx.drawTextInRect(DHIKR[Math.floor(t / 3600000) % DHIKR.length], new Rect(20, y0 + 87, W - 40, 26));
    }
  }
  return ctx.getImage();
}

// ---------- التشغيل ----------
const A = await loadAdhan();
const c = await coords();
await scheduleNotifications(A, c);
if (config.runsInWidget) {
  Script.setWidget(build(A, c, config.widgetFamily || 'medium'));
} else {
  const w = build(A, c, 'medium');
  await w.presentMedium();
}
Script.complete();
