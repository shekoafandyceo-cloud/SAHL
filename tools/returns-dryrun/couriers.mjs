// Bosta وJ&T متقلّدين على بورت محلي، بأشكال الردود الحقيقية (اتاخدت من حساب عتبة 30 ديسمبر). مفيش أي نداء بيطلع بره الجهاز.
// التحكم من الاختبار: POST /__ctl { mode, state, … } · GET /__log
import http from 'node:http';
const S = { mode: '', bosta: [], jt: [], log: [], fee: 111.72, state: {}, trace: {} };
let seq = 7000000000;
const read = (q) => new Promise((r) => { const c = []; q.on('data', (x) => c.push(x)); q.on('end', () => r(Buffer.concat(c).toString())); });
http.createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x'), p = u.pathname, body = await read(q), out = (c, b) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(typeof b === 'string' ? b : JSON.stringify(b)); };
  const good = (d) => out(200, { success: true, message: 'Done successfully.', data: d });
  if (p === '/__ctl') { Object.assign(S, JSON.parse(body)); return out(200, {}); }
  if (p === '/__log') return out(200, S);
  if (p.startsWith('/bosta')) {
    const b = p.slice(6); S.log.push([q.method, b, body ? JSON.parse(body) : null]);
    const ALT = q.headers.authorization === 'local-bosta-alt-key-000000';      // حساب تاني: شحناته لوحده، وأسعاره أقل
    if (!ALT && q.headers.authorization !== 'local-bosta-key') return out(401, { success: false, message: 'Invalid authorization token or API key' });
    if (S.mode === 'down') return out(503, '<html>down</html>');
    if (b === '/cities') return good({ list: [{ _id: 'CAI', name: 'Cairo', nameAr: 'القاهره' }, { _id: 'GIZ', name: 'Giza', nameAr: 'الجيزه' }, { _id: 'MAT', name: 'Matrouh', nameAr: 'مرسي مطروح' }, { _id: 'ALX', name: 'Alexandria', nameAr: 'الاسكندريه' }] });
    if (b === '/cities/CAI/districts') return good([{ zoneId: 'z1', zoneOtherName: 'السلام', districtId: 'd1', districtOtherName: 'مدينه السلام', pickupAvailability: true }, { zoneId: 'z1', zoneOtherName: 'السلام', districtId: 'd2', districtOtherName: 'النهضه', pickupAvailability: true }, { zoneId: 'z9', zoneOtherName: 'بدر', districtId: 'd9', districtOtherName: 'مدينه بدر', pickupAvailability: false }]);
    if (b === '/cities/GIZ/districts') return good([{ zoneId: 'g1', zoneOtherName: 'المهندسين', districtId: 'g1', districtOtherName: 'المهندسين', pickupAvailability: true }]);
    if (b === '/pickup-locations') return good(ALT ? { list: [{ _id: 'ALOC1', locationName: 'فرع قديم', isDefault: true, address: { city: { name: 'Giza', nameAr: 'الجيزه' }, district: { _id: 'gx', nameAr: 'الهرم' }, firstLine: 'شارع 1' } }, { _id: 'ALOC2', locationName: 'المخزن', address: { city: { name: 'Cairo', nameAr: 'القاهره' }, zone: { nameAr: 'السلام' }, district: { _id: 'd1', nameAr: 'مدينه السلام' }, firstLine: 'أطلس' } }] }
      : { list: [{ _id: 'LOC1', locationName: 'المخزن الرئيسي', isDefault: true, address: { city: { name: 'Cairo', nameAr: 'القاهره' }, district: { _id: 'd1', nameAr: 'مدينه السلام' } } }] });
    if (b === '/pricing/shipment/calculator') return good({ priceAfterVat: u.searchParams.get('size') === 'Light Bulky' ? 231.42 : ALT ? S.fee - 20 : S.fee });
    if (b === '/deliveries' && q.method === 'POST') {
      const j = JSON.parse(body);
      if (S.mode === 'reject') return out(400, { success: false, message: 'districtId is not valid', errorCode: 777 });
      if (S.bosta.some((x) => x.uniqueBusinessReference === j.uniqueBusinessReference)) return out(400, { success: false, message: 'uniqueBusinessReference should be unique' });
      if (S.mode === 'lost_before') return s.destroy();
      const d = { ...j, alt: ALT, _id: 'B' + seq, trackingNumber: String(seq++), type: { code: j.type }, creationTimestamp: Date.now(), state: { code: 10, value: 'Pickup requested' } }; S.bosta.push(d);
      if (S.mode === 'lost_after' || S.mode === 'lost_after_blind') return s.destroy();
      return good({ _id: d._id, trackingNumber: d.trackingNumber, state: d.state, message: 'Delivery created successfully!' });
    }
    if (b === '/deliveries/search') return S.mode === 'lost_after_blind' ? out(500, {}) : good({ count: 0, deliveries: S.bosta.filter((x) => x.alt === ALT) });
    const m = b.match(/^\/deliveries\/business\/(\d+)$/); if (m && S.bosta.some((x) => x.trackingNumber === m[1] && x.alt !== ALT)) return out(404, { success: false, message: 'not found' }); if (m) return S.state[m[1]] ? good(S.state[m[1]]) : out(404, { success: false, message: 'not found' });
    return out(404, { message: 'nope ' + b });
  }
  if (p.startsWith('/jt/')) {
    const path = p.slice(4), biz = JSON.parse(new URLSearchParams(body).get('bizContent')); S.log.push(['JT', path, biz]);
    const jt = (code, msg, data) => out(200, { code, msg, data });
    if (path === 'order/getOrders') return S.mode === 'jt_query_down' ? out(500, 'x') : jt('1', 'success', S.jt.filter((x) => biz.serialNumber.includes(x.txlogisticId)));
    if (path === 'order/addOrder') {
      if (S.mode === 'jt_reject') return jt('145003060', 'prov error');
      if (biz.expressType === 'EX' && !biz.exdrDescription) return jt('145003319', 'EX order or DR order EXDR_DESCRIPTION cannot be empty');
      const n = String(seq++).padStart(12, '0'), a = { txlogisticId: biz.txlogisticId, billCode: 'JEG' + n, sortingCode: '11,A', itemsValue: Number(biz.itemsValue), remark: biz.remark }; S.jt.push(a);   // نفس الـid مرتين مقبول (زي الـSandbox)
      let back; if (biz.expressType === 'EX') { back = 'JEG' + String(seq++).padStart(12, '0'); S.jt.push({ txlogisticId: biz.txlogisticId + '-001', billCode: back, itemsValue: 0 }); }
      if (S.mode === 'jt_slow') await new Promise((r) => setTimeout(r, 400));
      if (S.mode === 'jt_lost') return s.destroy();
      return jt('1', 'success', { txlogisticId: biz.txlogisticId, billCode: a.billCode, ...(back ? { backBillCode: back } : {}), sortingCode: '11,A' });
    }
    if (path === 'trace/subscribe') return jt('1', 'success', null);
    if (path === 'logistics/trace') return jt('1', 'success', biz.billCodes.split(',').map((c) => ({ billCode: c, details: S.trace[c] || [] })));
    if (path === 'waybill/getWaybillInfo') return jt('1', 'success', biz.waybillNos.map((c) => ({ waybillNo: c, totalFreight: 25.08 })));
    if (path === 'order/printOrder') return jt('1', 'success', { billCode: biz.billCode, base64EncodeContent: Buffer.from('%PDF-1.4 test').toString('base64') });
    return jt('999', 'nope');
  }
  out(404, {});
}).listen(Number(process.argv[2] || 5597), '127.0.0.1', () => console.log('couriers ready'));
