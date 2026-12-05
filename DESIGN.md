---
# gstack: design-md-format=spec
name: Sony a6400 BLE Remote
description: A hardware-grade dark control surface — near-black instruments, engraved mono type, and Sony red reserved for the live signal.
colors:
  primary: "#c20000"
  on-primary: "#f3f5f8"
  surface: "#08090b"
  text: "#e6e8ea"
  text-muted: "#aeb1b6"
  accent: "#c20000"
  success: "oklch(50% 0.12 150)"
  warning: "oklch(52% 0.19 27)"
  error: "oklch(52% 0.19 27)"
typography:
  display:
    fontFamily: Chivo Mono
    fontWeight: 800
    fontSize: clamp(1.25rem, 0.75vw + 0.875rem, 1.625rem)
    letterSpacing: -0.03em
  body:
    fontFamily: Chivo Mono
    fontSize: 1rem
    lineHeight: 1.5
  label:
    fontFamily: Chivo Mono
    fontSize: 0.8125rem
  mono:
    fontFamily: Chivo Mono
    fontFeature: tnum
rounded:
  sm: 0
  md: 0
  lg: 0
  full: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
  2xl: 64px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
  card:
    backgroundColor: "#141619"
    borderColor: "#2b2e32"
    rounded: "{rounded.sm}"
---

# Sony a6400 BLE Remote

## Overview

**Creative North Star:** The camera is a precision instrument; the page is its control panel — dark, machined, and quiet until the camera answers, then one measured red.
**Product context:** A static Web Bluetooth PWA (GitHub Pages, no build step) that pairs with a Sony a6400 over BLE to fire the shutter, drive focus/record/zoom, watch live status, and push GPS location. Used one-handed, often outdoors, on a phone.
**Mode per surface:** Operate — every element is a control or a reading; nothing persuades, nothing decorates.
**Reference sites:** None (no comparable product; research skipped by user decision).
**Key characteristics:**
- Near-black ground with a three-step elevation ladder; hierarchy comes from lightness, not shadows.
- One hue, two measured reds: `#c20000` as fill under white, `#f53e39` as live text/figures.
- Chivo Mono everywhere with tabular figures — the page reads like an instrument readout.
- Square corners, hairline rules, no glow, no gradient.
- Dark-only: `color-scheme: dark`, no light mode, no toggle.

## Colors

**Strategy:** Committed — one hue (Sony red) in two measured values, everything else neutral.
**Light or dark:** Dark, decided by the use scene: a phone in a camera bag or outdoors, paired with a black camera body. The page should feel like an extension of the hardware.

The surface ladder is the depth system: canvas `#08090b` → elevated `#0e0f12` → card `#141619`. Sections are cards; the log recesses to canvas. Text `#e6e8ea` measures 16.2:1 on canvas and 14.7:1 on card; muted `#aeb1b6` measures 9.3:1 / 8.4:1 — both pass AA at every size in use.

Red appears exactly twice, and both values are measured, not guessed:
- `#c20000` (oklch 50% 0.22 27) is the **fill** for primary buttons; white-on-red measures 5.86:1.
- `#f53e39` (oklch 64% 0.22 27) is the **live text/figure** red; 4.85:1 on card, 5.33:1 on canvas. It replaces the earlier salmon `#fd7468`, which failed the "red means live" rule by reading as decoration.

**Red only when live.** Connection state, focus/shutter/recording figures, and any value the camera has actually answered with use `#f53e39`. Disconnected, "No signal", and un-answered values stay grey (`--color-muted`). A red element that is not live is a bug.

Rule lines are `#2b2e32` at 1px (hair) or 2px (bar, used on buttons and the log frame).

## Typography

Chivo Mono (Google Fonts, weights 400/500/800) serves every role — display, body, label, and mono — because the whole page is an instrument readout and one face keeps the register consistent. `font-variant-numeric: tabular-nums` is set on the body so log lines and coordinates align. Display headings are weight 800 with `-0.03em` tracking; section headings (`h2`) are small, weight 800, and carry a hairline rule underneath. Labels and help text are `--text-xs` (0.8125rem) in muted. No second face is permitted; if a role ever needs one, it needs a decision, not a font.

## Layout

Single column, `max-width: 44rem`, centered, with `--space-lg` (24px) gaps between sections. Grid-disciplined: every section is a card on the same rhythm. The one intentional grid break is the shutter — the primary action is visually heavier (red fill, 2px border) than every other control, and the camera-control grid uses `repeat(auto-fit, minmax(10rem, 1fr))` so it collapses to one column on phones without wrapping labels. Density is compact: 4px spacing base, 8px between controls, 16px card padding.

## Elevation & Depth

Depth is lightness, not shadow: canvas → elevated → card steps the surface 3% lighter per level. One shadow token exists (`--shadow-card`) but the design does not lean on it; hairline rules do the separating work. No zero-offset glow anywhere — glow is banned.

## Shapes

Square corners everywhere: `--radius-card: 0`, buttons and inputs `border-radius: 0`. The only rounded value is `--radius-pill: 999px`, reserved for status dots if ever added. Buttons carry a 2px border (bar rule); inputs and sections carry a 1px border (hair rule). Nested radius = outer − gap is trivially satisfied at zero.

## Components

- **button-primary** (`#connect`, `#shutter`): `#c20000` fill, white `#f3f5f8` text, 2px `#c20000` border. Hover dims via `brightness(0.94)`; active dims to 0.88; disabled is 0.55 opacity with `not-allowed` cursor. It is the only filled button class on the page.
- **button-secondary** (all controls): `#141619` fill, `#e6e8ea` text, 2px `#e6e8ea` border. Same hover/active/disabled behavior.
- **input**: `#141619` fill, `#e6e8ea` text, 1px `--color-ink-2` border, square, 16px font (iOS zoom guard), 36px min height.
- **status row**: label in `--color-muted`, value in `--color-ink` weight 800; live values flip to `#f53e39`.
- **log**: recessed to canvas `#08090b` inside a 2px `--color-ink` frame, `--text-xs`, tabular figures, max-height 16rem.
- **summary** ("More controls"): muted, `--text-sm`, pointer cursor.

## Do's and Don'ts

- Do: keep red to exactly two values — `#c20000` fill, `#f53e39` live text.
- Do: grey everything the camera has not answered; red is a receipt, not decoration.
- Do: use the surface ladder (`#08090b` / `#0e0f12` / `#141619`) for depth instead of shadows.
- Do: keep Chivo Mono and tabular figures for every number the camera returns.
- Do: square corners and hairline rules; a 1px or 2px border is the only edge treatment.
- Don't: add a light mode, a theme toggle, or any non-dark variant.
- Don't: use glow, gradient, blur, or drop-shadow as depth.
- Don't: round a corner (except the pill radius reserved for dots).
- Don't: introduce a second typeface.
- Don't: paint "Disconnected", "No signal", or any un-answered state in red.

## Motion

- **Approach:** minimal-functional — motion exists to confirm a press, nothing else.
- **Easing:** enter(ease-out) exit(ease-out) move(ease-in-out).
- **Duration:** micro(120ms) for hover/press feedback, short(220ms) for state changes, long(420ms) reserved.
- **The one authored moment:** the shutter press — the button dims on `:active` and the log takes the reply; the camera's `02 A0 20` notification turning the shutter figure red is the page's only celebration.

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-12-04 | Initial design system created | Created by /design-consultation (Wayfind, deal 1/3, dark-only) on the approved HTML preview `/tmp/opencode/ble-pwa/design-preview.html`; luxury-black Sony identity with measured dual-red system |
| 2026-12-04 | `#f53e39` replaces salmon `#fd7468` as live red | 4.85:1 on card passes AA; salmon read as decoration and broke "red means live" |
| 2026-12-04 | Shutter kept as the sole grid-breaking element | One primary action per screen; the camera's most important verb gets the only filled button |