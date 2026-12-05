/* ══════════════════════════════════════════════════════════════════════
   وضع المعاينة — عميل Supabase مزيّف بداتا وهمية.
   الصفحة دي **مابتلمسش الداتابيز خالص**: مفيش أي طلب شبكة لسوبابيز،
   ومفيش أي احتمال إنك تغيّر أوردر حقيقي أو تبعت رسالة واتساب.
   أي «حفظ» هنا بيرجّع نجاح وهمي وخلاص.
   الملف ده للمعاينة المحلية بس — عمره ما يتنشر.
   ══════════════════════════════════════════════════════════════════════ */
(function(){
  // المعاينة: التيكر أسرع (شحنات J&T اللي في السكة) عشان التحديث يبان قدام عين المجرّب
  window.__SHIP_TICK_MS = 7000;

  var TENANT = 'preview-tenant';
  var UID    = 'preview-user';
  try{ localStorage.setItem('sahl_tour_done_' + UID, '1'); }catch(e){}

  function iso(daysAgo, h, m){
    var d = new Date(); d.setDate(d.getDate() - daysAgo); d.setHours(h||12, m||0, 0, 0);
    return d.toISOString();
  }
  function ymd(daysAgo){
    var d = new Date(); d.setDate(d.getDate() - daysAgo);
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  }

  // ───────────── v94 — الحضور من الموبايل (معاينة — كله في الذاكرة) ─────────────
  // «شيكو» متابَع والجهاز اللي قدامك = موبايله المعتمد على نت الشركة، فورقة التسجيل بتفتح لوحدها زي ما الموظف هيشوفها.
  // حالات تانية من اللينك: ?att=late (سجّل متأخر) · ?att=wifi (نت تاني ← «جرّب تاني») · ?att=off (السيرفر من غير الحضور)
  var PV_ATT = null;
  // اللينك بيتقري لحظة تحميل الملف ده — الراوتر بيشيل الـquery من العنوان بعد الدخول (`/orders?att=late` ← `/orders`)
  var PV_ATT_Q = (String(location.search).match(/[?&]att=([a-z]+)/) || [])[1] || '';
  function pvAttState(){
    if(PV_ATT) return PV_ATT;
    var q = PV_ATT_Q;
    var UA_A = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36';
    var UA_W = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36';
    var late = q === 'late';
    PV_ATT = { q:q, enabled:true, boards:0, hh: late ? 11 : 10, mm: late ? 25 : 52,
      users: [{ id:'pv-me', name:'شيكو', admin:true, tracked:true }, { id:'pv-ebr', name:'إبراهيم', admin:false, tracked:true },
              { id:'pv-ash', name:'محمد أشرف', admin:false, tracked:true }, { id:'pv-abd', name:'عبدالله', admin:false, tracked:true },
              { id:'pv-sab', name:'محمد صابر', admin:true, tracked:false }],
      phone: { 'pv-me':'approved', 'pv-ebr':'approved', 'pv-ash':'approved', 'pv-abd':'pending', 'pv-sab':'none' },
      office: 'approved',
      days: { 'pv-ebr': { status:'ok', source:'phone', hm:'10:41', by:null, note:null },
              'pv-ash': late ? { status:'ok', source:'phone', hm:'11:04', by:null, note:null } : { status:'pending', source:'phone', hm:'10:47', by:null, note:null } },
      excuse: {}, leave: {},
      // أيام فاتت في الشهر: متأخر / غياب / متأخر بإذن (بالترتيب من أول يوم شغل)
      pat: { 'pv-me': { late:[], absent:[], excused:[] }, 'pv-ebr': { late:[2], absent:[], excused:[] },
             'pv-ash': { late:[], absent:[], excused:[3] }, 'pv-abd': { late:[1,3], absent:[], excused:[] }, 'pv-sab': { late:[], absent:[], excused:[] } },
      devices: [{ id:'pv-d1', user_id:'pv-abd', kind:'phone', status:'pending', label:'Android · Chrome', ua:UA_A, mins:6, on_net:true },
                { id:'pv-d0', user_id:'pv-me', kind:'phone', status:'approved', label:'', ua:navigator.userAgent, mins:60*26, on_net:true },
                { id:'pv-d2', user_id:'pv-ebr', kind:'phone', status:'approved', label:'Android · Chrome', ua:UA_A, mins:60*25, on_net:true },
                { id:'pv-d3', user_id:'pv-ash', kind:'phone', status:'approved', label:'Android · Chrome', ua:UA_A, mins:60*25, on_net:true },
                { id:'pv-d4', user_id:'pv-sab', kind:'office', status:'approved', label:'Windows · Chrome', ua:UA_W, mins:60*27, on_net:true, seen:2 }] };
    return PV_ATT;
  }
  function pvAtt(name, a){
    var S = pvAttState(), p2 = function(n){ return String(n).padStart(2, '0'); };
    var t = new Date(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate(), S.hh, S.mm, 0);
    var ymdOf = function(d){ return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
    var today = ymdOf(t), hmNow = p2(S.hh) + ':' + p2(S.mm), agoIso = function(mins){ return new Date(t.getTime() - mins * 60000).toISOString(); };
    var nameOf = function(id){ var u = S.users.filter(function(x){ return x.id === id; })[0]; return u ? u.name : 'موظف'; };
    var lateOf = function(hm){ var m = Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) - 660; return m > 10 ? m : 0; };
    var todaySt = function(id){
      var d = S.days[id];
      if(S.leave[id]) return 'leave';
      if(!d) return (S.hh * 60 + S.mm) > 670 ? 'missing' : 'due';
      return lateOf(d.hm) ? (S.excuse[id] ? 'excused' : 'late') : 'ok';
    };
    var month = function(id, prev){
      var m0 = new Date(t.getFullYear(), t.getMonth() - (prev ? 1 : 0), 1), last = new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate();
      var td = prev ? last + 1 : t.getDate(), pat = S.pat[id] || { late:[], absent:[], excused:[] }, days = [], k = 0, cnt = { ok:0, late:0, absent:0, excused:0 };
      for(var d = 1; d <= last; d++){
        var st, hm = null, dow = new Date(m0.getFullYear(), m0.getMonth(), d).getDay();
        if(dow === 5) st = 'off';
        else if(d > td) st = 'next';
        else if(d === td){ st = todaySt(id); hm = S.days[id] ? S.days[id].hm : null; }
        else { k++; st = pat.late.indexOf(k) >= 0 ? 'late' : pat.absent.indexOf(k) >= 0 ? 'absent' : pat.excused.indexOf(k) >= 0 ? 'excused' : 'ok';
               hm = st === 'ok' ? '10:5' + (d % 10) : st === 'absent' ? null : '11:2' + (d % 10); }
        if(cnt[st] !== undefined) cnt[st]++;
        days.push({ d:d, st:st, hm:hm });
      }
      var earned = 0, blocks = [[1,7],[8,14],[15,21],[22,last]].map(function(b, i){
        var seg = days.filter(function(x){ return x.d >= b[0] && x.d <= b[1]; }), bad = seg.filter(function(x){ return x.st === 'late' || x.st === 'absent'; })[0];
        var good = seg.filter(function(x){ return x.st === 'ok' || x.st === 'excused'; }).length;
        var st = bad ? 'lost' : b[1] < td ? (good ? 'ok' : 'na') : b[0] > td ? 'next' : 'now';
        if(st === 'ok') earned += 125;
        return { n:i + 1, from: ymdOf(new Date(m0.getFullYear(), m0.getMonth(), b[0])), to: ymdOf(new Date(m0.getFullYear(), m0.getMonth(), b[1])), st:st,
                 bad_day: bad ? ymdOf(new Date(m0.getFullYear(), m0.getMonth(), bad.d)) : null, bad_st: bad ? bad.st : null };
      });
      return { start: ymdOf(m0), since: ymdOf(m0), blocks:blocks, lates:cnt.late, absences:cnt.absent, on_time:cnt.ok, excused:cnt.excused,
               excuses_used: cnt.excused, earned:earned, week_bonus:125, free_lates:3, excuse_max:2, today: prev ? null : todaySt(id), days:days };
    };
    var pendN = function(){ return { devices: S.devices.filter(function(x){ return x.status === 'pending'; }).length,
                                     days: Object.keys(S.days).filter(function(k){ return S.days[k].status === 'pending'; }).length }; };
    if(name === 'att_board'){
      if(S.q === 'off') return null;
      S.boards++;
      var md = S.days['pv-me'], me = S.users[0];
      return { ok:true, enabled:S.enabled, configured:true, is_admin:true, tracked:me.tracked, name:'شيكو', now:t.toISOString(), today:today,
               work:{ start:'11:00', grace:10, open:'06:00' }, approver:'محمد صابر', phone:S.phone['pv-me'], office:S.office,
               net: (S.q === 'wifi' && S.boards < 2) ? 'other' : 'office', off:false,
               day: md ? { status:md.status, source:md.source, at:t.toISOString(), hm:md.hm, late_min:lateOf(md.hm), on_time:!lateOf(md.hm) } : null,
               month: me.tracked ? month('pv-me', false) : undefined, pend: pendN() };
    }
    if(name === 'att_checkin'){
      if(S.days['pv-me']) return { ok:true, already:true, status:S.days['pv-me'].status, hm:S.days['pv-me'].hm };
      S.days['pv-me'] = { status:'ok', source:'phone', hm:hmNow, by:null, note:null };
      return { ok:true, status:'ok', hm:hmNow, late_min:lateOf(hmNow), on_time:!lateOf(hmNow) };
    }
    if(name === 'att_beacon') return { ok:true };
    if(name === 'att_device_request'){
      if(a.p_kind === 'office') S.office = 'approved'; else S.phone['pv-me'] = 'approved';
      return { ok:true, status:'approved' };
    }
    if(name === 'att_device_decide'){
      var dv = S.devices.filter(function(x){ return x.id === a.p_id; })[0];
      if(!dv) return { ok:false, error:'not_found' };
      if(a.p_action === 'approve'){ dv.status = 'approved'; if(dv.kind === 'phone') S.phone[dv.user_id] = 'approved'; }
      else { S.devices = S.devices.filter(function(x){ return x !== dv; }); if(dv.kind === 'phone') S.phone[dv.user_id] = 'none'; else if(dv.user_id === 'pv-me') S.office = 'none'; }
      return { ok:true, status: a.p_action === 'approve' ? 'approved' : 'revoked' };
    }
    if(name === 'att_day_set'){
      var u = a.p_user, act = a.p_action;
      if(act === 'manual'){
        if(!/^\d\d:\d\d$/.test(String(a.p_time || ''))) return { ok:false, error:'bad_time' };
        S.days[u] = { status:'manual', source:'manual', hm:a.p_time, by:'شيكو', note:a.p_note || null };
      } else if(act === 'confirm'){ if(!S.days[u]) return { ok:false, error:'no_row' }; S.days[u].status = 'ok'; }
      else if(act === 'reject'){ if(!S.days[u]) return { ok:false, error:'no_row' }; delete S.days[u]; }
      else if(act === 'excuse'){ if(((S.pat[u] || {}).excused || []).length >= 2) return { ok:false, error:'excuse_limit', max:2 }; S.excuse[u] = true; }
      else if(act === 'unexcuse') delete S.excuse[u];
      else if(act === 'leave') S.leave[u] = true;
      else if(act === 'unleave') delete S.leave[u];
      return { ok:true };
    }
    if(name === 'att_config_set'){
      if(a.p_key === 'enabled') S.enabled = !!a.p_on;
      else S.users.forEach(function(x){ if(x.id === a.p_user) x.tracked = !!a.p_on; });
      return { ok:true };
    }
    if(name === 'att_manage'){
      var prev = Number(a.p_month) === 1;
      return { ok:true, enabled:S.enabled, started_on: ymdOf(new Date(t.getFullYear(), t.getMonth(), 1)), month: ymdOf(new Date(t.getFullYear(), t.getMonth() - (prev ? 1 : 0), 1)),
        week_bonus:125, excuse_max:2, free_lates:3, today:today, now:t.toISOString(), work:{ start:'11:00', grace:10 },
        net: { fresh: S.office === 'approved' || S.devices.some(function(x){ return x.kind === 'office'; }), mine:true, last: agoIso(2), ips_today:1, ip:'41.33.10.5', src:'cf-connecting-ip' },
        users: S.users.map(function(x){ return { id:x.id, name:x.name, admin:x.admin, tracked:x.tracked }; }),
        rows: S.users.filter(function(x){ return x.tracked; }).map(function(x){
          return { id:x.id, name:x.name, phone:S.phone[x.id] || 'none', day: prev ? null : (S.days[x.id] || null), excuse: !!S.excuse[x.id], leave: !!S.leave[x.id], month: month(x.id, prev) }; }),
        pending: Object.keys(S.days).filter(function(k){ return S.days[k].status === 'pending'; }).map(function(k){ return { user_id:k, name:nameOf(k), day:today, hm:S.days[k].hm, seen:false }; }),
        devices: S.devices.map(function(x){ return { id:x.id, user_id:x.user_id, name:nameOf(x.user_id), kind:x.kind, status:x.status, label:x.label, ua:x.ua,
                                                     at: agoIso(x.mins), seen: x.seen ? agoIso(x.seen) : null, on_net:x.on_net }; }) };
    }
    return null;
  }

  var NAMES = ['منى عبد الرحمن','سارة إبراهيم','هدى مصطفى','نورهان سيد','ياسمين فتحي',
               'أميرة كمال','دعاء حسن','مروة السيد','رانيا عادل','شيماء محمود',
               'إنجي طارق','فاطمة الزهراء','نجلاء عصام','ملك أشرف','جيهان رمزي'];
  var CITIES = ['القاهرة','الجيزة','الإسكندرية','الدقهلية','الشرقية','القليوبية'];
  var ADDRS  = ['مدينة نصر، شارع عباس العقاد، عمارة 15، الدور 3، شقة 7',
                'المهندسين، شارع جامعة الدول العربية، برج النيل، الدور 9',
                'سموحة، شارع فوزي معاذ، عمارة 22، الدور 5، شقة 11',
                'المنصورة، شارع الجمهورية، أمام مستشفى الطوارئ، عمارة 4',
                'التجمع الخامس، الحي الأول، فيلا 88',
                'شبرا الخيمة، شارع ترعة الجبل، عمارة 31، الدور 2'];
  var PRODUCTS = ['ترولي 2 دور ب ترابيزة خشب ايكيا','منظم المطبخ المتكامل',
                  'تيربو بريمو 5 دور','استاند أمريكانا','رف حائط خشب زان'];
  var PLATFORMS = ['facebook','instagram','tiktok','whatsapp'];
  var STATUSES = [
    'pending','pending','pending','confirmed','confirmed',
    'bosta_assigned','BOSTA AUTO','BOSTA2','Out for delivery','Received at warehouse',
    'delivered','Delivered','Delivered','Delivered','returned',
    'cancelled','Exception','Route Assigned'
  ];

  var ORDERS = [];
  var PREVIEW_RT = [];   // هاندلرز الريل-تايم — المعاينة بتولّع حدث jt_issues بإيدها (صوت التنبيه)
  // نسبة استلام العميل عند شركة الشحن (ship-rank-sync — 10 أكتوبر): أوردرات آخر أسبوع بس اتسألت (زي الحي)،
  // والأقدم على customer_ranking القديم. [اتسلّم, رجع] — [0,0] = عميل جديد عندهم.
  var SHIP_FX = [[0,0],[30,1],[10,12],[24,4],[3,20],[2,0]];
  function shipRankFx(i, days, phone, alt){
    if(days > 7) return {};
    var p10 = String(phone).replace(/\D/g, '').slice(-10);
    var part = function(ph, dr){ var n = dr[0] + dr[1]; return { phone10: ph, found: n > 0, delivered: dr[0], returned: dr[1], rate: n ? Math.round(10000 * dr[0] / n) / 100 : null }; };
    var pr = part(p10, SHIP_FX[i % SHIP_FX.length]);
    var al = alt ? part(String(alt).replace(/\D/g, '').slice(-10), SHIP_FX[(i + 1) % SHIP_FX.length]) : null;
    return { ship_rank: pr.rate, ship_rank_n: pr.delivered + pr.returned,
             ship_rank_alt: al ? al.rate : null, ship_rank_alt_n: al ? al.delivered + al.returned : null,
             ship_rank_at: iso(days, 9, 2), ship_rank_raw: { at: iso(days, 9, 2), primary: pr, alt: al } };
  }
  var PREVIEW_PREFS = {};
  for(var i = 0; i < 46; i++){
    var st   = STATUSES[i % STATUSES.length];
    var days = i % 26;                         // موزّعين على الشهر عشان الكالندر يبان
    var prod = PRODUCTS[i % PRODUCTS.length];
    var qty  = (i % 3) + 1;
    var shipped = ['delivered','Delivered','returned','Returned to business'].indexOf(st) >= 0;
    ORDERS.push(Object.assign({
      id:'ord-'+i, tenant_id:TENANT,
      shipping_requested_at:null, line_prices:null,
      // شارة 🔼 — نفس الأوردرات اللي ليها حركة upsell (ord-0 … ord-8)
      has_upsell: i < 9,
      order_uid:String(10400 + i),
      tracking_no: (st === 'pending' || st === 'confirmed' || st === 'cancelled') ? null : ('7'+(31200000 + i*137)),
      customer_name: NAMES[i % NAMES.length],
      phone:'010' + String(20000000 + i*13571).slice(0,8),
      alt_phone: i % 5 === 0 ? '011' + String(40000000 + i*911).slice(0,8) : null,
      city: CITIES[i % CITIES.length],
      address: ADDRS[i % ADDRS.length],
      product_name: prod + ' (عدد ' + qty + ')',
      total_cost: 615 + (i % 7) * 95,
      status: st,
      payment_stage: i % 6 === 0 ? 'paymob' : 'cod',
      platform: PLATFORMS[i % PLATFORMS.length],
      campaign_name: 'CMP-' + (2100 + (i % 5)),
      created_at: iso(days, 9 + (i % 11), (i * 7) % 60),
      status_changed_at: iso(Math.max(0, days - 1), 14, 0),
      customer_notes: i % 7 === 0 ? 'من فضلك الاتصال قبل التسليم بساعة' : null,
      internal_notes: i % 9 === 0 ? 'العميلة طلبت تأجيل التسليم للأسبوع الجاي' : null,
      customer_ranking: i % 4 === 0 ? (55 + (i % 45)) : null,
      customer_ranking_at: i % 4 === 0 ? iso(days, 15, 0) : null,
      // EasyOrders: العمود لسه على الجدول والواجهة مابتقراهوش (اتشال 17 أكتوبر) — فاضل هنا عن قصد:
      // لو أي حتة رجعت تعرضه هيبان في المعاينة
      eo_rate: ['high','moderate','low','unknown','pending',null][i % 6],
      eo_rate_alt: i % 5 === 0 ? ['low','high','unknown'][i % 3] : null,
      real_shipping_fee: shipped ? (85 + (i % 4) * 9) : 0,
      inventory_cost_snapshot: 380 + (i % 5) * 45,
      inventory_value_snapshot: 0,
      inventory_value_at_bosta: 0,
      packaging_cost: 0,
      awb_print_count: (st.indexOf('BOSTA') === 0 || st === 'bosta_assigned') ? (i % 2) : 0,
      awb_printed_at: null,
      cancel_requested_at: i === 5 ? iso(1, 11, 20) : null,
      cancel_resolved_at: null,
      cancel_reason: st === 'cancelled' ? 'العميلة غيّرت رأيها' : null,
      bosta_size:null, bosta_delivery_id:null, real_shipping_fee_at:null,
      stock_deducted_at:null, stock_returned_at:null, billed_at:null, wa_charged_at:null,
      'var': i % 3 === 0 ? 'أسود' : null,
      // خصائص المنتج كاملة من الويبهوك — المعاينة بترندر منها مش من الداتابيز
      manufacturer_note: i % 3 === 0 ? 'أسود 4 أدوار' : (i % 3 === 1 ? 'مقاس 85 عرض' : null),
      manufacturer_cost: i % 3 === 0 ? 375 : null,
      call_attempts: i % 4 === 0 ? [
        {time:'05/08/2026، 11:20', iso: iso(1,11,20), result:'no_answer', note:'', by:'سارة'},
        {time:'05/08/2026، 14:05', iso: iso(1,14,5),  result:'confirmed', note:'أكدت الأوردر', by:'سارة'}
      ] : [],
      status_log: [
        {from:null, to:'pending',   at: iso(days, 9, 0),  by:'النظام', reason:null},
        {from:'pending', to:'confirmed', at: iso(days, 12, 0), by:'واتساب', reason:null}
      ].concat(shipped ? [{from:'confirmed', to:st, at: iso(Math.max(0,days-2), 16, 0), by:'شركة الشحن', reason:null}] : [])
    }, shipRankFx(i, days, '010' + String(20000000 + i*13571).slice(0,8), i % 5 === 0 ? '011' + String(40000000 + i*911).slice(0,8) : null)));
  }
  // حالات المراجعة العدائية (10 أكتوبر) عشان تبان في المعاينة:
  //  ord-0 = الأساسي «جديد» والإضافي 96.8% → الشارة من الإضافي (موجودة من الـFX) ·
  //  ord-1 = التليفون اتعدّل بعد ما اتسأل → النسبة القديمة مش محسوبة ·
  //  ord-6 = شركة الشحن 13% على 23 شحنة → «زبالة» (EasyOrders عليه «مرتفعة» ومالهاش أثر)
  (function(){
    var by = function(id){ for(var k = 0; k < ORDERS.length; k++) if(ORDERS[k].id === id) return ORDERS[k]; return null; };
    var o1 = by('ord-1');
    if(o1 && o1.ship_rank_raw && o1.ship_rank_raw.primary) o1.ship_rank_raw.primary.phone10 = '1099999999';
    var o6 = by('ord-6');
    if(o6 && o6.ship_rank_raw && o6.ship_rank_raw.primary){
      var pr = o6.ship_rank_raw.primary;
      pr.delivered = 3; pr.returned = 20; pr.found = true; pr.rate = 13.04;
      o6.ship_rank = 13.04; o6.ship_rank_n = 23;
    }
  })();

  // منتجات المخزون — أول منتج عيلة بخصائص (ألوان) عشان الميزة تبان في المعاينة
  var STOCK = PRODUCTS.map(function(nm, i){
    return { id:'prd-'+i, tenant_id:TENANT, name:nm, active:true,
             current_qty: [3, 62, 9, 0, 109][i],
             unit_price:  [615, 1000, 630, 450, 320][i],
             wholesale_price: [380, 640, 395, 260, 190][i],
             parent_id:null, variant_label:null };
  });
  // (v92) «روز» بالسالب — بانر «أصناف رصيدها بالسالب» وزرار «📥 استلام بضاعة» يبانوا في المعاينة
  [['أسود',28],['أبيض',12],['روز',-2]].forEach(function(v, k){
    STOCK.push({ id:'prd-0-v'+k, tenant_id:TENANT, name:PRODUCTS[0]+' — '+v[0], active:true,
                 current_qty:v[1], unit_price:615, wholesale_price:380,
                 parent_id:'prd-0', variant_label:v[0] });
  });
  // عيلة رصيدها كله على الأم (زي «تيربو بريمو» على الحي) — الجرد بيقول «الرقم ده على العيلة كلها» وخصائصها الصفر مش حمرا
  STOCK.push({ id:'prd-tb', tenant_id:TENANT, name:'ترولي 3 دور ايكيا', active:true, current_qty:19, unit_price:695, wholesale_price:420,
               parent_id:null, variant_label:null });
  [['أبيض'],['أسود']].forEach(function(v, k){
    STOCK.push({ id:'prd-tb-v'+k, tenant_id:TENANT, name:'ترولي 3 دور ايكيا — '+v[0], active:true, current_qty:0, unit_price:695,
                 wholesale_price:420, parent_id:'prd-tb', variant_label:v[0] });
  });

  // حركات المخزون — ده اللي عمود التاريخ بيتجرّب عليه
  var MOVES = [];
  // (v92) استلامات البضاعة — «🕘 آخر استلامات» في نافذة الاستلام
  var RECEIPTS = [];
  for(var k = 0; k < 22; k++){
    var out = k % 3 !== 0;
    MOVES.push({
      id:'mv-'+k, tenant_id:TENANT,
      product_id:'prd-'+(k % PRODUCTS.length),
      product_name: PRODUCTS[k % PRODUCTS.length],
      movement_type: out ? 'out' : 'in',
      qty_in:  out ? 0 : ((k % 4) + 1),
      qty_out: out ? 1 : 0,
      created_at: iso(k % 9, 9 + (k % 12), (k * 11) % 60),
      movement_date: ymd(k % 9),
      tracking_no: out ? String(3576415002 + k * 9137) : null,
      notes: out ? null : 'توريد من المورّد'
    });
  }

  // صندوق المحادثات — 4 محادثات بتغطي الحالات اللي المالك محتاج يشوفها:
  // إعلان بعنوان · محادثة عادية · إعلان من غير عنوان · محادثة اتعملت مع الأوردر
  // ولسه مفيهاش رسايل. 🔴 معرّف الإعلان موجود في الداتا عمداً — الواجهة
  // المفروض **ماتعرضهوش**، فلو بان في المعاينة يبقى فيه حاجة غلط.
  var WA_CONVOS = [
    { id:'wc1', tenant_id:TENANT, wa_id:'201001234501', customer_name:'منى عبد الرحمن',
      customer_phone:'01001234501', last_message_at:iso(0,13,40), last_inbound_at:iso(0,13,40),
      last_message_text:'الترولي ده متاح بكام؟', last_message_type:'text', last_direction:'in',
      unread_count:2, status:'open', labels:['مهم','طلب واتساب'], note:null, created_at:iso(1,10,0),
      ctwa_clid:'ARBxq9…preview', ctwa_ad_id:'120212345678900123',
      // ميتا بتحط **اسم الصفحة** في headline — محطوط هنا زي الواقع
      // عشان المعاينة تثبت إن الشارة بتعرض نص الإعلان مش اسم الصفحة
      ctwa_headline:'3ataba.com - عتبة دوت كوم',
      ctwa_ad_body:'🙄 مطبخك زحمة والرُخامة مليانة مواعين وأدوات؟\nالحل عندنا 👇\n✨ منظم المطبخ المتكامل فوق الحوض ✨',
      ctwa_source_url:'https://fb.me/d4Q8q6Tid',
      ctwa_source_type:'ad', ctwa_first_at:iso(1,10,0), ctwa_last_at:iso(0,13,40) },
    { id:'wc2', tenant_id:TENANT, wa_id:'201001234502', customer_name:'سارة إبراهيم',
      customer_phone:'01001234502', last_message_at:iso(0,11,5), last_inbound_at:iso(0,11,5),
      last_message_text:'تمام، مستنياه', last_message_type:'text', last_direction:'out',
      unread_count:0, status:'open', labels:['استرجاع'], note:null, created_at:iso(3,10,0),
      ctwa_clid:null, ctwa_ad_id:null, ctwa_headline:null, ctwa_ad_body:null,
      ctwa_source_url:null, ctwa_source_type:null,
      ctwa_first_at:null, ctwa_last_at:null },
    { id:'wc3', tenant_id:TENANT, wa_id:'201001234503', customer_name:'هدى مصطفى',
      customer_phone:'01001234503', last_message_at:iso(1,19,20), last_inbound_at:iso(1,19,20),
      last_message_text:'عايزة أطلب', last_message_type:'text', last_direction:'in',
      unread_count:0, status:'open', labels:['استبدال'], note:null, created_at:iso(1,19,0),
      ctwa_clid:'ARZm4…preview', ctwa_ad_id:'120298765432100987', ctwa_headline:null, ctwa_ad_body:null, ctwa_source_url:null,
      ctwa_source_type:'ad', ctwa_first_at:iso(1,19,0), ctwa_last_at:iso(1,19,20) },
    { id:'wc4', tenant_id:TENANT, wa_id:'201001234504', customer_name:'نورهان سيد',
      customer_phone:'01001234504', last_message_at:iso(0,9,30), last_inbound_at:null,
      last_message_text:null, last_message_type:null, last_direction:null,
      unread_count:0, status:'open', labels:['تم الحل','مكتمل'], note:null, created_at:iso(0,9,30),
      ctwa_clid:null, ctwa_ad_id:null, ctwa_headline:null, ctwa_ad_body:null,
      ctwa_source_url:null, ctwa_source_type:null,
      ctwa_first_at:null, ctwa_last_at:null },
    // عدّاد الشكاوى (27 سبتمبر): واحدة قربت مهلتها (11 يوم) وواحدة عدّتها
    // بتاريخ تقريبي — عشان المالك يشوف البانر والـ«⚠️» على الـchip
    { id:'wc5', tenant_id:TENANT, wa_id:'201001234505', customer_name:'ريهام فتحي',
      customer_phone:'01001234505', last_message_at:iso(2,16,0), last_inbound_at:iso(2,16,0),
      last_message_text:'لسه مستنية الاستبدال', last_message_type:'text', last_direction:'in',
      unread_count:0, status:'open', labels:['مهم','شكوى'], note:null, created_at:iso(12,10,0),
      complaint_at:iso(11,10,0), complaint_at_estimated:false,
      ctwa_clid:null, ctwa_ad_id:null, ctwa_headline:null, ctwa_ad_body:null,
      ctwa_source_url:null, ctwa_source_type:null, ctwa_first_at:null, ctwa_last_at:null },
    { id:'wc6', tenant_id:TENANT, wa_id:'201001234506', customer_name:'إيمان خالد',
      customer_phone:'01001234506', last_message_at:iso(16,12,0), last_inbound_at:iso(16,12,0),
      last_message_text:'المنتج وصل مكسور', last_message_type:'text', last_direction:'in',
      unread_count:0, status:'open', labels:['شكوى'], note:null, created_at:iso(17,10,0),
      complaint_at:iso(16,12,0), complaint_at_estimated:true,
      ctwa_clid:null, ctwa_ad_id:null, ctwa_headline:null, ctwa_ad_body:null,
      ctwa_source_url:null, ctwa_source_type:null, ctwa_first_at:null, ctwa_last_at:null },
    // «🚩 تصعيد» (v86): محادثتين البوت وقف عندهم بالليل — طلب شراء بياناته كاملة + طلب استرجاع بعد رسالة الاعتذار
    { id:'wc7', tenant_id:TENANT, wa_id:'201001234507', customer_name:'سارة محمود',
      customer_phone:'01001234507', last_message_at:iso(0,2,14), last_inbound_at:iso(0,2,13),
      last_message_text:'تمام يا فندم، زميلي هيأكد الأوردر مع حضرتك', last_message_type:'text', last_direction:'out',
      unread_count:2, status:'open', labels:[], note:null, created_at:iso(0,2,5),
      ai_escalated_at:iso(0,2,14), ai_escalation_note:'🛒 طلب شراء — البيانات كاملة (منظم المطبخ مقاس 85)', ai_hold_at:null,
      ctwa_clid:null, ctwa_ad_id:null, ctwa_headline:null, ctwa_ad_body:null,
      ctwa_source_url:null, ctwa_source_type:null, ctwa_first_at:null, ctwa_last_at:null },
    { id:'wc8', tenant_id:TENANT, wa_id:'201001234508', customer_name:'أحمد علي',
      customer_phone:'01001234508', last_message_at:iso(0,1,41), last_inbound_at:iso(0,1,40),
      last_message_text:'معلش يا فندم، أنا المساعد الآلي لعتبة والنقطة دي محتاجة زميل مختص…', last_message_type:'text', last_direction:'out',
      unread_count:1, status:'open', labels:[], note:null, created_at:iso(3,15,0),
      ai_escalated_at:iso(0,1,41), ai_escalation_note:'العميل عايز يسترجع الأوردر — المنتج مش مناسب للمكان', ai_hold_at:iso(0,1,41),
      // طابور التصعيد (v89): المرة التانية — موظف رد امبارح والعميل رجع
      ai_esc_info:{ repeat:2, kind:'bot', prev:{ at:iso(1,15,20), kind:'staff_reply', by:'ebrahim', msg:'تمام يا فندم هنكلم حضرتك بخصوص الاسترجاع' } },
      ctwa_clid:null, ctwa_ad_id:null, ctwa_headline:null, ctwa_ad_body:null,
      ctwa_source_url:null, ctwa_source_type:null, ctwa_first_at:null, ctwa_last_at:null },
    // «🔁 رجعت تاني» (v89): موظف رد امبارح والعميلة كتبت بعدها بساعات — السيرفر رجّعها «تصعيد» لوحده (حتى بالنهار)
    { id:'wc9', tenant_id:TENANT, wa_id:'201001234509', customer_name:'منة الله رضا',
      customer_phone:'01001234509', last_message_at:iso(1,17,40), last_inbound_at:iso(1,17,40),
      last_message_text:'المندوب ماجاش لحد دلوقتي', last_message_type:'text', last_direction:'in',
      unread_count:1, status:'open', labels:[], note:null, created_at:iso(4,12,0),
      ai_escalated_at:iso(1,17,40), ai_escalation_note:'🔁 العميل كتب تاني بعد رد shekoz: «هنبعتلك المندوب بكرة إن شاء الله»', ai_hold_at:null,
      ai_esc_info:{ repeat:2, kind:'reopen', prev:{ at:iso(1,13,5), kind:'staff_reply', by:'shekoz', msg:'هنبعتلك المندوب بكرة إن شاء الله' } },
      ctwa_clid:null, ctwa_ad_id:null, ctwa_headline:null, ctwa_ad_body:null,
      ctwa_source_url:null, ctwa_source_type:null, ctwa_first_at:null, ctwa_last_at:null }
  ];
  // ردود جاهزة — واحد نصي وواحد بصور وواحد صور بس، عشان المالك يجرّب
  // الشكل التالت (اللي نصه فاضي) اللي شريحته بتقول «صور بس (N)».
  // ⚠️ المسارات وهمية والمعاينة بتخدم صورها من `PREVIEW_MEDIA` تحت —
  // من غيرها المصغّرات بتبان مكسورة والميزة تتقري «معطّلة».
  var QR_IMG1 = 'preview/quick-replies/kitchen-1.png';
  var QR_IMG2 = 'preview/quick-replies/kitchen-2.png';
  var WA_QR = [
    // qr1 من غير اسم عمداً — زي الـ4 ردود اللي على الحي (بيظهر أول كلامه + «بدون اسم» في النافذة)
    { id:'qr1', tenant_id:TENANT, title:null, body:'أهلاً بحضرتك 👋 تحت أمرك', media:[], sort:0 },
    // ai_notes (v85): «معلومات للـAI Agent بس» — بتبان في فورم التعديل وعلامة «🤖 معلومات» في القايمة، ومابتتبعتش للعميل
    { id:'qr2', tenant_id:TENANT, title:'منظم المطبخ', body:'دي صور المنتج — السعر 450ج والشحن مجاني',
      ai_notes:'الخامة حديد مجلفن ضد الصدأ · الوزن 5.5 كيلو · بييجي مفكك ومعاه كتالوج · أسود بس',
      media:[{ path:QR_IMG1, mime:'image/png', name:'kitchen-1.png' },
             { path:QR_IMG2, mime:'image/png', name:'kitchen-2.png' }], sort:1 },
    { id:'qr3', tenant_id:TENANT, title:'صور بس', body:'',
      media:[{ path:QR_IMG1, mime:'image/png', name:'kitchen-1.png' }], sort:2 }
  ];
  // صور المعاينة — SVG مرسوم inline عشان الملف يفضل مستقل من غير أصول خارجية
  function previewImg(label, color){
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240">' +
      '<rect width="240" height="240" fill="' + color + '"/>' +
      '<text x="120" y="128" font-family="sans-serif" font-size="20" fill="#fff" ' +
      'text-anchor="middle">' + label + '</text></svg>');
  }
  var PREVIEW_MEDIA = {};
  PREVIEW_MEDIA[QR_IMG1] = previewImg('صورة منتج 1', '#2563eb');
  PREVIEW_MEDIA[QR_IMG2] = previewImg('صورة منتج 2', '#7c3aed');

  var BOT = '🤖 AI Agent';
  var WA_MSGS = [
    // «تصعيد» (v86): ردود البوت بالليل — باسمه في الشات
    { id:'wm71', tenant_id:TENANT, conversation_id:'wc7', direction:'in', type:'text', body:'عايزة أطلب منظم المطبخ مقاس 85', is_read:false,
      created_at:iso(0,2,6), wa_timestamp:iso(0,2,6), status:null, wa_message_id:'wamid.p71' },
    { id:'wm72', tenant_id:TENANT, conversation_id:'wc7', direction:'out', type:'text', body:'تحت أمر حضرتك يا فندم، ممكن الاسم والعنوان بالتفصيل ورقم الموبايل؟', is_read:true,
      created_at:iso(0,2,7), wa_timestamp:iso(0,2,7), status:'read', wa_message_id:'wamid.p72', sent_by_name:BOT },
    { id:'wm73', tenant_id:TENANT, conversation_id:'wc7', direction:'in', type:'text', body:'سارة محمود — 12 شارع الطيران، مدينة نصر، القاهرة — 01001234507', is_read:false,
      created_at:iso(0,2,13), wa_timestamp:iso(0,2,13), status:null, wa_message_id:'wamid.p73' },
    { id:'wm74', tenant_id:TENANT, conversation_id:'wc7', direction:'out', type:'text', body:'تمام يا فندم، زميلي هيأكد الأوردر مع حضرتك', is_read:true,
      created_at:iso(0,2,14), wa_timestamp:iso(0,2,14), status:'delivered', wa_message_id:'wamid.p74', sent_by_name:BOT },
    { id:'wm81', tenant_id:TENANT, conversation_id:'wc8', direction:'in', type:'text', body:'عايز أرجّع الأوردر، المقاس طلع كبير على المكان', is_read:false,
      created_at:iso(0,1,40), wa_timestamp:iso(0,1,40), status:null, wa_message_id:'wamid.p81' },
    { id:'wm82', tenant_id:TENANT, conversation_id:'wc8', direction:'out', type:'text',
      body:'معلش يا فندم، أنا المساعد الآلي لعتبة والنقطة دي محتاجة زميل مختص يرد على حضرتك فيها. مواعيد الشغل من السبت للخميس من 12 الضهر لـ 7 مساءً، وهيتواصلوا مع حضرتك أول ما يبدأوا 🙏',
      is_read:true, created_at:iso(0,1,41), wa_timestamp:iso(0,1,41), status:'delivered', wa_message_id:'wamid.p82', sent_by_name:BOT },
    { id:'wm1', tenant_id:TENANT, conversation_id:'wc1', direction:'in', type:'text',
      body:'شفت الإعلان على فيسبوك', is_read:true, created_at:iso(0,13,38),
      wa_timestamp:iso(0,13,38), status:null, wa_message_id:'wamid.p1' },
    { id:'wm2', tenant_id:TENANT, conversation_id:'wc1', direction:'out', type:'text',
      body:'أهلاً بحضرتك 👋 تحت أمرك', is_read:true, created_at:iso(0,13,39),
      wa_timestamp:iso(0,13,39), status:'read', sent_by:'s2', sent_by_name:'سارة إبراهيم',
      wa_message_id:'wamid.p2' },
    { id:'wm3', tenant_id:TENANT, conversation_id:'wc1', direction:'in', type:'text',
      body:'الترولي ده متاح بكام؟', is_read:false, created_at:iso(0,13,40),
      wa_timestamp:iso(0,13,40), status:null, wa_message_id:'wamid.p3', reply_to_wa_id:'wamid.p2' },
    { id:'wm4', tenant_id:TENANT, conversation_id:'wc2', direction:'in', type:'text',
      body:'الأوردر وصل إمتى؟', is_read:true, created_at:iso(0,11,0),
      wa_timestamp:iso(0,11,0), status:null, wa_message_id:'wamid.p4' },
    { id:'wm5', tenant_id:TENANT, conversation_id:'wc2', direction:'out', type:'text',
      body:'تمام، مستنياه', is_read:true, created_at:iso(0,11,5),
      wa_timestamp:iso(0,11,5), status:'delivered', sent_by:'s3', sent_by_name:'عمر حسن',
      wa_message_id:'wamid.p5' },
    { id:'wm6', tenant_id:TENANT, conversation_id:'wc3', direction:'in', type:'text',
      body:'عايزة أطلب', is_read:true, created_at:iso(1,19,20),
      wa_timestamp:iso(1,19,20), status:null, wa_message_id:'wamid.p6' }
  ];

  var TABLES = {
    user_profiles: [{ id:UID, tenant_id:TENANT, role:'admin', active:true, full_name:'أدمن المعاينة', is_super_admin:false }],
    v_my_tenant: [{ id:TENANT, slug:'preview', store_name:'متجر المعاينة', active:true, plan:'payg',
      plan_expires_at:null, subscription_status:'active', grace_period_days:3, monthly_price:0,
      shipping_provider:'jt', created_at: iso(120, 10, 0),
      whatsapp_phone_id:'', whatsapp_token:'',
      telegram_chat_id:'', telegram_chat_id_set_at:null, error_notify_chat:'',
      whatsapp_confirmation_enabled:true,
      webhook_secret:'preview-webhook-secret', wa_webhook_secret:'preview-wa-secret',
      // قالب متابعة الأوردر — من غيره الزرار بيفضل على لينك واتساب القديم
      // في المعاينة والمالك مايشوفش الميزة الجديدة خالص
      wa_followup_template:'order_shipping_confirm_ar', wa_followup_lang:'ar_EG',
      wa_followup_body:'أهلاً {{1}}، بخصوص طلبك رقم {{2}}.\n\nحاولنا نتصل بحضرتك عشان نأكد شحن الطلب ومقدرناش نوصلك.\n\nالطلب: {{3}}\n\nردّ على الرسالة دي لو تحب نشحن الطلب أو تلغيه، وهنكمّل على طول.' }],
    tenant_subscription_state: [{ id:TENANT, computed_status:'active', days_remaining:null }],
    // نطاق J&T (صفوف المدن بس — area='') لنافذة «🚚 شحن J&T» في المعاينة (v80)
    jt_pca: [['القاهرة','القاهرة'],['القاهرة','مدينة نصر'],['القاهرة','حلوان'],['الجيزة','الجيزة'],['الجيزة','الدقي'],
             ['الإسكندرية','الإسكندرية'],['الإسكندرية','المنتزه'],['الدقهلية','المنصورة'],['الشرقية','الزقازيق']]
      .map(function(r, i){ return { id:i+1, prov:r[0], city:r[1], area:'' }; }),
    wallet_state: [{ tenant_id:TENANT, wallet_balance:340, overdraft_limit:0, available:340,
      orders_used_cycle:46, max_orders:null, orders_remaining:null, overage_debt:0,
      plan:'payg', plan_name:'الدفع مقابل الاستخدام', monthly_price:0, per_order_price:1.5,
      pricing_type:'payg', subscription_status:'active',
      cycle_started_at: iso(6,0,0), cycle_ends_at: iso(-24,0,0), is_lifetime:false, is_depleted:false }],
    upsell_events: (function(){
      var U=[]; var who=[['s2','سارة إبراهيم','percent',10],['s3','عمر حسن','fixed',25]];
      for(var i=0;i<9;i++){ var w=who[i%2]; var d=200+(i%4)*150;
        U.push({ id:'ue'+i, tenant_id:TENANT, order_id:'ord-'+i, user_id:w[0], user_name:w[1],
          before_total:500+i*50, after_total:500+i*50+d, delta:d, commission_type:w[2],
          commission_rate:w[3], commission_amount: w[2]==='percent'? Math.round(d*w[3]/100) : w[3],
          status:['pending','earned','earned','void'][i%4], resolved_at:null, created_at:iso(i%8,10,0) }); }
      return U;
    })(),
    // التسويات + أرصدة الموظفين — عشان المعاينة تعرض الميزة الجديدة كاملة
    commission_settlements: [
      { id:'st1', tenant_id:TENANT, user_id:'s2', user_name:'سارة إبراهيم', amount:40,
        kind:'settlement', reverses_id:null, note:'مرتب أغسطس', created_by_name:'أدمن المعاينة',
        created_at: iso(3,12,0) },
      { id:'st2', tenant_id:TENANT, user_id:'s3', user_name:'عمر حسن', amount:90,
        kind:'settlement', reverses_id:null, note:null, created_by_name:'أدمن المعاينة',
        created_at: iso(5,12,0) },
      { id:'st3', tenant_id:TENANT, user_id:'s3', user_name:'عمر حسن', amount:-25,
        kind:'reversal', reverses_id:'st2', note:'الأوردر رجع بعد الصرف',
        created_by_name:'أدمن المعاينة', created_at: iso(2,12,0) }
    ],
    v_commission_balances: [],   // بتتحسب تحت من الحركات والتسويات
    orders: ORDERS,
    v_stock_products: STOCK,
    stock_products: STOCK,
    stock_movements: MOVES,
    stock_receipts: RECEIPTS,
    wa_conversations: WA_CONVOS, wa_messages: WA_MSGS, wa_quick_replies: WA_QR,
    // قوالب «شات جديد» — من غير الصف ده الزرار مايبانش خالص في المعاينة
    // (الواجهة بتخفيه لما مفيش قالب مسجّل)، فالمالك مايقدرش يجرّب الميزة.
    wa_start_templates: [
      { id:'st1', tenant_id:TENANT, label:'بدء شات', template_name:'chat_start_ar',
        lang:'ar_EG', enabled:true, params:['عتبة دوت كوم'],
        body:'أهلاً حضرتك 👋\nدي رسالة من {{1}} بخصوص طلب حضرتك إننا نكلمك على واتساب.\nتقدر ترد على الرسالة دي وهنكمل معاك من هنا على طول.' }
    ],
    // 🔴 الإعلانين دول ليهم **نفس الكوبي** عمداً (زي `FOMO HOOK` و`realone`
    // على الحي) — عشان المعاينة تثبت إن الاسم هو اللي بيفرّق مش النص.
    ctwa_ads: [
      { tenant_id:TENANT, ad_id:'120212345678900123', ad_name:'KitchenOrganizer' },
      { tenant_id:TENANT, ad_id:'120298765432100987', ad_name:'FOMO HOOK' }
    ],
    plans: [], wallet_transactions: [], topup_requests: [], expenses: [],
    platform_settings: [{ key:'telegram_bot_username', value:'sahl_operations_bot' },
                        { key:'vfcash_number', value:'01000000000' }]
  };

  // الأرصدة بتتحسب من الحركات والتسويات — مش أرقام مكتوبة بالإيد،
  // عشان لو المعاينة اتغيّرت داتاها الكروت تفضل متسقة مع الجداول.
  (function(){
    var by = {};
    TABLES.upsell_events.forEach(function(e){
      var b = by[e.user_id] || (by[e.user_id] = { user_id:e.user_id, user_name:e.user_name,
        events_count:0, pending_total:0, earned_total:0, void_total:0,
        settled_total:0, settlements_count:0, outstanding:0 });
      b.events_count++;
      if(e.status === 'pending') b.pending_total += Number(e.commission_amount||0);
      else if(e.status === 'earned') b.earned_total += Number(e.commission_amount||0);
      else b.void_total += Number(e.commission_amount||0);
    });
    TABLES.commission_settlements.forEach(function(x){
      var b = by[x.user_id] || (by[x.user_id] = { user_id:x.user_id, user_name:x.user_name,
        events_count:0, pending_total:0, earned_total:0, void_total:0,
        settled_total:0, settlements_count:0, outstanding:0 });
      b.settled_total += Number(x.amount||0);
      b.settlements_count++;
    });
    TABLES.v_commission_balances = Object.keys(by).map(function(k){
      var b = by[k]; b.outstanding = b.earned_total - b.settled_total; return b;
    });
  })();

  // ══ سكانر المخزن (14 أكتوبر): 6 طرود تجريبية بكل الحالات — عشان المالك يجرّب الصفحة قبل الرفع.
  // اكتب الكود في الخانة واضغط Enter (أو اضغط على طرد من القايمة): ...001 عادي · ...002 ملغي · ...003 مرتجع
  // · ...004 متسلّم · ...005 طالب إلغاء · ...006 J&T استلمته (بيسأل) · ...007 مرتجع J&T قفلته ومحدش سجّله («ناقص»).
  // وضع التجربة شغّال لحد «▶️ شغّل السكانر» (تاب «⚙️ التشغيل») — بعدها الكارت بيقول «حالة الأوردر بقت …».
  var WH = { enabled:false, baseline:null, hold:true, scans:[], seq:100, st:{}, aliases:{}, aliasProps:{}, cnt:null, unk:{} };
  TABLES.stock_counts = [];
  // (v78) أصوات السكانر: wh_config.sounds — الرفع في المعاينة بيتحفظ في الذاكرة بس (بيضيع مع الريفريش)
  TABLES.wh_config = [{ tenant_id:TENANT, sounds:{} }];
  // (v78) بوليصة J&T مش في سهل: أي JEG تاني غير الـ7 (مثلاً JEG000700000099) = «🚨 مش متسجلة» → «📥 سجّل المنتج اللي رجع»
  var WH_DEMO = [
    { t:'JEG000700000001', uid:'18201', n:'منى',  items:'منظم المطبخ المتكامل', pid:'prd-1', qty:1, kind:'new' },
    { t:'JEG000700000002', uid:'18202', n:'سارة', items:'ترولي 2 دور ب ترابيزة خشب ايكيا', pid:'prd-0', qty:1, kind:'cancelled' },
    { t:'JEG000700000003', uid:'18203', n:'هدى',  items:'منظم المطبخ المتكامل ×2', pid:'prd-1', qty:2, kind:'returned' },
    { t:'JEG000700000004', uid:'18204', n:'نورهان', items:'منظم المطبخ المتكامل', pid:'prd-1', qty:1, kind:'delivered' },
    { t:'JEG000700000005', uid:'18205', n:'ياسمين', items:'منظم المطبخ المتكامل', pid:'prd-1', qty:1, kind:'cancel_req' },
    { t:'JEG000700000006', uid:'18206', n:'منى',  items:'منظم المطبخ المتكامل', pid:'prd-1', qty:1, kind:'with_jt' },
    { t:'JEG000700000007', uid:'18207', n:'رحاب', items:'ترولي 2 دور ب ترابيزة خشب ايكيا', pid:'prd-0', qty:1, kind:'returned' }
  ];
  var WH_ST0 = { 'new':'BOSTA AUTO', cancelled:'cancelled', returned:'Returned to business', delivered:'Delivered', cancel_req:'BOSTA AUTO', with_jt:'In transit between Hubs' };
  function whStock(id){ for(var i = 0; i < STOCK.length; i++) if(STOCK[i].id === id) return STOCK[i]; return null; }
  function whBrief(d){ return { id:'wh-'+d.uid, uid:d.uid, first_name:d.n, status:'BOSTA AUTO', tracking_no:d.t, pieces:d.qty, items:[{ text:d.items.replace(/ ×\d+$/, ''), qty:d.qty }] }; }
  function whLines(d, dir){
    var p = whStock(d.pid), after = p ? (p.current_qty || 0) + (dir === 'in' ? d.qty : -d.qty) : null;
    if(p && WH.enabled) p.current_qty = after;
    return [{ text:d.items.replace(/ ×\d+$/, ''), qty:d.qty, dir:dir, state:'posted', matched_by:'exact', product_id:d.pid, product_name:p ? p.name : '', qty_after:after }];
  }
  function whScan(a){
    var raw = String((a && a.p_code) || ''), m = raw.toUpperCase().match(/([JU]EG\d{12})/);
    var res;
    var dg = raw.replace(/\D/g, '');
    if(!m) res = { ok:true, code: /^\d{8,10}$/.test(dg) && dg === raw ? 'legacy_code' : (/^\d{12,14}$/.test(dg) && dg === raw ? 'product_barcode' : 'bad_code'), tone:'stop', applied:false };
    else {
      var d = null; for(var i = 0; i < WH_DEMO.length; i++) if(WH_DEMO[i].t === m[1]) d = WH_DEMO[i];
      if(!d && WH.unk[m[1]] && !WH.unk[m[1]].reversed){ var u0 = WH.unk[m[1]];
        res = { ok:true, code:'unknown_already_in', tone:'dup', applied:false, tracking_no:m[1], prev:{ scan_id:u0.id, at:u0.at, by:u0.by }, lines:u0.lines }; }
      else if(!d) res = { ok:true, code:'not_found', tone:'stop', applied:false, tracking_no:m[1] };
      else {
        var st = WH.st[d.t] || (WH.st[d.t] = {}), f = a.p_force;
        var base = { ok:true, order:whBrief(d), lines:[], warnings:[], options:[], applied:false, dir:null };
        if(d.kind === 'delivered') res = Object.assign(base, { code:'blocked_delivered', tone:'stop' });
        else if(d.kind === 'returned' || f === 'in'){
          if(st.in) res = Object.assign(base, { code:'already_in', tone:'dup', prev:st.in });
          else {
            // «مرتجع مضروب» بس لو J&T قالت إنه راجع — F9 على طرد رايح (006) = الحالة زي ما هي وتنبيه (زي السيرفر)
            var retEv = d.kind === 'returned';
            res = Object.assign(base, { code: retEv ? 'in_ok_precount' : 'in_ok', tone: retEv ? 'in' : 'warn', applied:true, dir:'in', lines:whLines(d, 'in') });
            if(retEv){ res.status_from = st.status || WH_ST0[d.kind]; res.status_to = 'Returned to business2'; }
            else res.warnings = ['no_return_signal'];
            // 007 = J&T قفلته قبل التشغيل ومحدش سجّله («ناقص») — بيتضاف وبينبّه
            if(d.t === 'JEG000700000007'){ res.warnings = ['unregistered_before_start']; res.tone = 'warn'; }
            if(WH.enabled){ st.in = { at:new Date().toISOString(), by:'أدمن المعاينة' }; if(res.status_to) st.status = 'Returned to business2'; }
          }
        }
        else if(d.kind === 'with_jt' && f !== 'out') res = Object.assign(base, { code:'with_jt_confirm', tone:'warn', options:['in','out'] });
        else if(d.kind === 'cancelled') res = Object.assign(base, { code:'blocked_cancelled', tone:'stop' });
        else if(d.kind === 'cancel_req' && f !== 'ship_anyway') res = Object.assign(base, { code:'blocked_cancel_requested', tone:'stop' });
        else if(st.out) res = Object.assign(base, { code:'already_out', tone:'dup', prev:st.out });
        else {
          res = Object.assign(base, { code: d.kind === 'with_jt' ? 'out_ok' : 'out_ok', tone:'ok', applied:true, dir:'out', lines:whLines(d, 'out') });
          if(d.kind === 'with_jt') res.warnings = ['late'];
          // الحالة بتبقى «اوردر اتضرب» من حالة الشحن الأولى بس (J&T حرّكته = حالتها هي الأحدث) — زي السيرفر
          else { res.status_from = st.status || WH_ST0[d.kind]; res.status_to = 'BOSTA2'; }
          if(WH.enabled){ st.out = { at:new Date().toISOString(), by:'أدمن المعاينة' }; if(res.status_to) st.status = 'BOSTA2'; }
        }
      }
    }
    res.scan_id = ++WH.seq; res.dry = !WH.enabled; res.by = 'أدمن المعاينة';
    if(WH.enabled) WH.scans.unshift({ id:res.scan_id, code:res.code, dir:res.dir, at:new Date().toISOString(), by:'أدمن المعاينة',
      t:(res.order && res.order.tracking_no) || res.tracking_no || null, uid:res.order && res.order.uid, applied:!!res.applied, reversed:false, tone:res.tone, mine:true });
    return res;
  }
  function whBoardData(){
    var notScanned = [], pile = [];
    WH_DEMO.forEach(function(d){
      var st = WH.st[d.t] || {};
      if(d.kind === 'new' && !st.out) notScanned.push({ t:d.t, uid:d.uid, n:d.n, items:d.items, printed:iso(0, 9, 10), created:iso(0, 8, 0), old:false });
      if(st.out && !st.in) pile.push({ t:d.t, uid:d.uid, items:d.items, at:st.out.at, by:st.out.by, stale:false });
    });
    var courier = [{ t:'JEG000700000003', uid:'18203', items:'منظم المطبخ المتكامل ×2', at:iso(0, 10, 30), done: !!(WH.st.JEG000700000003 || {}).in }];
    var unm = 0;
    // لوحة المرتجعات (wh_board.returns) — نفس صفحة n8n: مع المندوب · J&T قفلت النهارده · اتسجل النهارده · ناقص · في الطريق
    var s3 = WH.st.JEG000700000003 || {}, s7 = WH.st.JEG000700000007 || {};
    var rCourier = [{ t:'JEG000700000003', uid:'18203', items:'منظم المطبخ المتكامل ×2', q:2, cod:2150, at:iso(0, 10, 30), done:!!s3.in, sc:s3.in ? s3.in.at : null },
                    { t:'JEG000553100142', uid:'18142', items:'رف الميكروويف', q:1, cod:695, at:iso(0, 10, 30), done:false, sc:null }];
    var rMissing = s7.in ? [] : [{ t:'JEG000700000007', uid:'18207', items:'ترولي 2 دور ب ترابيزة خشب ايكيا', q:1, cod:1450, at:iso(0, 9, 15), fresh:false }];
    var rScanned = [];
    if(s3.in) rScanned.push({ t:'JEG000700000003', uid:'18203', items:'منظم المطبخ المتكامل ×2', q:2, at:s3.in.at, by:s3.in.by });
    if(s7.in) rScanned.push({ t:'JEG000700000007', uid:'18207', items:'ترولي 2 دور ب ترابيزة خشب ايكيا', q:1, at:s7.in.at, by:s7.in.by });
    var rTransit = [{ t:'JEG000553100150', uid:'18150', items:'تيربو بريمو', q:1, at:iso(1, 16, 0), s:'بين الفروع' },
                    { t:'JEG000553100151', uid:'18151', items:'استاند امريكانا', q:1, at:iso(0, 8, 20), s:'بدأ المرتجع' }];
    var returns = { counts:{ courier:rCourier.length, courier_done:rCourier.filter(function(x){ return x.done; }).length, closed_today:1 + (s7.in ? 0 : 0),
                             scanned_today:rScanned.length, missing:rMissing.length, missing_old:rMissing.length, transit:rTransit.length, n8n_only:0 },
                    courier:rCourier, missing:rMissing, scanned:rScanned, transit:rTransit };
    return { ok:true, enabled:WH.enabled, baseline_at:WH.baseline, hold_cancel_requested:WH.hold, is_admin:true, returns:returns,
      counts:{ not_scanned:notScanned.length, not_scanned_old:0, pile:pile.length, pull:0, leak:0, leak_cancelled:0, stale_pile:0,
        courier:courier.length, courier_scanned: courier[0].done ? 1 : 0, closed_unscanned:0, in_delivered:0,
        out_today: WH.scans.filter(function(x){ return x.applied && x.dir === 'out' && !x.reversed; }).length,
        in_today: WH.scans.filter(function(x){ return x.applied && x.dir === 'in' && !x.reversed; }).length,
        unmatched_lines:unm, negative_products:0 },
      lists:{ not_scanned:notScanned, pile:pile, pull:[], leak:[], in_delivered:[], courier:courier, closed_unscanned:[], today:WH.scans.slice(0, 200) } };
  }
  function whRpc(name, a){
    if(name === 'wh_scan') return whScan(a || {});
    if(name === 'wh_board') return whBoardData();
    if(name === 'wh_lookup'){
      var q = String((a && a.p_q) || '').toUpperCase().replace(/\s/g, '');
      // آخر 4–5 أرقام = البوليصة كمان (مش رقم الأوردر بس) · المرتجع اللي لسه ماتضربش فوق — زي السيرفر
      var rows = WH_DEMO.filter(function(d){ return d.uid === q || (q.length >= 4 && d.t.slice(-q.length) === q); })
        .map(function(d){ var st = WH.st[d.t] || {}; return { tracking_no:d.t, uid:d.uid, status:st.status || WH_ST0[d.kind], first_name:d.n, items:d.items,
          out_at:st.out ? st.out.at : null, in_at:st.in ? st.in.at : null, open_return: d.kind === 'returned' && !st.in }; })
        .sort(function(x, y){ return (y.open_return ? 1 : 0) - (x.open_return ? 1 : 0); }).slice(0, 6);
      return { ok:true, code:'ok', rows:rows };
    }
    if(name === 'wh_scan_undo'){
      var s0 = null; WH.scans.forEach(function(x){ if(x.id === (a && a.p_scan_id)) s0 = x; });
      if(!s0) return { ok:false, code: WH.enabled ? 'not_found' : 'nothing_applied', tone:'stop' };
      s0.reversed = true;
      var dd = null; WH_DEMO.forEach(function(d){ if(d.t === s0.t) dd = d; });
      if(dd){ var p = whStock(dd.pid); if(p) p.current_qty += (s0.dir === 'out' ? dd.qty : -dd.qty); var st2 = WH.st[dd.t] || {}; if(s0.dir === 'out') st2.out = null; else st2.in = null; }
      return { ok:true, code:'undone', tone:'warn', applied:true, scan_id:++WH.seq };
    }
    if(name === 'wh_scan_order') return { ok:true, code:'leak_dismissed', tone:'ok', applied:true, dry:!WH.enabled };
    if(name === 'wh_unknown_in'){
      var uc = String((a && a.p_code) || '').toUpperCase(), items = (a && a.p_items) || [];
      if(WH.unk[uc] && !WH.unk[uc].reversed){ var ux = WH.unk[uc]; return { ok:true, code:'unknown_already_in', tone:'dup', applied:false, tracking_no:uc, prev:{ scan_id:ux.id, at:ux.at, by:ux.by }, lines:ux.lines }; }
      var ul = items.map(function(it){ var p = whStock(it.product_id), after = p ? (p.current_qty || 0) + it.qty : null; if(p && WH.enabled) p.current_qty = after;
        return { text:p ? p.name : '', qty:it.qty, dir:'in', state:'posted', matched_by: p && p.parent_id == null && STOCK.some(function(k){ return k.parent_id === p.id; }) ? 'unallocated' : 'manual', product_id:it.product_id, product_name:p ? p.name : '', qty_after:after }; });
      var uid0 = ++WH.seq, uat = new Date().toISOString();
      if(WH.enabled){
        WH.unk[uc] = { id:uid0, t:uc, at:uat, by:'أدمن المعاينة', note:null, lines:ul, reversed:false, mine:true, items:items };
        WH.scans.unshift({ id:uid0, code:'unknown_in', dir:'in', at:uat, by:'أدمن المعاينة', t:uc, applied:true, reversed:false, tone:'in', mine:true });
      }
      return { ok:true, code:'unknown_in', tone:'in', applied:true, dir:'in', scan_id:uid0, tracking_no:uc, lines:ul, warnings:[], by:'أدمن المعاينة', dry:!WH.enabled };
    }
    if(name === 'wh_unknown_list'){
      return { ok:true, rows:Object.keys(WH.unk).map(function(k){ var x = WH.unk[k]; return { id:x.id, t:x.t, at:x.at, by:x.by, note:x.note, lines:x.lines, reversed:x.reversed, reversed_by:x.reversed_by || null, mine:true }; })
        .sort(function(x, y){ return y.id - x.id; }) };
    }
    if(name === 'wh_unknown_undo'){
      var uu = null; Object.keys(WH.unk).forEach(function(k){ if(WH.unk[k].id === (a && a.p_scan_id)) uu = WH.unk[k]; });
      if(!uu) return { ok:false, code:'not_found', tone:'stop' };
      if(uu.reversed) return { ok:false, code:'already_reversed', tone:'dup' };
      uu.reversed = true; uu.reversed_by = 'أدمن المعاينة';
      uu.items.forEach(function(it){ var p = whStock(it.product_id); if(p) p.current_qty -= it.qty; });
      WH.scans.forEach(function(x){ if(x.id === uu.id) x.reversed = true; });
      return { ok:true, code:'undone', tone:'warn', applied:true, scan_id:++WH.seq };
    }
    if(name === 'wh_sounds_set'){
      var cur = TABLES.wh_config[0].sounds, pp2 = (a && a.p) || {};
      Object.keys(pp2).forEach(function(k){ if(pp2[k] == null) delete cur[k]; else cur[k] = Object.assign({}, pp2[k], { at:new Date().toISOString(), by:'أدمن المعاينة' }); });
      return { ok:true, sounds:JSON.parse(JSON.stringify(cur)) };
    }
    if(name === 'wh_items_unmapped'){
      var prods = STOCK.map(function(p){ return { id:p.id, name:p.name, parent_id:p.parent_id, label:p.variant_label, qty:p.current_qty, active:true }; });
      var row = function(sample, props, st, mb, pid, n){ var pr = pid ? whStock(pid) : null;
        return { item_key:sample, props_key:props, var_key:props, sample:sample, orders:n, pieces:n + 2, state:st, matched_by:mb,
                 product_id:pid, product_name:pr ? pr.name : null, alias_item:WH.aliases[sample] || null, alias_item_ignore:false, alias_props:null, alias_props_ignore:null }; };
      return { ok:true, products:prods, rows:[
        WH.aliases['ترولي 3 دور ايكيا'] ? row('ترولي 3 دور ايكيا', '', 'posted', 'alias_item', WH.aliases['ترولي 3 دور ايكيا'], 61) : row('ترولي 3 دور ايكيا', '', 'unmatched', null, null, 61),
        row('ترولي 2 دور ب ترابيزة خشب ايكيا', 'اسود', 'posted', 'child_label', 'prd-0-v0', 44),
        row('ترولي 2 دور ب ترابيزة خشب ايكيا', 'بيج', 'posted', 'unallocated', 'prd-0', 9),
        row('منظم المطبخ المتكامل', '', 'posted', 'exact', 'prd-1', 120),
        (function(){ var ap = WH.aliasProps['منظم المطبخ المتكامل|مقاس 65 عرض'];
          var x = row('منظم المطبخ المتكامل', 'مقاس 65 عرض', 'posted', ap ? 'alias' : 'exact', ap || 'prd-1', 42);
          x.sibling = !ap; x.alias_props = ap || null; return x; })(),
        WH.aliases['هدية'] === 'ignore' ? row('هدية', '', 'ignored', 'alias_item', null, 7) : row('هدية', '', 'unmatched', null, null, 7)
      ]};
    }
    if(name === 'wh_alias_set'){
      if(a.p_props_key) WH.aliasProps[a.p_item_key + '|' + a.p_props_key] = a.p_ignore ? null : a.p_product_id;
      else WH.aliases[a.p_item_key] = a.p_ignore ? 'ignore' : a.p_product_id;
      return { ok:true, code:'ok', reposted:0, superseded:0, voided:0 };
    }
    // فحص ما قبل التشغيل — نفس أسامي السيرفر (wh_start_check)
    if(name === 'wh_start_check'){
      var un = (WH.aliases['ترولي 3 دور ايكيا'] ? 0 : 1) + (WH.aliases['هدية'] ? 0 : 1);
      var rv = WH.aliasProps['منظم المطبخ المتكامل|مقاس 65 عرض'] ? 0 : 1;
      var miss = (WH.st.JEG000700000007 || {}).in ? 0 : 1;
      return { ok:true, code:'ok', has_issues: !!(un || rv || miss),
        unmatched:{ n:un, pieces:un ? 72 : 0, top: un ? ['ترولي 3 دور ايكيا'] : [] },
        review:{ n:rv, pieces:rv ? 44 : 0, top: rv ? ['منظم المطبخ المتكامل · مقاس 65 عرض'] : [] },
        missing_returns:miss, families:[], gap:{ since:null, pickups:0, returns:0 } };
    }
    if(name === 'wh_product_pile'){
      if(!WH.baseline) return { ok:true, code:'not_started', pile:0, ret:0 };
      var n = 0; WH_DEMO.forEach(function(d){ var st = WH.st[d.t] || {}; if(d.pid === (a && a.p_product_id) && st.out && !st.in) n += d.qty; });
      return { ok:true, code:'ok', pile:n, ret:0, baseline_at:WH.baseline };
    }
    if(name === 'wh_repost_unmatched') return { ok:true, code:'ok', reposted:0, superseded:0, voided:0 };
    if(name === 'wh_count_open'){
      var open = TABLES.stock_counts.filter(function(c){ return !c.applied_at && !c.cancelled_at; })[0];
      if(open) return { ok:true, code:'count_open_exists', count_id:open.id };
      var c = { id:TABLES.stock_counts.length + 1, tenant_id:TENANT, opened_at:new Date().toISOString(), opened_by_name:'أدمن المعاينة', note:null, applied_at:null, applied_by_name:null, go_live:false, cancelled_at:null };
      TABLES.stock_counts.unshift(c);
      return { ok:true, code:'ok', count_id:c.id, opened_at:c.opened_at };
    }
    if(name === 'wh_count_cancel'){ TABLES.stock_counts.forEach(function(c){ if(c.id === a.p_count_id) c.cancelled_at = new Date().toISOString(); }); return { ok:true, code:'ok' }; }
    if(name === 'wh_count_apply'){
      var cc = null; TABLES.stock_counts.forEach(function(c){ if(c.id === a.p_count_id) cc = c; });
      if(!cc) return { ok:false, code:'not_found' };
      var changed = 0, oo2 = WH.cntOpts || { moved:{}, ret:{} };
      var need = (a.p_counts || []).filter(function(e){ return (e.product_id === 'prd-1' && !oo2.moved['prd-1']) || (e.product_id === 'prd-0-v0' && !oo2.ret['prd-0-v0']); });
      if(need.length) return { ok:false, code:'pile_questions', products:need.map(function(e){ return e.product_id; }) };
      var pq = { 'prd-1': 1 + ((oo2.moved['prd-1'] || {}).v === 'counted' ? 1 : 0), 'prd-0-v0': (oo2.ret['prd-0-v0'] || {}).v === 'counted' ? 1 : 0 };
      (a.p_counts || []).forEach(function(e){ var p = whStock(e.product_id), t = e.counted - (pq[e.product_id] || 0); if(p && p.current_qty !== t){ p.current_qty = t; changed++; } });
      WH.cntOpts = null;
      cc.applied_at = new Date().toISOString(); cc.applied_by_name = 'أدمن المعاينة'; cc.go_live = !!a.p_go_live;
      if(a.p_go_live){ WH.enabled = true; WH.baseline = cc.opened_at; }
      return { ok:true, code:'ok', count_id:cc.id, changed:changed, go_live:!!a.p_go_live, baseline_at:a.p_go_live ? cc.opened_at : null };
    }
    // معاينة الجرد: «منظم المطبخ المتكامل» عليه طرد في الكومة + طرد المندوب أخده وانت بتعدّ · «ترولي 2 دور — اسود»
    // عليه مرتجع J&T سلّمه ومحدش ضربه — الإجابة لكل منتج (wh_count_opts) زي السيرفر بالظبط
    if(name === 'wh_count_pile'){
      var op = TABLES.stock_counts.filter(function(c){ return !c.applied_at && !c.cancelled_at; })[0];
      if(!op) return { ok:true, count_id:null, opts:{}, pile:[], pile_orders:0, moved_orders:0, ret_orders:0, moved_need:0, ret_need:0 };
      var oo = WH.cntOpts || { moved:{}, ret:{} };
      var ans = function(k, pid, id){ var x = oo[k][pid]; return x && x.ids.indexOf(id) >= 0 ? x.v : null; };
      return { ok:true, count_id:op.id, opts:oo, pile_orders:1, moved_orders:1, ret_orders:1, pile:[
        { product_id:'prd-1', pile:1, moved:1, moved_leak:0, ret:0, moved_ids:['o-prev-m1'], ret_ids:[],
          moved_ans:ans('moved', 'prd-1', 'o-prev-m1'), moved_by:'أدمن المعاينة', moved_need:!ans('moved', 'prd-1', 'o-prev-m1'),
          ret_ans:null, ret_need:false, moved_list:[{ uid:'17990', t:'00000990', leak:false }], ret_list:[], pile_list:[{ uid:'17989', t:'00000989' }] },
        { product_id:'prd-0-v0', pile:0, moved:0, moved_leak:0, ret:1, moved_ids:[], ret_ids:['o-prev-r1'],
          moved_ans:null, moved_need:false, ret_ans:ans('ret', 'prd-0-v0', 'o-prev-r1'), ret_by:'أدمن المعاينة',
          ret_need:!ans('ret', 'prd-0-v0', 'o-prev-r1'), moved_list:[], ret_list:[{ uid:'17991', t:'00000991' }], pile_list:[] }] };
    }
    if(name === 'wh_count_opts'){
      WH.cntOpts = WH.cntOpts || { moved:{}, ret:{} };
      var po = (a && a.p_opts) || {};
      ['moved', 'ret'].forEach(function(k){ Object.keys(po[k] || {}).forEach(function(pid){ WH.cntOpts[k][pid] = { v:po[k][pid].v, ids:(po[k][pid].ids || []).slice() }; }); });
      return { ok:true, code:'ok', opts:WH.cntOpts };
    }
    if(name === 'wh_config_set'){
      var pp = (a && a.p) || {};
      if(pp.enabled === true && !WH.baseline && !pp.start) return { ok:false, code:'needs_start' };
      if(pp.enabled === true && !WH.baseline && !pp.force){ var ck = whRpc('wh_start_check', {}); if(ck.has_issues) return { ok:false, code:'needs_confirm', check:ck }; }
      if(pp.enabled === true && !WH.baseline) WH.baseline = new Date().toISOString();
      if(pp.enabled != null) WH.enabled = !!pp.enabled;
      if(pp.hold_cancel_requested != null) WH.hold = !!pp.hold_cancel_requested;
      return { ok:true, code:'ok', enabled:WH.enabled, hold_cancel_requested:WH.hold, baseline_at:WH.baseline };
    }
    if(name === 'wh_stock_adjust'){
      var p3 = whStock(a.p_product_id);
      if(p3 && a.p_expected_qty != null && Number(p3.current_qty || 0) !== Number(a.p_expected_qty)) return { ok:false, code:'stale', qty:Number(p3.current_qty || 0) };
      if(p3) p3.current_qty = a.p_new_qty; return { ok:true, code:'ok', qty:a.p_new_qty };
    }
    return null;
  }

  // ══ رسالة «المندوب في الطريق» (11 أكتوبر — wa-ofd-notify): أوردرين J&T في المعاينة —
  // ord-8 خرج مرتين بمندوبين مختلفين (الرسالة 2 · اتقرت) · ord-9 الرسالة ماتبعتتش (رقم مش على واتساب — الأدمن بس بيشوفه)
  var OFD_SENDS = [], OFD_MSGS = [];
  (function(){
    var by = function(id){ for(var k = 0; k < ORDERS.length; k++) if(ORDERS[k].id === id) return ORDERS[k]; return null; };
    var o8 = by('ord-8'), o9 = by('ord-9');
    if(o8){ o8.shipping_carrier = 'jt'; o8.tracking_no = 'JEG000541470008'; o8.carrier_status_raw = 'Delivery scan'; o8.carrier_status_code = '94'; o8.carrier_status_at = iso(0, 11, 40); }
    if(o9){ o9.shipping_carrier = 'jt'; o9.tracking_no = 'JEG000541470009'; o9.carrier_status_raw = 'Delivery scan'; o9.carrier_status_code = '94'; o9.carrier_status_at = iso(0, 10, 5); }
    OFD_SENDS.push(
      { id: 1, tenant_id: TENANT, order_id: 'ord-8', status: 'sent', courier_name: 'Sherif Ashraf Ismail', courier_phone: '01000000011',
        scan_at: iso(1, 10, 30), sent_at: iso(1, 10, 32), dispatched_at: iso(1, 10, 32), updated_at: iso(1, 10, 32), created_at: iso(1, 10, 32),
        wa_message_id: 'wamid.ofd1', error_code: null, error_detail: null, attempts: 1 },
      { id: 2, tenant_id: TENANT, order_id: 'ord-8', status: 'sent', courier_name: 'Mahmoud Goma Al Sayed', courier_phone: '01200000022',
        scan_at: iso(0, 11, 40), sent_at: iso(0, 11, 41), dispatched_at: iso(0, 11, 41), updated_at: iso(0, 11, 41), created_at: iso(0, 11, 41),
        wa_message_id: 'wamid.ofd2', error_code: null, error_detail: null, attempts: 1 },
      { id: 3, tenant_id: TENANT, order_id: 'ord-9', status: 'failed_permanent', courier_name: 'Ali Hassan', courier_phone: '01100000033',
        scan_at: iso(0, 10, 5), sent_at: null, dispatched_at: iso(0, 10, 6), updated_at: iso(0, 10, 6), created_at: iso(0, 10, 6),
        wa_message_id: null, error_code: '131026', error_detail: 'Message undeliverable', attempts: 1 });
    OFD_MSGS.push({ wa_message_id: 'wamid.ofd1', status: 'delivered' }, { wa_message_id: 'wamid.ofd2', status: 'read' });
    // (بعد تعريف TABLES — الـIIFE ده تحته في الملف)
    TABLES.wa_ofd_sends = OFD_SENDS;
    // كارت «رد مقترح» من الـAI Agent (v84) — مسودة على آخر رسالة في محادثتين (إجابة + تصعيد بملاحظة)
    TABLES.wa_ai_drafts = [
      { id:'aid1', tenant_id:TENANT, conversation_id:'wc1', trigger_message_id:'wm3', behavior:'answer', intent:'سؤال عن السعر',
        body:'الترولي متاح يا فندم بـ 1349 جنيه والشحن مجاني، والتوصيل من 24 إلى 48 ساعة إن شاء الله 🌷',
        media:{ card:{ quick_reply_id:'qr2', title:'منظم المطبخ' }, note:null }, status:'pending', error:null, created_at:iso(0,13,41) },
      { id:'aid2', tenant_id:TENANT, conversation_id:'wc3', trigger_message_id:'wm6', behavior:'clarify', intent:'عايزة تطلب',
        body:'تحت أمرك يا فندم 🌷 حضرتك حابة تطلبي أنهي منتج؟',
        media:{ card:null, note:'العميلة ماقالتش المنتج — اسألها الأول' }, status:'pending', error:null, created_at:iso(1,19,21) }
    ];
    // زرار البوت (v86): مقفول (بيقترح بس) — المالك يجرّب يشغّله ويقفله من الشريط فوق قايمة المحادثات
    // + الجدول (v88): بيشتغل 7م وبيقفل 11ص والجمعة طول اليوم — وقت الشغل اللي «متأخرة» بتتحسب بيه (v89) = 11ص → 7م
    TABLES.ai_settings = [{ tenant_id:TENANT, mode:'shadow', idle_mode:'shadow', auto_changed_at:null, auto_changed_by_name:null,
      schedule_on:true, schedule_start:'19:00:00', schedule_end:'11:00:00', schedule_full_dows:[5], dev_mode:false, dev_wa_ids:['201050005219'] }];
    TABLES.wa_messages = TABLES.wa_messages.concat(OFD_MSGS);
  })();

  // ══ استثناءات الشحن (8 أكتوبر) — صفوف بشكل v_jt_issues بالحرف (الفيو بيحسب `attempt`
  // وبيجيب بيانات العميل من الأوردر على السيرفر — هنا بنبنيها من أوردرات المعاينة نفسها).
  // فيها: مفتوح · محاولتين على نفس الشحنة · FAKE UPDATE · اتسلمت بعد الاستثناء · راجعة ·
  // رجوع من غير سبب · غلطة J&T — عشان كل حتة في التاب تبان للمالك.
  (function(){
    var H = 3600000, D = 86400000, now = Date.now();
    var ago = function(ms){ return new Date(now - ms).toISOString(); };
    var past = new Date(now - 2 * D).toISOString().replace(/\.\d+Z$/, 'Z');
    var J = [];
    function add(oi, o){
      var od = ORDERS[oi];
      var r = Object.assign({
        id: J.length + 1, tenant_id: TENANT, order_id: od.id, kind: 'exception', attempt: 1,
        reason_code: '202', reason_en: 'No Answer or Phone Switched Off', reason_ar: 'العميل مش بيرد أو تليفونه مقفول',
        courier_note: null, branch: 'Maadi DP', branch_phone: '0225252525', courier_name: 'أحمد فؤاد', courier_phone: '01020304050',
        photo_url: null, verdict: null, staff_note: null, staff_updated_at: null, verdict_by_name: null,
        outcome: null, outcome_at: null,
        order_uid: od.order_uid, customer_name: od.customer_name, phone: od.phone, alt_phone: od.alt_phone, city: od.city,
        address: od.address, ship_prov: null, ship_city: null, ship_area: null, product_name: od.product_name,
        total_cost: od.total_cost, jt_cod_amount: od.total_cost, order_status: 'Exception',
        verdict_by: null, staff_rev: o && o.verdict ? 1 : 0, reviewed_rev: null, review_state: null, review_note: null,
        reviewed_at: null, reviewed_by_name: null
      }, o);
      r.updated_at = r.reviewed_at || r.staff_updated_at || r.event_at;
      if(r.verdict && !r.verdict_set_by_name){ r.verdict_set_by_name = r.verdict_by_name; r.verdict_set_at = r.staff_updated_at; }
      // وقت البلاغ (زي migration jt_issues_report_times) · بداية المرتجع = وقت النتيجة لو راجعة/رجعت
      if(r.reported_at === undefined) r.reported_at = (r.verdict === 'fake_update' || r.verdict === 'jt_error') ? r.verdict_set_at : null;
      if(r.reported_by_name === undefined) r.reported_by_name = r.reported_at ? r.verdict_set_by_name : null;
      if(r.return_started_at === undefined) r.return_started_at = (r.outcome === 'returning' || r.outcome === 'returned') ? r.outcome_at : null;
      J.push(r);
    }
    add(16, { tracking_no: 'JEG000553100116', event_at: ago(3 * H), courier_note: 'اتصلت 3 مرات والتليفون مقفول',
              ship_prov: 'القاهرة', ship_city: 'مدينة نصر', ship_area: 'الحي العاشر' });
    // اتعامل معاها عمر واترجّعتله من الأدمن بتعليق — بتطلع فوق «محتاجة تعامل»
    add(34, { tracking_no: 'JEG000553100134', event_at: ago(1 * D + 2 * H), reason_code: '205', reason_en: 'Change The Delivery Time',
              reason_ar: 'العميل طلب تأجيل', courier_note: 'قال كلمني بكرة', branch: 'Nasr City DP', branch_phone: '0224040404',
              courier_name: 'محمود سعيد', courier_phone: '01122334455', verdict: 'no_answer_us', staff_note: 'اتصلت مرتين ومردش',
              verdict_by_name: 'عمر حسن', staff_updated_at: ago(1 * D), staff_rev: 1, reviewed_rev: 1, review_state: 'sent_back',
              review_note: 'كلّمه تاني الساعة 6 بالليل وابعتله رسالة واتساب', reviewed_by_name: 'شيكو', reviewed_at: ago(20 * H) });
    add(34, { tracking_no: 'JEG000553100134', attempt: 2, event_at: ago(40 * 60000), courier_note: 'مش بيرد',
              branch: 'Nasr City DP', branch_phone: '0224040404', courier_name: 'محمود سعيد', courier_phone: '01122334455' });
    add(8,  { tracking_no: 'JEG000553100108', event_at: ago(5 * H), reason_code: '1002', reason_en: 'Customer refuse by call',
              reason_ar: 'العميل رفض في التليفون', courier_note: 'رافض الاستلام', verdict: 'fake_update',
              staff_note: 'كلمتها وقالت محدش اتصل بيها خالص وعايزة الأوردر — بلّغت J&T يعيدوا التسليم',
              verdict_by_name: 'سارة إبراهيم', staff_updated_at: ago(2 * H), order_status: 'Out for delivery' });
    add(10, { tracking_no: 'JEG000553100110', event_at: ago(2 * D), reason_code: '205', reason_en: 'Change The Delivery Time',
              reason_ar: 'العميل طلب تأجيل', verdict: 'real_delay', staff_note: 'طلبت السبت واستلمت', verdict_by_name: 'عمر حسن',
              staff_updated_at: ago(2 * D - 3 * H), outcome: 'delivered', outcome_at: ago(1 * D), order_status: 'delivered',
              staff_rev: 1, reviewed_rev: 1, review_state: 'ok', reviewed_by_name: 'شيكو', reviewed_at: ago(2 * D - 1 * H) });
    add(14, { tracking_no: 'JEG000553100114', event_at: ago(3 * D), reason_code: '1001', reason_en: 'Directly refuse without opening the package',
              reason_ar: 'العميل رفض من غير ما يفتح', outcome: 'returning', outcome_at: ago(2 * D), order_status: 'returned',
              photo_url: 'https://jtjms-eg.blob.core.windows.net/abnormal/preview.jpg?se=' + encodeURIComponent(past) + '&sig=preview' });
    add(32, { tracking_no: 'JEG000553100132', kind: 'return', attempt: null, event_at: ago(20 * H), reason_code: null,
              reason_en: 'Returned parcel scan without an exception', reason_ar: 'بدأت ترجع من غير ما J&T تسجّل أي سبب',
              outcome: 'returning', outcome_at: ago(20 * H), order_status: 'returned', courier_name: null, courier_phone: null });
    add(12, { tracking_no: 'JEG000553100112', event_at: ago(4 * D), reason_code: '306', reason_en: 'miss-sorting from DC',
              reason_ar: 'غلطة فرز من J&T', verdict: 'jt_error', staff_note: 'الشحنة راحت فرع غلط — اتصلحت بعد يومين',
              verdict_by_name: 'سارة إبراهيم', staff_updated_at: ago(4 * D - 5 * H), outcome: 'delivered', outcome_at: ago(2 * D),
              order_status: 'Delivered', staff_rev: 1, reviewed_rev: 1, review_state: 'ok', reviewed_by_name: 'شيكو', reviewed_at: ago(4 * D - 2 * H) });
    // بلاغاتنا لـJ&T (8 أكتوبر): FAKE UPDATE اتسلمت بعد البلاغ بساعات · واحدة رجعت رغم البلاغ · وواحدة J&T سجّلت عليها تاني بعد البلاغ
    add(18, { tracking_no: 'JEG000553100118', event_at: ago(1 * D + 6 * H), reason_code: '1002', reason_en: 'Customer refuse by call',
              reason_ar: 'العميل رفض في التليفون', verdict: 'fake_update', staff_note: 'العميلة قالت محدش كلّمها — بلّغت J&T',
              verdict_by_name: 'عمر حسن', staff_updated_at: ago(1 * D + 4 * H), outcome: 'delivered', outcome_at: ago(3 * H),
              order_status: 'Delivered', staff_rev: 1, reviewed_rev: 1, review_state: 'ok', reviewed_by_name: 'شيكو', reviewed_at: ago(1 * D + 3 * H) });
    add(22, { tracking_no: 'JEG000553100122', event_at: ago(3 * D), reason_code: '202', verdict: 'fake_update',
              staff_note: 'قال التليفون كان شغّال ومحدش رنّ', verdict_by_name: 'سارة إبراهيم', staff_updated_at: ago(3 * D - 2 * H),
              outcome: 'returning', outcome_at: ago(1 * D), order_status: 'returned', branch: 'Giza DP', courier_name: 'كريم عادل',
              staff_rev: 1, reviewed_rev: 1, review_state: 'ok', reviewed_by_name: 'شيكو', reviewed_at: ago(3 * D - 1 * H) });
    add(24, { tracking_no: 'JEG000553100124', event_at: ago(2 * D), reason_code: '1002', reason_en: 'Customer refuse by call',
              reason_ar: 'العميل رفض في التليفون', verdict: 'fake_update', staff_note: 'العميل عايزه — بلّغت J&T',
              verdict_by_name: 'عمر حسن', staff_updated_at: ago(2 * D - 3 * H), order_status: 'Out for delivery',
              staff_rev: 1, reviewed_rev: 1, review_state: 'ok', reviewed_by_name: 'شيكو', reviewed_at: ago(2 * D - 2 * H) });
    add(24, { tracking_no: 'JEG000553100124', attempt: 2, event_at: ago(6 * H), reason_code: '202', order_status: 'Out for delivery' });
    // اتصنّفت FAKE UPDATE بعد ما J&T كانت سلّمتها فعلاً (مسح التسليم وصل متأخر) = «اتسلمت قبل ما نبلّغ — مابتتحسبش»
    add(28, { tracking_no: 'JEG000553100128', event_at: ago(14 * H), verdict: 'fake_update', staff_note: 'العميل قال محدش جاله',
              verdict_by_name: 'عمر حسن', staff_updated_at: ago(10 * H), outcome: 'delivered', outcome_at: ago(12 * H),
              order_status: 'Delivered', staff_rev: 1, reviewed_rev: 1, review_state: 'ok', reviewed_by_name: 'شيكو', reviewed_at: ago(9 * H) });
    // بلّغنا · المحاولة التانية الفريق كلّم العميل وأكّد إنه رفض فعلاً · ورجعت = «رجعت والسبب من العميل — مش على J&T»
    add(30, { tracking_no: 'JEG000553100130', event_at: ago(3 * D), verdict: 'fake_update', staff_note: 'قال محدش رنّ عليه',
              verdict_by_name: 'سارة إبراهيم', staff_updated_at: ago(3 * D - 1 * H), outcome: 'returning', outcome_at: ago(10 * H),
              order_status: 'returned', staff_rev: 1, reviewed_rev: 1, review_state: 'ok', reviewed_by_name: 'شيكو', reviewed_at: ago(3 * D - 30 * 60000) });
    add(30, { tracking_no: 'JEG000553100130', attempt: 2, event_at: ago(1 * D), reason_code: '1002', reason_en: 'Customer refuse by call',
              reason_ar: 'العميل رفض في التليفون', verdict: 'real_refusal', staff_note: 'كلّمته وأكّد إنه مش عايزه', verdict_by_name: 'سارة إبراهيم',
              staff_updated_at: ago(1 * D - 1 * H), outcome: 'returning', outcome_at: ago(10 * H), order_status: 'returned',
              staff_rev: 1, reviewed_rev: 1, review_state: 'ok', reviewed_by_name: 'شيكو', reviewed_at: ago(1 * D - 30 * 60000) });
    TABLES.v_jt_issues = J;
    TABLES.jt_issues = J;
    // صوت التنبيه: بعد 40 ثانية من فتح المعاينة بينزل استثناء جديد لوحده (زي ما J&T هتبعته) — اضغط مرة في الصفحة قبلها عشان المتصفح يسمح بالصوت
    setTimeout(function(){
      add(26, { tracking_no: 'JEG000553100126', event_at: new Date(Date.now() - 60000).toISOString(), reason_code: '1002',
                reason_en: 'Customer refuse by call', reason_ar: 'العميل رفض في التليفون', courier_note: 'العميل رافض' });
      var nr = J[J.length - 1];
      nr.updated_at = new Date().toISOString();
      PREVIEW_RT.forEach(function(h){ if(h.opts && h.opts.table === 'jt_issues') h.cb({ eventType: 'INSERT', new: { id: nr.id, tracking_no: nr.tracking_no } }); });
    }, 40000);
    // سجل التعامل (jt_issue_log) — سطر لكل حفظة ومراجعة
    var L = [];
    J.forEach(function(r){
      if(!r.staff_updated_at) return;
      L.push({ id: L.length + 1, tenant_id: TENANT, issue_id: r.id, at: r.staff_updated_at, by_name: r.verdict_by_name, actor_role: 'employee',
        action: 'save', verdict: r.verdict, note: r.staff_note, prev_verdict: null, prev_note: null, verdict_changed: !!r.verdict, note_changed: !!r.staff_note,
        review_state: null, review_note: null });
      if(r.reviewed_at) L.push({ id: L.length + 1, tenant_id: TENANT, issue_id: r.id, at: r.reviewed_at, by_name: r.reviewed_by_name, actor_role: 'admin',
        action: 'review', verdict: r.verdict, note: r.staff_note, prev_verdict: null, prev_note: null, verdict_changed: false, note_changed: false,
        review_state: r.review_state, review_note: r.review_note });
    });
    TABLES.jt_issue_log = L;
  })();

  // قطع الأعمدة زي PostgREST — عشان المعاينة تتصرّف زي السيرفر بالظبط
  function project(rows, cols){
    if(!cols || cols === '*' || String(cols).indexOf('*') >= 0) return rows;
    var keys = String(cols).split(',').map(function(s){ return s.trim(); }).filter(Boolean);
    return rows.map(function(r){
      var o = {}; keys.forEach(function(k){ if(k in r) o[k] = r[k]; }); return o;
    });
  }

  function rowsFor(t, st){
    var rows = (TABLES[t] || []).slice();
    if(t === 'orders'){
      if(st.gte) rows = rows.filter(function(o){ return o.created_at >= st.gte; });
      if(st.lt)  rows = rows.filter(function(o){ return o.created_at <  st.lt;  });
      if(st.eqId) rows = rows.filter(function(o){ return o.id === st.eqId; });
      // `.in('id', …)` — الطباعة (printJtAwb · printAwbForOrders) والتيكر بيطلبوا أوردرات بعينها؛
      // من غيره المعاينة كانت بتطبع كل بوالص J&T مش اللي اتحدد بس (v80)
      (st.inAny || []).forEach(function(f){ if(f.col === 'id') rows = rows.filter(function(o){ return (f.val || []).indexOf(o.id) >= 0; }); });
      if(st.eqStatus) rows = rows.filter(function(o){ return o.status === st.eqStatus; });
      if(st.inStatus) rows = rows.filter(function(o){ return st.inStatus.indexOf(o.status) >= 0; });
      if(st.eqPhone)  rows = rows.filter(function(o){ return o.phone === st.eqPhone; });
      // «🔁 اتعمله استبدال» في التفاصيل — من غير الفلتر كل أوردر كان بيعرض كل أوردرات المعاينة كاستبدالات
      if(st.eqExchange !== undefined) rows = rows.filter(function(o){ return (o.exchange_of || null) === st.eqExchange; });
      rows.sort(function(a,b){ return a.created_at < b.created_at ? 1 : -1; });
    }
    // رسايل الشات: من غير الفلتر ده كل محادثة كانت بتعرض رسايل كل المحادثات
    if(t === 'wa_messages'){
      if(st.eqConv) rows = rows.filter(function(m){ return m.conversation_id === st.eqConv; });
      (st.inAny || []).forEach(function(f){ if(f.col === 'wa_message_id') rows = rows.filter(function(m){ return (f.val || []).indexOf(m.wa_message_id) >= 0; }); });
      rows.sort(function(a,b){ return a.created_at < b.created_at ? 1 : -1; });
    }
    // 🔴 فلتر «جه من إعلان» بيستعلم من السيرفر بـ`or(ctwa_*)`. الستب
    // مكانش بيطبّقه فكان بيرجّع **كل** المحادثات، والشارة بتعد 4 والفلتر
    // بيعرض 2 — بالظبط «الرقم اللي بيكدب» اللي الميزة اتبنت تمنعه.
    // (الـsmoke test على المعاينة هو اللي مسكها.)
    if(t === 'wa_conversations'){
      if(st.or && st.or.indexOf('ctwa_') >= 0){
        rows = rows.filter(function(c){
          return !!(c.ctwa_first_at||c.ctwa_ad_id||c.ctwa_clid||c.ctwa_ad_body||c.ctwa_headline);
        });
      }
      // وفلتر التصنيفات بيستعلم من السيرفر بـ`.not('labels','eq','{}')` —
      // نفس السبب بالظبط: من غير تطبيقه العدّاد على كل chip بيساوي عدد
      // المحادثات كلها. (`labels` على الحي NOT NULL default '{}' — 27 سبتمبر)
      if(st.not && st.not.op === 'eq' && st.not.val === '{}'){
        var nc = st.not.col;
        rows = rows.filter(function(c){ return Array.isArray(c[nc]) && c[nc].length > 0; });
      }
      // «تصعيد» (v86): `.not('ai_escalated_at','is',null)` لازم يتطبّق — من غيره العدّاد = كل المحادثات
      if(st.not && st.not.op === 'is' && st.not.val === null){
        var ec = st.not.col;
        rows = rows.filter(function(c){ return c[ec] != null; });
      }
      rows.sort(function(a,b){ return String(a.last_message_at||'') < String(b.last_message_at||'') ? 1 : -1; });
      if(st.limit) rows = rows.slice(0, st.limit);
    }
    // مسودات الـAI Agent (v84): الكارت بيسأل بالـtrigger_message_id
    if(t === 'wa_ai_drafts'){
      (st.f || []).forEach(function(f){ if(f.op === 'eq') rows = rows.filter(function(r){ return String(r[f.col]) === String(f.val); }); });
      if(st.limit) rows = rows.slice(0, st.limit);
    }
    if(t === 'wa_ofd_sends'){
      (st.f || []).forEach(function(f){ if(f.op === 'eq' && f.col === 'order_id') rows = rows.filter(function(r){ return r.order_id === f.val; }); });
      rows.sort(function(a,b){ return String(a.created_at) < String(b.created_at) ? 1 : -1; });
    }
    if(t === 'stock_movements') rows.sort(function(a,b){ return a.created_at < b.created_at ? 1 : -1; });
    // استثناءات الشحن: الفترة والمزامنة التدريجية (updated_at) والبوالص (in) بتتطبّق زي السيرفر
    if(t === 'v_jt_issues' || t === 'jt_issues' || t === 'jt_issue_log'){
      (st.f || []).forEach(function(f){
        rows = rows.filter(function(r){
          var v = r[f.col];
          if(f.op === 'gte') return v != null && String(v) >= String(f.val);
          if(f.op === 'in')  return (f.val || []).map(String).indexOf(String(v)) >= 0;
          if(f.op === 'eq')  return f.col === 'tenant_id' ? true : String(v) === String(f.val);
          return true;
        });
      });
      if(t === 'jt_issue_log') rows.sort(function(a,b){ return String(a.at) < String(b.at) ? -1 : 1; });
      else rows.sort(function(a,b){ return String(a.event_at) < String(b.event_at) ? 1 : -1; });
      rows = rows.map(function(r){ return Object.assign({}, r); });
    }
    return rows;
  }

  function builder(table){
    var st = { table: table }, writing = false;
    var api = {};
    ['select','eq','in','is','not','gte','lt','lte','gt','ilike','or','order','range','limit']
      .forEach(function(m){
        api[m] = function(a, b, c){
          if(m === 'select') st.cols = a;
          if(m === 'gte' && a === 'created_at') st.gte = b;
          if(m === 'lt'  && a === 'created_at') st.lt  = b;
          if(m === 'eq'){ if(a === 'status') st.eqStatus = b; if(a === 'id') st.eqId = b; if(a === 'phone') st.eqPhone = b; if(a === 'conversation_id') st.eqConv = b; if(a === 'exchange_of') st.eqExchange = b; }
          if(m === 'in'  && a === 'status') st.inStatus = b;
          if(m === 'in') (st.inAny = st.inAny || []).push({ col:a, val:b });
          if(m === 'eq' || m === 'gte' || m === 'in') (st.f = st.f || []).push({ op:m, col:a, val:b });
          if(m === 'or')    st.or = a;
          if(m === 'not')   st.not = {col:a, op:b, val:c};
          if(m === 'limit') st.limit = a;
          return api;
        };
      });
    ['update','insert','delete','upsert'].forEach(function(m){
      api[m] = function(){ writing = true; return api; };
    });
    api.maybeSingle = function(){ st.single = true; return api; };
    api.single      = function(){ st.single = true; return api; };
    api.then = function(res){
      // الكتابة بترجّع نجاح وهمي — مفيش أي حاجة بتتغيّر في أي مكان
      if(writing) return Promise.resolve({ data:null, error:null }).then(res);
      var rows = project(rowsFor(table, st), st.cols);
      return Promise.resolve(st.single
        ? { data: rows[0] || null, error:null }
        : { data: rows, error:null, count: rows.length }).then(res);
    };
    return api;
  }

  function stats(args){
    var rows = TABLES.orders.slice();
    if(args && args.p_from) rows = rows.filter(function(o){ return o.created_at.slice(0,10) >= args.p_from; });
    if(args && args.p_to)   rows = rows.filter(function(o){ return o.created_at.slice(0,10) <= args.p_to; });
    var D = ['delivered','Delivered'], R = ['returned','Returned to business','Returned to business2'];
    var B = ['bosta_assigned','BOSTA AUTO','BOSTA2','Out for delivery','Received at warehouse','Route Assigned','Exception'];
    var n = function(f){ return rows.filter(f).length; };
    var s = function(f){ return rows.filter(f).reduce(function(a,o){ return a + (o.total_cost||0); }, 0); };
    return { total_count: rows.length,
      pending:   n(function(o){ return o.status === 'pending'; }),
      confirmed: n(function(o){ return o.status === 'confirmed'; }),
      delivered: n(function(o){ return D.indexOf(o.status) >= 0; }),
      cancelled: n(function(o){ return o.status === 'cancelled'; }),
      returned:  n(function(o){ return R.indexOf(o.status) >= 0; }),
      bosta_ready: n(function(o){ return ['bosta_assigned','BOSTA AUTO','BOSTA2'].indexOf(o.status) >= 0; }),
      processed: n(function(o){ return o.status !== 'pending'; }),
      positive:  n(function(o){ return o.status !== 'pending'; }),
      sum_total:     s(function(){ return true; }),
      sum_collected: s(function(o){ return D.indexOf(o.status) >= 0; }),
      sum_expected:  s(function(o){ return B.indexOf(o.status) >= 0; }),
      sum_lost:      s(function(o){ return R.indexOf(o.status) >= 0 || o.status === 'cancelled'; }),
      sum_paymob:    s(function(o){ return o.payment_stage === 'paymob'; }) };
  }

  var chan = { on: function(ev, opts, cb){ if(opts && typeof cb === 'function') PREVIEW_RT.push({ opts: opts, cb: cb }); return chan; },
               subscribe: function(cb){ if(cb) setTimeout(function(){ cb('SUBSCRIBED'); }, 0); return chan; } };

  // «🚚 شحن J&T» بينده Edge Function jt-ship بـfetch مباشر — في المعاينة بنرد ببوليصة
  // وهمية فوراً (زي رد J&T: رقم البوليصة + كود الفرز) ونكتبها على الأوردر.
  var _fetch = window.fetch;
  window.fetch = function(url, opt){
    var u = String(url || '');
    if(u.indexOf('/functions/v1/jt-ship') >= 0){
      var body = {}; try{ body = JSON.parse((opt && opt.body) || '{}'); }catch(e){}
      var mo = TABLES.orders.filter(function(o){ return o.id === body.order_id; })[0];
      if(mo && !(mo.tracking_no||'')){
        var trk = 'JEG0005' + String(10000000 + Math.floor(Math.random()*89999999));
        mo.tracking_no = trk; mo.status = 'BOSTA AUTO'; mo.shipping_carrier = 'jt'; mo.jt_sorting_code = '20,A01-03,021';
        if(body.receiver){ mo.ship_prov = body.receiver.prov; mo.ship_city = body.receiver.city; mo.ship_area = body.receiver.area; }
        mo.shipping_weight_kg = body.weight_kg || 1;
        return Promise.resolve(new Response(JSON.stringify({ ok:true, tracking_no: trk, sorting_code: mo.jt_sorting_code, record:{ status:'BOSTA AUTO' } }), { status:200, headers:{'Content-Type':'application/json'} }));
      }
      return Promise.resolve(new Response(JSON.stringify({ ok:false, error:'already_has_tracking', message:'الأوردر له بوليصة بالفعل' }), { status:409, headers:{'Content-Type':'application/json'} }));
    }
    if(u.indexOf('/functions/v1/') >= 0){
      return Promise.resolve(new Response(JSON.stringify({ ok:false, message:'وضع المعاينة' }), { status:200, headers:{'Content-Type':'application/json'} }));
    }
    return _fetch.apply(this, arguments);
  };

  var client = {
    auth: {
      getSession: function(){ return Promise.resolve({ data:{ session:{ user:{ id:UID, email:'preview@sahl.local' }, access_token:'preview' } }, error:null }); },
      getUser:    function(){ return Promise.resolve({ data:{ user:{ id:UID, email:'preview@sahl.local', user_metadata:{} } }, error:null }); },
      signInWithPassword: function(){ return Promise.resolve({ data:{ user:{ id:UID, email:'preview@sahl.local' } }, error:null }); },
      signOut:    function(){ return Promise.resolve({ error:null }); },
      onAuthStateChange: function(){ return { data:{ subscription:{ unsubscribe:function(){} } } }; }
    },
    from: builder,
    rpc: function(name, args){
      if(name === 'save_order_products'){
      // بنكتب في صف المعاينة فعلاً — عشان الجدول والفلاتر يعكسوا السعر الجديد
      var so = TABLES.orders.filter(function(o){ return o.id === (args&&args.p_order_id); })[0];
      if(so){ so.product_name = args.p_product_name; if(args.p_total_cost != null) so.total_cost = args.p_total_cost; if(args.p_prices != null) so.line_prices = args.p_prices; }
      var amt = args && args.p_total_cost != null ? Math.round(args.p_total_cost * 0.02) : null;
      return Promise.resolve({ data:{ order:{ id:args.p_order_id, product_name:args.p_product_name,
        total_cost:args.p_total_cost }, upsell: amt ? { commission_amount:amt, status:'pending' } : null }, error:null });
    }
    if(name === 'set_upsell_commission') return Promise.resolve({ data:{ ok:true }, error:null });
    if(name === 'settle_commission' || name === 'reverse_settlement')
      return Promise.resolve({ data:{ ok:true }, error:null });
    if(name === 'mark_shipped_manual'){
      var mo = TABLES.orders.filter(function(o){ return o.id === args.p_order_id; })[0];
      if(!mo) return Promise.resolve({ data:null, error:{ message:'order_not_found' } });
      if((mo.tracking_no||'')) return Promise.resolve({ data:null, error:{ message:'already_has_tracking' } });
      mo.status = 'bosta_assigned';
      if(args.p_tracking) mo.tracking_no = args.p_tracking;
      return Promise.resolve({ data:{ ok:true }, error:null });
    }
    // «إنشاء طلب» من الشات — بنكتب صف فعلي في داتا المعاينة عشان المالك
    // يشوف الطلب بيظهر في كارت أوردرات العميل وفي جدول الأوردرات، ويشوف
    // شكل الترقيم `W-n`. الحراسات هنا نسخة مبسّطة من اللي على السيرفر.
    if(name === 'create_manual_order'){
      var d = String((args && args.p_phone) || '').replace(/[^0-9]/g,'');
      var loc = (d.length === 12 && d.indexOf('20') === 0) ? ('0' + d.slice(2))
              : (d.length === 11 && d.charAt(0) === '0') ? d
              : (d.length === 10) ? ('0' + d) : null;
      if(!loc) return Promise.resolve({ data:{ ok:false, error:'bad_phone' }, error:null });
      if(String((args&&args.p_address)||'').trim().length < 10)
        return Promise.resolve({ data:{ ok:false, error:'short_address' }, error:null });
      var mx = 0;
      TABLES.orders.forEach(function(o){
        var m = /^W-([0-9]+)$/.exec(String(o.order_uid||''));
        if(m && +m[1] > mx) mx = +m[1];
      });
      var uid = 'W-' + (mx + 1);
      var nowIso = new Date().toISOString();
      var row = { id:'mo-' + uid, tenant_id:TENANT, order_uid:uid, tracking_no:null,
        customer_name:args.p_customer_name, phone:loc, alt_phone:args.p_alt_phone||null,
        city:args.p_city||null, address:args.p_address, product_name:args.p_product_name,
        total_cost:args.p_total_cost, status:'confirmed', payment_stage:'cod',
        platform:'whatsapp', campaign_name:null, var:args.p_var||null,
        customer_notes:args.p_customer_notes||null, internal_notes:null,
        created_at:nowIso, status_changed_at:nowIso, created_by:'preview-user',
        call_attempts:[],
        // الأوردر اليدوي بينزل **مؤكد** والسيرفر بيكتب سطر السجل ده
        // (INSERT pending ثم UPDATE confirmed في نفس الترانزاكشن) —
        // من غيره نافذة التفاصيل في المعاينة بتعرض سجل فاضي والمالك
        // بيراجع شاشة مش زي الإنتاج
        status_log:[{ from:'pending', to:'confirmed', at:nowIso, by:'شيكو', reason:null }],
        has_upsell:false, shipping_cost:85,
        shipping_requested_at:null, awb_print_count:0, line_prices:null,
        manufacturer_note:null, manufacturer_cost:null, wa_followup_sent_at:null };
      TABLES.orders.unshift(row);
      return Promise.resolve({ data:{ ok:true, order_id:row.id, order_uid:uid }, error:null });
    }
    // «➕ أوردر جديد» و«🔁 طلب استبدال» (3 أكتوبر) — نفس شكل create_staff_order على السيرفر:
    // المنتجات من المخزون · الإجمالي = مجموع السطور (الاستبدال = المبلغ المكتوب) · W-n · مؤكد بسطر سجل
    if(name === 'create_staff_order'){
      var dd = String((args && args.p_phone) || '').replace(/[^0-9]/g,'');
      if(dd.indexOf('0020') === 0) dd = dd.slice(4); else if(dd.indexOf('20') === 0 && dd.length === 12) dd = dd.slice(2);
      if(dd.length === 10 && dd.charAt(0) === '1') dd = '0' + dd;
      if(!/^01[0-9]{9}$/.test(dd)) return Promise.resolve({ data:{ ok:false, error:'bad_phone' }, error:null });
      if(String((args&&args.p_address)||'').replace(/\s+/g,' ').trim().length < 10)
        return Promise.resolve({ data:{ ok:false, error:'short_address' }, error:null });
      var its = (args && args.p_items) || [];
      if(!its.length) return Promise.resolve({ data:{ ok:false, error:'no_items' }, error:null });
      var sum = 0, lines = [];
      its.forEach(function(it){ sum += Number(it.price) * Number(it.qty); lines.push(it.name + ' (عدد ' + it.qty + ')'); });
      var orig = null;
      if(args.p_exchange_of){ orig = TABLES.orders.filter(function(o){ return o.id === args.p_exchange_of; })[0] || null; }
      // نفس شرط السيرفر: الاستبدال من أوردر متسلّم بس
      if(orig && String(orig.status||'').toLowerCase() !== 'delivered')
        return Promise.resolve({ data:{ ok:false, error:'exchange_not_delivered' }, error:null });
      var mx2 = 0;
      TABLES.orders.forEach(function(o){ var m = /^W-([0-9]+)$/.exec(String(o.order_uid||'')); if(m && +m[1] > mx2) mx2 = +m[1]; });
      var uid2 = 'W-' + (mx2 + 1), now2 = new Date().toISOString();
      var total2 = orig ? Number(args.p_total) : Math.round(sum * 100) / 100;
      var row2 = { id:'so-' + uid2, tenant_id:TENANT, order_uid:uid2, tracking_no:null,
        customer_name:args.p_customer_name, phone:dd, alt_phone:args.p_alt_phone||null,
        city:args.p_city||args.p_ship_prov||null, address:args.p_address, product_name:lines.join('\n+ '),
        total_cost:total2, status:'confirmed', payment_stage:'cod',
        platform: orig ? orig.platform : (args.p_platform||'fb'), campaign_name:null, var:null,
        customer_notes:args.p_customer_notes||null, internal_notes:null,
        created_at:now2, status_changed_at:now2, created_by:'preview-user', call_attempts:[],
        status_log:[{ from:'pending', to:'confirmed', at:now2, by:'شيكو', reason: orig ? ('استبدال لأوردر #' + (orig.order_uid||'')) : 'أوردر يدوي من اللوحة' }],
        has_upsell:false, shipping_cost:85, shipping_requested_at:null, awb_print_count:0,
        line_prices: orig ? null : its.map(function(it){ return { n:it.name, q:it.qty, p:it.price }; }),
        manufacturer_note:null, manufacturer_cost:null, wa_followup_sent_at:null,
        ship_prov:args.p_ship_prov||null, ship_city:args.p_ship_city||null, ship_area:args.p_ship_area||null,
        shipping_weight_kg:args.p_weight||null, exchange_of: orig ? orig.id : null, ship_note:null, jt_remark:null };
      TABLES.orders.unshift(row2);
      return Promise.resolve({ data:{ ok:true, order_id:row2.id, order_uid:uid2, status:'confirmed', total_cost:total2 }, error:null });
    }
    // تاب استثناءات الشحن: التصنيف والملاحظة بيتكتبوا في صف المعاينة فعلاً (والاسم من البروفايل زي السيرفر)
    // نفس قواعد السيرفر: تغيير فعلي = staff_rev+1 + سطر سجل · الأدمن بتصنيف = «اتعامل بنفسه» (المعاينة دايماً أدمن)
    if(name === 'jt_issue_save'){
      var ji = (TABLES.jt_issues || []).filter(function(r){ return r.id === (args && args.p_id); })[0];
      if(!ji) return Promise.resolve({ data:null, error:{ code:'P0002', message:'not_found' } });
      var nv = args.p_verdict || null, nn = args.p_note || null;
      if(nv !== ji.verdict || nn !== ji.staff_note){
        var pv = ji.verdict, pn = ji.staff_note, tnow = new Date().toISOString(), vchg = pv !== nv;
        var selfR = vchg || ji.verdict_set_by_name === 'أدمن المعاينة';
        ji.verdict = nv; ji.staff_note = nn; ji.staff_updated_at = tnow; ji.updated_at = tnow; ji.verdict_by_name = 'أدمن المعاينة';
        if(vchg){ ji.verdict_set_by_name = nv ? 'أدمن المعاينة' : null; ji.verdict_set_at = nv ? tnow : null; }
        // وقت البلاغ: بيفضل لو اتنقل بين FAKE UPDATE و«غلطة من J&T» · بيتمسح لو خرج منهم · ودخول جديد = دلوقتي
        var REPV = ['fake_update', 'jt_error'], isR = REPV.indexOf(nv) >= 0, wasR = REPV.indexOf(pv) >= 0;
        ji.reported_at = isR ? (wasR ? (ji.reported_at || ji.verdict_set_at || tnow) : tnow) : null;
        ji.reported_by_name = isR ? (wasR ? (ji.reported_by_name || ji.verdict_set_by_name) : 'أدمن المعاينة') : null;
        ji.staff_rev = (ji.staff_rev || 0) + 1;
        if(nv){ ji.reviewed_rev = ji.staff_rev; ji.review_state = selfR ? 'self' : 'ok'; ji.review_note = null; ji.reviewed_at = tnow; ji.reviewed_by_name = 'أدمن المعاينة'; }
        (TABLES.jt_issue_log = TABLES.jt_issue_log || []).push({ id: TABLES.jt_issue_log.length + 1, tenant_id: ji.tenant_id, issue_id: ji.id, at: tnow,
          by_name: 'أدمن المعاينة', actor_role: 'admin', action: 'save', verdict: nv, note: nn, prev_verdict: pv, prev_note: pn,
          verdict_changed: pv !== nv, note_changed: pn !== nn, review_state: null, review_note: null });
      }
      return Promise.resolve({ data:{ id:ji.id, verdict:ji.verdict, staff_note:ji.staff_note, staff_updated_at:ji.staff_updated_at,
        verdict_by_name:ji.verdict_by_name, verdict_set_by_name:ji.verdict_set_by_name, verdict_set_at:ji.verdict_set_at, reported_at:ji.reported_at, reported_by_name:ji.reported_by_name, updated_at:ji.updated_at, staff_rev:ji.staff_rev, reviewed_rev:ji.reviewed_rev, review_state:ji.review_state,
        review_note:ji.review_note, reviewed_at:ji.reviewed_at, reviewed_by_name:ji.reviewed_by_name }, error:null });
    }
    if(name === 'jt_issue_review'){
      var jr = (TABLES.jt_issues || []).filter(function(r){ return r.id === (args && args.p_id); })[0];
      if(!jr) return Promise.resolve({ data:null, error:{ code:'P0002', message:'not_found' } });
      var act = args.p_action, rnow = new Date().toISOString();
      if(act !== 'undo' && !jr.verdict) return Promise.resolve({ data:null, error:{ code:'22023', message:'not_handled' } });
      if(act === 'sent_back' && !String(args.p_note || '').trim()) return Promise.resolve({ data:null, error:{ code:'22023', message:'note_required' } });
      if(act === 'undo'){ jr.reviewed_rev = null; jr.review_state = null; jr.review_note = null; jr.reviewed_at = null; jr.reviewed_by_name = null; }
      else { jr.reviewed_rev = jr.staff_rev; jr.review_state = act; jr.review_note = act === 'sent_back' ? args.p_note : null; jr.reviewed_at = rnow; jr.reviewed_by_name = 'أدمن المعاينة'; }
      jr.updated_at = rnow;
      (TABLES.jt_issue_log = TABLES.jt_issue_log || []).push({ id: TABLES.jt_issue_log.length + 1, tenant_id: jr.tenant_id, issue_id: jr.id, at: rnow,
        by_name: 'أدمن المعاينة', actor_role: 'admin', action: act === 'undo' ? 'unreview' : 'review', verdict: jr.verdict, note: jr.staff_note,
        prev_verdict: null, prev_note: null, verdict_changed: false, note_changed: false, review_state: act === 'undo' ? null : act,
        review_note: act === 'sent_back' ? args.p_note : null });
      return Promise.resolve({ data:{ id:jr.id, stale:false, verdict:jr.verdict, staff_note:jr.staff_note, staff_updated_at:jr.staff_updated_at,
        verdict_by_name:jr.verdict_by_name, staff_rev:jr.staff_rev, reviewed_rev:jr.reviewed_rev, review_state:jr.review_state,
        review_note:jr.review_note, reviewed_at:jr.reviewed_at, reviewed_by_name:jr.reviewed_by_name, updated_at:jr.updated_at }, error:null });
    }
    if(String(name).indexOf('wh_') === 0){ var whr = whRpc(name, args || {}); if(whr) return Promise.resolve({ data: whr, error:null }); }
    // (v92) «📥 استلام بضاعة» — بيحرّك رصيد المعاينة فعلاً (الكروت والبانر بيتحدّثوا) + التراجع + سؤال «الخاصية مش متحددة» قبل شحن J&T
    if(name === 'stock_receive'){
      var rl = (args && args.p_lines) || [], rtot = 0, rbad = null;
      rl.forEach(function(l){ var pp = whStock(l.product_id);
        if(pp && STOCK.some(function(x){ return x.parent_id === pp.id && x.active !== false; })) rbad = pp; });
      if(rbad) return Promise.resolve({ data:{ ok:false, code:'variant_required', product_id:rbad.id, name:rbad.name }, error:null });
      var rlines = rl.map(function(l){ var pp = whStock(l.product_id); if(pp) pp.current_qty = (pp.current_qty || 0) + l.qty; rtot += l.qty;
        return { product_id:l.product_id, name: pp ? pp.name : '', qty:l.qty, movement_id:'rm-' + l.product_id, qty_after: pp ? pp.current_qty : null }; });
      var rid = 100 + RECEIPTS.length;
      RECEIPTS.unshift({ id:rid, tenant_id:TENANT, client_id:args.p_client_id, created_by:UID, created_by_name:'أدمن المعاينة', created_at:new Date().toISOString(),
        note:(args && args.p_note) || null, lines:rlines, total_qty:rtot, reversed_at:null, reversed_by_name:null, reverse_reason:null });
      return Promise.resolve({ data:{ ok:true, code:'ok', receipt_id:rid, lines:rlines, total_qty:rtot, by:'أدمن المعاينة' }, error:null });
    }
    if(name === 'stock_receive_undo'){
      var rr = RECEIPTS.filter(function(x){ return x.id === (args && args.p_receipt_id); })[0];
      if(!rr) return Promise.resolve({ data:{ ok:false, code:'not_found' }, error:null });
      if(rr.reversed_at) return Promise.resolve({ data:{ ok:false, code:'already_reversed' }, error:null });
      (rr.lines || []).forEach(function(l){ var pp = whStock(l.product_id); if(pp) pp.current_qty -= l.qty; });
      rr.reversed_at = new Date().toISOString(); rr.reversed_by_name = 'أدمن المعاينة'; rr.reverse_reason = (args && args.p_reason) || null;
      return Promise.resolve({ data:{ ok:true, code:'ok', receipt_id:rr.id, skipped:0 }, error:null });
    }
    if(name === 'order_variant_gaps'){
      var go = TABLES.orders.filter(function(o){ return o.id === (args && args.p_order_id); })[0], gg = [];
      String((go && go.product_name) || '').split('\n').forEach(function(l, i){
        var gn = l.replace(/^\+\s*/, '').replace(/\s*\(عدد \d+\)\s*$/, '').trim();
        var gp = STOCK.filter(function(x){ return x.name === gn && !x.parent_id; })[0];
        if(gp && STOCK.some(function(x){ return x.parent_id === gp.id; }) && !(i === 0 && (go.manufacturer_note || go['var'])))
          gg.push({ line_no:i + 1, text:gn, product_id:gp.id, name:gn });
      });
      return Promise.resolve({ data:{ ok:true, gaps:gg }, error:null });
    }
    if(name === 'sahl_orders_stats') return Promise.resolve({ data: stats(args), error:null });
    // تنبيه الدمج (v82): أوردرات «جاهز للشحن» اللي تليفونها متكرر بس — نفس تطبيع normalizePhone (زي الـSQL)
    if(name === 'merge_candidates_v1'){
      var MS = ['bosta_assigned','BOSTA AUTO','bosta_auto','BOSTA2','bosta2'], AR = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';
      var np = function(p){ return String(p || '').replace(/[٠-٩۰-۹]/g, function(d){ return String(AR.indexOf(d) % 10); })
        .replace(/\D/g, '').replace(/^20/, '').replace(/^0+/, ''); };
      var mc = {}, mrows = TABLES.orders.filter(function(o){ return MS.indexOf(o.status) >= 0 && np(o.phone); });
      mrows.forEach(function(o){ mc[np(o.phone)] = (mc[np(o.phone)] || 0) + 1; });
      return Promise.resolve({ data: mrows.filter(function(o){ return mc[np(o.phone)] >= 2; }).map(function(o){
        return { order_uid:o.order_uid, tracking_no:o.tracking_no, customer_name:o.customer_name, city:o.city, phone:o.phone, total_cost:o.total_cost, status:o.status };
      }), error:null });
    }
    if(name === 'jt_sync_health') return Promise.resolve({ data:{ enabled:false, ofd:{ mode:'off' } }, error:null });
      // الصندوق **مفتوح في المعاينة** (14 سبتمبر) — قبل كده كان verified:false
      // فالصفحة بتقفل على بانر «ركّب واتساب» والمالك مايقدرش يجرّب أي ميزة شات.
      if(name === 'wa_inbox_status')   return Promise.resolve({ data:{ verified:true, has_number:true, has_token:true, sahl_ready:false, wa_enabled:true }, error:null });
      if(name === 'ai_agent_set_auto'){
        var as0 = (TABLES.ai_settings || [])[0];
        if(!as0) return Promise.resolve({ data:{ ok:false, error:'agent_off' }, error:null });
        as0.mode = (args && args.p_on) ? 'auto' : (as0.idle_mode === 'off' ? 'off' : 'shadow'); as0.auto_changed_at = new Date().toISOString(); as0.auto_changed_by_name = 'أدمن المعاينة';
        return Promise.resolve({ data:{ ok:true, mode:as0.mode, by:'أدمن المعاينة' }, error:null });
      }
      if(name === 'wa_ai_escalation_dismiss' || name === 'wa_ai_escalation_close'){
        WA_CONVOS.forEach(function(c){ if(c.id === (args && args.p_conversation_id)){ c.ai_escalated_at = null; c.ai_escalation_note = null; c.ai_hold_at = null; c.ai_esc_info = null; } });
        return Promise.resolve({ data:{ ok:true, cleared:1 }, error:null });
      }
      // الجدول وON DEVELOP (v88) — المعاينة بتقلب الحالة في الذاكرة بس
      if(name === 'ai_agent_set_schedule' || name === 'ai_agent_set_dev'){
        var as1 = (TABLES.ai_settings || [])[0];
        if(!as1) return Promise.resolve({ data:{ ok:false, error:'agent_off' }, error:null });
        if(name === 'ai_agent_set_schedule') as1.schedule_on = !!(args && args.p_on);
        else { as1.dev_mode = !!(args && args.p_on); if(as1.dev_mode) as1.mode = 'auto'; else as1.mode = 'shadow'; }
        return Promise.resolve({ data:{ ok:true, mode:as1.mode }, error:null });
      }
      if(name === 'wa_ai_draft_review'){
        (TABLES.wa_ai_drafts || []).forEach(function(d){ if(d.id === (args && args.p_id) && d.status === 'pending'){ d.status = args.p_status; d.final_body = args.p_final_body || null; } });
        return Promise.resolve({ data:null, error:null });
      }
      // v90 — سبب الإلغاء بالأزرار + «اتصلت ومردش» + تقرير الإلغاء: المعاينة بتكتب في صف الأوردر في الذاكرة
      // عشان المالك يشوف العدّاد بيزيد والسبب بيتسجّل، والتقرير داتا وهمية بنفس شكل `cancel_report`.
      if(name === 'append_call_attempt'){
        var co = TABLES.orders.filter(function(o){ return o.id === (args && args.p_order_id); })[0];
        if(!co) return Promise.resolve({ data:null, error:null });
        co.call_attempts = (Array.isArray(co.call_attempts) ? co.call_attempts : []).concat([args.p_attempt]);
        return Promise.resolve({ data: co.call_attempts.slice(), error:null });
      }
      if(name === 'set_order_status'){
        var xo = TABLES.orders.filter(function(o){ return o.id === (args && args.p_order_id); })[0];
        if(!xo) return Promise.resolve({ data:null, error:null });
        var xl = Array.isArray(xo.status_log) ? xo.status_log.slice() : [];
        xl.push({ from: xo.status, to: args.p_status, at: new Date().toISOString(), by: args.p_by, reason: args.p_cancel_reason || null });
        xo.status = args.p_status; xo.status_changed_at = new Date().toISOString(); xo.status_log = xl;
        if(args.p_cancel_reason) xo.cancel_reason = args.p_cancel_reason;
        return Promise.resolve({ data: xl, error:null });
      }
      // v94 — الحضور: كله من `pvAtt` (فوق) — في الذاكرة
      if(name && name.indexOf('att_') === 0) return Promise.resolve({ data: pvAtt(name, args || {}), error:null });
      // v93 — شاشة الصبح: نفس شكل `kpi_board` بأرقام قريبة من الحقيقية (5 ديسمبر). الشاشة مفتوحة للفريق في المعاينة
      // عشان النافذة تفتح لوحدها، وزرار «اقفلها/افتحها» بيغيّر في الذاكرة.
      if(name === 'kpi_board'){
        // الساعة 9 الصبح بتاعة النهارده دايماً: النافذة مابتفتحش لوحدها قبل 6 الصبح (`KPI_MORNING_HOUR`) والمالك بيفتح المعاينة بالليل
        var kn = new Date(); kn = new Date(kn.getFullYear(), kn.getMonth(), kn.getDate(), 9, 0, 0);
        var kday = kn.getDate();
        var kymd = function(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        var km0 = new Date(kn.getFullYear(), kn.getMonth(), 1), kp0 = new Date(kn.getFullYear(), kn.getMonth() - 1, 1);
        if(window.__PV_KPI_ON === undefined) window.__PV_KPI_ON = true;
        return Promise.resolve({ data: { ok:true, enabled: window.__PV_KPI_ON, configured:true, trial:true, is_admin:true, name:'شيكو',
          now: kn.toISOString(), today: kymd(kn),
          team: { cur: { start: kymd(km0), delivered: Math.max(Math.round(27.5 * kday - 55), 0), returned: Math.max(Math.round(9.5 * kday - 36), 0), open: 31 },
                  prev: { start: kymd(kp0), delivered: 831, returned: 275, open: 5 },
                  yday: { delivered: 28, returned: 23 },
                  tiers: [{rate:78, amount:500}, {rate:80, amount:1000}, {rate:85, amount:2000}] },
          reply: { start: kymd(km0), n:185, hit:102, late:55, none:28, x_admin:47, x_bot:0, x_closing:21, today:{n:0, hit:0}, yday:{n:31, hit:20},
                   tiers: [{rate:75, amount:300}, {rate:85, amount:600}, {rate:95, amount:1000}], split:2, mine:false,
                   team: ['إبراهيم', 'محمد أشرف'], window: {from:'11:00', to:'19:00'} },
          rescue: { cur: { start: kymd(km0), ships:89, delivered:25, returned:31, open:33 }, prev: { start: kymd(kp0), ships:479, delivered:194, returned:285, open:0 },
                    handle: { in_shift:57, in_1h:49, off_due:43, off_ok:41, min:90 },
                    tiers: [{rate:43, amount:300}, {rate:46, amount:600}, {rate:50, amount:1000}], mine:false, team: ['محمد أشرف'] } }, error:null });
      }
      if(name === 'kpi_set_enabled'){
        window.__PV_KPI_ON = !!(args && args.p_on);
        return Promise.resolve({ data: { ok:true, enabled: window.__PV_KPI_ON }, error:null });
      }
      if(name === 'cancel_report'){
        var cd = new Date(); cd.setHours(12, 0, 0, 0);
        var sat = new Date(cd.getTime() - ((cd.getDay() + 1) % 7) * 86400000);
        var iso = function(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        var wks = [3, 2, 1, 0].map(function(k){ var a = new Date(sat.getTime() - k * 7 * 86400000); return { start: iso(a), end: iso(new Date(a.getTime() + 6 * 86400000)) }; });
        var P1 = 'منظم المطبخ المتكامل', P2 = 'تيربو بريمو', P3 = 'ترولي 3 دور ايكيا';
        var R = function(w, p, c, n, e){ return { w: wks[w].start, product: p, code: c, n: n, early: e || 0 }; };
        var ago = function(h){ return new Date(Date.now() - h * 3600000).toISOString(); };
        return Promise.resolve({ data: { ok: true, since: ago(24 * 9), weeks: wks, rows: [
          R(0, P1, 'free_text', 31), R(0, P1, 'wa_customer', 12), R(0, P2, 'free_text', 9), R(0, P3, 'free_text', 4),
          R(1, P1, 'free_text', 27), R(1, P1, 'wa_customer', 10), R(1, P2, 'free_text', 8), R(1, P2, 'wa_customer', 3),
          R(2, P1, 'no_answer', 11, 3), R(2, P1, 'changed_mind', 7), R(2, P1, 'size', 5), R(2, P1, 'price', 4, 1), R(2, P1, 'wa_customer', 9),
          R(2, P1, 'duplicate', 3), R(2, P2, 'no_answer', 4, 1), R(2, P2, 'changed_mind', 2), R(2, P3, 'other_model', 2), R(2, P1, 'other', 1),
          R(3, P1, 'no_answer', 6, 2), R(3, P1, 'size', 4), R(3, P1, 'changed_mind', 3), R(3, P1, 'wa_customer', 5), R(3, P1, 'fake', 2),
          R(3, P2, 'price', 2, 1), R(3, P2, 'no_answer', 2), R(3, P3, 'address', 1), R(3, P1, 'admin_bulk', 2)
        ], by: [ { by: 'ebrahim', n: 148, early: 8 }, { by: 'العميل (زرار الواتساب)', n: 39, early: 0 }, { by: 'shekoz', n: 9, early: 0 } ],
          early: [
            { id: 'x1', uid: '20411', product: P1, code: 'no_answer', reason: 'العميل مش بيرد أو التليفون مقفول', by: 'ebrahim', at: ago(3), calls: 1, days: 1, flag: 'few_calls' },
            { id: 'x2', uid: '20398', product: P2, code: 'price', reason: 'السعر غالي أو عايز خصم', by: 'ebrahim', at: ago(7), calls: 0, days: 0, flag: 'no_contact' },
            { id: 'x3', uid: '20377', product: P1, code: 'no_answer', reason: 'العميل مش بيرد أو التليفون مقفول', by: 'ebrahim', at: ago(26), calls: 3, days: 1, flag: 'few_calls' },
            { id: 'x4', uid: '20301', product: P1, code: 'no_answer', reason: 'العميل مش بيرد أو التليفون مقفول', by: 'ebrahim', at: ago(170), calls: 0, days: 0, flag: 'few_calls' },
            { id: 'x5', uid: '20288', product: P1, code: 'price', reason: 'السعر غالي أو عايز خصم — عايز 1200', by: 'ebrahim', at: ago(190), calls: 0, days: 0, flag: 'no_contact' }
          ],
          notes: [
            { uid: '20352', w: wks[2].start, product: P1, code: 'other', text: 'سبب تاني — مسافر ومش هيرجع قبل شهر', by: 'ebrahim', at: ago(200) },
            { uid: '20102', w: wks[1].start, product: P1, code: 'free_text', text: 'عايز مقاس 75 والحوض عريض', by: 'ebrahim', at: ago(290) },
            { uid: '20077', w: wks[1].start, product: P2, code: 'free_text', text: 'مغلق ع طول', by: 'ebrahim', at: ago(320) }
          ] }, error: null });
      }
      if(name === 'get_notify_prefs')  return Promise.resolve({ data:Object.assign({}, PREVIEW_PREFS), error:null });
      if(name === 'update_notify_prefs'){ Object.assign(PREVIEW_PREFS, (args && args.p_prefs) || {}); return Promise.resolve({ data:Object.assign({}, PREVIEW_PREFS), error:null }); }
      return Promise.resolve({ data:null, error:null });
    },
    channel: function(){ return chan; },
    removeChannel: function(){},
    storage: { from: function(){ return {
      // ⚠️ كانت بترجّع [] دايماً، فمصغّرات الرد الجاهز كانت بتبان **مكسورة**
      // والمالك يقرا الميزة على إنها معطّلة. دلوقتي بتخدم من `PREVIEW_MEDIA`.
      createSignedUrls: function(paths){
        var out = [];
        for(var i=0;i<(paths||[]).length;i++){
          if(PREVIEW_MEDIA[paths[i]]) out.push({ path:paths[i], signedUrl:PREVIEW_MEDIA[paths[i]] });
        }
        return Promise.resolve({ data: out, error:null });
      },
      // v83: حجم صور الردود المحفوظة (علامة «⚠️ صور تقيلة») — المعاينة مالهاش ملفات = مفيش أحجام
      list: function(){ return Promise.resolve({ data: [], error:null }); },
      // أصوات السكانر (v78): الرفع بينجح في الذاكرة (الصوت جاهز على الجهاز ده من غير ما يتجاب تاني) — غيره زي ما كان
      upload: function(path){ if(/\/wh-sounds\//.test(String(path || ''))) return Promise.resolve({ data:{ path:path }, error:null });
        return Promise.resolve({ data:null, error:{ message:'المعاينة مابترفعش ملفات' } }); }
    }; } },
    functions: { invoke: function(slug, opts){
      // قالب متابعة الأوردر: بنحاكي النجاح عشان المالك يشوف المسار كامل في
      // المعاينة (مودال التأكيد ← «اتبعتت متابعة» على الأوردر). الرد الثابت
      // بـok:false كان بيوريه رسالة فشل بس.
      // الردود الجاهزة بصور: كل صورة نداء لـwa-send. بنحاكي النجاح
      // ونضيف الرسايل للشات عشان المالك يشوف الترتيب الفعلي (صور وبعدها
      // الكلام) — الرد الثابت بـok:false كان بيوريه فشل بس.
      if(slug === 'wa-send'){
        var bd = (opts && opts.body) || {};
        var cid = bd.conversation_id;
        // موظف رد = التصعيد اتشال (على الحي: تريجر trg_wa_ai_escalation_clear)
        WA_CONVOS.forEach(function(c){ if(c.id === cid){ c.ai_escalated_at = null; c.ai_escalation_note = null; c.ai_hold_at = null; } });
        var nid = 'wm-prev-' + (WA_MSGS.length + 1);
        WA_MSGS.push({ id:nid, tenant_id:TENANT, conversation_id:cid, direction:'out',
          type: bd.image_path ? 'image' : (bd.document_path ? 'document' : 'text'),
          body: bd.image_path ? (bd.caption || null) : (bd.text || null),
          media_path: bd.image_path || bd.document_path || null, media_mime:null,
          media_filename:null, is_read:true, created_at:new Date().toISOString(),
          wa_timestamp:new Date().toISOString(), status:'sent',
          sent_by:'preview-user', sent_by_name:'أدمن المعاينة',
          reply_to_wa_id: bd.reply_to || null, wa_message_id:nid, referral:null });
        return Promise.resolve({ data:{ ok:true, message_id:nid, row_id:nid,
          sent_by_name:'أدمن المعاينة', reply_to: bd.reply_to || null }, error:null });
      }
      // «شات جديد»: بنعمل محادثة حقيقية في المعاينة وندخّل فيها الرسالة،
      // عشان المالك يشوف المسار كامل (مودال ← الشات بيتفتح وفيه القالب)
      // بدل رسالة فشل.
      if(slug === 'wa-start'){
        var sb_ = (opts && opts.body) || {};
        var tpl_ = TABLES.wa_start_templates.filter(function(t){ return t.id === sb_.template_id; })[0];
        var txt_ = tpl_ ? String(tpl_.body||'').replace(/\{\{([1-9]\d?)\}\}/g, function(m,i){
          var v = (tpl_.params||[])[Number(i)-1]; return v===undefined ? m : String(v);
        }) : '';
        var digits_ = String(sb_.phone||'').replace(/\D/g,'');
        var waid_ = digits_.length===11 && digits_.charAt(0)==='0' ? '20'+digits_.slice(1) : digits_;
        var cid_ = 'wc-prev-' + (WA_CONVOS.length + 1);
        var at_ = new Date().toISOString();
        WA_CONVOS.unshift({ id:cid_, tenant_id:TENANT, wa_id:waid_, customer_name:(sb_.name||null),
          customer_phone:'0'+waid_.slice(2), last_message_at:at_, last_message_text:txt_.split('\n')[0],
          last_message_type:'template', last_direction:'out', unread_count:0, status:'open',
          last_inbound_at:null, labels:[], note:null, complaint_at:null, complaint_at_estimated:false, ctwa_clid:null, ctwa_ad_id:null,
          ctwa_headline:null, ctwa_source_type:null, ctwa_first_at:null, ctwa_last_at:null,
          ctwa_ad_body:null, ctwa_source_url:null });
        var mid_ = 'wm-prev-' + (WA_MSGS.length + 1);
        WA_MSGS.push({ id:mid_, tenant_id:TENANT, conversation_id:cid_, direction:'out',
          type:'template', body:txt_, media_path:null, media_mime:null, media_filename:null,
          is_read:true, created_at:at_, wa_timestamp:at_, status:'sent',
          sent_by:'preview-user', sent_by_name:'أدمن المعاينة',
          reply_to_wa_id:null, wa_message_id:mid_, referral:null });
        return Promise.resolve({ data:{ ok:true, conversation_id:cid_, message_id:mid_,
          wa_id:waid_, body:txt_ }, error:null });
      }
      if(slug === 'wa-followup'){
        var oid = (opts && opts.body && opts.body.order_id) || null;
        var row = TABLES.orders.filter(function(o){ return o.id === oid; })[0];
        var at = new Date().toISOString();
        if(row) row.wa_followup_sent_at = at;
        return Promise.resolve({ data:{ ok:true, sent_at:at, message_id:'wamid-preview' }, error:null });
      }
      return Promise.resolve({ data:{ ok:false, message:'وضع المعاينة' }, error:null });
    } }
  };

  // موظفين وهميين — نداء Edge Function `tenant-staff` بيتعمله اعتراض هنا
  var STAFF = [
    { id:'preview-user', email:'preview@sahl.local', full_name:'أدمن المعاينة', role:'admin',
      active:true, last_seen:new Date().toISOString(), is_self:true, locked:true },
    { id:'s2', email:'sara@preview.local', full_name:'سارة إبراهيم', role:'employee',
      active:true, last_seen:null, is_self:false, locked:false,
      upsell_commission_enabled:true, upsell_commission_type:'percent', upsell_commission_value:10 },
    { id:'s3', email:'omar@preview.local', full_name:'عمر حسن', role:'employee',
      active:false, last_seen:null, is_self:false, locked:false }
  ];
  var _fetch = window.fetch;
  window.fetch = function(url, opt){
    var u = String(url || '');
    if(u.indexOf('/functions/v1/tenant-staff') >= 0){
      var body = {}; try{ body = JSON.parse((opt && opt.body) || '{}'); }catch(e){}
      var out = { ok:true };
      if(body.action === 'list') out.users = STAFF;
      else if(body.action === 'create'){
        STAFF = STAFF.concat([{ id:'s'+(STAFF.length+1), email:body.email, full_name:body.full_name,
          role:body.role, active:true, last_seen:null, is_self:false, locked:false }]);
      }
      else if(body.action === 'toggle') STAFF = STAFF.map(function(x){ return x.id===body.user_id?Object.assign({},x,{active:body.active}):x; });
      else if(body.action === 'delete') STAFF = STAFF.filter(function(x){ return x.id !== body.user_id; });
      return Promise.resolve({ ok:true, status:200, json:function(){ return Promise.resolve(out); } });
    }
    return _fetch.apply(window, arguments);
  };

  // لازم بعد سكربت الـCDN عشان مايتكتبش فوقه
  window.supabase = { createClient: function(){ return client; } };

  // شريحة تنبيه في الركن — مش شريط عريض، عشان ماتغطيش صفوف الجدول
  document.addEventListener('DOMContentLoaded', function(){
    var chip = document.createElement('div');
    chip.textContent = '🧪 وضع المعاينة — داتا وهمية';
    chip.title = 'مفيش أي اتصال بالداتابيز. أي «حفظ» هنا مابيعملش حاجة.';
    chip.style.cssText = 'position:fixed;bottom:10px;left:10px;z-index:99999;background:#7c3aed;'
      + 'color:#fff;font:800 12px Cairo,sans-serif;padding:6px 12px;border-radius:999px;'
      + 'box-shadow:0 6px 18px rgba(124,58,237,.45);pointer-events:none;opacity:.92;';
    document.body.appendChild(chip);
  });
})();
