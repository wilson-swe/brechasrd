# BrechasRD design system

Source snapshot: `src/styles/site.css`, `src/styles/registry.css`, `src/styles/risk-bars.css`, and `src/styles/theme-toggle.css`. Component wiring: `src/layouts/Base.astro`, `src/components/RegistryTable.astro`, `src/components/ui/button.tsx`, `src/components/ui/input.tsx`, and `components.json`. Existing project values only; not a starter system.

## Colors

### Site and registry

| Token | Default (dark site) | Light override or same default | Use | Source |
| --- | --- | --- | --- | --- |
| `--paper` | `#101215` | `#fcfaf7` | Page and rail background | `src/styles/site.css` |
| `--ink` | `#f5f1ec` | `#171d27` | Body and editorial text | `src/styles/site.css` |
| `--muted` | `#b8bec7` | `#4d5666` | Secondary text | `src/styles/site.css` |
| `--line` | `#353b45` | `#a5abb5` | Dividers | `src/styles/site.css` |
| `--blue` | `#002d62` | `#002d62` | Brand accent | `src/styles/site.css` |
| `--red` | `#ce1126` | `#ce1126` | Brand accent / current navigation | `src/styles/site.css` |
| `--reg-paper` | `#101215` | `#fcfaf7` | Registry background | `src/styles/registry.css` |
| `--reg-ink` | `#f5f1ec` | `#171d27` | Registry text | `src/styles/registry.css` |
| `--reg-mute` | `#b8bec7` | `#4d5666` | Registry secondary text | `src/styles/registry.css` |
| `--reg-line` | `#353b45` | `#b9bec7` | Registry dividers | `src/styles/registry.css` |
| `--reg-blue` | `#002d62` | `#002d62` | Registry accent | `src/styles/registry.css` |
| `--reg-red` | `#ce1126` | `#ce1126` | Registry accent | `src/styles/registry.css` |
| `--reg-focus` | `#5d9deb` | `#1a5fb4` | Registry focus ring | `src/styles/registry.css` |

Root site colors respond to `html[data-theme=light]`; the registry also has an `html[data-light]` light override. The global focus outline is `#5d9deb` in `src/styles/site.css`. The homepage risk indicators use bar height/count, a visible label, and colors `#2f9e6b`, `#d89418`, and `#ed4545` (`src/styles/risk-bars.css`). The base registry badge rules also specify `#c98a1b` and `#2f9e6b` (`src/styles/registry.css`).

### shadcn semantic palette

The palettes are separate from the site theme switch: `:root` supplies neutral component defaults; `.dark` supplies component dark overrides. `Base.astro` toggles `data-theme`, not the `.dark` class. In particular, `--muted` at `:root` remains the site's secondary text color; `.dark` defines a component surface of the same name. Do not treat the site's text color as a neutral background.

| Token | Root value | Dark override or same default | Source |
| --- | --- | --- | --- |
| `--muted` | `#b8bec7` | `oklch(0.269 0 0)` | `src/styles/site.css` |
| `--background` | `oklch(1 0 0)` | `oklch(0.145 0 0)` | `src/styles/site.css` |
| `--foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` | `src/styles/site.css` |
| `--card` | `oklch(1 0 0)` | `oklch(0.205 0 0)` | `src/styles/site.css` |
| `--card-foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` | `src/styles/site.css` |
| `--popover` | `oklch(1 0 0)` | `oklch(0.205 0 0)` | `src/styles/site.css` |
| `--popover-foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` | `src/styles/site.css` |
| `--primary` | `oklch(0.205 0 0)` | `oklch(0.922 0 0)` | `src/styles/site.css` |
| `--primary-foreground` | `oklch(0.985 0 0)` | `oklch(0.205 0 0)` | `src/styles/site.css` |
| `--secondary` | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` | `src/styles/site.css` |
| `--secondary-foreground` | `oklch(0.205 0 0)` | `oklch(0.985 0 0)` | `src/styles/site.css` |
| `--muted-foreground` | `oklch(0.556 0 0)` | `oklch(0.708 0 0)` | `src/styles/site.css` |
| `--accent` | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` | `src/styles/site.css` |
| `--accent-foreground` | `oklch(0.205 0 0)` | `oklch(0.985 0 0)` | `src/styles/site.css` |
| `--destructive` | `oklch(0.577 0.245 27.325)` | `oklch(0.704 0.191 22.216)` | `src/styles/site.css` |
| `--border` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 10%)` | `src/styles/site.css` |
| `--input` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 15%)` | `src/styles/site.css` |
| `--ring` | `oklch(0.708 0 0)` | `oklch(0.556 0 0)` | `src/styles/site.css` |
| `--chart-1` | `oklch(0.87 0 0)` | `oklch(0.87 0 0)` | `src/styles/site.css` |
| `--chart-2` | `oklch(0.556 0 0)` | `oklch(0.556 0 0)` | `src/styles/site.css` |
| `--chart-3` | `oklch(0.439 0 0)` | `oklch(0.439 0 0)` | `src/styles/site.css` |
| `--chart-4` | `oklch(0.371 0 0)` | `oklch(0.371 0 0)` | `src/styles/site.css` |
| `--chart-5` | `oklch(0.269 0 0)` | `oklch(0.269 0 0)` | `src/styles/site.css` |
| `--sidebar` | `oklch(0.985 0 0)` | `oklch(0.205 0 0)` | `src/styles/site.css` |
| `--sidebar-foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` | `src/styles/site.css` |
| `--sidebar-primary` | `oklch(0.205 0 0)` | `oklch(0.488 0.243 264.376)` | `src/styles/site.css` |
| `--sidebar-primary-foreground` | `oklch(0.985 0 0)` | `oklch(0.985 0 0)` | `src/styles/site.css` |
| `--sidebar-accent` | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` | `src/styles/site.css` |
| `--sidebar-accent-foreground` | `oklch(0.205 0 0)` | `oklch(0.985 0 0)` | `src/styles/site.css` |
| `--sidebar-border` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 10%)` | `src/styles/site.css` |
| `--sidebar-ring` | `oklch(0.708 0 0)` | `oklch(0.556 0 0)` | `src/styles/site.css` |

### Tailwind color aliases

| Token | Value | Source |
| --- | --- | --- |
| `--color-sidebar-ring` | `var(--sidebar-ring)` | `src/styles/site.css` |
| `--color-sidebar-border` | `var(--sidebar-border)` | `src/styles/site.css` |
| `--color-sidebar-accent-foreground` | `var(--sidebar-accent-foreground)` | `src/styles/site.css` |
| `--color-sidebar-accent` | `var(--sidebar-accent)` | `src/styles/site.css` |
| `--color-sidebar-primary-foreground` | `var(--sidebar-primary-foreground)` | `src/styles/site.css` |
| `--color-sidebar-primary` | `var(--sidebar-primary)` | `src/styles/site.css` |
| `--color-sidebar-foreground` | `var(--sidebar-foreground)` | `src/styles/site.css` |
| `--color-sidebar` | `var(--sidebar)` | `src/styles/site.css` |
| `--color-chart-5` | `var(--chart-5)` | `src/styles/site.css` |
| `--color-chart-4` | `var(--chart-4)` | `src/styles/site.css` |
| `--color-chart-3` | `var(--chart-3)` | `src/styles/site.css` |
| `--color-chart-2` | `var(--chart-2)` | `src/styles/site.css` |
| `--color-chart-1` | `var(--chart-1)` | `src/styles/site.css` |
| `--color-ring` | `var(--ring)` | `src/styles/site.css` |
| `--color-input` | `var(--input)` | `src/styles/site.css` |
| `--color-border` | `var(--border)` | `src/styles/site.css` |
| `--color-destructive` | `var(--destructive)` | `src/styles/site.css` |
| `--color-accent-foreground` | `var(--accent-foreground)` | `src/styles/site.css` |
| `--color-accent` | `var(--accent)` | `src/styles/site.css` |
| `--color-muted-foreground` | `var(--muted-foreground)` | `src/styles/site.css` |
| `--color-muted` | `var(--muted)` | `src/styles/site.css` |
| `--color-secondary-foreground` | `var(--secondary-foreground)` | `src/styles/site.css` |
| `--color-secondary` | `var(--secondary)` | `src/styles/site.css` |
| `--color-primary-foreground` | `var(--primary-foreground)` | `src/styles/site.css` |
| `--color-primary` | `var(--primary)` | `src/styles/site.css` |
| `--color-popover-foreground` | `var(--popover-foreground)` | `src/styles/site.css` |
| `--color-popover` | `var(--popover)` | `src/styles/site.css` |
| `--color-card-foreground` | `var(--card-foreground)` | `src/styles/site.css` |
| `--color-card` | `var(--card)` | `src/styles/site.css` |
| `--color-foreground` | `var(--foreground)` | `src/styles/site.css` |
| `--color-background` | `var(--background)` | `src/styles/site.css` |

## Typography

| Token | Value | Source |
| --- | --- | --- |
| `--font-heading` | `var(--font-sans)` | `src/styles/site.css` |
| `--font-sans` | `system-ui, sans-serif` | `src/styles/site.css` |

- Site body: `15px/1.5 system-ui, sans-serif`; navigation brand: `25px Georgia, serif`; prose headings: `clamp(2.6rem,6vw,4.8rem)/1 Georgia,serif` and `1.55rem Georgia,serif` (`src/styles/site.css`).
- Registry masthead: `400 clamp(3rem, 7.5vw, 6.35rem) / 1 Georgia, "Times New Roman", serif`; registry detail heading: `400 clamp(2rem, 4.5vw, 3.4rem) / 1.08 Georgia, "Times New Roman", serif` (`src/styles/registry.css`).
- Both the Tailwind font aliases and the site body use the system stack. The stand-alone showcase uses the same system and Georgia stacks without loading a font.

## Spacing and layout

| Token | Value | Use and source |
| --- | --- | --- |
| `--rail` | `240px` | Sidebar; `0px` at and below `780px`; `src/styles/site.css` |
| `--mobile-bar` | `62px` | Sticky bar minimum height and drawer offset at and below `780px`; `src/styles/site.css` |

- Shell max width `1064px`; inline padding `32px`, `18px` at and below `780px`. Footer top margin `32px`, top divider and block padding `clamp(32px, 5vw, 64px) 32px`. Directory grid gaps `24px 40px`, one column at and below `900px`, navigation groups at `16px` gap (`src/styles/site.css`).
- Registry toolbar gap `16px`; table cell padding `13px 8px` (`4px` inline at and below `780px`); site navigation and registry controls use `44px` minimum targets (`src/styles/site.css`, `src/styles/registry.css`).

## Radius

| Token | Value | Source |
| --- | --- | --- |
| `--radius` | `0.625rem` | `src/styles/site.css` |
| `--radius-sm` | `calc(var(--radius) * 0.6)` | `src/styles/site.css` |
| `--radius-md` | `calc(var(--radius) * 0.8)` | `src/styles/site.css` |
| `--radius-lg` | `var(--radius)` | `src/styles/site.css` |
| `--radius-xl` | `calc(var(--radius) * 1.4)` | `src/styles/site.css` |
| `--radius-2xl` | `calc(var(--radius) * 1.8)` | `src/styles/site.css` |
| `--radius-3xl` | `calc(var(--radius) * 2.2)` | `src/styles/site.css` |
| `--radius-4xl` | `calc(var(--radius) * 2.6)` | `src/styles/site.css` |

Existing literal radii: `4px` for site controls and registry buttons/selects, `6px` for registry cards and count badges, `999px` for the theme toggle and the base registry risk/status badge rules. The homepage bar variant resets the risk badge radius to `0` (`src/styles/site.css`, `src/styles/registry.css`, `src/styles/risk-bars.css`, `src/styles/theme-toggle.css`).

## Shadows

No authored shadow custom properties in these sources. The registry search input explicitly uses `box-shadow: none` (`src/styles/registry.css`); shadcn's button and input use Tailwind's `focus-visible:ring-3` and `focus-visible:ring-ring/50` utilities for focus, not elevation (`src/components/ui/button.tsx`, `src/components/ui/input.tsx`).

## Motion

| Behavior | Duration / easing / delay | Reduced motion | Source |
| --- | --- | --- | --- |
| Mobile navigation opacity and translate, scrim fade, and hamburger icon | 180ms ease; discrete display with inert exit when supported | Instant toggle | `src/styles/site.css` |
| Site/registry theme and toggle colors | 160ms ease; after interaction | Instant colors | `src/styles/site.css`, `src/styles/theme-toggle.css` |
| Registry filter panel opacity and translate | 160ms ease; discrete display | Instant toggle | `src/styles/registry.css` |
| Registry search input and icon | 220ms ease (border); 180ms ease (icon color, background and transform); 240ms cubic-bezier(0.22, 1, 0.36, 1) (inner icon transform) | Transitions and hover transforms removed | `src/styles/registry.css` |
| Registry fingerprint and editorial reveal | 0.85s with 35ms path stagger; 0.6s after 0.3s for reveal; CSS default easing | Animations removed; reveal overlay hidden | `src/styles/registry.css` |
| Site fingerprint intro | 540ms `cubic-bezier(.2, .6, .3, 1)`; scale and fade, when CSS masks are supported | Not rendered | `src/styles/site.css` |
| Footer imprint and link decoration | 4s `ease-in-out`, one pulse; imprint theme opacity and link underline color at 160ms `ease` | Static imprint and instant link feedback | `src/styles/site.css` |

## Components

- **Site navigation:** grouped links, a current-page border and tint, and the mobile menu with a sticky top bar, animated hamburger, outside-tap dismissal, and scrim; the rail and theme control remain separate from the shell. The site ships a dark default and light overrides (`src/layouts/Base.astro`, `src/styles/site.css`).
- **Footer:** brand and descriptor beside the link directory; legal and international sections use dividers. International links retain flags and an explicit new-tab announcement. The fingerprint is decorative (`#285987` to `var(--blue)`); links remain underlined with a stronger hover/focus state. Credits use inline links (`src/layouts/Base.astro`, `src/styles/site.css`).
- **Registry:** views with counts, search and a disclosure for filters, and a keyboard-focusable scroll region for the table. Risk bars supplement text labels, not replace them (`src/components/RegistryTable.astro`, `src/styles/registry.css`, `src/styles/risk-bars.css`).
- **shadcn:** neutral `radix-nova` configuration; registry uses the ghost button and search input. Distinguish component base sizing and focus utilities from registry overrides (`components.json`, `src/components/ui/button.tsx`, `src/components/ui/input.tsx`, `src/styles/registry.css`).

| Token | Default value | Light override | Use | Source |
| --- | --- | --- | --- | --- |
| `--imprint-opacity` | `.44` | `.17` | Decorative footer fingerprint opacity | `src/styles/site.css` |
