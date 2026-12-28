// ===== netz.js – Verbindung zur gemeinsamen Zeitenliste auf der eigenen Webseite =====
// Auf claude.ai ist dieser Teil aus, dort übernimmt das die Datenbank von Claude (siehe stand.js). Die Adresse trägt werkzeug/webseite/bauen.py ein.
// Auf der Webseite gibt es keine Konten: Jeder Browser würfelt sich einmal eine Nummer und einen geheimen Schlüssel. Damit trägt er seine Zeit ein, und nur er kann sie ändern.
// Was eine glaubwürdige Zeit ist, prüft die Datenbank (werkzeug/webseite/datenbank.sql).
'use strict';
(() => {
  R.WEBSEITE = 'https://semlao.github.io/grandlap/'; // dorthin schickt die Seite auf claude.ai ihre Besucher
  const ZIEL = R.NETZ || { url: 'https://pcoxmbdvdjfzqnqamikw.supabase.co', key: 'sb_publishable_IwRBBWriN0fZMdTt2uD_jA_OOByVQB0' }; if (!ZIEL.url) { R.netz = null; return; }
  const gut = i => i && /^[0-9a-f-]{36}$/.test(i.id) && typeof i.key == 'string' && i.key.length >= 40;
  let ich = null; try { ich = JSON.parse(localStorage.getItem('grandlap-ich')); } catch { }
  if (!gut(ich)) { const b = crypto.getRandomValues(new Uint8Array(48)), h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); // 16 Bytes Nummer (UUID Version 4), 32 Bytes Schlüssel
    ich = { id: `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${(8 + (b[8] & 3)).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`, key: h.slice(32) }; try { localStorage.setItem('grandlap-ich', JSON.stringify(ich)); } catch { } }
  const ruf = async (name, daten, sek = 8) => { const stopp = new AbortController(), uhr = setTimeout(() => stopp.abort(), sek * 1000);
    try { const r = await fetch(`${ZIEL.url}/rest/v1/rpc/grandlap_${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ZIEL.key }, body: JSON.stringify(daten), signal: stopp.signal, cache: 'no-store', credentials: 'omit' }); if (!r.ok) throw new Error(`${name}: ${r.status}`); return await r.json(); } finally { clearTimeout(uhr); } };
  R.netz = {
    // die Liste eines Tages; t = eigene Zeit in Tausendsteln, habe = diese Fahrt ist schon da
    liste: ({ tag, strecke, f, t = null, habe = null }) => ruf('liste', { p_tag: tag, p_strecke: strecke, p_f: f, p_spieler: ich.id, p_t: t, p_habe: habe || null }),
    eintragen: ({ tag, strecke, f, name, t, auto, geist }) => ruf('eintragen', { p_spieler: ich.id, p_schluessel: ich.key, p_tag: tag, p_strecke: strecke, p_f: f, p_name: name, p_t: t, p_auto: auto, p_geist: geist }, 15),
    code: c => ruf('code', { p_code: c }) };
})();
