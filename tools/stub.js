// عميل Supabase مزيّف — بيتحقن قبل أي سكربت في الصفحة (addInitScript).
// الهدف: تشغيل اللوحة بدخول أدمن حقيقي من غير أي طلب شبكة.
(function(){
  window.__calls = [];          // كل الاستعلامات اللي خرجت — للتأكيد بعدين
  var TENANT = 't-test-1';
  // كارت ترحيب الجولة بيغطي الشاشة لأدمن جديد ويمنع أي ضغطة — بنعلّمها خالصة.
  // المفتاح بالـuid حسب العقد الجديد (كان بالـtenantId قبل دفعة 3).
  try{ localStorage.setItem('sahl_tour_done_u1','1'); }catch(e){}

  // أوردرات ديمو: يومين محددين بتواريخ محلية معروفة
  function iso(d,h){ var x=new Date(); x.setDate(x.getDate()-d); x.setHours(h,30,0,0); return x.toISOString(); }
  function ymdLocal(d){ var x=new Date(); x.setDate(x.getDate()-d);
    return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); }
  window.__DAY1 = ymdLocal(1);   // إمبارح — 3 أوردرات
  window.__DAY2 = ymdLocal(2);   // أول إمبارح — 2 أوردر

  // كل أوردر فيه **كل** الأعمدة اللي الماليات/الإحصائيات ممكن تلمسها،
  // بقيم مميزة — عشان لو عمود اتنسي من ALL_COLS الأرقام تتغيّر وتتمسك.
  function mk(o){
    return Object.assign({
      tenant_id:TENANT, order_uid:'9000', tracking_no:'TRK000', customer_name:'عميل',
      phone:'01000000000', alt_phone:null, city:'القاهرة', address:'عنوان طويل للاختبار',
      product_name:'منتج أ (عدد 1)', total_cost:1000, payment_stage:'cod', platform:'fb',
      campaign_name:'حملة', real_shipping_fee:0, inventory_cost_snapshot:0,
      inventory_value_snapshot:0, inventory_value_at_bosta:0, packaging_cost:0,
      customer_notes:null, internal_notes:null, customer_ranking:null, eo_rate:null, eo_rate_alt:null,
      cancel_requested_at:null, cancel_resolved_at:null, awb_print_count:0,
      status_changed_at:null, call_attempts:[], status_log:[{at:iso(3,9),to:'confirmed',by:'x'}],
      has_upsell:false, shipping_requested_at:null, line_prices:null,
      wa_followup_sent_at:null,
      'var':null, manufacturer_note:null, manufacturer_cost:null,
      exchange_of:null, ship_note:null, jt_remark:null
    }, o);
  }
  var ORDERS = [
    mk({id:'o1', order_uid:'9001', status:'delivered',             total_cost:1000, created_at:iso(1,10), phone:'01000000001', product_name:'منتج أ (عدد 1)', tracking_no:'TRK001', real_shipping_fee:97,  inventory_cost_snapshot:610, platform:'fb',     payment_stage:'cod'}),
    mk({id:'o2', order_uid:'9002', status:'Received at warehouse', total_cost:1500, created_at:iso(1,12), phone:'01000000002', product_name:'منتج ب (عدد 2)', tracking_no:'TRK002', real_shipping_fee:0,   inventory_value_snapshot:820, platform:'ig',    payment_stage:'paymob'}),
    mk({id:'o3', order_uid:'9003', status:'pending',               total_cost:1200, created_at:iso(1,14), phone:'01000000003', product_name:'منتج ج (عدد 1)', tracking_no:null,     real_shipping_fee:0,   platform:'tiktok', payment_stage:'cod'}),
    mk({id:'o4', order_uid:'9004', status:'delivered',             total_cost:900,  created_at:iso(2,11), phone:'01000000004', product_name:'منتج أ (عدد 3)', tracking_no:'TRK004', real_shipping_fee:112, inventory_value_at_bosta:1830, platform:'fb', payment_stage:'paymob'}),
    mk({id:'o5', order_uid:'9005', status:'returned',              total_cost:800,  created_at:iso(2,13), phone:'01000000005', product_name:'منتج ب (عدد 1)', tracking_no:'TRK005', real_shipping_fee:88,  inventory_cost_snapshot:410, platform:'ig',    payment_stage:'cod'}),
    mk({id:'o6', order_uid:'9006', status:'cancelled',             total_cost:700,  created_at:iso(2,15), phone:'01000000006', product_name:'منتج ج (عدد 2)', tracking_no:null,     platform:'tiktok', payment_stage:'cod'})
  ];
  window.__ORDERS = ORDERS;

  // قطع الأعمدة زي PostgREST بالظبط — من غيره الستب بيرجّع الصف كامل
  // مهما طلب الكود، فتضييق الأعمدة يعدّي من الاختبار وهو ناقص.
  window.__project = true;
  function project(rows, cols){
    if(!window.__project || !cols || cols === '*' || cols.indexOf('*') >= 0) return rows;
    var keys = cols.split(',').map(function(s){ return s.trim(); }).filter(Boolean);
    return rows.map(function(r){
      var out = {};
      keys.forEach(function(k){ if(Object.prototype.hasOwnProperty.call(r,k)) out[k] = r[k]; });
      return out;
    });
  }

  var TABLES = {
    // الدور بيتحقن من الاختبار قبل الستب (window.__ROLE) — الافتراضي أدمن
    // عشان الاختبارات القديمة تفضل بنفس سلوكها بالحرف
    user_profiles: [{id:'u1', tenant_id:TENANT, role:(window.__ROLE||'admin'), active:true, full_name:'أدمن الاختبار',
      upsell_commission_enabled:(window.__CM_ON||false), upsell_commission_type:'percent', upsell_commission_value:10}],
    v_my_tenant:   [{id:TENANT, slug:'test', store_name:'متجر الاختبار', active:true, plan:'growth', plan_expires_at:null, subscription_status:'active', grace_period_days:3, monthly_price:0, shipping_provider:'bosta', created_at:iso(30,10)}],
    tenant_subscription_state: [{id:TENANT, computed_status:'active', days_remaining:30}],
    wallet_state:  [{tenant_id:TENANT, wallet_balance:500, overdraft_limit:0, available:500, orders_used_cycle:5, max_orders:1000, orders_remaining:995, overage_debt:0, plan:'growth', plan_name:'Growth', monthly_price:299, per_order_price:0.75, pricing_type:'monthly', subscription_status:'active', cycle_started_at:iso(10,0), cycle_ends_at:iso(-20,0), is_lifetime:false, is_depleted:false}],
    orders: ORDERS,
    v_stock_products: [{id:'p1', name:'منتج أ', current_qty:10, unit_price:1000, wholesale_price:600, active:true, tenant_id:TENANT}],
    stock_products: [],
    stock_movements: [],
    wa_conversations: [], wa_messages: [], wa_quick_replies: [], wa_start_templates: [],
    plans: [], wallet_transactions: [], topup_requests: [], expenses: [],
    platform_settings: [{key:'vfcash_number', value:'01000000000'}]
  };

  function rowsFor(table, st){
    // حركات المخزون بتتقري من window.__MOVEMENTS وقت الاستعلام مش وقت التحميل —
    // كده الاختبار يقدر يحقنها من غير ما يعتمد على ترتيب addInitScript،
    // والافتراضي [] عشان الاختبارات القديمة تفضل بنفس السلوك بالحرف.
    var DYN = { stock_movements:'__MOVEMENTS', upsell_events:'__CM_EVENTS',
                commission_settlements:'__CM_SETTLE', v_commission_balances:'__CM_BAL',
                wa_conversations:'__WA_CONVOS', wa_messages:'__WA_MSGS',
                wa_quick_replies:'__QR', ctwa_ads:'__AD_NAMES',
                wa_start_templates:'__START_TPLS',
                // استثناءات الشحن (8 أكتوبر): الفيو والجدول من نفس الفيكستشر — الفيكستشر
                // بيحط `attempt` وأعمدة الأوردر بإيده (اللي الفيو بيحسبها على السيرفر)
                v_jt_issues:'__JT_ISSUES', jt_issues:'__JT_ISSUES',
                // سجل التعامل على الاستثناء (8 أكتوبر — v70): صف لكل حفظة/مراجعة
                jt_issue_log:'__JT_LOG',
                // رسايل «المندوب في الطريق» (11 أكتوبر): صفوف wa_ofd_sends للأوردر
                wa_ofd_sends:'__OFD_SENDS',
                // سكانر المخزن (14 أكتوبر): الجرد المفتوح/اللي فات
                stock_counts:'__WH_COUNTS',
                // أصوات السكانر (15 أكتوبر — v78): wh_config.sounds
                wh_config:'__WH_CONFIG',
                // مسودات الـAI Agent (15 نوفمبر — v84): كارت «رد مقترح» في المحادثات
                wa_ai_drafts:'__AI_DRAFTS',
                // زرار البوت (16 نوفمبر — v86): صف ai_settings للمتجر. الافتراضي مفيش = الشريط مايبانش (الاختبارات القديمة زي ما هي)
                ai_settings:'__AI_SETTINGS',
                // المصاريف (16 نوفمبر — v87 فئة «تطوير»): الافتراضي [] زي ما كان في TABLES بالحرف
                expenses:'__EXPENSES',
                // استلام البضاعة (1 ديسمبر — v92): آخر استلامات في نافذة «📥 استلام بضاعة»
                stock_receipts:'__RECEIPTS',
                // طلبات الاستبدال والاسترجاع (29 ديسمبر — v96): `__RETURNS_MISSING` = الـmigration لسه ماتطبّقتش
                v_return_requests:'__RETURNS', return_requests:'__RETURNS', return_request_log:'__RETURN_LOG', return_shipments:'__RETURN_SHIPS' };
    var rows = (DYN[table] ? (window[DYN[table]] || []) : (TABLES[table] || [])).slice();
    // منتجات المخزون بهوك اختياري — لو الاختبار محقّنش __STOCK بيفضل الصف
    // الافتراضي القديم بالحرف (نفس نمط __MOVEMENTS بس بـ fallback مش [])
    if(table === 'v_stock_products' && window.__STOCK) rows = window.__STOCK.slice();
    if(table === 'v_my_tenant'){
      // إعدادات المتجر اللي الاختبار عايز يزوّدها (قالب المتابعة مثلاً).
      // الافتراضي **فاضي** عن قصد: من غيره كل اختبار قديم كان هيلاقي إعداد
      // مالوش لازمة عنده. وبيتقرا وقت الاستعلام مش وقت التحميل.
      if(window.__TENANT) rows = rows.map(function(t){ return Object.assign({}, t, window.__TENANT); });
    }
    if(table === 'orders'){
      // شارة الـupsell: الاختبار بيحقن `window.__UPSELL_IDS` وإحنا بنقراها **وقت
      // الاستعلام**. الحقن على DOMContentLoaded ماينفعش — موديولات ES بتتنفّذ
      // قبله، فالـ16 استعلام كلهم بيخرجوا والصفحة اترسمت قبل ما الحدث يولّع.
      if(st.eqId) rows = rows.filter(function(o){ return o.id === st.eqId; });
      // `.in('id', …)` زي PostgREST (v80): الطباعة والتيكر بيطلبوا أوردرات بعينها — من غيره
      // الستب كان بيرجّع كل الصفوف والطباعة بتشتغل على أوردرات محدش اختارها
      (st.f || []).forEach(function(f){ if(f.op === 'in' && f.col === 'id') rows = rows.filter(function(o){ return (f.val || []).indexOf(o.id) >= 0; }); });
      if(st.eqExchange !== undefined) rows = rows.filter(function(o){ return o.exchange_of === st.eqExchange; });
      // shipping_requested_at (محاولة شحن بوسطة القديمة): الاختبار بيحقن {id: iso} والستب بيطبّقها
      // وقت الاستعلام — نفس نمط __UPSELL_IDS. ⚠️ من v80 الجدول مابيطلبش العمود ده، فبيوصل
      // لـselect('*') بس (نافذة التفاصيل)
      var sq = window.__SHIP_REQS || {};
      rows = rows.map(function(o){
        return sq[o.id] !== undefined ? Object.assign({}, o, {shipping_requested_at: sq[o.id]}) : o;
      });
      // خصائص المنتج/تكلفة المصنّع: {id:{manufacturer_note, manufacturer_cost, var}}
      // بتتقرا **وقت الاستعلام** زي __SHIP_REQS — الحقن بعد التحميل بيوصل متأخر
      var pr = window.__PROPS || {};
      rows = rows.map(function(o){
        return pr[o.id] ? Object.assign({}, o, pr[o.id]) : o;
      });
      var up = window.__UPSELL_IDS || [];
      if(up.length) rows = rows.map(function(o){
        return up.indexOf(o.id) >= 0 ? Object.assign({}, o, {has_upsell:true}) : o;
      });
      // نطبّق فلاتر التاريخ زي السيرفر بالظبط — ده جوهر الاختبار
      if(st.gte && st.gte.col === 'created_at') rows = rows.filter(function(o){ return o.created_at >= st.gte.val; });
      if(st.lt  && st.lt.col  === 'created_at') rows = rows.filter(function(o){ return o.created_at <  st.lt.val;  });
      if(st.eqStatus) rows = rows.filter(function(o){ return o.status === st.eqStatus; });
      if(st.inStatus) rows = rows.filter(function(o){ return st.inStatus.indexOf(o.status) >= 0; });
    }
    if(table === 'wa_conversations'){
      // 🔴 نسخ الصفوف: PostgREST بيرجّع JSON جديد كل طلب، والستب كان
      // بيرجّع **نفس المراجع** فأي خاصية الكود بيكتبها على صف بتظهر في
      // نتيجة أي استعلام تاني — ستب بيخبّي ويكشف حاجات مش حقيقية.
      rows = rows.map(function(c){ return Object.assign({}, c); });
      // فتح شات برقم العميل (تاب الاستثناءات) — `.eq('wa_id', x)` لازم يتطبّق فعلاً
      if(st.eqWa !== undefined) rows = rows.filter(function(c){ return c.wa_id === st.eqWa; });
      // v82: فتح محادثة مش في القايمة برقمها (`.eq('id', x)` — إشعار لعميل جديد) — لازم يتطبّق فعلاً
      if(st.eqId !== undefined && !st.payload) rows = rows.filter(function(c){ return c.id === st.eqId; });
      // 🔴 والستب لازم يقطع **زي السيرفر**: من غير ده فلتر بيقرا من المحمّل
      // وفلتر بيستعلم من السيرفر بيدّوا نفس النتيجة، والاختبار مايثبتش حاجة
      // (درس 33 — ستب بيرجّع كل حاجة مهما طلب الكود = فحص أعمى).
      if(st.or && st.or.indexOf('ctwa_') >= 0){
        rows = rows.filter(function(c){
          return !!(c.ctwa_first_at||c.ctwa_ad_id||c.ctwa_clid||c.ctwa_ad_body||c.ctwa_headline);
        });
      }
      // 🔴 بحث المحادثات (24 سبتمبر): `.or('col.ilike.*x*,…')` بيتطبّق **فعلاً**
      // زي PostgREST — `*` و`%` = أي نص، `_` = حرف واحد، ومن غير حساسية
      // لحالة الحروف. قبل كده الستب كان بيخزّن الـor ويطنّشه، يعني أي فحص
      // بحث كان هيرجّع **كل** المحادثات ويعدّي وهو أعمى (درس 33).
      if(st.or && st.or.indexOf('.ilike.') >= 0){
        var terms = st.or.split(',').map(function(t){
          var p = t.split('.'); if(p.length < 3 || p[1] !== 'ilike') return null;
          var pat = p.slice(2).join('.');
          var rx = pat.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*').replace(/_/g, '.');
          return { col: p[0], rx: new RegExp('^' + rx + '$', 'i') };
        }).filter(Boolean);
        rows = rows.filter(function(c){
          return terms.some(function(t){ return t.rx.test(String(c[t.col] == null ? '' : c[t.col])); });
        });
      }
      // `.not('labels','is',null)` — فلتر المحادثات المصنّفة.
      // PostgREST بيرجّع كمان المصفوفات الفاضية، فالستب بيعمل نفس الحاجة
      // (الكود نفسه هو اللي بيستبعدها) — غير كده الاختبار بيثبت سلوك
      // مش موجود في الإنتاج.
      if(st.not && st.not.op === 'is' && st.not.val === null){
        var ncol = st.not.col;
        rows = rows.filter(function(c){ return c[ncol] !== null && c[ncol] !== undefined; });
      }
      // `.not('labels','eq','{}')` — الشكل الصح (27 سبتمبر): `NOT (labels = '{}')`.
      // في SQL الـNULL = '{}' بيدي NULL فالـNOT بيستبعده كمان — نفس السلوك هنا.
      if(st.not && st.not.op === 'eq' && st.not.val === '{}'){
        var ecol = st.not.col;
        rows = rows.filter(function(c){ return Array.isArray(c[ecol]) && c[ecol].length > 0; });
      }
      // 🔴 v82: الجلب التدريجي (`.gt('updated_at', x)` + order updated_at) بيتطبّق فعلاً — من غيره الدلتا بترجّع **كل**
      // المحادثات والفحص «جاب اللي اتغيّر بس» بيعدّي أعمى (درس 33). الفيكستشر القديم مالوش updated_at فمابيوصلش هنا أصلاً.
      (st.f || []).forEach(function(f){
        if(f.col !== 'updated_at') return;
        rows = rows.filter(function(c){
          if(c.updated_at == null) return false;
          var a = Date.parse(c.updated_at), b = Date.parse(f.val);
          return f.op === 'gt' ? a > b : (f.op === 'gte' ? a >= b : true);
        });
      });
      if(st.order === 'last_message_at' || st.order === 'updated_at' || st.order === 'ai_escalated_at'){
        var asc = !!(st.orderOpts && st.orderOpts.ascending), ocol0 = st.order;
        rows.sort(function(a,b){
          var r = String(a[ocol0]||'').localeCompare(String(b[ocol0]||''));
          return asc ? r : -r;
        });
      }
      if(st.limit) rows = rows.slice(0, st.limit);
    }
    // 🔴 جداول الاستثناءات: كل الفلاتر بتتطبّق فعلاً زي PostgREST (eq/gte/lt/in/is + order + limit)
    // — ستب بيرجّع كل الصفوف مهما اتطلب = أي فحص على الفترة أو المزامنة التدريجية بيعدّي أعمى (درس 33).
    // ونسخ مش نفس المراجع: الكود بيكتب حقول على الصفوف (`_t` · `_ymd`).
    if(table === 'v_jt_issues' || table === 'jt_issues' || table === 'jt_issue_log' || table === 'wa_ofd_sends' || table === 'wa_ai_drafts' || table === 'v_return_requests' || table === 'return_requests' || table === 'return_request_log' || table === 'return_shipments'){
      rows = rows.map(function(r){ return Object.assign({}, r); });
      (st.f || []).forEach(function(f){
        rows = rows.filter(function(r){
          var v = r[f.col];
          if(f.op === 'eq')  return String(v) === String(f.val);
          if(f.op === 'gte') return v != null && String(v) >= String(f.val);
          if(f.op === 'like') return v != null && new RegExp('^' + String(f.val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$').test(String(v));
          if(f.op === 'gt')  return v != null && String(v) >  String(f.val);
          if(f.op === 'lt')  return v != null && String(v) <  String(f.val);
          if(f.op === 'lte') return v != null && String(v) <= String(f.val);
          if(f.op === 'in')  return (f.val || []).map(String).indexOf(String(v)) >= 0;
          if(f.op === 'is')  return f.val === null ? (v === null || v === undefined) : v === f.val;
          return true;
        });
      });
      if(st.order){
        var oasc = !!(st.orderOpts && st.orderOpts.ascending), ocol = st.order;
        rows.sort(function(a, b){ var r = String(a[ocol] || '').localeCompare(String(b[ocol] || '')); return oasc ? r : -r; });
      }
      if(st.limit) rows = rows.slice(0, st.limit);
      if(window.__RETURNS_MISSING && table.indexOf('return_request') >= 0) return null;
      if(window.__JT_FAIL && table !== 'wa_ai_drafts' && table.indexOf('return_request') < 0) return null;
    }
    // حالة رسايل «المندوب في الطريق» (11 أكتوبر): `.in('wa_message_id', ids)` بس بيتطبّق — الاختبارات القديمة
    // على wa_messages بتعتمد إنه مابيفلترش غير كده (السلوك القديم بالحرف)
    if(table === 'wa_messages'){
      (st.f || []).forEach(function(f){
        if(f.op === 'in' && f.col === 'wa_message_id') rows = rows.filter(function(r){ return (f.val || []).map(String).indexOf(String(r.wa_message_id)) >= 0; });
      });
      // v82: جلب الرسايل الجديدة بس (`.gte('created_at')`) — المحادثة والوقت والترتيب والحد بيتطبّقوا زي PostgREST.
      // الجلب الكامل القديم مالوش gte فبيفضل بسلوكه القديم بالحرف (الاختبارات القديمة بتعتمد عليه)
      var mg = (st.f || []).filter(function(f){ return f.op === 'gte' && f.col === 'created_at'; })[0];
      if(mg){
        (st.f || []).forEach(function(f){ if(f.op === 'eq' && f.col === 'conversation_id') rows = rows.filter(function(r){ return r.conversation_id === f.val; }); });
        rows = rows.filter(function(r){ return r.created_at && Date.parse(r.created_at) >= Date.parse(mg.val); });
        rows.sort(function(a,b){ var r = String(a.created_at).localeCompare(String(b.created_at)); return (st.orderOpts && st.orderOpts.ascending) ? r : -r; });
        if(st.limit) rows = rows.slice(0, st.limit);
      }
    }
    return rows;
  }

  function builder(table){
    var st = { table: table };
    var api = {};
    ['select','eq','in','is','not','gte','lt','lte','gt','like','ilike','or','order','range','limit','update','insert','delete','upsert'].forEach(function(m){
      api[m] = function(a, b, c){
        if(m === 'select') st.cols = a;
        // تسجيل حمولة الكتابة — عشان الاختبارات تتأكد من اللي اتبعت فعلاً
        if(m === 'insert' || m === 'update' || m === 'upsert') st.payload = a;
        if(m === 'insert') st.inserted = true;
        if(m === 'delete') st.deleted = true;
        if(m === 'gte' && a === 'created_at') st.gte = {col:a, val:b};
        if(m === 'lt'  && a === 'created_at') st.lt  = {col:a, val:b};
        if(m === 'eq'  && a === 'status')     st.eqStatus = b;
        if(m === 'eq'  && a === 'id')         st.eqId = b;
        // ربط الاستبدال (3 أكتوبر): «اتعمله استبدال» بيستعلم بـexchange_of — من غير التطبيق الستب
        // بيرجّع كل الأوردرات كأنها استبدالات والفحص بيعدّي أعمى (درس 33)
        if(m === 'eq'  && a === 'exchange_of') st.eqExchange = b;
        if(m === 'eq'  && a === 'wa_id') st.eqWa = b;
        // سجل عام لكل الفلاتر (بيتطبّق على جداول الاستثناءات بس — الباقي بنفس سلوكه القديم بالحرف)
        if(m === 'eq' || m === 'gte' || m === 'gt' || m === 'lt' || m === 'lte' || m === 'in' || m === 'is' || m === 'like'){
          (st.f = st.f || []).push({ op: m, col: a, val: b });
        }
        if(m === 'in'  && a === 'status')     st.inStatus = b;
        if(m === 'range'){ st.from = a; st.to = b; }
        if(m === 'order'){ st.order = a; st.orderOpts = b; }
        if(m === 'limit'){ st.limit = a; }
        if(m === 'or'){ st.or = a; }
        // `.not(col, op, val)` — تلات باراميترات. كانت مقبولة في السلسلة
        // ومابتتطبّقش خالص، يعني استعلام بيضيّق كان بيرجّع **كل** الصفوف
        // وأي فحص عليه بيعدّي وهو أعمى (درس 33).
        if(m === 'not'){ st.not = {col:a, op:b, val:c}; }
        return api;
      };
    });
    api.maybeSingle = function(){ st.single = true; return api; };
    api.single      = function(){ st.single = true; return api; };
    api.then = function(res){
      window.__calls.push(JSON.parse(JSON.stringify(st)));
      if(window.__failOrders && table === 'orders' && String(st.cols||'').indexOf('created_at') >= 0){
        return Promise.resolve({data:null, error:{message:'شبكة مقطوعة (اختبار)'}}).then(res);
      }
      // 🔴 `insert().select().single()` لازم يرجّع **الصف المُدخل**. الستب
      // كان بيرجّع `rows[0]` يعني **صف قديم عشوائي** من نفس الجدول — أي
      // اختبار بيقرا رد الإدخال كان بيشوف داتا مالهاش علاقة، وده بيخلي
      // الفحص يعدّي أو يقع لأسباب مالهاش علاقة بالكود.
      if(st.inserted && st.single){
        var ins = st.payload && st.payload.length ? st.payload[0] : st.payload;
        var row = Object.assign({id:'new-'+(window.__calls.length)}, ins||{});
        return Promise.resolve({data: project([row], st.cols)[0], error:null}).then(res);
      }
      // الردود المحفوظة: التعديل والحذف بيتطبّقوا فعلاً على __QR زي السيرفر —
      // من غيره أي فحص «اتحفظ؟» بيقرا فيكستشر ماتغيّرش (الترتيب/الاسم)
      if(table === 'wa_quick_replies' && st.eqId && Array.isArray(window.__QR)){
        if(st.deleted) window.__QR = window.__QR.filter(function(q){ return q.id !== st.eqId; });
        else if(st.payload && !st.inserted) window.__QR.forEach(function(q){ if(q.id === st.eqId) Object.assign(q, st.payload); });
      }
      // v86 — السيرفر لسه مافيهوش أعمدة الـAgent الجديدة (الواجهة اترفعت قبل الـmigration): نفس خطأ PostgREST للعمود المجهول
      if(window.__ESC_NO_COL && table === 'wa_conversations' && st.not && st.not.col === 'ai_escalated_at'){
        return Promise.resolve({data:null, error:{code:'42703', message:'column wa_conversations.ai_escalated_at does not exist'}}).then(res);
      }
      // v89 — السيرفر قبل عمود ai_esc_info (طابور التصعيد): أي استعلام بيطلبه = 42703
      if(window.__ESC_NO_INFO && table === 'wa_conversations' && String(st.cols||'').indexOf('ai_esc_info') >= 0){
        return Promise.resolve({data:null, error:{code:'42703', message:'column wa_conversations.ai_esc_info does not exist'}}).then(res);
      }
      if(window.__AI_NO_COLS && table === 'ai_settings' && String(st.cols||'').indexOf('auto_changed_at') >= 0){
        return Promise.resolve({data:null, error:{code:'42703', message:'column ai_settings.auto_changed_at does not exist'}}).then(res);
      }
      // (21 نوفمبر) `__AI_NO_NEW_COLS`: السيرفر لسه مافيهوش أعمدة الجدول/ON DEVELOP (الواجهة اترفعت قبل الـmigration)
      if(window.__AI_NO_NEW_COLS && table === 'ai_settings' && String(st.cols||'').indexOf('schedule_on') >= 0){
        return Promise.resolve({data:null, error:{code:'42703', message:'column ai_settings.schedule_on does not exist'}}).then(res);
      }
      // `__QR_NO_NOTES`: السيرفر لسه مافيهوش عمود ai_notes (v85 اترفعت قبل الـmigration) — نفس خطأ PostgREST للعمود المجهول
      if(window.__QR_NO_NOTES && table === 'wa_quick_replies' && String(st.cols||'').indexOf('ai_notes') >= 0){
        return Promise.resolve({data:null, error:{code:'42703', message:'column wa_quick_replies.ai_notes does not exist'}}).then(res);
      }
      var raw = rowsFor(table, st);
      if(raw === null){
        // الجدول مش موجود (الـSQL لسه ماتطبّقش) — نفس شكل خطأ PostgREST الحقيقي
        return Promise.resolve({data:null, error:{code:'PGRST205', message:"Could not find the table 'public." + table + "' in the schema cache"}}).then(res);
      }
      var rows = project(raw, st.cols);
      var out = st.single ? {data: rows[0] || null, error:null} : {data: rows, error:null, count: rows.length};
      // تأخير رد اختياري لجدول/استعلام بعينه (`__TABLE_DELAY(table, st)` → ms) — اختبار «رد قديم وصل بعد ما الموظف فتح أوردر تاني»
      var dl = typeof window.__TABLE_DELAY === 'function' ? window.__TABLE_DELAY(table, st) : 0;
      if(dl) return new Promise(function(r){ setTimeout(function(){ r(out); }, dl); }).then(res);
      return Promise.resolve(out).then(res);
    };
    return api;
  }

  function statsFor(args){
    var rows = TABLES.orders.slice();
    if(args && args.p_from) rows = rows.filter(function(o){ return o.created_at.slice(0,10) >= args.p_from; });
    if(args && args.p_to)   rows = rows.filter(function(o){ return o.created_at.slice(0,10) <= args.p_to; });
    var D=['delivered','Delivered'], R=['returned','Returned to business'];
    var n=function(f){ return rows.filter(f).length; };
    var s=function(f){ return rows.filter(f).reduce(function(a,o){return a+(o.total_cost||0);},0); };
    return {total_count:rows.length, pending:n(function(o){return o.status==='pending';}),
      confirmed:n(function(o){return o.status==='confirmed';}), delivered:n(function(o){return D.indexOf(o.status)>=0;}),
      cancelled:n(function(o){return o.status==='cancelled';}), returned:n(function(o){return R.indexOf(o.status)>=0;}),
      bosta_ready:0, processed:n(function(o){return o.status!=='pending';}), positive:n(function(o){return o.status!=='pending';}),
      sum_total:s(function(){return true;}), sum_collected:s(function(o){return D.indexOf(o.status)>=0;}),
      sum_expected:0, sum_lost:0, sum_paymob:0};
  }

  // الريل-تايم: قناة لكل اسم، والهاندلرز بتتسجّل في `__RT_ON` باسم قناتها — الاختبار يقدر
  // يولّع حدث بإيده ويتأكد إن الجدول على القناة الصح (من غير ما يتغيّر أي سلوك قديم —
  // الـon كان بيرجّع القناة وبس، والـsubscribe بيرد SUBSCRIBED)
  function mkChan(name){
    var chan = {};
    chan.on = function(type, opts, cb){ (window.__RT_ON = window.__RT_ON || []).push({ channel: name, type: type, opts: opts, cb: cb }); return chan; };
    chan.subscribe = function(cb){ if(cb) setTimeout(function(){ cb('SUBSCRIBED'); },0); return chan; };
    return chan;
  }

  var client = {
    auth: {
      // access_token لازم يكون موجود — الكود بيقراه عشان ينادي الـEdge Functions
      // (staff.js و wa-verify-number). من غيره النداء بيفشل بـ«الجلسة انتهت».
      getSession: function(){ return Promise.resolve({data:{session:{user:{id:'u1', email:'admin@test.local'}, access_token:'stub-jwt'}}, error:null}); },
      getUser:    function(){ return Promise.resolve({data:{user:{id:'u1', email:'admin@test.local', user_metadata:{}}}, error:null}); },
      signOut:    function(){ return Promise.resolve({error:null}); },
      onAuthStateChange: function(){ return {data:{subscription:{unsubscribe:function(){}}}}; }
    },
    from: builder,
    rpc: function(name, args){
      window.__calls.push({rpc:name, args:args||null});
      // هوك اختياري: الاختبار يقدر يحاكي أثر RPC (زي transfer_stock بيحرّك
      // __STOCK) — لو الهوك رجّع قيمة بتتبعت زي ما هي، غير كده السلوك القديم.
      // ⚠ الاسم __RPC_HOOK عمداً — الاختبارات القديمة بتستخدم __RPC كمصفوفة تسجيل
      if(typeof window.__RPC_HOOK === 'function'){ var hooked = window.__RPC_HOOK(name, args); if(hooked) return Promise.resolve(hooked); }
      if(name === 'sahl_orders_stats') return Promise.resolve({data: statsFor(args), error:null});
      // تنبيه الدمج (v82): أوردرات «جاهز للشحن» اللي تليفونها متكرر بس — نفس الـSQL (التطبيع = normalizePhone).
      // `__MERGE_RPC_MISSING` = السيرفر لسه مافيهوش الدالة (PGRST202) → الواجهة لازم ترجع للاستعلام القديم
      if(name === 'merge_candidates_v1'){
        if(window.__MERGE_RPC_MISSING) return Promise.resolve({data:null, error:{code:'PGRST202', message:'Could not find the function public.merge_candidates_v1(p_tenant) in the schema cache'}});
        var MS = ['bosta_assigned','BOSTA AUTO','bosta_auto','BOSTA2','bosta2'], AR = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';
        var np = function(p){ return String(p || '').replace(/[٠-٩۰-۹]/g, function(d){ return String(AR.indexOf(d) % 10); })
          .replace(/\D/g, '').replace(/^20/, '').replace(/^0+/, ''); };
        var mc = {}, mrows = (window.__ORDERS || []).filter(function(o){ return MS.indexOf(o.status) >= 0 && np(o.phone); });
        mrows.forEach(function(o){ mc[np(o.phone)] = (mc[np(o.phone)] || 0) + 1; });
        return Promise.resolve({data: mrows.filter(function(o){ return mc[np(o.phone)] >= 2; }).map(function(o){
          return { order_uid:o.order_uid, tracking_no:o.tracking_no, customer_name:o.customer_name, city:o.city, phone:o.phone, total_cost:o.total_cost, status:o.status };
        }), error:null});
      }
      // تقرير الإلغاء (v90): `__CANCEL_REPORT` = رد السيرفر · `__CANCEL_REPORT_MISSING` = الدالة لسه مش على السيرفر (PGRST202)
      if(name === 'cancel_report'){
        if(window.__CANCEL_REPORT_MISSING) return Promise.resolve({data:null, error:{code:'PGRST202', message:'Could not find the function public.cancel_report(p_weeks) in the schema cache'}});
        return Promise.resolve({data: window.__CANCEL_REPORT || null, error:null});
      }
      // شاشة الصبح (v93): `__KPI_BOARD` = رد `kpi_board` (object أو دالة بترجّعه · الافتراضي null = ولا عنصر بيبان زي قبل v93) ·
      // `__KPI_MISSING` = الدالة مش على السيرفر (PGRST202) · `__KPI_FAIL` = النت واقع · `__KPI_DELAY` = الرد بيتأخر (ms) · `__KPI_SET_FAIL` = الحفظ بيترفض
      if(name === 'kpi_board'){
        if(window.__KPI_MISSING) return Promise.resolve({data:null, error:{code:'PGRST202', message:'Could not find the function public.kpi_board without parameters in the schema cache'}});
        if(window.__KPI_FAIL) return Promise.resolve({data:null, error:{message:'TypeError: Failed to fetch'}});   // النت واقع (مش «الدالة مش موجودة»)
        var kb = typeof window.__KPI_BOARD === 'function' ? window.__KPI_BOARD() : window.__KPI_BOARD;
        var kres = {data: kb ? JSON.parse(JSON.stringify(kb)) : null, error:null};
        if(window.__KPI_DELAY) return new Promise(function(res){ setTimeout(function(){ res(kres); }, window.__KPI_DELAY); });
        return Promise.resolve(kres);
      }
      if(name === 'kpi_set_enabled'){
        if(window.__KPI_SET_FAIL) return Promise.resolve({data:{ok:false, error:'admin_only'}, error:null});
        if(window.__KPI_BOARD && typeof window.__KPI_BOARD === 'object') window.__KPI_BOARD.enabled = !!(args && args.p_on);
        return Promise.resolve({data:{ok:true, enabled: !!(args && args.p_on)}, error:null});
      }
      // الحضور من الموبايل (v94): `__ATT_BOARD` = رد `att_board` (object أو دالة(args) · الافتراضي null = الموديول ساكت زي قبل v94) ·
      // `__ATT_MISSING` = الدوال مش على السيرفر (PGRST202) · `__ATT_FAIL` = النت واقع · `__ATT_DELAY` = رد اللوحة بيتأخر (ms) ·
      // `__ATT_R` = دالة(name, args) لرد باقي دوال att_* (ترجّع object أو Promise) · `__ATTC` = سجل نداءات att_* كلها
      if(name.indexOf('att_') === 0){
        (window.__ATTC = window.__ATTC || []).push({name:name, args: args ? JSON.parse(JSON.stringify(args)) : null});
        if(window.__ATT_MISSING) return Promise.resolve({data:null, error:{code:'PGRST202', message:'Could not find the function public.' + name + ' in the schema cache'}});
        if(window.__ATT_FAIL) return Promise.resolve({data:null, error:{message:'TypeError: Failed to fetch'}});
        if(name === 'att_board'){
          var ab = typeof window.__ATT_BOARD === 'function' ? window.__ATT_BOARD(args) : window.__ATT_BOARD;
          var ares = {data: ab ? JSON.parse(JSON.stringify(ab)) : null, error:null};
          if(window.__ATT_DELAY) return new Promise(function(res){ setTimeout(function(){ res(ares); }, window.__ATT_DELAY); });
          return Promise.resolve(ares);
        }
        var ar = typeof window.__ATT_R === 'function' ? window.__ATT_R(name, args) : null;
        return Promise.resolve(ar).then(function(v){ return {data: v ? JSON.parse(JSON.stringify(v)) : null, error:null}; });
      }
      if(name === 'wa_inbox_status')   return Promise.resolve({data:{verified:false}, error:null});
      return Promise.resolve({data:null, error:null});
    },
    channel: function(name){ (window.__RT_CHANNELS = window.__RT_CHANNELS || []).push(name); return mkChan(name); },
    removeChannel: function(){},
    storage: { from: function(){ return {
      // ⚠️ الافتراضي **روابط فاضية** زي ما كان بالحرف — الاختبارات القديمة
      // بتعتمد إن الصور مابتترسمش. الاختبار اللي محتاج صورة حقيقية بيحقن
      // `window.__MEDIA` = {مسار: رابط}، ومن غيره مفيش أي تغيير في السلوك.
      createSignedUrls: function(paths){
        var m = window.__MEDIA || {}, out = [];
        for(var i=0;i<(paths||[]).length;i++){
          if(m[paths[i]]) out.push({ path: paths[i], signedUrl: m[paths[i]] });
        }
        return Promise.resolve({data: out, error: null});
      },
      // v83: قايمة فولدر (حجم صور الردود المحفوظة) — `window.__STORAGE_LIST` = {فولدر: [{name, metadata:{size}}]}.
      // الافتراضي قايمة فاضية (مفيش أحجام = مفيش علامة «تقيلة») زي قبل v83.
      list: function(dir){
        window.__LIST_CALLS = (window.__LIST_CALLS || 0) + 1;
        var m = window.__STORAGE_LIST || {};
        return Promise.resolve({ data: (m[dir] || []).map(function(o){ return JSON.parse(JSON.stringify(o)); }), error: null });
      },
      // ⚠️ الافتراضي **فشل** زي ما كان بالحرف. الاختبار اللي بيجرّب مسار
      // رفع بيشغّل `window.__UPLOAD_OK=true`، والمسارات بتتسجّل في
      // `__UPLOADS` عشان الفحص يتأكد من **شكل المسار** اللي اتبعت فعلاً
      // (عزل المتجر بيعتمد على أول مجلد).
      upload: function(path, file, opts){
        window.__UPLOADS = window.__UPLOADS || [];
        window.__UPLOADS.push(path);
        // الملف نفسه + الـcontentType — عشان الفحص يقرا **البايتات اللي اترفعت**
        // مش الامتداد بس (webp متسمّي .jpg = نفس الموت عند ميتا)
        window.__UPLOAD_FILES = window.__UPLOAD_FILES || [];
        window.__UPLOAD_FILES.push({ path: path, file: file, contentType: opts && opts.contentType });
        if(!window.__UPLOAD_OK) return Promise.resolve({data:null, error:{message:'stub'}});
        return Promise.resolve({data:{path:path}, error:null});
      }
    }; } },
    functions: { invoke: function(slug, opts){
      var body = (opts && opts.body) || {};
      window.__FNCALLS = window.__FNCALLS || [];
      window.__FNCALLS.push({ slug: slug, body: body });
      // من غير __FN بيفضل السلوك القديم بالحرف (فشل ثابت) عشان الاختبارات القديمة
      if(!window.__FN) return Promise.resolve({data:{ok:false}, error:null});
      // ⚠️ `__FN` مسموح يرجّع **Promise** — الـEdge Function الحقيقية بتاخد وقت،
      // ورد فوري بيخلي الحالة المؤقتة (الفقاعة المعلّقة) مستحيل مراقبتها فيبان
      // كأنها مش موجودة. الرد الفوري لسه شغال زي ما هو لو رجّع object عادي.
      return Promise.resolve(window.__FN(slug, body)).then(function(d){
        return { data: d, error: null };
      });
    } }
  };

  // اعتراض نداءات Edge Functions — بيتفعّل بس لو الاختبار حط window.__FN
  // (الافتراضي مطفي فالاختبارات القديمة بنفس سلوكها بالحرف)
  var _fetch = window.fetch;
  window.fetch = function(url, opt){
    var u = String(url || '');
    if(window.__FN && u.indexOf('/functions/v1/') >= 0){
      var slug = u.split('/functions/v1/')[1].split('?')[0];
      var body = {};
      try{ body = JSON.parse((opt && opt.body) || '{}'); }catch(e){}
      window.__FNCALLS = window.__FNCALLS || [];
      window.__FNCALLS.push({ slug: slug, body: body, auth: !!(opt && opt.headers && opt.headers.Authorization) });
      var out = window.__FN(slug, body);
      return Promise.resolve({
        ok: out.status ? out.status < 400 : true,
        status: out.status || 200,
        json: function(){ return Promise.resolve(out.body); }
      });
    }
    return _fetch.apply(window, arguments);
  };

  window.supabase = { createClient: function(){ return client; } };
})();
