import animate from 'tailwindcss-animate';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        arabic: ['"Amiri"', '"Noto Naskh Arabic"', 'serif'],
      },
      colors: {
        // Warna latar & permukaan standar Santriva
        canvas: '#F5F8F6',
        surface: '#FFFFFF',
        brand: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b',
          950: '#022c22',
        },
      },
      // --- Kompatibilitas: utilitas gaya Tailwind v4 yang sudah dipakai di kode (v3 tidak menyediakan) ---
      boxShadow: {
        '2xs': '0 1px 1px 0 rgb(15 23 42 / 0.04)',
        xs: '0 1px 2px 0 rgb(15 23 42 / 0.05)',
        soft: '0 1px 2px rgb(15 23 42 / 0.04), 0 4px 14px -4px rgb(15 23 42 / 0.08)',
        card: '0 1px 2px rgb(15 23 42 / 0.04), 0 8px 24px -12px rgb(6 78 59 / 0.14)',
        pop: '0 24px 60px -16px rgb(2 24 18 / 0.35), 0 8px 20px -8px rgb(2 24 18 / 0.2)',
        'glow-emerald': '0 0 25px -5px rgba(5, 150, 105, 0.25)',
        'glow-amber': '0 0 25px -5px rgba(245, 158, 11, 0.25)',
      },
      blur: { xs: '2px' },
      backdropBlur: { xs: '2px' },
      borderRadius: { xs: '0.125rem', '4xl': '2rem' },
      borderWidth: { 3: '3px' },
      zIndex: { 60: '60', 70: '70', 80: '80', 90: '90' },
      spacing: { '0.2': '0.05rem', '4.5': '1.125rem' },
      scale: { 98: '.98' },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.35s cubic-bezier(0.16, 1, 0.3, 1) both',
      },
    },
  },
  plugins: [animate],
}
