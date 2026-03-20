/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Pretendard"', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: '#1a1a1a',
        paper: '#faf9f7',
        muted: '#8a8680',
        accent: '#2563eb',
        'accent-light': '#dbeafe',
        warm: '#f5f0eb',
        border: '#e8e4df',
      },
    },
  },
  plugins: [],
};
