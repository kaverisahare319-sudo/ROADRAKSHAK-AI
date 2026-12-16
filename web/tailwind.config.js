/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        surface: 'rgb(var(--rr-surface) / <alpha-value>)',
        panel: 'rgb(var(--rr-panel) / <alpha-value>)',
        ink: 'rgb(var(--rr-ink) / <alpha-value>)',
        muted: 'rgb(var(--rr-muted) / <alpha-value>)',
        border: 'rgb(var(--rr-border) / <alpha-value>)',
      },
    },
  },
  plugins: [],
};
