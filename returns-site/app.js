// صفحة «طلب استبدال أو استرجاع» — returns.3ataba.com. كل الكلام مع السيرفر من return-form بس (Edge Function).
// المتصفح مابيقررش حاجة: المطابقة والمدة والأحمر والأنواع والأحجام كلها بتتفحص تاني على السيرفر.
const API = 'https://gdphjfhelxaofugyiknb.supabase.co/functions/v1/return-form';
const MOCK = window.__RETURNS_MOCK || null;          // المعاينة والاختبار بس — الصفحة المنشورة مابتعرّفوش
const MAX_IMG = 6, MAX_VIDEO = 50 * 1024 * 1024, IMG_SIDE = 1600, IMG_MAX = 4 * 1024 * 1024;
const VIDEO_EXT = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp' };
const VIDEO_MIME = ['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'];
const $ = (id) => document.getElementById(id);

const ERR = {
  no_match: 'رقم الأوردر والموبايل مش مطابقين لبعض. راجع الاتنين وجرّب تاني.',
  bad_order: 'اكتب رقم الأوردر.',
  bad_phone: 'اكتب رقم موبايل مصري من 11 رقم.',
  too_many: 'جرّبت كتير في وقت قصير. استنى ساعة وجرّب تاني، أو كلمنا على واتساب.',
  net: 'النت فصل. اتأكد من الاتصال وجرّب تاني.',
  server: 'حصلت مشكلة عندنا. جرّب تاني بعد دقيقة، أو كلمنا على واتساب.',
  expired: 'الصفحة اتسابت مفتوحة كتير. اضغط «غيّر الرقم» واكتب بيانات الأوردر تاني.',
  upload_expired: 'الرفع خد وقت طويل. اضغط «ابعت الطلب» تاني.',
  files_missing: 'فيه ملف ما اترفعش كامل. اضغط «ابعت الطلب» تاني.',
  bad_files: 'فيه ملف مش مقبول. جرّب صورة أو فيديو تاني.',
  video_gone: 'الموبايل ما سمحش لنا نقرا الفيديو ده. اختاره تاني، ولو اتكررت صوّر فيديو جديد بالكاميرا.',
  bad_description: 'اكتب وصف للمشكلة، 10 حروف على الأقل.',
  late: 'المنتج السليم آخره 14 يوم من الاستلام، فمش هينفع نقبل الطلب.',
  blocked: 'الأوردر ده مش متاح عليه طلب دلوقتي. كلمنا على واتساب.'
};
const BLOCKED = {
  not_shipped: ['الأوردر ده لسه ما خرجش ليك', 'لو عايز تعدّل فيه أو تلغيه، كلمنا على واتساب.'],
  cancelled: ['الأوردر ده متسجّل إنه اتلغى', 'لو ده مش صح، كلمنا على واتساب ونراجعه.'],
  returned: ['الأوردر ده متسجّل إنه رجع لينا', 'لو ليك فلوس أو سؤال عليه، كلمنا على واتساب.']
};
// الحالة → العنوان والشرح للعميل · step = مكانها في الخط (0..4)
const ST = {
  new: { t: 'استلمنا طلبك', d: 'هنراجعه ونرد عليك في مواعيد العمل.', step: 0 },
  review: { t: 'بنراجع طلبك', d: 'بنشوف الصور والفيديو دلوقتي.', step: 1 },
  need_info: { t: 'محتاجين منك حاجة', d: 'اقرا الرسالة اللي تحت وابعتلنا على واتساب عشان نكمّل.', step: 1 },
  approved: { t: 'وافقنا على طلبك', d: { exchange: 'هنجهّز المنتج البديل ونبعته ليك.', return: 'هنتفق معاك على ميعاد المندوب.' }, step: 2 },
  pickup: { t: { exchange: 'المنتج البديل في الطريق ليك', return: 'المندوب جاي يستلم المنتج' }, d: { exchange: 'جهّز المنتج القديم بكل قطعه، في كرتونة سليمة ومش مقطوعة. المندوب هياخده وهو بيسلّمك البديل.', return: 'جهّز المنتج بكل القطع اللي معاه، في كرتونة سليمة ومش مقطوعة.' }, step: 3 },
  inspect: { t: { exchange: 'المنتج القديم وصلنا وبنفحصه', return: 'المنتج وصلنا وبنفحصه' }, d: { exchange: 'هنكلمك لو فيه أي ملاحظة عليه.', return: 'بعد الفحص بنرجّع فلوسك، خلال 7 أيام بحد أقصى من وصول المنتج.' }, step: 3 },
  done: { t: { exchange: 'الاستبدال تم', return: 'فلوسك رجعت' }, d: 'شكرًا إنك تعاملت مع عتبة.', step: 5 },
  rejected: { t: 'الطلب ما اتقبلش', d: 'السبب مكتوب تحت. ولو عندك سؤال، كلمنا على واتساب.', step: -1 }
};
const STEPS = ['استلمنا الطلب', 'المراجعة', 'الموافقة', { exchange: 'توصيل البديل واستلام القديم', return: 'استلام المنتج وفحصه' }];

let tab = 'new', found = null, busy = false, imgs = [], vid = null, reading = null, seq = 0;

// ── السيرفر ──
async function api(body) {
  if (MOCK) return MOCK.api(body);
  let r;
  try { r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { return { ok: false, error: 'net' }; }
  try { return await r.json(); } catch { return { ok: false, error: 'server' }; }
}
function putOnce(url, blob, mime, onp) {
  if (MOCK) return MOCK.put(url, blob, mime, onp);
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url); x.setRequestHeader('content-type', mime); x.timeout = 15 * 60000;
    x.upload.onprogress = (e) => onp(e.loaded);
    // 409 = المحاولة اللي قبلها وصلت والرد هو اللي ضاع
    x.onload = () => (x.status < 300 || x.status === 409 || /Duplicate|already exists/i.test(x.responseText || '')) ? res() : rej(Object.assign(new Error('http'), { fatal: x.status < 500 }));
    x.onerror = x.ontimeout = () => rej(new Error('net'));
    x.send(blob);
  });
}
async function put(url, blob, mime, onp) {
  for (let i = 0; ; i++) {
    try { return await putOnce(url, blob, mime, onp); }
    catch (e) { if (e.fatal || i >= 2) throw e; onp(0); await new Promise((r) => setTimeout(r, 1500 * (i + 1))); }
  }
}

// ── أدوات عرض ──
function mark(id, msg, cls) {
  const f = $(id); f.classList.remove('bad', 'taken'); if (msg) f.classList.add(cls || 'bad');
  f.querySelectorAll('input,textarea').forEach((el) => msg ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid'));
  f.querySelector('.msg').textContent = msg || '';
}
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const pick = (v, kind) => typeof v === 'string' ? v : v[kind];
export function ago(n) { return n <= 0 ? 'النهارده' : n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n <= 10 ? n + ' أيام' : n + ' يوم'; }
const day = (iso) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso));
function digits(v) { return v.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); }
export function phoneOk(v) { return /^(00?20|20)?0?1[0125]\d{8}$/.test(digits(v).replace(/\D/g, '')); }
const show = (name) => { for (const id of ['find', 'req', 'state']) $(id).hidden = id !== name && !(id === 'find' && name === 'state'); };

function setTab(t) {
  if (busy) return;
  tab = t; found = null;
  $('tab-new').setAttribute('aria-selected', String(t === 'new')); $('tab-track').setAttribute('aria-selected', String(t === 'track'));
  $('panel').setAttribute('aria-labelledby', 'tab-' + t);
  $('find-title').textContent = t === 'new' ? 'بيانات الأوردر' : 'اكتب بيانات الأوردر عشان تشوف طلبك';
  $('find-go').textContent = t === 'new' ? 'التالي' : 'اعرض حالة الطلب';
  mark('f-order', ''); mark('f-phone', ''); show('find');
}

// ── الخطوة الأولى ──
async function onFind(ev) {
  ev.preventDefault(); if (busy) return;
  const order = $('order').value.trim(), phone = $('phone').value.trim();
  mark('f-order', order ? '' : ERR.bad_order); mark('f-phone', phoneOk(phone) ? '' : ERR.bad_phone);
  $('state').hidden = true;
  if (!order) return $('order').focus();
  if (!phoneOk(phone)) return $('phone').focus();
  busy = true; const b = $('find-go'), was = b.textContent; b.disabled = true; b.textContent = 'ثواني...';
  const r = await api({ action: 'check', order, phone });
  busy = false; b.disabled = false; b.textContent = was;
  if (!r.ok) {
    if (r.error === 'bad_phone') return mark('f-phone', ERR.bad_phone);
    if (r.error === 'no_match') { mark('f-order', ERR.no_match); $('f-phone').classList.add('bad'); return; }
    return mark('f-order', ERR[r.error] || ERR.server);
  }
  if (r.state === 'exists') {
    // الأحمر: في «طلب جديد» بس — في المتابعة ده اللي العميل جاي عشانه
    if (tab === 'new') mark('f-order', 'الأوردر ده عليه طلب قبل كده. حالته تحت.', 'taken');
    return renderState(r);
  }
  if (r.state === 'blocked') return renderEmpty(...(BLOCKED[r.why] || ['الأوردر ده مش متاح عليه طلب', 'كلمنا على واتساب.']), true);
  found = r;
  if (tab === 'track') return renderEmpty('مفيش طلب على الأوردر ده', 'لو محتاج تستبدل أو ترجّع، تقدر تقدّم الطلب دلوقتي.', false);
  openForm();
}

function renderEmpty(title, text, wa) {
  const s = $('state'); s.replaceChildren(); s.classList.add('empty');
  s.append(el('h2', '', title), el('p', '', text));
  if (wa) s.append(waBtn('كلمنا على واتساب'));
  else { const b = el('button', 'btn', 'قدّم طلب جديد'); b.type = 'button'; b.onclick = () => { const f = found; setTab('new'); found = f; openForm(); }; s.append(b); }
  show('state'); s.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function waBtn(txt) {
  const a = el('a', 'btn', txt); a.href = 'https://wa.me/201055140087'; a.target = '_blank'; a.rel = 'noopener'; return a;
}

function renderState(r, fresh) {
  const q = r.request, st = ST[q.status] || ST.new, s = $('state'); s.replaceChildren(); s.classList.remove('empty');
  const h = el('div', 'st-head ' + q.status), p = el('p');
  p.append((q.kind === 'exchange' ? 'طلب استبدال' : 'طلب استرجاع') + ' للأوردر '); const u = el('b', '', r.order_uid); u.dir = 'ltr'; p.append(u);
  h.append(p, el('h2', '', pick(st.t, q.kind))); s.append(h);
  const closed = q.days_total != null, a = el('p', 'age');
  if (closed) a.append(q.status === 'rejected' ? 'الرد كان في ' : 'خلص في ', el('b', '', q.days_total === 0 ? 'نفس اليوم' : ago(q.days_total)));
  else if (q.days === 0) a.append('الطلب اتقدّم ', el('b', '', 'النهارده'));
  else a.append('الطلب بقاله ', el('b', '', ago(q.days)));
  s.append(a);
  s.append(el('p', 'st-d', pick(st.d, q.kind)));
  if (q.note) { const n = el('div', 'say'); n.append(el('b', '', 'رسالة من فريق عتبة'), el('span', '', q.note)); s.append(n); }
  if (st.step >= 0) {
    const at = {}; for (const l of q.log || []) { const k = (ST[l.status] || {}).step; if (k != null && k >= 0) at[k] = l.at; }
    const ol = el('ol', 'steps');
    [...STEPS, pick(ST.done.t, q.kind)].forEach((t, i) => {
      const n = i === 4 ? 5 : i, li = el('li', st.step > n || q.status === 'done' ? 'ok' : st.step === n ? 'now' : '');
      if (st.step === n && q.status !== 'done') li.setAttribute('aria-current', 'step');
      li.append(el('b', '', pick(t, q.kind))); if (at[n] && (st.step >= n)) li.append(el('small', '', day(at[n]))); ol.append(li);
    });
    s.append(ol);
  }
  if (fresh) s.append(el('p', 'note', 'عشان تتابع طلبك، افتح الصفحة دي تاني واختار «متابعة طلب»، واكتب نفس رقم الأوردر والموبايل.'));
  if (['need_info', 'rejected', 'pickup'].includes(q.status)) s.append(waBtn('كلمنا على واتساب'));
  if (fresh) { $('find').hidden = $('req').hidden = true; s.hidden = false; } else show('state');
  // «طلب جديد» على أوردر عليه طلب: الخانة الحمرا هي اللي لازم تبان فوق، مش آخر كارت الحالة
  (tab === 'new' && !fresh ? $('f-order') : s).scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── الفورم ──
function openForm() {
  $('p-uid').textContent = found.order_uid; $('p-name').textContent = found.product || '';
  $('p-warn').hidden = found.delivered !== false;
  $('p-warn').textContent = 'الأوردر لسه متسجّل عندنا إنه في الطريق. لو استلمته فعلًا كمّل، وهنتأكد من شركة الشحن.';
  lateNote(); show('req'); $('req').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
const val = (n) => { const x = document.querySelector(`input[name=${n}]:checked`); return x ? x.value : ''; };
// سليم وعدّى 14 يوم من الاستلام = الطلب مرفوض من الأول (السيرفر بيمنعه برضه) — قبل ما العميل يرفع أي حاجة
const tooLate = () => val('reason') === 'not_suitable' && !!found && found.since_delivery != null && found.since_delivery > 14;
function lateNote() {
  const r = val('reason'), k = val('kind'), max = r === 'defect' ? 30 : 14, n = $('r-late'), no = tooLate();
  n.hidden = !(r && found && found.since_delivery != null && found.since_delivery > max); n.classList.toggle('no', no);
  n.textContent = `عدّى ${ago(found ? found.since_delivery : 0)} على الاستلام، ` + (no ? 'والمنتج السليم آخره 14 يوم، فمش هينفع نقبل الطلب.' : `والمدة في الحالة دي ${ago(max)}. تقدر تبعت الطلب، وفريقنا هيراجعه ويقولك.`);
  $('req-go').disabled = busy || no;
  $('ns-ship').textContent = k === 'exchange' ? 'شحن الاستبدال عليك، مرة واحدة.' : k === 'return' ? 'الشحن رايح جاي عليك.' : 'الشحن عليك.';
}

async function shrink(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    const u = URL.createObjectURL(file);
    try { const im = new Image(); im.src = u; await im.decode(); bmp = im; } finally { setTimeout(() => URL.revokeObjectURL(u), 5000); }
  }
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight, k = Math.min(1, IMG_SIDE / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  for (const q of [0.82, 0.65, 0.5]) { const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); if (b && b.type === 'image/jpeg' && b.size <= IMG_MAX) return b; }
  throw new Error('big');
}
async function onImages() {
  const files = [...$('img').files]; $('img').value = ''; mark('f-img', ''); let err = '';
  for (const f of files) {
    if (imgs.length >= MAX_IMG) { err = 'أقصى عدد 6 صور.'; break; }
    try { const blob = await shrink(f); if (imgs.length < MAX_IMG) imgs.push({ id: ++seq, blob, url: URL.createObjectURL(blob) }); }
    catch { err = 'فيه صورة مش بتتفتح. جرّب صورة تانية.'; }
  }
  drawImages(); if (err) mark('f-img', err);
}
function drawImages() {
  $('shots').querySelectorAll('.shot').forEach((x) => x.remove());
  imgs.forEach((im, i) => {
    const d = el('div', 'shot'), g = el('img'); g.src = im.url; g.alt = 'صورة ' + (i + 1);
    d.append(g, rm('شيل الصورة ' + (i + 1), () => { URL.revokeObjectURL(im.url); imgs = imgs.filter((x) => x !== im); mark('f-img', ''); drawImages(); })); $('img-add').before(d);
  });
  $('img-add').hidden = imgs.length >= MAX_IMG;
}
function rm(label, fn) { const b = el('button', '', 'شيل'); b.type = 'button'; b.setAttribute('aria-label', label); b.onclick = fn; return b; }
// كروم على أندرويد بيدّي الصفحة مسار مؤقت للفيديو، ولو وقته اتغيّر بيوقف الرفع قبل ما يبدأ (ERR_UPLOAD_FILE_CHANGED) وكل إعادة بتقع زيها.
// فبننسخه في الذاكرة أول ما يتختار، زي ما الصور بتتنسخ في shrink. وبعدها أي تغيير في الملف مابيفرقش.
async function readAll(f, onp) {
  const STEP = 4 * 1024 * 1024, parts = [];
  for (let at = 0; at < f.size; at += STEP) {
    const want = Math.min(STEP, f.size - at), b = await f.slice(at, at + want).arrayBuffer();
    if (b.byteLength !== want) throw new Error('short');
    parts.push(b); onp(Math.min(1, (at + want) / f.size));
  }
  return parts;
}
function vidBusy(p) { $('vid').disabled = p != null; $('vid-txt').textContent = p == null ? 'إضافة فيديو' : `بنجهّز الفيديو... ${Math.round(p * 100)}%`; }
function onVideo() {
  const f = $('vid').files[0]; if (!f || reading) return;
  mark('f-vid', ''); $('req-msg').textContent = '';
  reading = takeVideo(f).finally(() => { reading = null; $('vid').value = ''; vidBusy(null); $('req-msg').textContent = ''; });
}
async function takeVideo(f) {
  const type = (f.type || '').split(';')[0], mime = VIDEO_MIME.includes(type) ? type : VIDEO_EXT[(f.name.split('.').pop() || '').toLowerCase()];
  if (!mime) return mark('f-vid', 'نوع الفيديو ده مش مدعوم. صوّره بكاميرا الموبايل وارفعه.');
  if (f.size > MAX_VIDEO) return mark('f-vid', `الفيديو ${Math.round(f.size / 1048576)} ميجا، والحد 50. صوّر فيديو أقصر، حوالي 15 ثانية.`);
  let parts = null; vidBusy(0);
  for (let i = 0; i < 2 && !parts; i++) {
    try { parts = await readAll(f, vidBusy); } catch { if (!i) await new Promise((r) => setTimeout(r, 400)); }
  }
  // ملف فاضي أو مابيتقريش: نقوله هنا على طول، مش بعد ما يدوس إرسال. ومن غير accept كروم بيفتح «الملفات» بدل معرض الصور
  if (!parts || !parts.length) { $('vid').removeAttribute('accept'); return mark('f-vid', ERR.video_gone); }
  const blob = new Blob(parts, { type: mime });
  dropVideo(); vid = { blob, mime, url: URL.createObjectURL(blob) };
  const d = el('div', 'shot vid'), v = el('video'); v.src = vid.url; v.controls = true; v.playsInline = true; v.preload = 'metadata'; v.setAttribute('aria-label', 'الفيديو اللي اخترته');
  d.append(v, rm('شيل الفيديو', dropVideo)); $('vid-add').before(d); $('vid-add').hidden = true;
}
function dropVideo() { if (vid) URL.revokeObjectURL(vid.url); vid = null; $('vids').querySelectorAll('.shot').forEach((x) => x.remove()); $('vid-add').hidden = false; }

async function onSend(ev) {
  ev.preventDefault(); if (busy || !found) return;
  if (reading) { $('req-msg').textContent = 'ثواني، الفيديو لسه بيتجهّز. اضغط «ابعت الطلب» لما يظهر.'; return; }
  const kind = val('kind'), reason = val('reason'), description = $('desc').value.trim();
  $('req-msg').textContent = '';
  mark('f-kind', kind ? '' : 'اختار استبدال ولا استرجاع.'); mark('f-reason', reason ? tooLate() ? ERR.late : '' : 'اختار السبب.');
  mark('f-desc', description.length >= 10 ? '' : ERR.bad_description);
  mark('f-img', imgs.length ? '' : 'لازم صورة واحدة على الأقل.'); mark('f-vid', vid ? '' : 'لازم فيديو للمنتج.');
  const first = $('req').querySelector('.bad');
  if (first) { first.scrollIntoView({ behavior: 'smooth', block: 'center' }); const i = first.querySelector('input,textarea'); if (i) i.focus({ preventScroll: true }); return; }

  busy = true; $('req-go').disabled = true; $('req-go').textContent = 'بنبعت الطلب...'; $('up').hidden = false; prog(0, 'بنجهّز الرفع...');
  const list = [...imgs.map((x) => ({ kind: 'image', mime: 'image/jpeg', blob: x.blob })), { kind: 'video', mime: vid.mime, blob: vid.blob }];
  const fail = (e) => { busy = false; $('req-go').disabled = false; $('req-go').textContent = 'ابعت الطلب'; $('up').hidden = true; $('req-msg').textContent = ERR[e] || ERR.server; };
  const u = await api({ action: 'upload', token: found.token, files: list.map((f) => ({ kind: f.kind, mime: f.mime, size: f.blob.size })) });
  if (!u.ok) return u.error === 'exists' ? already(fail) : fail(u.error);
  const total = list.reduce((s, f) => s + f.blob.size, 0), got = list.map(() => 0);
  const tick = () => { const p = Math.min(1, got.reduce((a, b) => a + b, 0) / total); prog(p, `بنرفع الصور والفيديو: ${Math.round(p * 100)}%. ما تقفلش الصفحة.`); };
  try { for (let i = 0; i < list.length; i++) { await put(u.urls[i], list[i].blob, list[i].mime, (n) => { got[i] = Math.min(n, list[i].blob.size); tick(); }); got[i] = list[i].blob.size; tick(); } }
  catch { return fail('net'); }
  prog(1, 'بنسجّل الطلب...');
  let r = await api({ action: 'submit', token: found.token, upload_id: u.upload_id, kind, reason, description });
  // النت فصل بعد ما الطلب اتسجّل: المحاولة التانية بترجع exists = وصل
  if (!r.ok && r.error === 'net') r = await api({ action: 'submit', token: found.token, upload_id: u.upload_id, kind, reason, description });
  if (!r.ok) return r.error === 'exists' ? already(fail) : fail(r.error);
  finish({ order_uid: found.order_uid, request: r.request });
}
async function already(fail) {
  const r = await api({ action: 'check', order: $('order').value.trim(), phone: $('phone').value.trim() });
  if (r.ok && r.state === 'exists') return finish(r);
  fail('server');
}
function finish(r) {
  busy = false; $('req-go').disabled = false; $('req-go').textContent = 'ابعت الطلب'; $('up').hidden = true;
  imgs.forEach((x) => URL.revokeObjectURL(x.url)); imgs = []; drawImages(); dropVideo(); $('req').reset(); found = null; lateNote();
  renderState(r, true);
}
function prog(p, t) { $('up-bar').style.width = Math.round(p * 100) + '%'; $('up-txt').textContent = t; }

$('tab-new').onclick = () => setTab('new'); $('tab-track').onclick = () => setTab('track');
document.querySelector('.tabs').addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const t = tab === 'new' ? 'track' : 'new'; setTab(t); $('tab-' + t).focus(); } });
$('find').addEventListener('submit', onFind); $('req').addEventListener('submit', onSend);
$('order').addEventListener('input', () => { mark('f-order', ''); $('f-phone').classList.remove('bad'); $('state').hidden = true; });
$('phone').addEventListener('input', () => { mark('f-phone', ''); mark('f-order', ''); $('state').hidden = true; });
$('p-back').onclick = () => { if (!busy) { setTab('new'); $('order').focus(); } };
document.querySelectorAll('input[name=kind]').forEach((x) => x.addEventListener('change', () => {
  mark('f-kind', ''); lateNote(); $('desc-hint').textContent = val('kind') === 'exchange' ? 'اكتب إيه اللي حصل، والمقاس أو اللون أو المنتج اللي عايزه بدله.' : 'اكتب إيه اللي حصل بالظبط.';
}));
document.querySelectorAll('input[name=reason]').forEach((x) => x.addEventListener('change', () => { mark('f-reason', ''); lateNote(); }));
$('desc').addEventListener('input', () => mark('f-desc', ''));
$('img').addEventListener('change', onImages); $('vid').addEventListener('change', onVideo);
addEventListener('beforeunload', (e) => { if (busy) e.preventDefault(); });
if (/[?&#]track\b/.test(location.search + location.hash)) setTab('track');
