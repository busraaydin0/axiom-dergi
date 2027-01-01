export const STATUS = {
  submitted: { label: 'Gönderildi', cls: 'bg-gray-100 text-gray-700' },
  editor_review: { label: 'Editör İncelemesinde', cls: 'bg-blue-100 text-blue-800' },
  reviewer_assigned: { label: 'Hakem Atandı', cls: 'bg-indigo-100 text-indigo-800' },
  under_review: { label: 'Değerlendirmede', cls: 'bg-purple-100 text-purple-800' },
  revision: { label: 'Revizyon İstendi', cls: 'bg-amber-100 text-amber-800' },
  accepted: { label: 'Kabul Edildi', cls: 'bg-emerald-100 text-emerald-800' },
  rejected: { label: 'Reddedildi', cls: 'bg-red-100 text-red-800' },
  published: { label: 'Yayında', cls: 'bg-green-600 text-white' },
};
export const STATUS_FLOW = ['submitted', 'editor_review', 'reviewer_assigned', 'under_review', 'accepted', 'published'];

export const ASSIGN_STATUS = {
  invited: { label: 'Davet Edildi', cls: 'bg-amber-100 text-amber-800' },
  accepted: { label: 'Kabul Etti', cls: 'bg-blue-100 text-blue-800' },
  declined: { label: 'Reddetti', cls: 'bg-red-100 text-red-800' },
  completed: { label: 'Tamamlandı', cls: 'bg-green-100 text-green-800' },
};

// Hakem yanıtlarının kısa özeti (yazar ve editör listeleri)
export const responseText = (a) => [
  a.reviews_declined ? `${a.reviews_declined} hakem daveti reddetti` : '',
  a.reviews_expired ? `${a.reviews_expired} hakem süresinde yanıt vermedi` : '',
  a.reviews_accepted ? `${a.reviews_accepted} hakem daveti kabul etti` : '',
  a.reviews_waiting ? `${a.reviews_waiting} hakemden yanıt bekleniyor` : '',
].filter(Boolean).join(' · ');

export const RECOMMENDATION = {
  accept: 'Kabul',
  minor_revision: 'Küçük revizyon',
  major_revision: 'Büyük revizyon',
  reject: 'Red',
};

export const ROLE_LABEL = { author: 'Yazar', reviewer: 'Hakem', editor: 'Editör', admin: 'Genel Admin' };
export const ROLE_HOME = { author: '/panel/yazar', reviewer: '/panel/hakem', editor: '/panel/editor', admin: '/panel/admin' };

export const fmtDate = (s) => (s ? new Date(s.replace(' ', 'T') + (s.includes('T') || s.endsWith('Z') ? '' : 'Z')).toLocaleDateString('tr-TR') : '—');
export const fmtDateTime = (s) => (s ? new Date(s.replace(' ', 'T') + (s.includes('T') || s.endsWith('Z') ? '' : 'Z')).toLocaleString('tr-TR') : '—');
