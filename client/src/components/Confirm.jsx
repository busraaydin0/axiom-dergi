import { useEffect, useRef, useState } from 'react';

const rnd = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const question = () => {
  const a = rnd(3, 12), b = rnd(2, 9);
  return Math.random() < 0.5 ? { text: `${a} + ${b}`, answer: a + b } : { text: `${a + b} − ${b}`, answer: a };
};

function Dialog({ title, children, ok, danger, math, onClose }) {
  const ref = useRef(null);
  const [q, setQ] = useState(question);
  const [v, setV] = useState(''); const [wrong, setWrong] = useState(false);
  useEffect(() => { ref.current.showModal(); }, []);
  const submit = (e) => {
    e.preventDefault();
    if (math && Number(v) !== q.answer) { setWrong(true); setV(''); setQ(question()); return; }
    onClose(true);
  };
  return (
    <dialog ref={ref} aria-labelledby="onay-baslik" onCancel={(e) => { e.preventDefault(); onClose(false); }}
      className="w-[calc(100%-2rem)] max-w-md rounded-lg border border-gray-200 bg-white p-6 text-ink shadow-lift backdrop:bg-brand-800/50">
      <form onSubmit={submit} className="space-y-4">
        <h2 id="onay-baslik" className="font-serif text-xl font-semibold text-brand-600">{title}</h2>
        <div className="space-y-2 text-sm leading-relaxed">{children}</div>
        {math && (
          <div>
            <label htmlFor="onay-sonuc" className="label">Onaylamak için işlemin sonucunu yazın: <b>{q.text} = ?</b></label>
            <input id="onay-sonuc" autoFocus required inputMode="numeric" pattern="[0-9]*" autoComplete="off" className="input" value={v} onChange={(e) => setV(e.target.value)} />
            {wrong && <p role="alert" className="mt-1 text-xs text-accent-600">Sonuç yanlış. Yeni soruyu yanıtlayın.</p>}
          </div>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-ghost" onClick={() => onClose(false)}>Vazgeç</button>
          <button className={danger ? 'btn-danger' : 'btn-primary'}>{ok}</button>
        </div>
      </form>
    </dialog>
  );
}

// Geri alınamayan adımlardan önce sorar: const [confirm, dialog] = useConfirm(); if (!(await confirm({...}))) return;
// math: kazara onayı önlemek için basit bir işlem sorusu da sorulur.
export function useConfirm() {
  const [req, setReq] = useState(null);
  const confirm = (opts) => new Promise((resolve) => { setReq({ ...opts, resolve }); });
  const dialog = req && (
    <Dialog title={req.title || 'Emin misiniz?'} ok={req.ok || 'Evet, eminim'} danger={req.danger} math={req.math ?? true}
      onClose={(yes) => { setReq(null); req.resolve(yes); }}>{req.body}</Dialog>
  );
  return [confirm, dialog];
}
