import { useState } from 'react';
import { downloadFile } from '../api/client';
import { fmtDate } from '../api/constants';

// Dosya indirme düğmesi: hata olursa altında gösterir.
export function DownloadButton({ url, name, children, className = 'btn-ghost text-xs' }) {
  const [error, setError] = useState('');
  const go = () => { setError(''); downloadFile(url, name).catch(e => setError(e.message)); };
  return (
    <div>
      <button type="button" className={`${className} max-w-full whitespace-normal break-all text-left`} onClick={go}>⬇ {children || name}</button>
      {error && <p role="alert" className="mt-1 text-xs text-accent-600">{error}</p>}
    </div>
  );
}

// Makalenin tüm sürümleri; base: '/author/articles/6' gibi
export function Versions({ versions, base }) {
  return (
    <ul className="space-y-3 text-sm">
      {versions.map(v => (
        <li key={v.version}>
          <p className="font-medium text-brand-600">v{v.version} <span className="text-xs font-normal text-ink-soft">· {fmtDate(v.created_at)}</span></p>
          <div className="mt-1">{v.file_name
            ? <DownloadButton url={`${base}/versions/${v.version}/file`} name={v.file_name} />
            : <p className="text-xs text-ink-soft">Metin olarak gönderildi</p>}</div>
        </li>
      ))}
    </ul>
  );
}
