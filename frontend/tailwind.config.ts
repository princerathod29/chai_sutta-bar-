import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        cafe: {
          50: '#fdf8f3',
          100: '#faeee1',
          200: '#f4dac1',
          300: '#ecc098',
          400: '#e29b63',
          500: '#d97d3a',
          600: '#c9642c',
          700: '#a74d26',
          800: '#863e25',
          900: '#6c3521',
          950: '#3a190f',
        },
      },
    },
  },
  plugins: [],
};

export default config;
