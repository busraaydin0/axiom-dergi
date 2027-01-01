// Gerçek mail gönderimi: SMTP veya Brevo web API'si.
// Ayarlar yönetici panelinden ya da ortam değişkenlerinden gelir; ortam değişkeni önceliklidir.
import nodemailer from 'nodemailer';
import { getSetting } from '../db/index.js';

const ENV = { mail_mode: 'MAIL_MODE', mail_provider: 'MAIL_PROVIDER', mail_from: 'MAIL_FROM', smtp_host: 'SMTP_HOST', smtp_port: 'SMTP_PORT', smtp_user: 'SMTP_USER', smtp_password: 'SMTP_PASSWORD', brevo_api_key: 'BREVO_API_KEY' };
const conf = (k) => String(process.env[ENV[k]] || getSetting(k) || '').trim();

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
export const isEmail = (v) => EMAIL.test(String(v ?? ''));
// Belgelerde ve demo hesaplarda kullanılan alan adları: buralara asla gerçek mail gitmez.
export const isReserved = (v) => /(^|[@.])(example\.(com|net|org)|ornek\.org|example|test|invalid|localhost)$/i.test(String(v));

// ready: gerçek gönderim açık ve ayarlar tam. problem: açık ama neden gönderilemediği.
export function mailStatus() {
  const provider = conf('mail_provider') === 'brevo' ? 'brevo' : 'smtp';
  const from = conf('mail_from');
  const live = conf('mail_mode') === 'live';
  let problem = '';
  if (!isEmail(from) || isReserved(from)) problem = 'Gönderen adres girilmemiş';
  else if (provider === 'brevo' && !conf('brevo_api_key')) problem = 'Brevo API anahtarı girilmemiş';
  else if (provider === 'smtp' && (!conf('smtp_host') || isReserved(conf('smtp_host')))) problem = 'SMTP sunucusu girilmemiş';
  return { live, provider, from, ready: live && !problem, problem, from_env: Object.keys(ENV).filter(k => process.env[ENV[k]]) };
}

const escapeHtml = (s) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function viaBrevo({ from, name, to, subject, body }) {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { 'api-key': conf('brevo_api_key'), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: { name, email: from }, to: [{ email: to }], subject, textContent: body, htmlContent: `<div style="white-space:pre-wrap;font-family:sans-serif">${escapeHtml(body)}</div>` }),
  });
  if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.json().catch(() => ({}))).message || 'gönderilemedi'}`);
}

async function viaSmtp({ from, name, to, subject, body }) {
  const host = conf('smtp_host'), port = Number(conf('smtp_port')) || 587, user = conf('smtp_user');
  const t = nodemailer.createTransport({
    host, port, secure: port === 465,
    requireTLS: port !== 465 && host !== '127.0.0.1', // şifre açık metin gitmesin
    auth: user && !isReserved(user) ? { user, pass: conf('smtp_password') } : undefined,
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000,
  });
  try { await t.sendMail({ from: { name, address: from }, to: { name: '', address: to }, subject, text: body }); } finally { t.close(); }
}

export async function deliver({ to, subject, body }) {
  const s = mailStatus();
  if (s.problem) throw new Error(s.problem);
  const mail = { from: s.from, name: getSetting('journal_name', 'Axiom'), to, subject: subject.replace(/[\r\n]+/g, ' '), body };
  await (s.provider === 'brevo' ? viaBrevo(mail) : viaSmtp(mail));
}
