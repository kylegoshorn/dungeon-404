# Dungeon 404 interface system

Shared tokens live in `src/app/system.css`. Midnight charcoal surfaces separate the workspace, cards and controls. Amber marks the current destination or primary action. Violet identifies character and adventure content. The cyan focus ring remains visible on both. Use the existing Atkinson Hyperlegible body and monospace instrumentation. Preserve painted artwork, rarity colors and user-selected display preferences.

Use the spacing scale (4, 8, 12, 16, 24 and 32 px), a 10 px panel radius and 6 px control radius. Use one page title and restrained section headings. Reuse the existing button, tab, form and scrollable table patterns. Essential navigation targets are at least 44 px tall.

UI primitives in `src/components/ui` cover page headers, panels, labelled search, progress, state messages, native modal dialogs, tooltips and loading skeletons. Announce transient feedback through a polite status region. Provide visible labels for critical actions and reserve tooltips for supplementary information. Native selects support touch and keyboard input.

## Workspace navigation

Both roles use the same application shell. Teachers see seven groups and a persistent native classroom select. Crawlers see eight groups, their portrait and an unopened-loot count. The desktop rail accommodates long labels without compressing them. At 1080 CSS pixels and below, the Menu button opens a modal navigation drawer. At 640 pixels and below the classroom selector occupies its own row.

Define destinations in `src/components/navigation/groups.ts`. Use a path for a dedicated page, a query for an existing filter, and a fragment for a specific control on a longer page. Each group button discloses its destinations with Enter, Space or touch. Escape collapses the group and restores focus to its button. The native drawer contains keyboard focus and restores it on close. A missing destination renders as plain text marked Planned. Sign Out uses a server-action form.

The active group and breadcrumb come from the route, filter and fragment. The teacher’s classroom ID travels with links and is remembered in a same-site session cookie. Staff pages validate it against the authenticated user’s classroom list. The selector provides context for classroom tools. Content Studio, audit history and weekly imports retain their existing broader permission scopes.

## Components and examples

| Component | Use | Working example |
| --- | --- | --- |
| WorkspaceShell and Icon | Responsive rail, disclosures, drawer, identity, classroom and breadcrumbs | Teacher and crawler layouts |
| PageHeader and Panel | One page title and labelled content sections | Boss Encounters and Student Progress |
| Button and Modal | Native button semantics, modal focus containment and dismissal | Menu and sound/display settings |
| FilterBar and SearchField | Labelled search with native filters | Content Studio |
| DataTable | Semantic table in a labelled, keyboard-focusable scrolling region | Student Accounts and Rankings |
| TabList | Equipment and codex tabs supporting arrows, Home and End | Inventory and Crawler Codex |
| Toast and StateMessage | Polite selection feedback, empty results and errors | Classroom selection, inactive events and unavailable crawler records |
| Progress and Skeleton | Native labelled progress and route loading status | Season Progress and both role loading boundaries |
| Tooltip | Supplementary text revealed on hover and keyboard focus | Pair with an already labelled focusable control |

Keep game art in its original aspect ratio. The desktop crawler rail uses a cropped floor scene as decoration. Full scenes, class art and portraits retain their existing renderers in content views. Apply large-text, high-contrast and reduced-motion settings using the existing preference controls.
