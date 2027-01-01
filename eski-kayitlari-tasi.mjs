// Eski axiom-dergi klasöründeki kayıtları bu klasöre kopyalar. Eski klasöre dokunmaz, hiçbir şeyi silmez.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const target = path.join(here, 'server');
const real = (p) => fs.realpathSync.native(p);
const hasData = (dir) => fs.existsSync(path.join(dir, 'server', 'data.sqlite')) && real(dir) !== real(here);

// Bilinen yerlerde (bu klasörün yanı, Masaüstü, İndirilenler, Belgeler) en fazla 3 düzey derine bakar.
function search() {
  const home = os.homedir(), found = new Map();
  const roots = [path.dirname(here), path.dirname(path.dirname(here))];
  for (const b of [home, path.join(home, 'OneDrive')]) for (const d of ['Desktop', 'Masaüstü', 'Downloads', 'İndirilenler', 'Documents', 'Belgeler']) roots.push(path.join(b, d));
  const walk = (dir, depth) => {
    try {
      if (hasData(dir)) { found.set(real(dir), fs.statSync(path.join(dir, 'server', 'data.sqlite')).mtime); return; }
      if (depth === 0) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory() && e.name !== 'node_modules' && !e.name.startsWith('.')) walk(path.join(dir, e.name), depth - 1);
    } catch { /* erişilemeyen klasörü atla */ }
  };
  roots.forEach(r => walk(r, 3));
  return [...found].sort((a, b) => b[1] - a[1]);
}

try {
  const running = await fetch('http://localhost:4000/api/public/journal', { signal: AbortSignal.timeout(1500) }).then(() => true, () => false);
  if (running) throw new Error('Dergi sistemi şu an açık. Önce siyah pencereleri kapatın, sonra tekrar çalıştırın.');
  if (!fs.existsSync(target)) throw new Error('Bu dosya yeni axiom-dergi klasörünün içinde olmalı.');

  let old = process.argv[2];
  if (old) {
    if (!hasData(old)) throw new Error(`Bu klasörde eski kayıt yok: ${old}`);
  } else {
    const list = search();
    if (!list.length) throw new Error('Eski kayıt bulunamadı. Eski axiom-dergi klasörünü bu dosyanın üzerine sürükleyip bırakın.');
    console.log('Bulunan eski kayıtlar:\n');
    list.forEach(([d, t], i) => console.log(`  ${i + 1}) ${d}   (son değişiklik: ${t.toLocaleString('tr-TR')})`));
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const n = Number((await rl.question('\nHangisi taşınsın? Numarasını yazıp Enter\'a basın: ')).trim());
    rl.close();
    if (!list[n - 1]) throw new Error('Geçerli bir numara yazılmadı; hiçbir şey kopyalanmadı.');
    old = list[n - 1][0];
  }

  const names = ['data.sqlite', 'data.sqlite-wal', 'data.sqlite-shm', 'data.sqlite-journal', 'data.sqlite.secret', 'uploads'];
  // Yeni klasörde zaten kayıt varsa önce kenara alınır.
  const present = names.filter(n => fs.existsSync(path.join(target, n)));
  if (present.length) {
    const backup = path.join(target, `yedek-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    fs.mkdirSync(backup);
    present.forEach(n => fs.renameSync(path.join(target, n), path.join(backup, n)));
    console.log(`\nYeni klasördeki mevcut kayıtlar yedeklendi: ${backup}`);
  }
  for (const n of names) {
    const from = path.join(old, 'server', n);
    if (!fs.existsSync(from)) continue;
    fs.cpSync(from, path.join(target, n), { recursive: true });
    console.log(`Kopyalandı: ${n}`);
  }
  console.log('\nTamam. Şimdi "baslat" dosyasıyla sistemi açabilirsiniz. Eski klasör olduğu gibi duruyor.');
} catch (e) {
  console.error('\n[HATA]', e.message); process.exitCode = 1;
}
