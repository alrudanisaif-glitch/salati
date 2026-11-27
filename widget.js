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

  const g = new LinearGradient(); g.colors = [C.bg1, C.bg2]; g.locations = [0, 1]; w.backgroundGradient = g;
  w.setPadding(14, 14, 12, 14);

  if (family === 'small') {
    const top = w.addStack(); top.layoutHorizontally(); top.centerAlignContent();
    if (RTL) { moon(top, 22); top.addSpacer(); txt(top, 'القادمة', Font.mediumSystemFont(12), C.muted); }
    else { txt(top, 'القادمة', Font.mediumSystemFont(12), C.muted); top.addSpacer(); moon(top, 22); }
    w.addSpacer(4);
    const r1 = rightRow(w); txt(r1, n.name, Font.heavySystemFont(30), C.gold2);
    const r2 = rightRow(w); txt(r2, fmt(n.at), Font.semiboldSystemFont(15), C.cream);
    w.addSpacer();
    const r3 = rightRow(w); timer(r3, n.at, 24, C.cream);
    w.addSpacer(6); bar(w, frac, 130, 5);
    return w;
  }

  // متوسط وكبير
  const head = w.addStack(); head.layoutHorizontally(); head.centerAlignContent();
  const addTimer = () => { const left = head.addStack(); left.layoutVertically();
    timer(left, n.at, family === 'large' ? 34 : 30, C.cream); txt(left, 'الوقت المتبقي', Font.mediumSystemFont(11), C.muted, 'left'); };
  const addName = () => { const mid = head.addStack(); mid.layoutVertically();
    const mr = rightRow(mid); txt(mr, 'الصلاة القادمة · ' + c.city, Font.mediumSystemFont(11), C.muted);
    const mr2 = rightRow(mid);
    if (RTL) { txt(mr2, n.name, Font.heavySystemFont(26), C.gold2); txt(mr2, '  ' + fmt(n.at), Font.semiboldSystemFont(14), C.cream); }
    else { txt(mr2, fmt(n.at) + '  ', Font.semiboldSystemFont(14), C.cream); txt(mr2, n.name, Font.heavySystemFont(26), C.gold2); } };
  if (RTL) { moon(head, 32); head.addSpacer(8); addName(); head.addSpacer(); addTimer(); }
  else { addTimer(); head.addSpacer(); addName(); head.addSpacer(8); moon(head, 32); }
  w.addSpacer(8); bar(w, frac, 290, 5); w.addSpacer(10);

  const row = w.addStack(); row.layoutHorizontally(); row.spacing = 5; row.addSpacer();
  for (const k of RTL ? P5 : [...P5].reverse()) {           // الفجر دايمًا على اليمين
    const on = k === n.key, past = !on && n.times[k] < now;
    const cell = row.addStack(); cell.layoutVertically(); cell.centerAlignContent(); cell.setPadding(6, 2, 6, 2); cell.cornerRadius = 10; cell.size = new Size(55, 0);
    cell.backgroundColor = on ? C.gold : new Color('#FFFFFF', 0.06);
    const a = cell.addStack(); a.addSpacer(); txt(a, nameOf(k, n.day), Font.boldSystemFont(12), on ? C.ink : (past ? C.muted : C.cream), 'center'); a.addSpacer();
    const b = cell.addStack(); b.addSpacer(); txt(b, fmt(n.times[k]), Font.boldSystemFont(13), on ? C.ink : (past ? C.muted : C.gold2), 'center'); b.addSpacer();
  }
  row.addSpacer();

  if (family === 'large') {
    w.addSpacer(12);
    const dr = rightRow(w); txt(dr, `${weekday(now)} · ${hijri(now)}`, Font.semiboldSystemFont(14), C.gold);
    w.addSpacer(8);
    const box = w.addStack(); box.layoutHorizontally(); box.setPadding(12, 12, 12, 12); box.cornerRadius = 14; box.backgroundColor = new Color('#F6EFDD', 0.95);
    box.addSpacer(); const dz = box.addText(DHIKR[Math.floor(now.getTime() / 3600000) % DHIKR.length]); dz.font = Font.boldSystemFont(18); dz.textColor = C.ink; dz.centerAlignText(); box.addSpacer();
    w.addSpacer(8);
    const sr = rightRow(w); txt(sr, `الشروق ${fmt(n.times.sunrise)}`, Font.mediumSystemFont(12), C.muted);
  }
  w.addSpacer();
  return w;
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
