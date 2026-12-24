import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
  	container: {
  		center: true,
  		padding: '2rem',
  		screens: {
  			'2xl': '1400px'
  		}
  	},
  	extend: {
  		fontFamily: {
  			sans: ['var(--font-sans)'],
			display: ['var(--font-heading)'],
			serif: [
  				'ui-serif',
  				'Georgia',
  				'Cambria',
  				'Times New Roman',
  				'Times',
  				'serif'
  			],
  			mono: [
  				'ui-monospace',
  				'SFMono-Regular',
  				'Menlo',
  				'Monaco',
  				'Consolas',
  				'Liberation Mono',
  				'Courier New',
  				'monospace'
  			]
  		},
  		colors: {
  			            'rating-excellent': 'hsl(var(--rating-excellent) / <alpha-value>)',
            'rating-great': 'hsl(var(--rating-great) / <alpha-value>)',
            'rating-good': 'hsl(var(--rating-good) / <alpha-value>)',
            'rating-average': 'hsl(var(--rating-average) / <alpha-value>)',
            'rating-low': 'hsl(var(--rating-low) / <alpha-value>)',
            'rating-poor': 'hsl(var(--rating-poor) / <alpha-value>)',
            'rating-none': 'hsl(var(--rating-none) / <alpha-value>)',
            'result-win': 'hsl(var(--result-win) / <alpha-value>)',
            'result-draw': 'hsl(var(--result-draw) / <alpha-value>)',
            'result-loss': 'hsl(var(--result-loss) / <alpha-value>)',
            'zone-qualified': 'hsl(var(--zone-qualified) / <alpha-value>)',
            'zone-playoff': 'hsl(var(--zone-playoff) / <alpha-value>)',
            'zone-relegated': 'hsl(var(--zone-relegated) / <alpha-value>)',
            'card-yellow': 'hsl(var(--card-yellow) / <alpha-value>)',
            'card-red': 'hsl(var(--card-red) / <alpha-value>)',
            'overlay': 'hsl(var(--overlay) / <alpha-value>)',
            'status-foreground': 'hsl(var(--status-foreground) / <alpha-value>)',
            border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
		card: {
				DEFAULT: 'hsl(var(--card))',
				foreground: 'hsl(var(--card-foreground))'
			},
			warning: {
				DEFAULT: 'hsl(var(--warning))',
				foreground: 'hsl(var(--warning-foreground))'
			},
			success: 'hsl(var(--success))',
			info: 'hsl(var(--info))',
			highlight: 'hsl(var(--highlight))',
			skin: {
				bg: 'rgb(var(--color-bg-base) / <alpha-value>)',
				surface: 'rgb(var(--color-surface) / <alpha-value>)',
				'surface-elevated': 'rgb(var(--color-surface-elevated) / <alpha-value>)',
				primary: 'rgb(var(--color-primary) / <alpha-value>)',
				'primary-foreground': 'rgb(var(--color-primary-foreground) / <alpha-value>)',
				accent: 'rgb(var(--color-accent) / <alpha-value>)',
				'accent-foreground': 'rgb(var(--color-accent-foreground) / <alpha-value>)',
				text: 'rgb(var(--color-text-base) / <alpha-value>)',
				'text-muted': 'rgb(var(--color-text-muted) / <alpha-value>)',
				border: 'rgb(var(--color-border) / <alpha-value>)',
				danger: 'rgb(var(--color-danger) / <alpha-value>)',
				success: 'rgb(var(--color-success) / <alpha-value>)',
			},
  			sidebar: {
  				DEFAULT: 'hsl(var(--sidebar-background))',
  				foreground: 'hsl(var(--sidebar-foreground))',
  				primary: 'hsl(var(--sidebar-primary))',
  				'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
  				accent: 'hsl(var(--sidebar-accent))',
  				'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
  				border: 'hsl(var(--sidebar-border))',
  				ring: 'hsl(var(--sidebar-ring))'
  			}
  		},
  		borderRadius: {
  			DEFAULT: 'var(--radius)',
            xs: 'calc(var(--radius) * 0.25)',
            xl: 'calc(var(--radius) * 1.25)',
            '2xl': 'calc(var(--radius) * 1.5)',
            '3xl': 'calc(var(--radius) * 2)',
            lg: 'var(--radius)',
  			md: 'max(0px, calc(var(--radius) - 2px))',
  			sm: 'max(0px, calc(var(--radius) - 4px))'
  		},
  		keyframes: {
  			'accordion-down': {
  				from: {
  					height: '0'
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: '0'
  				}
  			},
  			float: {
  				'0%, 100%': {
  					transform: 'translateY(0)'
  				},
  				'50%': {
  					transform: 'translateY(-10px)'
  				}
  			},
  			'pulse-glow': {
  				'0%, 100%': {
  					opacity: '0.3'
  				},
  				'50%': {
  					opacity: '0.8'
  				}
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out',
  			float: 'float 6s ease-in-out infinite',
  			'pulse-glow': 'pulse-glow 3s ease-in-out infinite'
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
