# DESIGN.md - BunkBudget Design Contract

## Mode & Surface Identity
- **Surface Mode:** `Operate` (precision academic productivity tool; calm, scannable, tabular-first, zero decorative fluff).
- **Primary Fonts:**
  - UI & Headings: `Plus Jakarta Sans` (weights 400, 500, 600, 700)
  - Codes, Dates, Counts & Percentages: `JetBrains Mono` (weights 400, 500, 600, `font-variant-numeric: tabular-nums`)

## Color Tokens

### Crisp Academic Light (Default `:root`)
- `--bg`: `#F8F7F4` (Warm Alabaster canvas)
- `--surface`: `#FFFFFF` (Primary content surface)
- `--surface-subtle`: `#F2F0EB` (Sidebar, toolbars, segmented tracks)
- `--surface-hover`: `#EAE7DF`
- `--border`: `#E5E2DA`
- `--border-strong`: `#CFC9BC`
- `--ink`: `#18181B`
- `--ink-secondary`: `#52525B`
- `--ink-muted`: `#5C5C66`
- `--accent`: `#1D4ED8` (Academic Cobalt)
- `--accent-hover`: `#1E40AF`
- `--accent-soft`: `#EFF6FF`
- `--accent-ink`: `#1E3A8A`

### Charcoal Slate Dark (`.dark`)
- `--bg`: `#0F1115`
- `--surface`: `#161920`
- `--surface-subtle`: `#1C2029`
- `--surface-hover`: `#242936`
- `--border`: `#262B36`
- `--border-strong`: `#363D4D`
- `--ink`: `#F4F4F5`
- `--ink-secondary`: `#A1A1AA`
- `--ink-muted`: `#9A9AA6`
- `--accent`: `#3B82F6`
- `--accent-hover`: `#60A5FA`
- `--accent-soft`: `rgba(59, 130, 246, 0.14)`
- `--accent-ink`: `#93C5FD`

### Semantic Status Palette
- **Safe / Present (`>= target`):**
  - Light: bg `#ECFDF5`, text `#047857`, border `#A7F3D0`, bar `#10B981`
  - Dark: bg `rgba(16, 185, 129, 0.14)`, text `#34D399`, border `rgba(16, 185, 129, 0.32)`, bar `#10B981`
- **Warning / Borderline (`>= min && (< target || safeToMiss == 0)`):**
  - Light: bg `#FFFBEB`, text `#B45309`, border `#FDE68A`, bar `#F59E0B`
  - Dark: bg `rgba(245, 158, 11, 0.14)`, text `#FBBF24`, border `rgba(245, 158, 11, 0.32)`, bar `#F59E0B`
- **Danger / Absent (`< min`):**
  - Light: bg `#FEF2F2`, text `#B91C1C`, border `#FECACA`, bar `#EF4444`
  - Dark: bg `rgba(239, 68, 68, 0.14)`, text `#F87171`, border `rgba(239, 68, 68, 0.32)`, bar `#EF4444`
- **OD / ML (Info):**
  - Light: bg `#EFF6FF`, text `#1D4ED8`, border `#BFDBFE`
  - Dark: bg `rgba(59, 130, 246, 0.14)`, text `#60A5FA`, border `rgba(59, 130, 246, 0.32)`
- **Not Entered / Cancelled (Neutral):**
  - Light: bg `#F4F4F5`, text `#52525B`, border `#E4E4E7`
  - Dark: bg `#27272A`, text `#A1A1AA`, border `#3F3F46`

## Typography, Spacing & Craft Rules
- Tighter fixed `rem` scale (`1.125–1.2` step ratio): page titles `1.375rem`–`1.5rem`, section headings `1rem`–`1.125rem`, body `0.875rem`–`0.9375rem`, mono metadata `0.75rem`–`0.8125rem`.
- No eyebrow/kicker labels above headings. Let headings carry their own weight.
- No nested cards (cards inside cards) and no one-sided colored accent bars. Use crisp 1px full borders and subtle surface hierarchy.
- Icons: `lucide-react` exclusively with uniform `1.75` stroke width.
- Motion: `150ms–200ms` ease-out transitions for state/feedback, `whileTap={{ scale: 0.98 }}` / `active:scale-[0.98]` on interactive buttons and pills, wrapped in `<MotionConfig reducedMotion="user">`.
- Accessibility: visible `focus-visible:ring-2` outlines in `--accent`, ≥44px touch targets on mobile navigation and status buttons, WCAG AA contrast (≥4.5:1 body, ≥3:1 large text).
