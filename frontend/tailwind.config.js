/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        sans: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        obsidian: {
          950: '#09090B', // Primary dark canvas
          900: '#111114', // Secondary glass layer
          850: '#18181C', // Card & panel surface
          800: '#222228', // Elevated surface
          700: '#2E2E36', // Inactive controls
          600: '#3F3F49',
        },
        stone: {
          50: '#FAF9F6',
          100: '#F5F4F0', // Primary light canvas
          200: '#EAE8E1', // Secondary light surface
          300: '#DDD9D0', // Light panel borders
        },
        accent: {
          emerald: '#10B981', // Electric Emerald - Primary Action / Top Confidence
          cyan: '#06B6D4',    // Signal Cyan - Spatial Streams / Live Radar
          amber: '#F59E0B',   // Warm Amber - Medium Confidence / Warnings
          rose: '#F43F5E',    // Coral Rose - Errors / Negative Attribution
        },
      },
      boxShadow: {
        'glass-dark': '0 8px 32px 0 rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(255, 255, 255, 0.08)',
        'glass-light': '0 8px 32px 0 rgba(0, 0, 0, 0.06), inset 0 0 0 1px rgba(0, 0, 0, 0.06)',
        'hud-emerald': '0 0 20px -3px rgba(16, 185, 129, 0.25)',
        'hud-cyan': '0 0 20px -3px rgba(6, 182, 212, 0.25)',
      },
      keyframes: {
        'pulse-ring': {
          '0%': { transform: 'scale(0.8)', opacity: '0.8' },
          '70%': { transform: 'scale(2.2)', opacity: '0' },
          '100%': { transform: 'scale(2.2)', opacity: '0' },
        },
        'dash-flow': {
          '0%': { strokeDashoffset: '24' },
          '100%': { strokeDashoffset: '0' },
        },
        'shimmer': {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        'radar-sweep': {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
      },
      animation: {
        'pulse-ring': 'pulse-ring 2.4s cubic-bezier(0.215, 0.61, 0.355, 1) infinite',
        'dash-flow': 'dash-flow 1.5s linear infinite',
        'shimmer': 'shimmer 2s infinite',
        'radar-sweep': 'radar-sweep 4s linear infinite',
      },
    },
  },
  plugins: [],
}
