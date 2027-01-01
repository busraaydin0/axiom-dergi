// Uçtan uca akış testi: gönderim -> editör -> hakem -> karar -> revizyon -> kabul -> yayın -> DOI/Zenodo
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.DB_FILE = path.join(os.tmpdir(), `dergi-test-${Date.now()}.sqlite`);
process.env.NO_LISTEN = '1';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dergi-uploads-'));
const cleanup = () => { for (const p of [process.env.DB_FILE, `${process.env.DB_FILE}.secret`, process.env.UPLOAD_DIR]) fs.rmSync(p, { force: true, recursive: true }); };
const { createApp } = await import('../src/index.js');
const server = createApp().listen(0);
const base = `http://localhost:${server.address().port}/api`;

const call = async (method, url, { token, body, form } = {}) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const r = await fetch(base + url, { method, headers, body: form ?? (body ? JSON.stringify(body) : undefined) });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data };
};
const login = async (email) => (await call('POST', '/auth/login', { body: { email, password: 'demo1234' } })).data.token;
let n = 0; const ok = (m) => console.log(`✓ ${++n}. ${m}`);

try {
  const [yazar, hakem, hakem2, editor, admin] = await Promise.all(
    ['yazar@ornek.org', 'hakem1@ornek.org', 'hakem2@ornek.org', 'editor@ornek.org', 'admin@ornek.org'].map(login));
  ok('Tüm roller giriş yapabiliyor');

  // Yetki sınırları
  assert.equal((await call('GET', '/admin/settings', { token: editor })).status, 403);
  assert.equal((await call('GET', '/editor/articles', { token: yazar })).status, 403);
  assert.equal((await call('GET', '/reviewer/assignments', { token: yazar })).status, 403);
  assert.equal((await call('GET', '/author/articles')).status, 401);
  ok('Rol bazlı yetkilendirme (401/403) doğru');

  // 1) Yazar gönderir (multipart + dosya)
  const form = new FormData();
  form.append('title', 'Test Makalesi'); form.append('abstract', 'Özet metni'); form.append('keywords', 'yapay zeka, veri bilimi');
  form.append('category_id', '1'); form.append('target_issue_id', '3');
  form.append('file', new Blob(['icerik'], { type: 'text/plain' }), 'makale.txt');
  const sub = await call('POST', '/author/articles', { token: yazar, form });
  assert.equal(sub.status, 201); assert.equal(sub.data.status, 'submitted');
  const id = sub.data.id; ok('Makale gönderildi (submitted)');

  // Geçersiz geçiş: submitted -> published yok, submitted'a doğrudan karar yok
  assert.equal((await call('POST', `/editor/articles/${id}/decision`, { token: editor, body: { decision: 'accept' } })).status, 409);
  ok('Geçersiz durum geçişi engellendi (submitted → accepted)');

  // 2) Editör incelemeye alır
  assert.equal((await call('POST', `/editor/articles/${id}/start-review`, { token: editor, body: {} })).data.status, 'editor_review');
  ok('Editör incelemesinde');

  // 3) Hakem atama (yazar hakem olamaz; uzmanlık eşleşmesi)
  const list = (await call('GET', `/editor/reviewers?article_id=${id}`, { token: editor })).data;
  assert.equal(list[0].full_name.includes('Ahmet'), true, 'uzmanlık eşleşmesi en üstte');
  const as = await call('POST', `/editor/articles/${id}/assign`, { token: editor, body: { reviewer_id: list[0].id } });
  assert.equal(as.status, 201);
  assert.equal((await call('GET', `/editor/articles/${id}`, { token: editor })).data.status, 'reviewer_assigned');
  ok('Hakem atandı (reviewer_assigned), hakeme mail simüle edildi');

  // 4) Hakem kabul eder; metin açılır, yazar kimliği görünmez
  const asg = (await call('GET', '/reviewer/assignments', { token: hakem })).data.find(x => x.article_id === id);
  const before = (await call('GET', `/reviewer/assignments/${asg.id}`, { token: hakem })).data;
  assert.equal(before.body_text, null); assert.equal('author_name' in before, false);
  assert.equal((await call('POST', `/reviewer/assignments/${asg.id}/review`, { token: hakem, body: { score: 7, recommendation: 'minor_revision', comments_to_author: 'x' } })).status, 409);
  await call('POST', `/reviewer/assignments/${asg.id}/respond`, { token: hakem, body: { accept: true } });
  assert.equal((await call('GET', `/editor/articles/${id}`, { token: editor })).data.status, 'under_review');
  ok('Hakem kabul etti → Değerlendirmede (under_review); çift kör korunuyor');

  // 5) Hakem değerlendirmesi
  assert.equal((await call('POST', `/reviewer/assignments/${asg.id}/review`, { token: hakem, body: { score: 11, recommendation: 'accept', comments_to_author: 'x' } })).status, 400);
  assert.equal((await call('POST', `/reviewer/assignments/${asg.id}/review`, { token: hakem, body: { score: 6, recommendation: 'minor_revision', comments_to_author: 'Yöntem bölümünü genişletin.', comments_to_editor: 'Gizli not' } })).status, 200);
  ok('Hakem değerlendirmesi girildi (puan doğrulaması dahil)');

  // 6) Editör revizyon ister; yazar yalnızca hakem yorumunu görür
  assert.equal((await call('POST', `/editor/articles/${id}/decision`, { token: editor, body: { decision: 'revision' } })).status, 400);
  assert.equal((await call('POST', `/editor/articles/${id}/decision`, { token: editor, body: { decision: 'revision', note: 'Hakem yorumlarına göre revize edin.' } })).data.status, 'revision');
  const ad = (await call('GET', `/author/articles/${id}`, { token: yazar })).data;
  assert.equal(ad.reviews[0].label, 'Hakem 1'); assert.equal('comments_to_editor' in ad.reviews[0], false); assert.equal('reviewer_id' in ad.reviews[0], false);
  ok('Revizyon istendi; yazar anonim hakem yorumunu görüyor, editör notu sızmıyor');

  // 7) Yazar revizyon yükler → submitted (v2) → tekrar akış
  const rf = new FormData(); rf.append('response_note', 'Yöntem genişletildi'); rf.append('body_text', 'yeni metin');
  const rv = await call('POST', `/author/articles/${id}/revise`, { token: yazar, form: rf });
  assert.equal(rv.data.status, 'submitted'); assert.equal(rv.data.version, 2);
  await call('POST', `/editor/articles/${id}/start-review`, { token: editor, body: {} });
  ok('Revizyon yüklendi (v2), makale yeniden editör incelemesinde');

  // 8) Hakem reddederse editöre döner
  await call('POST', `/editor/articles/${id}/assign`, { token: editor, body: { reviewer_id: list.find(x => x.full_name.includes('Zeynep')).id } });
  const asg2 = (await call('GET', '/reviewer/assignments', { token: hakem2 })).data.find(x => x.article_id === id);
  await call('POST', `/reviewer/assignments/${asg2.id}/respond`, { token: hakem2, body: { accept: false } });
  assert.equal((await call('GET', `/editor/articles/${id}`, { token: editor })).data.status, 'editor_review');
  assert.equal((await call('GET', '/editor/articles', { token: editor })).data.find(x => x.id === id).reviews_declined, 1);
  ok('Hakem daveti reddedildi → editor_review\'a geri döndü');

  // 8b) Ret yazarda anonim görünür; editör reddi yazara bir kez bildirir
  const inv = (await call('GET', `/author/articles/${id}`, { token: yazar })).data;
  assert.equal(inv.invitations.at(-1).status, 'declined'); assert.equal(JSON.stringify(inv).includes('Zeynep'), false); assert.equal(JSON.stringify(inv).includes('reviewer_id'), false);
  assert.equal((await call('GET', '/author/articles', { token: yazar })).data.find(x => x.id === id).reviews_declined, 1);
  assert.equal((await call('GET', `/editor/articles/${id}`, { token: editor })).data.decline_notified, false);
  assert.equal((await call('POST', `/editor/articles/${id}/notify-decline`, { token: yazar, body: {} })).status, 403);
  assert.equal((await call('POST', `/editor/articles/${id}/notify-decline`, { token: editor, body: {} })).status, 201);
  assert.equal((await call('POST', `/editor/articles/${id}/notify-decline`, { token: editor, body: {} })).status, 409);
  assert.equal((await call('GET', `/editor/articles/${id}`, { token: editor })).data.decline_notified, true);
  assert.ok((await call('GET', `/author/articles/${id}`, { token: yazar })).data.events.at(-1).note.startsWith('Editör bildirimi'));
  assert.ok((await call('GET', '/admin/mail-outbox', { token: admin })).data.some(m => m.template_key === 'reviewer_declined_author' && m.to_email === 'yazar@ornek.org'));
  ok('Hakem reddi yazarda anonim görünüyor; editör yazara bildirebiliyor');

  // 9) Kabul → yayın
  assert.equal((await call('POST', `/editor/articles/${id}/publish`, { token: editor, body: { issue_id: 3 } })).status, 409);
  assert.equal((await call('POST', `/editor/articles/${id}/decision`, { token: editor, body: { decision: 'accept', note: 'Tebrikler' } })).data.status, 'accepted');
  const pub = await call('POST', `/editor/articles/${id}/publish`, { token: editor, body: { issue_id: 3, pages: '1-10' } });
  assert.equal(pub.data.status, 'published'); assert.match(pub.data.doi, /^10\.99999\/dergi\./); assert.ok(pub.data.zenodo_url);
  ok(`Kabul → Yayında; DOI=${pub.data.doi}, Zenodo=${pub.data.zenodo_url}`);

  // 10) Kamuya açık vitrinde görünüyor; ilerleyemeyen durumlar
  const pa = await call('GET', `/public/articles/${id}`);
  assert.equal(pa.status, 200); assert.equal('body_text' in pa.data, false);
  assert.equal((await call('POST', `/editor/articles/${id}/decision`, { token: editor, body: { decision: 'reject', note: 'x' } })).status, 409);
  ok('Yayınlanan makale vitrinde; yayın sonrası durum değişmez');

  // 11) Olay geçmişi + mail kutusu + entegrasyon logları
  const det = (await call('GET', `/editor/articles/${id}`, { token: editor })).data;
  assert.ok(det.events.length >= 8);
  const box = (await call('GET', '/admin/mail-outbox', { token: admin })).data;
  assert.ok(box.some(m => m.template_key === 'article_published') && box.every(m => m.status === 'simulated'));
  const logs = (await call('GET', '/admin/integrations/logs', { token: admin })).data;
  assert.ok(logs.some(l => l.provider === 'crossref') && logs.some(l => l.provider === 'zenodo'));
  ok(`Audit (${det.events.length} olay), ${box.length} simüle mail, entegrasyon logları OK`);

  // 12) Admin: ayar maskeleme, sayfa, şablon, editör ekleme
  const st = (await call('GET', '/admin/settings', { token: admin })).data;
  await call('PUT', '/admin/settings', { token: admin, body: { zenodo_token: 'gizli123' } });
  assert.equal((await call('GET', '/admin/settings', { token: admin })).data.zenodo_token, '********');
  await call('PUT', '/admin/settings', { token: admin, body: { zenodo_token: '********', journal_name: st.journal_name } });
  const pg = await call('POST', '/admin/pages', { token: admin, body: { slug: 'test', title: 'Test', content: 'x' } });
  assert.equal(pg.status, 201);
  assert.equal((await call('PUT', '/admin/mail-templates/decision_accept', { token: admin, body: { subject: 'S {{name}}', body: 'B' } })).status, 200);
  const ne = await call('POST', '/admin/editors', { token: admin, body: { email: 'yeni.editor@ornek.org', full_name: 'Yeni Editör' } });
  assert.deepEqual(ne.data.roles, ['editor']);
  assert.equal((await call('PUT', `/admin/users/${ne.data.id}`, { token: admin, body: { active: false } })).data.active, 0);
  assert.equal((await call('POST', '/auth/login', { body: { email: 'yeni.editor@ornek.org', password: 'demo1234' } })).status, 401);
  ok('Admin: gizli ayar maskeleme, sayfa/şablon/editör yönetimi, pasif kullanıcı girişi engelli');

  // 13) Çift kör: hakem kimliği yazara, yazarın dosya adı hakeme sızmaz; dosyalar doğru kişilere açık
  const mkForm = (name, content = 'v1') => { const x = new FormData(); x.append('title', 'Çift kör'); x.append('abstract', 'Özet'); x.append('keywords', 'enerji'); x.append('file', new Blob([content]), name); return x; };
  const raw = (url, token) => fetch(base + url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const s2 = (await call('POST', '/author/articles', { token: yazar, form: mkForm('Elif Yazar çalışması ğış.pdf') })).data;
  assert.equal(s2.file_name, 'Elif Yazar çalışması ğış.pdf'); assert.equal('file_path' in s2, false);
  await call('POST', `/editor/articles/${s2.id}/start-review`, { token: editor, body: {} });
  assert.equal((await call('POST', `/editor/articles/${s2.id}/decision`, { token: editor, body: { decision: 'accept' } })).status, 409);
  ok('Türkçe dosya adı korunuyor; hakem değerlendirmesi olmadan kabul engelli');
  const [r1, r2] = ['Ahmet', 'Zeynep'].map(x => list.find(y => y.full_name.includes(x)));
  for (const x of [r1, r2]) assert.equal((await call('POST', `/editor/articles/${s2.id}/assign`, { token: editor, body: { reviewer_id: x.id } })).status, 201);
  const authorView = JSON.stringify((await call('GET', `/author/articles/${s2.id}`, { token: yazar })).data);
  assert.ok(!authorView.includes('Ahmet') && !authorView.includes('Zeynep'));
  assert.ok((await call('GET', `/editor/articles/${s2.id}`, { token: editor })).data.events.some(e => e.internal_note.includes('Ahmet')));
  ok('Hakem adı yazara sızmıyor, editör görüyor');
  const find = async (t) => (await call('GET', '/reviewer/assignments', { token: t })).data.find(x => x.article_id === s2.id).id;
  const a1 = await find(hakem), a2 = await find(hakem2);
  assert.equal((await raw(`/reviewer/assignments/${a1}/file`, hakem)).status, 403);
  for (const [t, i] of [[hakem, a1], [hakem2, a2]]) await call('POST', `/reviewer/assignments/${i}/respond`, { token: t, body: { accept: true } });
  const rf1 = await raw(`/reviewer/assignments/${a1}/file`, hakem);
  assert.equal(rf1.status, 200); assert.equal(await rf1.text(), 'v1'); assert.match(rf1.headers.get('content-disposition'), /makale-\d+-v1\.pdf/);
  assert.equal((await raw(`/reviewer/assignments/${a1}/file`, hakem2)).status, 404);
  assert.ok(!JSON.stringify((await call('GET', `/reviewer/assignments/${a1}`, { token: hakem })).data).includes('Elif'));
  ok('Hakem dosyayı kabulden sonra, tarafsız adla indirebiliyor');

  // 14) Sürüm geçmişi ve karardan sonra kapanan değerlendirme
  const review = { score: 8, recommendation: 'accept', comments_to_author: 'İyi' };
  assert.equal((await call('POST', `/reviewer/assignments/${a1}/review`, { token: hakem, body: review })).status, 200);
  await call('POST', `/editor/articles/${s2.id}/decision`, { token: editor, body: { decision: 'revision', note: 'Düzeltin' } });
  assert.equal((await call('POST', `/reviewer/assignments/${a2}/review`, { token: hakem2, body: review })).status, 409);
  ok('Karardan sonra değerlendirme gönderilemiyor');
  await call('POST', `/author/articles/${s2.id}/revise`, { token: yazar, form: mkForm('yeni.pdf', 'v2') });
  for (const [v, t] of [[1, 'v1'], [2, 'v2']]) assert.equal(await (await raw(`/author/articles/${s2.id}/versions/${v}/file`, yazar)).text(), t);
  assert.equal(await (await raw(`/reviewer/assignments/${a1}/file`, hakem)).text(), 'v1');
  assert.equal((await raw(`/author/articles/${s2.id}/versions/1/file`, hakem)).status, 404);
  ok('Revizyonda eski sürüm korunuyor');

  // 15) Yayımlanan makalenin tam metni herkese açık, yayımlanmayanınki kapalı; DOI adresi doğru
  assert.equal((await raw(`/public/articles/${s2.id}/file`)).status, 404);
  await call('POST', `/editor/articles/${s2.id}/start-review`, { token: editor, body: {} });
  await call('POST', `/editor/articles/${s2.id}/decision`, { token: editor, body: { decision: 'accept' } });
  await call('POST', `/editor/articles/${s2.id}/publish`, { token: editor, body: { issue_id: 3 } });
  assert.equal(await (await raw(`/public/articles/${s2.id}/file`)).text(), 'v2');
  assert.equal((await call('GET', `/public/articles/${id}/fulltext`)).data.body_text, 'yeni metin');
  const cl = (await call('GET', '/admin/integrations/logs?provider=crossref', { token: admin })).data[0];
  assert.ok(cl.request_payload.includes(`/makaleler/${s2.id}</resource>`));
  ok('Yayımlanan tam metin herkese açık; DOI makale sayfasına gidiyor');

  // 16) Hakemlik onayı, dosya sınırı, geçici şifre, anahtar ve giriş sınırı
  const nu = (await call('POST', '/auth/register', { body: { email: 'aday@ornek.org', password: 'aday-parola', full_name: 'Aday' } })).data;
  const req = (await call('POST', '/auth/me/become-reviewer', { token: nu.token, body: {} })).data;
  assert.deepEqual(req.roles, ['author']); assert.equal(req.reviewer_requested, 1);
  const appr = (await call('PUT', `/admin/users/${nu.user.id}`, { token: admin, body: { roles: ['author', 'reviewer'] } })).data;
  assert.ok(appr.roles.includes('reviewer')); assert.equal(appr.reviewer_requested, 0);
  ok('Hakemlik yalnızca admin onayıyla');
  const big = await call('POST', '/author/articles', { token: yazar, form: mkForm('b.pdf', new Uint8Array(11 * 1024 * 1024)) });
  assert.equal(big.status, 413); assert.match(big.data.error, /10 MB/);
  ok('Büyük dosyada anlaşılır hata');
  const te = (await call('POST', '/admin/editors', { token: admin, body: { email: 'e3@ornek.org', full_name: 'E3' } })).data;
  assert.ok(te.temp_password.length >= 12);
  assert.equal((await call('POST', '/auth/login', { body: { email: 'e3@ornek.org', password: te.temp_password } })).status, 200);
  const forged = jwt.sign({ id: 1 }, 'dev-secret-degistirin');
  assert.equal((await call('GET', '/admin/users', { token: forged })).status, 401);
  ok('Geçici şifre rastgele; eski varsayılan anahtarla sahte giriş engelli');
  // 17) Çıkar çatışması: editör ve admin kendi makalesini yönetemez, başka editör yönetebilir
  const users = (await call('GET', '/admin/users', { token: admin })).data;
  const edUser = users.find(u => u.email === 'editor@ornek.org');
  await call('PUT', `/admin/users/${edUser.id}`, { token: admin, body: { roles: ['author', 'editor'] } });
  for (const [own, other] of [[editor, admin], [admin, editor]]) {
    const art = (await call('POST', '/author/articles', { token: own, form: mkForm('kendi.pdf', 'x') })).data;
    const url = `/editor/articles/${art.id}`;
    for (const [m, p, body] of [['GET', ''], ['GET', '/file'], ['GET', '/versions/1/file'], ['POST', '/start-review', {}],
      ['POST', '/assign', { reviewer_id: nu.user.id }], ['POST', '/decision', { decision: 'accept' }], ['POST', '/publish', { issue_id: 3 }]]) {
      assert.equal((await call(m, url + p, { token: own, body })).status, 403, `${m} ${p}`);
    }
    assert.equal((await call('GET', `/editor/reviewers?article_id=${art.id}`, { token: own })).status, 403);
    const inQueue = async (t) => (await call('GET', '/editor/articles?status=submitted', { token: t })).data.some(x => x.id === art.id);
    assert.equal(await inQueue(own), false); assert.equal(await inQueue(other), true);
    assert.equal((await call('GET', `/author/articles/${art.id}`, { token: own })).status, 200);
    assert.equal((await call('POST', `${url}/start-review`, { token: other, body: {} })).status, 200);
  }
  ok('Editör ve admin kendi makalesini yönetemiyor; başka editör yönetebiliyor');

  // 18) Hocanın istekleri: çoklu davet, mail seçenekleri, hatırlatma, red gerekçeleri, menü, hakem dosyası
  const { run: sql } = await import('../src/db/index.js');
  const outbox = async (key, title) => (await call('GET', '/admin/mail-outbox', { token: admin })).data.filter(m => m.template_key === key && (!title || m.body.includes(title)));
  const submitNew = async (title, keywords = 'enerji') => { const x = new FormData(); x.append('title', title); x.append('abstract', `${title} özeti`); x.append('keywords', keywords); x.append('body_text', 'metin'); return (await call('POST', '/author/articles', { token: yazar, form: x })).data.id; };
  const view = async (i) => (await call('GET', `/editor/articles/${i}`, { token: editor })).data;
  const row = async (i) => (await call('GET', '/editor/articles', { token: editor })).data.find(x => x.id === i);
  const back = (i, col, d) => sql(`UPDATE review_assignments SET ${col}=datetime('now','-${d} days') WHERE article_id=?`, i);
  const check = async () => (await call('POST', '/admin/run-reminders', { token: admin })).data;

  const m1 = await submitNew('Çoklu davet');
  assert.ok((await outbox('editor_new_submission', 'Çoklu davet')).length >= 1);
  await call('POST', `/editor/articles/${m1}/start-review`, { token: editor, body: { notify_author: false } });
  assert.equal((await outbox('review_started_author', 'Çoklu davet')).length, 0);
  assert.equal((await call('POST', `/editor/articles/${m1}/assign`, { token: editor, body: { reviewer_ids: [] } })).status, 400);
  assert.equal((await call('POST', `/editor/articles/${m1}/assign`, { token: editor, body: { reviewer_ids: [r1.id, 9999] } })).status, 400);
  assert.equal((await view(m1)).assignments.length, 0); assert.equal((await view(m1)).status, 'editor_review');
  assert.equal((await call('POST', `/editor/articles/${m1}/assign`, { token: editor, body: { reviewer_ids: [r1.id, r2.id], notify_author: true } })).data.count, 2);
  const inv1 = await outbox('reviewer_invitation', 'Çoklu davet');
  assert.equal(inv1.length, 2); assert.ok(inv1[0].body.includes('Çoklu davet özeti') && inv1[0].body.includes('/panel/hakem/'));
  assert.equal((await outbox('sent_to_reviewers_author', 'Çoklu davet')).length, 1);
  ok('Birden fazla hakem tek seferde davet ediliyor; biri geçersizse hiçbiri gitmiyor; yazara mail seçimli');

  const asgOf = async (t, i) => (await call('GET', '/reviewer/assignments', { token: t })).data.find(x => x.article_id === i).id;
  const k1 = await asgOf(hakem, m1);
  await call('POST', `/reviewer/assignments/${k1}/respond`, { token: hakem, body: { accept: true } });
  assert.equal((await outbox('invitation_accepted_editor', 'Çoklu davet')).length, 1);
  const c1 = await row(m1); assert.deepEqual([c1.reviews_sent, c1.reviews_accepted, c1.reviews_waiting], [2, 1, 1]);
  const rfm = new FormData(); rfm.append('score', '8'); rfm.append('recommendation', 'accept'); rfm.append('comments_to_author', 'İyi'); rfm.append('file', new Blob(['duzeltme']), 'Ahmet Hakem notları.docx');
  assert.equal((await call('POST', `/reviewer/assignments/${k1}/review`, { token: hakem, form: rfm })).status, 200);
  const av = (await call('GET', `/author/articles/${m1}`, { token: yazar })).data;
  assert.ok(!JSON.stringify(av).includes('Ahmet')); assert.match(av.reviews[0].file_name, /^hakem-degerlendirmesi-\d+\.docx$/);
  const af = await raw(`/author/articles/${m1}/reviews/${av.reviews[0].id}/file`, yazar);
  assert.equal(await af.text(), 'duzeltme'); assert.ok(!decodeURIComponent(af.headers.get('content-disposition')).includes('Ahmet'));
  assert.equal(await (await raw(`/editor/articles/${m1}/assignments/${k1}/file`, editor)).text(), 'duzeltme');
  assert.equal((await raw(`/author/articles/${m1}/reviews/${av.reviews[0].id}/file`, hakem)).status, 404);
  ok('Hakem düzeltme dosyası ekleyebiliyor; yazar tarafsız adla indiriyor');

  assert.deepEqual(await check(), { reminded: 0, expired: 0 });
  const m2 = await submitNew('Yanıtsız davet');
  await call('POST', `/editor/articles/${m2}/start-review`, { token: editor, body: {} });
  await call('POST', `/editor/articles/${m2}/assign`, { token: editor, body: { reviewer_ids: [r1.id], notify_author: false } });
  assert.equal((await outbox('sent_to_reviewers_author', 'Yanıtsız davet')).length, 0);
  back(m2, 'invited_at', 8);
  assert.deepEqual(await check(), { reminded: 1, expired: 0 }); assert.deepEqual(await check(), { reminded: 0, expired: 0 });
  assert.equal((await outbox('reviewer_reminder', 'Yanıtsız davet')).length, 1);
  back(m2, 'reminded_at', 8);
  assert.deepEqual(await check(), { reminded: 0, expired: 1 });
  const e2 = await view(m2); assert.equal(e2.status, 'editor_review'); assert.ok(e2.assignments[0].expired_at);
  assert.equal((await row(m2)).reviews_expired, 1); assert.equal((await row(m2)).reviews_declined, 0);
  assert.equal((await outbox('invitation_expired_editor', 'Yanıtsız davet')).length, 1);
  assert.equal((await call('POST', `/reviewer/assignments/${await asgOf(hakem, m2)}/respond`, { token: hakem, body: { accept: true } })).status, 409);
  ok('Yanıtsız davet: 1 hafta sonra hatırlatma, 1 hafta daha geçince davet kapanıyor ve editöre mail gidiyor');

  assert.equal((await call('PUT', '/admin/settings', { token: admin, body: { invite_remind_days: '-1' } })).status, 400);
  await call('PUT', '/admin/settings', { token: admin, body: { auto_reassign: 'açık' } });
  await call('POST', `/editor/articles/${m2}/assign`, { token: editor, body: { reviewer_ids: [(await call('GET', '/editor/reviewers', { token: editor })).data.find(x => x.full_name.includes('Burak')).id] } });
  back(m2, 'invited_at', 8); await check(); back(m2, 'reminded_at', 8); await check();
  const e3 = await view(m2); assert.equal(e3.status, 'reviewer_assigned'); assert.ok(e3.assignments.at(-1).reviewer_name.includes('Zeynep')); // uzmanlığı enerji
  await call('PUT', '/admin/settings', { token: admin, body: { auto_reassign: 'kapalı' } });
  ok('Otomatik yönlendirme açıkken sıradaki uygun hakem davet ediliyor');

  const o = (await call('GET', '/editor/options', { token: editor })).data;
  assert.ok(o.reject_reasons.some(x => x.label.startsWith('Benzerlik') && x.text.endsWith('.')));
  assert.equal((await call('POST', `/editor/articles/${m2}/decision`, { token: editor, body: { decision: 'reject', note: o.reject_reasons[0].text, notify_author: false } })).data.status, 'rejected');
  assert.equal((await outbox('decision_reject', 'Yanıtsız davet')).length, 0);
  const m3 = await submitNew('Doğrudan ret');
  assert.equal((await call('POST', `/editor/articles/${m3}/decision`, { token: editor, body: { decision: 'reject', note: 'Kapsam dışı' } })).data.status, 'rejected');
  ok('Editör hakeme göndermeden reddedebiliyor; hazır gerekçeler geliyor');

  const tp = (await call('POST', '/admin/mail-templates', { token: admin, body: { name: 'Özel', subject: 'Özel konu', body: 'Sayın {{name}}: {{article_title}}' } })).data;
  assert.equal(tp.custom, 1);
  assert.equal((await call('POST', `/editor/articles/${m1}/mail`, { token: editor, body: { template_key: tp.key, to: 'author' } })).status, 201);
  assert.equal((await outbox(tp.key, 'Çoklu davet')).length, 1);
  assert.equal((await call('DELETE', '/admin/mail-templates/decision_accept', { token: admin })).status, 400);
  assert.equal((await call('DELETE', `/admin/mail-templates/${tp.key}`, { token: admin })).status, 200);
  const rt = (await call('GET', '/admin/mail-templates', { token: admin })).data.find(t => t.key === 'editor_new_submission');
  await call('PUT', `/admin/mail-templates/${rt.key}`, { token: admin, body: { ...rt, auto: false } });
  await submitNew('Otomatik kapalı'); assert.equal((await outbox(rt.key, 'Otomatik kapalı')).length, 0);
  ok('Yeni mail şablonu eklenip gönderiliyor; otomatik gönderim kapatılabiliyor');

  await call('POST', '/admin/pages', { token: admin, body: { slug: 'politikalar', title: 'Politikalar', content: 'x', in_menu: true, menu_order: -1, menu_group: 'Hakkında' } });
  const mp = (await call('GET', '/public/pages')).data; assert.equal(mp[0].slug, 'politikalar'); assert.equal(mp[0].menu_group, 'Hakkında');
  assert.deepEqual(mp.filter(p => p.in_menu).map(p => p.slug), ['politikalar', 'hakkinda', 'amac-kapsam', 'kunye', 'yazar-rehberi', 'dizinler']);
  await call('PUT', '/admin/settings', { token: admin, body: { home_title: 'Yeni başlık' } });
  assert.equal((await call('GET', '/public/journal')).data.home.title, 'Yeni başlık');
  ok('Yönetici menüyü ve ana sayfa yazılarını düzenleyebiliyor');

  let last; for (let i = 0; i < 11; i++) last = await call('POST', '/auth/login', { body: { email: 'aday@ornek.org', password: 'yanlis' } });
  assert.equal(last.status, 429);
  ok('Hatalı giriş denemeleri sınırlandı');

  console.log(`\nTÜM TESTLER GEÇTİ (${n} adım)`);
  server.close(); cleanup(); process.exit(0);
} catch (e) {
  console.error('\nTEST BAŞARISIZ:', e.message, '\n', e.stack?.split('\n').slice(1, 4).join('\n'));
  server.close(); cleanup(); process.exit(1);
}
