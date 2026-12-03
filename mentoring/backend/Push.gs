/**
 * File: Push.gs — Push notification lewat Firebase Cloud Messaging (FCM HTTP v1, gratis).
 * Butuh Script Properties:
 *   FCM_PROJECT_ID        = ID project Firebase (mis. primajana-mentor)
 *   FCM_SERVICE_ACCOUNT   = isi lengkap file JSON service account (lihat README)
 * Jika belum diisi, push dilewati tanpa error (aplikasi tetap jalan dengan polling saat dibuka).
 */

function fcmAccessToken_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('fcm_at');
  if (c) return c;
  const props = PropertiesService.getScriptProperties();
  const sa = parseJson_(props.getProperty('FCM_SERVICE_ACCOUNT'), null);
  if (!sa || !sa.private_key || !sa.client_email) return null;
  const now = Math.floor(Date.now() / 1000);
  const enc = o => Utilities.base64EncodeWebSafe(JSON.stringify(o)).replace(/=+$/, '');
  const head = enc({ alg: 'RS256', typ: 'JWT' });
  const claim = enc({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const sig = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(head + '.' + claim, sa.private_key)).replace(/=+$/, '');
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + claim + '.' + sig },
  });
  const j = parseJson_(res.getContentText(), {});
  if (!j.access_token) { console.warn('FCM token gagal: ' + res.getContentText()); return null; }
  cache.put('fcm_at', j.access_token, 3000);
  return j.access_token;
}

function sendPush_(userId, title, body, link, opt) {
  const props = PropertiesService.getScriptProperties();
  const project = props.getProperty('FCM_PROJECT_ID');
  const appUrl = (props.getProperty('APP_URL') || '').replace(/\/$/, '');
  if (!project) return;
  const tokens = T_('PushTokens').findBy('userId', userId);
  if (!tokens.length) return;
  const at = fcmAccessToken_();
  if (!at) return;
  const reqs = tokens.map(t => ({
    url: 'https://fcm.googleapis.com/v1/projects/' + project + '/messages:send',
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + at },
    payload: JSON.stringify({ message: {
      token: t.token,
      data: { title: String(title), body: String(body || ''), link: String(link || ''), orderId: String(opt.orderId || ''), urgent: opt.urgent ? '1' : '0' },
      webpush: {
        headers: { Urgency: opt.urgent ? 'high' : 'normal', TTL: opt.urgent ? '60' : '86400' },
        notification: { title: String(title), body: String(body || ''), icon: appUrl ? appUrl + '/icons/icon-192.png' : undefined,
          badge: appUrl ? appUrl + '/icons/badge-72.png' : undefined, tag: opt.orderId || undefined,
          renotify: !!opt.urgent, requireInteraction: !!opt.urgent, vibrate: opt.urgent ? [300, 100, 300, 100, 300] : undefined },
        fcm_options: appUrl ? { link: appUrl + '/' + (link || '') } : undefined,
      },
    } }),
  }));
  const res = UrlFetchApp.fetchAll(reqs);
  const dead = [];
  res.forEach((r, i) => {
    const code = r.getResponseCode();
    if (code === 404 || (code === 400 && /UNREGISTERED|registration token/i.test(r.getContentText()))) dead.push(tokens[i]._row);
  });
  if (dead.length) {
    const sh = T_('PushTokens').sh;
    dead.sort((a, b) => b - a).forEach(row => { try { sh.deleteRow(row); } catch (e) {} });
    _tables['PushTokens'] = null;
  }
}

/** Jalankan manual dari editor untuk menguji push ke akun admin pertama. */
function testPush() {
  _resetMemo_();
  const a = admins_()[0];
  sendPush_(a.id, 'Tes notifikasi', 'Push notification Primajana Mentor berfungsi.', '#/notifs', {});
  Logger.log('Push dikirim ke ' + a.email + ' (pastikan admin sudah mengaktifkan notifikasi di aplikasi).');
}
