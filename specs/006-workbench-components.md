# Workbench component redesign

Reference: nextlevelbuilder/ui-ux-pro-max-skill, CLI assets v2.15.0 `--design-system` plus UX and Vue queries. The generator suggested a navy developer/coding style, a green action accent, and separate UI/monospace faces. The generated FAQ/landing-page structure is not applicable to a desktop editor. Use local font fallbacks (no downloaded font or external request), no ornamental motion.

- Use the approved A palette by default: light neutral canvases, sage-tinted separators, deep teal primary actions, and a distinct but quieter secondary treatment. Data and status use semantically named, high-contrast colors.
- One stroke icon language for the main routes, canvas headers, and task-specific empty states. Inactive commands are visibly inactive or hidden until their context exists.
- Active states for navigation, modes, and filters are visible and exposed to assistive technology. Preserve local file access, import/export, comparison, and reader workflows.
- Keep panel geometry from the previous design: fill the viewport, scroll inside each pane, never inject a sample at startup.

## Record details

The detail pane defaults to Tree and offers only Tree, Formatted, and Raw. Changing the reader mode no longer switches the detail view; modes still affect the list, and Live Logs still supports following a file. Do not replace, rewrite, or infer values in the raw record.
