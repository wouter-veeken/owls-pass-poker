// Tailwind Play CDN theme (classic script: runs after the CDN script, before the page renders).
// The palette matches the CSS custom properties in css/base.css; keep the two in sync.
tailwind.config = {
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#2d1f14', // walnut ink: text, borders, hard shadows
          soft: '#4d3828',
          warm: '#59412e',
          muted: '#6b5340',
          faint: '#8a6d52',
          ghost: '#9c8269',
        },
        paper: '#faf5ea', // main card/panel surface
        cream: '#fffcf5', // inputs
        parchment: '#f0e3c4', // headers
        vellum: '#f6ebd0',
        oat: '#f1e7d5',
        rail: '#e5d7be', // side rails, neutral chips
        sand: '#b59c7e', // dashed borders
        gold: { light: '#f4e4b5', DEFAULT: '#e6c267', dark: '#dab04d' },
        sage: { pale: '#e4ecda', DEFAULT: '#b8cf9e', dark: '#a4c185' },
        forest: '#3f6336',
        clay: { pale: '#f7e3d0', DEFAULT: '#e3a878', burnt: '#cf7a42' },
        rust: { DEFAULT: '#b3522b', deep: '#8a431f' },
        ember: '#8f2d14', // curse borders
        ash: '#1c0f0c', // curse art background
        silver: { light: '#f8fafc', DEFAULT: '#e2e8f0' }, // Silver Star Holo
      },
      boxShadow: {
        'hard-1': '1px 1px 0 #2d1f14',
        'hard-2': '2px 2px 0 #2d1f14',
        'hard-3': '3px 3px 0 #2d1f14',
        'hard-4': '4px 4px 0 #2d1f14',
        'hard-5': '5px 5px 0 #2d1f14',
      },
    },
  },
};
