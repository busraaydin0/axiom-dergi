/** @type {import('tailwindcss').Config} */
// Modern Academic Editorial paleti.
// Mevcut sınıf adları (brand, ink, paper, gray) korunur; yalnızca değerleri değişir,
// böylece henüz elden geçmemiş sayfalar da yeni kimliğe uyum sağlar.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Source Serif 4"', 'Georgia', 'Cambria', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        // Ana renk: koyu lacivert (#243B53 = brand-600)
        brand: {
          50: '#EEF2F6', 100: '#DCE4EC', 200: '#BAC8D6', 300: '#8FA4B9', 400: '#5F7A94',
          500: '#3B5572', 600: '#243B53', 700: '#1C2E42', 800: '#14212F', 900: '#0C141D',
        },
        // Vurgu: bordo (#762F42 = accent-600)
        accent: {
          50: '#F8EEF0', 100: '#EFD7DC', 500: '#964057', 600: '#762F42', 700: '#5D2434',
        },
        // İkincil vurgu: mat altın (#C6A875 = gold)
        gold: { 100: '#F3EBDB', 200: '#E6D6B7', DEFAULT: '#C6A875', 500: '#C6A875', 600: '#A88B5A', 700: '#86693E' },
        // Ana zemin: sıcak fildişi (#F5F2EA)
        paper: { DEFAULT: '#F5F2EA', deep: '#ECE7DA' },
        ink: { DEFAULT: '#1F2933', soft: '#52606D' },
        // Sıcak nötr gri ölçeği: kenarlık ve ince yüzeyler fildişi zeminle uyumlu olsun
        gray: {
          50: '#FAF8F3', 100: '#F1EDE2', 200: '#E3DDCC', 300: '#CFC8B4', 400: '#A39C89',
          500: '#7A7464', 600: '#5B5648', 700: '#443F34', 800: '#2C2922', 900: '#1A1813',
        },
      },
      // Tutarlı köşe yuvarlaklığı: lg ve xl aynı değere sabitlenir (8px)
      borderRadius: { lg: '0.5rem', xl: '0.5rem' },
      boxShadow: {
        soft: '0 1px 2px rgba(36,59,83,0.05), 0 4px 14px rgba(36,59,83,0.05)',
        lift: '0 2px 4px rgba(36,59,83,0.06), 0 10px 28px rgba(36,59,83,0.10)',
      },
    },
  },
  plugins: [],
};
