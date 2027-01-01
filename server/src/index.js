import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import multer from 'multer';
import { getSetting, setSetting } from './db/index.js';
import { ensureDefaults, seedIfEmpty } from './db/seed.js';
import { loadUser } from './middleware/auth.js';
import { runReminders } from './services/assignments.js';
import { flushOutbox } from './services/mailService.js';
import { STATUS_LABELS, TRANSITIONS } from './services/stateMachine.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import authorRoutes from './routes/author.js';
import reviewerRoutes from './routes/reviewer.js';
import editorRoutes from './routes/editor.js';
import adminRoutes from './routes/admin.js';

const production = process.env.NODE_ENV === 'production';
const clientDist = process.env.CLIENT_DIST || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist');

export function createApp() {
  seedIfEmpty();
  ensureDefaults();
  // DOI kayıtları gerçek site adresini göstersin (admin panelinden elle girilen adrese dokunmaz).
  const url = process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL;
  if (url && getSetting('site_url').startsWith('http://localhost')) setSetting('site_url', url);

  const app = express();
  if (process.env.RENDER) app.set('trust proxy', 1);
  if (!production) app.use(cors()); // canlıda site ve API aynı adreste
  app.use(express.json({ limit: '2mb' }));
  app.use(loadUser);

  app.get('/api/meta/statuses', (_q, s) => s.json({ labels: STATUS_LABELS, transitions: TRANSITIONS }));
  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/author', authorRoutes);
  app.use('/api/reviewer', reviewerRoutes);
  app.use('/api/editor', editorRoutes);
  app.use('/api/admin', adminRoutes);

  app.use('/api', (_q, s) => s.status(404).json({ error: 'Bulunamadı' }));
  if (production) {
    if (!fs.existsSync(path.join(clientDist, 'index.html'))) throw new Error('Arayüz derlenmemiş: client klasöründe "npm run build" çalıştırın');
    app.use('/assets', express.static(path.join(clientDist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(clientDist));
    app.get('*', (_q, s) => s.sendFile('index.html', { root: clientDist }));
  }
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err instanceof multer.MulterError) {
      return err.code === 'LIMIT_FILE_SIZE'
        ? res.status(413).json({ error: 'Dosya çok büyük: en fazla 10 MB yükleyebilirsiniz' })
        : res.status(400).json({ error: 'Dosya yüklenemedi' });
    }
    if (String(err.message).includes('UNIQUE')) return res.status(409).json({ error: 'Kayıt zaten mevcut' });
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası' });
  });
  return app;
}

if (!process.env.NO_LISTEN) {
  const port = process.env.PORT || 4000;
  createApp().listen(port, () => console.log(`API http://localhost:${port}`));
  // Yanıtsız hakem davetleri: açılışta ve saatte bir kontrol edilir.
  const check = () => { try { runReminders(); } catch (e) { console.error('Hatırlatma kontrolü başarısız:', e); } };
  check();
  setInterval(check, 60 * 60 * 1000).unref();
  // Gönderilemeyen mailler birkaç dakikada bir yeniden denenir.
  const flush = () => flushOutbox().catch(e => console.error('Mail kuyruğu:', e.message));
  flush();
  setInterval(flush, 5 * 60 * 1000).unref();
}
