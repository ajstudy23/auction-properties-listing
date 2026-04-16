/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      keyframes: {
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(1rem)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'slide-up': 'slide-up 0.3s ease-out',
      },
      colors: {
        primary: {
          DEFAULT: '#2779a7',
          50:  '#EBF4FB',
          100: '#C8E3F4',
          200: '#92C7E8',
          300: '#5BABDC',
          400: '#3A91C5',
          500: '#2779a7',
          600: '#1F6490',
          700: '#175079',
          800: '#103B5A',
          900: '#09253C',
        },
        gold: {
          DEFAULT: '#ECD06F',
          50:  '#FEFAED',
          100: '#FAF0C4',
          200: '#F5E49B',
          300: '#ECD06F',
          400: '#E3BC45',
          500: '#D4A820',
          600: '#B08A12',
          700: '#8A6C0D',
          800: '#644E08',
          900: '#3E3004',
        },
        ink: {
          DEFAULT: '#1A1A1A',
          50:  '#F7F7F7',
          100: '#EFEFEF',
          200: '#E0E0E0',
          300: '#C2C2C2',
          400: '#A3A3A3',
          500: '#737373',
          600: '#525252',
          700: '#3D3D3D',
          800: '#292929',
          900: '#1A1A1A',
        },
      },
      fontFamily: {
        sans: ['"Inter Tight"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      letterSpacing: {
        tighter: '-0.03em',
        tight:   '-0.02em',
      },
    },
  },
  plugins: [],
}
