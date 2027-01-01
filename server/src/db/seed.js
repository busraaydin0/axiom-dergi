import bcrypt from 'bcryptjs';
import { db, get, run, tx, setSetting, backfillVersions } from './index.js';
import { fileURLToPath } from 'node:url';

const hash = (p) => bcrypt.hashSync(p, 8);

// NODE_ENV=production: demo hesap ve örnek makale oluşturulmaz.
const production = process.env.NODE_ENV === 'production';

// Sonradan eklenen şablon ve ayarlar: eski veritabanlarına da eklenir, düzenlenmişse dokunulmaz.
const OLD_INVITATION = 'Sayın {{name}},\n\n"{{article_title}}" başlıklı makaleyi değerlendirmeniz için davet edildiniz. Son tarih: {{due_date}}.';
const INVITATION = 'Sayın {{name}},\n\n"{{article_title}}" başlıklı makaleyi değerlendirmeniz için davet edildiniz.\n\nÖzet:\n{{abstract}}\n\nDaveti kabul etmek veya reddetmek için sisteme giriş yapın: {{login_url}}\n\nDeğerlendirme için son tarih: {{due_date}}.';
const EXTRA_TEMPLATES = [
  ['reviewer_declined_author', 'Hakem daveti reddedildi (Yazar)', '[{{journal_name}}] Makalenizin hakem süreci hakkında',
    'Sayın {{name}},\n\n"{{article_title}}" başlıklı makaleniz için gönderilen {{count}} hakem daveti reddedildi. Makaleniz editör incelemesinde; gelişmeleri panelinizden takip edebilirsiniz.'],
  ['editor_new_submission', 'Yeni makale geldi (Editör)', '[{{journal_name}}] Yeni makale gönderildi',
    'Sayın {{name}},\n\n"{{article_title}}" başlıklı yeni bir makale gönderildi. İncelemek için: {{login_url}}'],
  ['review_started_author', 'Editör incelemesi başladı (Yazar)', '[{{journal_name}}] Makaleniz incelemeye alındı',
    'Sayın {{name}},\n\n"{{article_title}}" başlıklı makaleniz editör incelemesine alındı.'],
  ['sent_to_reviewers_author', 'Makale hakeme gönderildi (Yazar)', '[{{journal_name}}] Makaleniz hakem değerlendirmesine gönderildi',
    'Sayın {{name}},\n\n"{{article_title}}" başlıklı makaleniz hakem değerlendirmesine gönderildi. Süreci panelinizden takip edebilirsiniz.'],
  ['invitation_accepted_editor', 'Hakem daveti kabul etti (Editör)', '[{{journal_name}}] Hakem daveti kabul etti',
    'Sayın {{name}},\n\n{{reviewer_name}}, "{{article_title}}" için gönderilen hakemlik davetini kabul etti.'],
  ['invitation_declined_editor', 'Hakem daveti reddetti (Editör)', '[{{journal_name}}] Hakem daveti reddetti',
    'Sayın {{name}},\n\n{{reviewer_name}}, "{{article_title}}" için gönderilen hakemlik davetini reddetti. Başka bir hakem davet edebilirsiniz: {{login_url}}'],
  ['reviewer_reminder', 'Hakem daveti hatırlatması (Hakem)', '[{{journal_name}}] Hatırlatma: hakemlik daveti',
    'Sayın {{name}},\n\n"{{article_title}}" için gönderdiğimiz hakemlik davetine henüz yanıt vermediniz. {{days}} gün içinde yanıt gelmezse davet kapanacaktır.\n\nYanıtlamak için: {{login_url}}'],
  ['invitation_expired_editor', 'Hakem davete yanıt vermedi (Editör)', '[{{journal_name}}] Hakem davete yanıt vermedi',
    'Sayın {{name}},\n\n{{reviewer_name}}, "{{article_title}}" için gönderilen davete ve hatırlatmaya yanıt vermedi; davet kapatıldı. Makale sayfası: {{login_url}}'],
  ['review_thanks_reviewer', 'Değerlendirme için teşekkür (Hakem)', '[{{journal_name}}] Değerlendirmeniz için teşekkürler',
    'Sayın {{name}},\n\n"{{article_title}}" için gönderdiğiniz değerlendirme bize ulaştı. Katkınız için teşekkür ederiz.'],
  ['revision_received_author', 'Revizyon alındı (Yazar)', '[{{journal_name}}] Revizyonunuz alındı',
    'Sayın {{name}},\n\n"{{article_title}}" için yüklediğiniz yeni sürüm alınmıştır.'],
  ['revision_received_editor', 'Revizyon geldi (Editör)', '[{{journal_name}}] Revizyon yüklendi',
    'Sayın {{name}},\n\n"{{article_title}}" için yazar yeni bir sürüm yükledi. İncelemek için: {{login_url}}'],
];
const DEFAULT_SETTINGS = {
  mail_provider: 'smtp', brevo_api_key: '',
  invite_remind_days: '7', invite_expire_days: '7', auto_reassign: 'kapalı',
  reject_reasons: [
    'Benzerlik oranı yüksek: Makalenin benzerlik oranı dergimizin kabul sınırının üzerindedir.',
    'Kapsam dışı: Makalenin konusu dergimizin amaç ve kapsamına uymamaktadır.',
    'İçerik yetersiz: Makale, bilimsel içerik ve yöntem açısından yayın için yeterli düzeyde değildir.',
    'Yazım kurallarına uygun değil: Makale, yazar rehberindeki biçim ve yazım kurallarını karşılamamaktadır.',
  ].join('\n'),
  home_title: 'Bilimsel çalışmalar için titiz, şeffaf ve erişilebilir bir yayın adresi',
  home_intro: 'Makalenizi gönderin, editoryal ve hakemlik sürecini adım adım izleyin; yayımlandığında DOI ile kalıcı olarak kayıt altına alınmasını sağlayın.',
  home_about_title: 'Akademik titizlik, açık ve izlenebilir bir süreçle buluşur',
  home_about_text: 'Dergi, özgün araştırmaların bağımsız hakemler tarafından değerlendirilmesini ve her aşamanın kayıt altına alınmasını esas alır.',
};
// Bir kez çalışır: örnek derginin düzeninde menü ve dizinler sayfası. Sonrası yöneticiye aittir.
function setupMenu() {
  if (get("SELECT 1 FROM settings WHERE key='menu_kuruldu'")) return;
  run("INSERT OR IGNORE INTO pages(slug,title,kind,content) VALUES ('dizinler','Dizinler','page','Derginin tarandığı dizinlerin listesi hazırlanıyor.')");
  [['hakkinda', 1, 'Hakkında'], ['amac-kapsam', 2, 'Hakkında'], ['kunye', 3, 'Hakkında'], ['yazar-rehberi', 4, ''], ['dizinler', 5, '']]
    .forEach(([slug, order, group]) => run('UPDATE pages SET in_menu=1, menu_order=?, menu_group=? WHERE slug=?', order, group, slug));
  setSetting('menu_kuruldu', '1');
}
export function ensureDefaults() {
  setupMenu();
  for (const t of EXTRA_TEMPLATES) run('INSERT OR IGNORE INTO mail_templates(key,name,subject,body) VALUES (?,?,?,?)', ...t);
  run("UPDATE mail_templates SET body=? WHERE key='reviewer_invitation' AND body=?", INVITATION, OLD_INVITATION);
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) run('INSERT OR IGNORE INTO settings(key,value) VALUES (?,?)', k, v);
}

export function seedIfEmpty() {
  if (production && get("SELECT 1 FROM users WHERE email='admin@ornek.org' AND active=1")) {
    throw new Error('Veritabanı demo hesaplar içeriyor; üretimde data.sqlite dosyasını silip boş veritabanıyla başlayın');
  }
  if (get('SELECT COUNT(*) c FROM users').c > 0) return false;
  tx(() => {
    // --- Kategoriler ---
    ['Yapay Zekâ ve Veri Bilimi', 'Sürdürülebilirlik ve Enerji', 'Eğitim Teknolojileri', 'Sosyal Bilimler']
      .forEach(n => run('INSERT INTO categories(name) VALUES (?)', n));

    // --- Kullanıcılar (tüm demo şifreleri: demo1234) ---
    const mk = (email, name, aff, roles, expertise = '', password = 'demo1234') => {
      const r = run('INSERT INTO users(email,password_hash,full_name,affiliation,expertise) VALUES (?,?,?,?,?)',
        email, hash(password), name, aff, expertise);
      const id = Number(r.lastInsertRowid);
      roles.forEach(role => run('INSERT INTO user_roles(user_id, role) VALUES (?,?)', id, role));
      return id;
    };
    if (production) {
      const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
      if (!ADMIN_EMAIL || (ADMIN_PASSWORD || '').length < 10) {
        throw new Error('Üretim kurulumu için ADMIN_EMAIL ve en az 10 karakterlik ADMIN_PASSWORD tanımlayın');
      }
      mk(ADMIN_EMAIL.toLowerCase(), 'Genel Admin', '', ['admin', 'editor'], '', ADMIN_PASSWORD);
    } else {
      const admin = mk('admin@ornek.org', 'Aylin Yönetici', 'Örnek Üniversitesi', ['admin']);
      const editor = mk('editor@ornek.org', 'Prof. Dr. Mehmet Editör', 'Örnek Üniversitesi', ['editor']);
      mk('editor2@ornek.org', 'Doç. Dr. Selin Kaya', 'Örnek Teknik Üniversitesi', ['editor']);
      const author = mk('yazar@ornek.org', 'Dr. Elif Yazar', 'Örnek Araştırma Enstitüsü', ['author']);
      const author2 = mk('yazar2@ornek.org', 'Can Demir', 'Örnek Üniversitesi', ['author']);
      const rev1 = mk('hakem1@ornek.org', 'Prof. Dr. Ahmet Hakem', 'Örnek Üniversitesi', ['reviewer', 'author'], 'yapay zeka, veri bilimi, makine öğrenmesi');
      mk('hakem2@ornek.org', 'Dr. Zeynep Aras', 'Örnek Teknik Üniversitesi', ['reviewer'], 'sürdürülebilirlik, enerji, çevre');
      mk('hakem3@ornek.org', 'Doç. Dr. Burak Tan', 'Örnek Devlet Üniversitesi', ['reviewer'], 'eğitim teknolojileri, sosyal bilimler');

      // --- Sayılar ---
      const i1 = Number(run("INSERT INTO issues(volume,number,year,title,status,published_at) VALUES (1,1,2025,'Açılış Sayısı','published','2025-06-15')").lastInsertRowid);
      const i2 = Number(run("INSERT INTO issues(volume,number,year,title,status,published_at) VALUES (1,2,2025,'Güz Sayısı','published','2025-12-01')").lastInsertRowid);
      run("INSERT INTO issues(volume,number,year,title,status) VALUES (2,1,2027,'Bahar Sayısı','planned')");

      // --- Yayınlanmış örnek makaleler ---
      const pub = (title, abs, kw, cat, issue, auth, doi, pages) => {
        const r = run(`INSERT INTO articles(title,abstract,keywords,category_id,issue_id,target_issue_id,author_id,editor_id,status,doi,pages,body_text,published_at)
          VALUES (?,?,?,?,?,?,?,?, 'published', ?, ?, ?, datetime('now'))`, title, abs, kw, cat, issue, issue, auth, editor, doi, pages, `Giriş\n\n${abs}\n\nBu tam metin, tanıtım amaçlı örnek içeriktir.`);
        run("INSERT INTO article_events(article_id,from_status,to_status,actor_id,note) VALUES (?, 'accepted','published',?, 'Örnek veri')", Number(r.lastInsertRowid), editor);
      };
      pub('Küçük Ölçekli Veri Kümeleri için Hafif Sınıflandırma Yaklaşımları',
        'Bu çalışma, sınırlı etiketli veriyle çalışan sınıflandırıcıların başarımını karşılaştırmalı olarak inceler. Örnek veriler üzerinde yapılan deneyler, basit modellerin dikkatli öznitelik seçimiyle rekabetçi sonuçlar verebildiğini göstermektedir.',
        'sınıflandırma, küçük veri, öznitelik seçimi', 1, i1, author, '10.99999/dergi.2025.0001', '1-14');
      pub('Kampüs Ölçeğinde Enerji Tüketimi İzleme: Bir Vaka Çalışması',
        'Çalışma, bir üniversite kampüsünde bina bazlı enerji tüketim verilerinin izlenmesini ve tasarruf potansiyelinin belirlenmesini ele alır.',
        'enerji verimliliği, izleme, kampüs', 2, i1, author2, '10.99999/dergi.2025.0002', '15-28');
      pub('Uzaktan Eğitimde Etkileşim Ölçütleri ve Öğrenci Katılımı',
        'Makale, çevrim içi derslerde etkileşim göstergelerinin öğrenci katılımıyla ilişkisini örnek bir veri kümesi üzerinden tartışır.',
        'uzaktan eğitim, katılım, öğrenme analitiği', 3, i2, author, '10.99999/dergi.2025.0003', '1-12');
      pub('Kentsel Ortak Alanların Kullanımına İlişkin Nitel Bir İnceleme',
        'Bu nitel çalışma, kentsel ortak alanların günlük kullanım biçimlerini görüşmeler aracılığıyla inceler.',
        'kentsel alan, nitel araştırma', 4, i2, author2, '10.99999/dergi.2025.0004', '13-25');

      // --- Sürmekte olan örnek makale (editör incelemesinde) ---
      const a = run(`INSERT INTO articles(title,abstract,keywords,category_id,target_issue_id,author_id,status,body_text)
        VALUES ('Açıklanabilir Modellerle Erken Uyarı Sistemleri','Bu taslak çalışma, açıklanabilir makine öğrenmesi modellerinin erken uyarı sistemlerinde kullanımını inceler.','açıklanabilirlik, erken uyarı, makine öğrenmesi',1,3,?, 'editor_review','Örnek makale metni...')`, author);
      run("INSERT INTO article_events(article_id,from_status,to_status,actor_id,note) VALUES (?,NULL,'submitted',?,'Makale gönderildi')", Number(a.lastInsertRowid), author);
      run("INSERT INTO article_events(article_id,from_status,to_status,actor_id,note) VALUES (?,'submitted','editor_review',?,'Editör incelemesine alındı')", Number(a.lastInsertRowid), editor);
      run('UPDATE articles SET editor_id = ? WHERE id = ?', editor, Number(a.lastInsertRowid));
      void admin; void rev1;
      backfillVersions();
    }

    // --- Sayfalar / duyurular / künye ---
    const pg = (slug, title, kind, content, menu = 0) => run('INSERT INTO pages(slug,title,kind,content,in_menu,menu_order) VALUES (?,?,?,?,?,?)', slug, title, kind, content, menu ? 1 : 0, menu);
    pg('hakkinda', 'Dergi Hakkında', 'page', 'Axiom, farklı disiplinlerden özgün araştırmaları çift kör hakemlik süreciyle yayımlayan açık erişimli bir dergidir.' + (production ? '' : '\n\nBu metin örnek içeriktir; Genel Admin panelinden düzenlenebilir.'), 1);
    pg('amac-kapsam', 'Amaç ve Kapsam', 'page', 'Dergi; yapay zekâ, sürdürülebilirlik, eğitim teknolojileri ve sosyal bilimler alanlarında özgün araştırma makaleleri kabul eder.', 2);
    pg('yazar-rehberi', 'Yazar Rehberi', 'page', '1. Makale başlığı, özet ve anahtar kelimeleri eksiksiz girin.\n2. Metin dosyanızı yükleyin veya metni doğrudan yapıştırın.\n3. Gönderim sonrası süreci panelinizden takip edin.');
    if (production) {
      pg('kunye', 'Künye', 'masthead', 'Künye bilgileri hazırlanıyor.');
    } else {
      pg('kunye', 'Künye', 'masthead', 'Baş Editör: Prof. Dr. Mehmet Editör\nEditör: Doç. Dr. Selin Kaya\nYayıncı: [Yayıncı Adı]\nISSN: 0000-0000');
      pg('duyuru-cagri-2027', 'Bahar 2027 Sayısı için Makale Çağrısı', 'announcement', 'Bahar 2027 sayısı için makale gönderimleri açılmıştır. Son gönderim tarihi: 1 Mart 2027.');
      pg('duyuru-hakem-havuzu', 'Hakem Havuzuna Katılın', 'announcement', 'Uzmanlık alanınızla ilgili makaleleri değerlendirmek için hakem havuzumuza başvurabilirsiniz.');
    }

    // --- Mail şablonları ---
    const mt = (key, name, subject, body) => run('INSERT INTO mail_templates(key,name,subject,body) VALUES (?,?,?,?)', key, name, subject, body);
    mt('submission_received', 'Gönderim alındı (Yazar)', '[{{journal_name}}] Gönderiminiz alındı', 'Sayın {{name}},\n\n"{{article_title}}" başlıklı makaleniz alınmıştır. Süreci panelinizden takip edebilirsiniz.');
    mt('reviewer_invitation', 'Hakem daveti', '[{{journal_name}}] Hakemlik daveti', INVITATION);
    mt('review_completed', 'Hakem değerlendirmesi tamamlandı (Editör)', '[{{journal_name}}] Hakem değerlendirmesi tamamlandı', 'Sayın {{name}},\n\n"{{article_title}}" için bir hakem değerlendirmesi tamamlandı.');
    mt('decision_accept', 'Karar: Kabul', '[{{journal_name}}] Makaleniz kabul edildi', 'Sayın {{name}},\n\n"{{article_title}}" başlıklı makaleniz yayın için kabul edilmiştir.\n\nEditör notu: {{note}}');
    mt('decision_reject', 'Karar: Red', '[{{journal_name}}] Karar bildirimi', 'Sayın {{name}},\n\n"{{article_title}}" başlıklı makaleniz bu sayı için uygun bulunmamıştır.\n\nEditör notu: {{note}}');
    mt('decision_revision', 'Karar: Revizyon', '[{{journal_name}}] Revizyon talebi', 'Sayın {{name}},\n\n"{{article_title}}" için revizyon istenmektedir.\n\nEditör notu: {{note}}');
    mt('article_published', 'Makale yayımlandı', '[{{journal_name}}] Makaleniz yayımlandı', 'Sayın {{name}},\n\n"{{article_title}}" yayımlanmıştır. DOI: {{doi}}');

    // --- Ayarlar ---
    Object.entries({
      journal_name: 'Axiom', journal_abbrev: 'dergi', journal_issn: '0000-0000', site_url: 'http://localhost:5173',
      mail_mode: 'simulate', smtp_host: 'smtp.example.org', smtp_port: '587', smtp_user: 'noreply@example.org', smtp_password: '',
      mail_from: 'noreply@example.org',
      crossref_mode: 'simulate', crossref_prefix: '10.99999', crossref_username: '', crossref_password: '', crossref_depositor_email: 'doi@example.org',
      zenodo_mode: 'simulate', zenodo_token: '', zenodo_license: 'cc-by-4.0',
    }).forEach(([k, v]) => setSetting(k, v));
  });
  return true;
}

// `npm run seed` ile doğrudan çalıştırılabilir
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(seedIfEmpty() ? 'Seed tamamlandı.' : 'Veritabanı dolu, seed atlandı.');
  void db;
}
