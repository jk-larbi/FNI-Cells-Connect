/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--fni-canvas)', // Mode-aware FNI canvas
        white: 'var(--surface)',
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        surface: 'var(--surface)',
        'surface-secondary': 'var(--surface-secondary)',
        card: 'var(--card)',
        'card-foreground': 'var(--card-foreground)',
        popover: 'var(--popover)',
        'popover-foreground': 'var(--popover-foreground)',
        primary: 'var(--primary)',
        'primary-foreground': 'var(--primary-foreground)',
        secondary: 'var(--secondary)',
        'secondary-foreground': 'var(--secondary-foreground)',
        muted: 'var(--muted)',
        'muted-foreground': 'var(--muted-foreground)',
        accent: 'var(--accent)',
        'accent-foreground': 'var(--accent-foreground)',
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        success: 'var(--success)',
        warning: 'var(--warning)',
        destructive: 'var(--destructive)',
        brand: {
          navy: 'var(--fni-brand-navy)',
          navyLight: 'var(--fni-primary)',
          gold: 'var(--fni-brand-gold)',
          goldLight: '#FBF3D9',// Pale FNI gold surface
          grey: 'var(--fni-surface-muted)', // Mode-aware neutral surface
          border: 'var(--fni-border)', // Mode-aware border
          text: 'var(--fni-text)', // Mode-aware primary text
          muted: 'var(--fni-text-muted)', // Mode-aware secondary text
          success: '#23845B',  // Success green
          warning: '#D99A32',  // Warning amber
          error: '#C74646',    // Error red
        },
        navy: {
          50: '#EEF2FF',
          100: '#DCE5FF',
          200: '#B9CAFA',
          300: '#91AAEF',
          400: '#6F8FE0',
          500: '#315DB5',
          600: '#244CA4',
          700: '#173B8F',
          800: '#142F72',
          900: '#10265D',
          950: '#0A173B',
        },
        purple: { 50: '#F4F0FA', 100: '#E9E0F5', 200: '#CDBCE8', 300: '#AD91D3', 400: '#8766B5', 500: '#654394', 600: '#50327D', 700: '#39216B', 800: '#2D1A56', 900: '#211341' },
      gold: {
          50: '#FBF7E9',
          100: '#F8EDC9',
          200: '#F0DFA0', // Pale FNI gold
          300: '#E8CE75',
          400: '#E1BC4C',
          500: '#D9A72E', // Original FNI gold
          600: '#B8871E',
          700: '#946B17',
          800: '#765313',
          900: '#5A3F10',
        },
        slate: {
          50: '#F5F7FA', // Light grey
          100: '#EFF2F6',
          200: '#E3E8EF', // Border grey
          300: '#CBD5E1',
          400: '#94A3B8',
          500: '#667085', // Secondary text
          600: '#475467',
          700: '#344054',
          800: '#1D2939',
          900: '#182230', // Primary text
          950: '#101828',
        },
        emerald: {
          50: '#ECFDF3',
          100: '#D1FADF',
          500: '#23845B', // Success green
          600: '#1F7550',
          700: '#1B6444',
        },
        amber: {
          50: '#FEF0C7',
          100: '#FEE4E2',
          500: '#D99A32', // Warning amber
          600: '#B77F23',
          700: '#936517',
        },
        rose: {
          50: '#FFF5F5',  // Reference alert background tint
          100: '#FEE4E2',
          500: '#C74646', // Error red
          600: '#B33B3B',
          700: '#912018',
        }
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
      },
      fontSize: {
        'page-title': ['var(--type-page-title)', { lineHeight: 'var(--line-height-heading)', letterSpacing: '-0.025em', fontWeight: '700' }],
        'section-title': ['var(--type-section-title)', { lineHeight: 'var(--line-height-heading)', letterSpacing: '-0.02em', fontWeight: '600' }],
        'card-title': ['var(--type-card-title)', { lineHeight: '1.4', fontWeight: '600' }],
        'body-copy': ['var(--type-body)', { lineHeight: 'var(--line-height-body)' }],
        'form-label': ['var(--type-label)', { lineHeight: '1.4', fontWeight: '600' }],
        caption: ['var(--type-caption)', { lineHeight: '1.45' }],
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
      boxShadow: {
        'subtle': '0 1px 2px 0 rgba(23, 59, 143, 0.05)',
        'card': '0 1px 3px 0 rgba(16, 24, 40, 0.1), 0 1px 2px 0 rgba(16, 24, 40, 0.06)',
        'elevated': '0 4px 6px -2px rgba(16, 24, 40, 0.03), 0 12px 16px -4px rgba(16, 24, 40, 0.08)',
        'floating': '0 20px 24px -4px rgba(16, 24, 40, 0.08), 0 8px 8px -4px rgba(16, 24, 40, 0.03)',
      }
    },
  },
  plugins: [],
};
