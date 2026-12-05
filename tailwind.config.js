/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        brand: {
          900: '#14532D',
          800: '#166534',
          700: '#15803D',
          600: '#16A34A',
          100: '#DCFCE7',
          50: '#F0FDF4',
        },
      },
    },
  },
  plugins: [],
};
