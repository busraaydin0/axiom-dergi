// Tüm HTTP çağrıları tek yerden geçer.
const TOKEN_KEY = 'dergi_token';

let memory = null; // tarayıcı depolaması kapalıysa oturum bellekte tutulur
// Her sekme kendi hesabında kalır (sessionStorage); yeni sekme son girilen hesapla açılır (localStorage).
export const getToken = () => {
  try {
    const own = sessionStorage.getItem(TOKEN_KEY);
    if (own !== null) return own || null; // '' = bu sekmede çıkış yapıldı
    const last = localStorage.getItem(TOKEN_KEY);
    if (last) sessionStorage.setItem(TOKEN_KEY, last);
    return last;
  } catch { return memory; }
};
export const setToken = (t) => {
  memory = t;
  try {
    const own = sessionStorage.getItem(TOKEN_KEY);
    sessionStorage.setItem(TOKEN_KEY, t || '');
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else if (own === localStorage.getItem(TOKEN_KEY)) localStorage.removeItem(TOKEN_KEY);
  } catch { /* bellekteki yeterli */ }
};

async function request(method, url, body) {
  const headers = {};
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(`/api${url}`, { method, headers, body: payload });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `İstek başarısız (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  get: (u) => request('GET', u),
  post: (u, b = {}) => request('POST', u, b),
  put: (u, b) => request('PUT', u, b),
  del: (u) => request('DELETE', u),
};

// Dosya indirmek için (Authorization gerektirir)
export async function downloadFile(url, filename) {
  const res = await fetch(`/api${url}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error('Dosya indirilemedi');
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename || 'dosya';
  a.click();
  URL.revokeObjectURL(a.href);
}
