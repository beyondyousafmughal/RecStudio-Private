module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#f7ffe5',
          100: '#ecffc4',
          200: '#d6ff5c',
          300: '#c8ff2e',
          400: '#D6FF5C',
          500: '#C8FF2E', // Electric Acid-Lime Accent
          600: '#A3E635',
          700: '#4D7C0F', // Light-mode high-contrast olive/lime
          800: '#3F6212',
          900: '#273D0B',
          950: '#090A0C',
        },
        bento: {
          canvas:  '#08090B',
          island:  '#111215',
          well:    '#181A1F',
          hover:   '#1F2229',
          track:   '#0C0D10',
          lime:    '#C8FF2E',
          crimson: '#FF3B4E',
          ink:     '#090A0C',
        },
        apple: {
          blue:   '#C8FF2E',
          indigo: '#D6FF5C',
          red:    '#FF3B4E',
          green:  '#C8FF2E',
          amber:  '#F59E0B',
          yellow: '#C8FF2E',
          purple: '#A3E635',
        },
        studio: {
          canvas:   '#08090B',
          chrome:   '#111215',
          elevated: '#15171B',
          well:     '#181A1F',
          active:   '#1F2229',
        },
        surface: {
          950: '#08090B', // Deep Carbon Canvas
          900: '#0C0D10', // Segmented Track
          850: '#111215', // Floating Bento Island
          800: '#15171B', // Inset Card / Sub-surface
          750: '#181A1F', // Control / Input Well
          700: '#1F2229', // Hover Control Fill
          600: '#23252C', // Inactive Track / Switch Off
          500: '#32353E',
        },
      },
      fontFamily: {
        sans: [
          '"Inter"',
          '"Geist"',
          '"Segoe UI Variable"',
          '-apple-system',
          'BlinkMacSystemFont',
          'system-ui',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          '"Geist Mono"',
          '"Consolas"',
          'ui-monospace',
          'SFMono-Regular',
          'monospace',
        ],
      },
      transitionTimingFunction: {
        studio: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      animation: {
        'pulse-rec': 'pulse-rec 1.6s ease-in-out infinite',
        'fade-in': 'fade-in 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
        'slide-up': 'slide-up 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        'pulse-rec': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%':       { opacity: '0.52', transform: 'scale(0.86)' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to:   { opacity: '1' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
}
