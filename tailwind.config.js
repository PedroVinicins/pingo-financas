import daisyui from 'daisyui'

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        /* ===== Superfícies ===== */
        canvas: 'rgb(var(--color-background) / <alpha-value>)',
        surface: 'rgb(var(--color-surface) / <alpha-value>)',
        muted: 'rgb(var(--color-surface-muted) / <alpha-value>)',

        /* ===== Texto ===== */
        ink: 'rgb(var(--color-text-primary) / <alpha-value>)',
        subtle: 'rgb(var(--color-text-secondary) / <alpha-value>)',

        /* ===== Bordas ===== */
        line: 'rgb(var(--color-border) / <alpha-value>)',

        /* ===== Ação primária (azul iOS) ===== */
        brand: 'rgb(var(--color-primary) / <alpha-value>)',
        'brand-soft': 'rgb(var(--color-primary-soft) / <alpha-value>)',
        'brand-pressed': 'rgb(var(--color-primary-pressed) / <alpha-value>)',

        /* ===== Semânticos ===== */
        positive: 'rgb(var(--color-success) / <alpha-value>)',
        'positive-soft': 'rgb(var(--color-success-soft) / <alpha-value>)',
        danger: 'rgb(var(--color-danger) / <alpha-value>)',
        'danger-soft': 'rgb(var(--color-danger-soft) / <alpha-value>)',
        vault: 'rgb(var(--color-vault) / <alpha-value>)',
        'vault-soft': 'rgb(var(--color-vault-soft) / <alpha-value>)',
        warning: 'rgb(var(--color-warning) / <alpha-value>)',

        /* ===== Hero (gradiente escuro do saldo) ===== */
        hero: 'rgb(var(--color-hero) / <alpha-value>)',
      },

      borderRadius: {
        pingo: '1.125rem',
        'pingo-lg': '1.375rem',
      },

      boxShadow: {
        card: 'var(--shadow-soft)',
        float: 'var(--shadow-float)',
      },

      transitionTimingFunction: {
        pingo: 'cubic-bezier(0.32, 0.72, 0, 1)',
      },
    },
  },
  plugins: [daisyui],
  daisyui: {
    themes: false,
    darkTheme: false,
    logs: false,
  },
}
