# SchemeSaathi portal preview

Chromium screenshots use sample catalog records and simulated API responses. They illustrate the frontend only.

![Landing page with scheme search, eligibility shortcut and six categories](landing.webp)

## Workspace

Use the sidebar or press Ctrl+K or Command+K to jump to a page or scheme. Escape dismisses the search dialog. The mobile menu provides the same navigation.

![Guest overview, catalog, account preview and assistant](workspace.webp)

Guest sessions use the existing backend. The account screens are disabled previews. They cannot collect passwords, send mail or create accounts. The language preference applies to assistant answers. Catalog topics use keyword matching and have no effect on eligibility decisions.

## Appearance

Settings controls the theme and reduced motion preference. Only those preferences, sidebar state and assistant language are saved by the new preference controls.

![Dark desktop and narrow phone layouts](responsive.webp)

## Review

- Try search, topic filters, clear filters and navigation back from a scheme.
- Change the theme and collapse the sidebar, then reload.
- Check both drawer and search focus with the keyboard.
- Use synthetic files for uploads. Check profile changes invalidate prior comparisons.
- Follow the [accessibility validation guide](../frontend-ui-validation.md) with a native screen reader before closing #16.
