# UI standard

Apply these rules to new and modified screens. This document describes the existing
Traos interface; it does not require a redesign of older screens.

## Components and visual language

- Reuse primitives and patterns in `apps/web/src/ui` and existing feature screens.
  Extend shared components before introducing a second button, table, modal, or form system.
- Reuse CSS tokens and styles under `apps/web/src/styles` and `src/index.css`.
  Preserve the red, deep green, white, and warm-neutral palette and theme behavior.
- Use the existing font variables: Space Grotesk for headings, Manrope for interface
  copy, and IBM Plex Mono for operational metrics; respect localized font fallbacks.
- Use existing Lucide icons and spacing conventions. Avoid arbitrary colors, duplicate
  CSS, decorative animation, and new design dependencies without a clear need.

## Navigation, state, and content

- Follow Next.js App Router conventions and use Next links for internal navigation.
  Add client components only where interaction or browser APIs require them.
- Provide clear loading, empty, error, disabled, and success states. Prevent duplicate
  submissions and preserve useful form input after recoverable errors.
- Use existing API/auth helpers. Hiding a control is a UX choice, not authorization.
- Put user-facing strings in the existing English, Hindi, and Gujarati translation
  catalogs. Reuse localized number/date/currency formatting and run `bun run i18n:check`.

## Accessibility and responsiveness

- Use semantic HTML, visible form labels, accessible icon-button names, associated
  validation messages, and meaningful headings. Do not communicate state by color alone.
- Support keyboard navigation, visible focus, modal focus management, Escape dismissal,
  and focus return. Respect reduced-motion settings and existing accessibility helpers.
- Maintain readable contrast and usable touch targets. Verify at 320, 390, 768, and
  1440 pixels; longer translations must wrap without document-level overflow.
- Keep deliberate scrolling inside tables and seat-map regions. Preserve mobile
  navigation, filter access, and primary actions at narrow widths.

## Review evidence

Include screenshots for visible changes and describe keyboard, responsive, theme,
and translation checks relevant to the change. Exercise loading/error/empty states,
not only populated screens. See [docs/frontend-qa.md](docs/frontend-qa.md) for existing
verification procedures.
