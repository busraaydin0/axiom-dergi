import { useState } from 'react';

// Türkçe karakter ve büyük/küçük harf farkı gözetmeden arama
const norm = (s) => (s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function ReviewerPicker({ reviewers, value, onChange }) {
  const [q, setQ] = useState('');
  const words = norm(q).split(/\s+/).filter(Boolean);
  const list = reviewers.filter(r => { const t = norm(`${r.full_name} ${r.expertise} ${r.affiliation}`); return words.every(w => t.includes(w)); });
  const toggle = (id) => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id]);
  const allOn = list.length > 0 && list.every(r => value.includes(r.id));
  const toggleAll = () => onChange(allOn ? value.filter(id => !list.some(r => r.id === id)) : [...new Set([...value, ...list.map(r => r.id)])]);
  return (
    <div>
      <label htmlFor="reviewer_q" className="label">Hakemler</label>
      <input id="reviewer_q" type="search" className="input" placeholder="İsim, uzmanlık veya kurum ara…" value={q} onChange={e => setQ(e.target.value)} />
      <div className="mt-2 flex items-center justify-between text-xs text-ink-soft">
        <span aria-live="polite">{value.length ? `${value.length} hakem seçildi` : `${list.length} hakem`}</span>
        {list.length > 1 && <button type="button" className="font-medium text-brand-600 hover:underline" onClick={toggleAll}>{allOn ? 'Seçimi kaldır' : 'Listedekilerin tümünü seç'}</button>}
      </div>
      <ul className="mt-1 max-h-64 divide-y divide-gray-100 overflow-y-auto rounded-md border border-gray-200 bg-white">
        {list.map(r => (
          <li key={r.id}>
            <label className="flex cursor-pointer items-start gap-3 px-3 py-2 text-sm hover:bg-paper">
              <input type="checkbox" className="mt-1 accent-brand-600" checked={value.includes(r.id)} onChange={() => toggle(r.id)} />
              <span className="min-w-0">
                <span className="block font-medium text-brand-600">{r.full_name}{r.match > 0 && <span className="ml-2 rounded-full bg-gold-100 px-2 py-0.5 text-xs font-medium text-gold-700">Konuya uygun</span>}</span>
                <span className="block text-xs text-ink-soft">{r.expertise || 'Uzmanlık girilmemiş'} · {r.open_load} açık görev</span>
              </span>
            </label>
          </li>
        ))}
        {!list.length && <li className="px-3 py-4 text-center text-sm text-ink-soft">{reviewers.length ? 'Aramaya uyan hakem yok.' : 'Atanabilecek hakem kalmadı.'}</li>}
      </ul>
    </div>
  );
}
