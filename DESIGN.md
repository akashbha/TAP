---
name: Learnspace
description: A warm learning workspace with pastel course panels, clear progress and useful conversations.
colors:
  canvas: "#f7f8f2"
  surface: "#fff"
  surface-raised: "#fdfdf9"
  surface-muted: "#edf0e7"
  field: "#fafbf7"
  ink: "#222b24"
  muted: "#566357"
  muted-strong: "#3e4c40"
  line: "#dfe4d8"
  line-strong: "#8e9a89"
  orange: "#c44916"
  orange-ink: "#a6390f"
  on-orange: "#fff"
  orange-soft: "#fae7dc"
  progress: "#bd481a"
  focus: "#a53911"
  sage: "#e0ebd4"
  lavender: "#e9e0f0"
  cyan: "#daedf0"
  butter: "#f4efcc"
  peach: "#faeadd"
  dark-canvas: "#151a18"
  dark-surface: "#1d2521"
  dark-surface-raised: "#242e29"
  dark-surface-muted: "#2b3730"
  dark-field: "#19211c"
  dark-ink: "#f3f2eb"
  dark-muted: "#bac7bd"
  dark-muted-strong: "#d4ddd5"
  dark-line: "#3c4a40"
  dark-line-strong: "#718174"
  dark-orange: "#ff9b64"
  dark-on-orange: "#2c190f"
  dark-orange-soft: "#3b2b22"
  dark-sage: "#2c3b2c"
  dark-lavender: "#383041"
  dark-cyan: "#253a3d"
  dark-butter: "#3b3825"
  dark-peach: "#3c2e24"
typography:
  display:
    fontFamily: "Space Grotesk, Inter, sans-serif"
    fontSize: "clamp(51px, 6.2vw, 88px)"
    fontWeight: 500
    lineHeight: 1.045
    letterSpacing: "-0.038em"
  headline:
    fontFamily: "Space Grotesk, Inter, sans-serif"
    fontSize: "clamp(29px, 3vw, 40px)"
    fontWeight: 600
    lineHeight: 1.18
    letterSpacing: "-1.4px"
  title:
    fontFamily: "Space Grotesk, Inter, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.55px"
  body:
    fontFamily: "Inter, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Inter, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.5
rounded:
  field: "10px"
  chip: "12px"
  action: "14px"
  module: "16px"
  metric: "21px"
  card: "22px"
  panel: "24px"
  feature: "26px"
spacing:
  field-gap: "8px"
  control-gap: "12px"
  compact: "16px"
  regular: "20px"
  grid-gap: "22px"
  panel: "25px"
  section: "28px"
  desktop-gutter: "32px"
components:
  button-primary:
    backgroundColor: "{colors.orange}"
    textColor: "{colors.on-orange}"
    rounded: "{rounded.action}"
    padding: "12px 22px"
  button-primary-dark:
    backgroundColor: "{colors.dark-orange}"
    textColor: "{colors.dark-on-orange}"
    rounded: "{rounded.action}"
    padding: "12px 22px"
  button-subtle:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.action}"
    padding: "12px 22px"
  field:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "12px 14px"
  chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.chip}"
    padding: "7px 11px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "25px"
---

# Design System: Learnspace

## Overview

**Creative North Star: "A clearer path from learning to doing."**

Learnspace pairs warm, rounded learning surfaces with compact operational detail. The user-approved ivory, burnt orange and pastel identity now governs the trainee, trainer and admin workspaces. Dark mode carries the same hierarchy in graphite-green surfaces and pale orange actions. This supersedes the earlier charcoal/lime identity.

The system is recorded from the implemented code and the supplied browser evidence. The user's mobile references directed a code-led build; no pixel comp, generated direction roll or full-surface visual approval is implied. Trainees see their next lesson and course path, trainers see evidence and follow-up work, and admins see the people and batches behind progress. Those distinct information needs share materials rather than one identical dashboard.

**Key Characteristics:**
- Ivory canvas, graphite ink and burnt-orange actions in light mode.
- Sage, lavender, cyan, butter and peach panels with corresponding dark tonal surfaces.
- Local Space Grotesk headings, Inter reading text and tactile ivory/cobalt course artwork.
- Rounded containers, labelled controls and compact, explainable learning analytics.
- Motion that acknowledges a choice, with reduced-motion support.

## Colors

The palette is warm and readable: orange marks action, while pastel grounds group learning content without replacing labels or evidence.

### Primary
- **Burnt orange:** filled primary actions and selected metric/navigation controls. Orange ink supplies readable text links; the separate progress and focus roles handle bars and keyboard focus.
- **Pale orange:** the dark-theme action and progress colour, paired with dark action ink. Do not carry light-theme white action text into dark mode.

### Secondary
- **Sage, lavender, cyan and butter:** recurring summary measures, learning cards and contextual panels. Their darker counterparts preserve the same groupings in dark mode.
- **Peach:** the current-course feature and a learner's own message bubbles. Selected controls use the distinct orange-soft role.
- **Cobalt:** retained inside the tactile course artwork. It is an asset colour, not a new primary interface token.

### Neutral
- **Ivory canvas:** the light page ground, with white panels and a slightly warmer field fill.
- **Graphite ink:** headings and reading text; two muted roles support metadata and secondary explanations.
- **Graphite-green canvas and surfaces:** the dark page, panel, raised, muted and field layers; warm ivory ink replaces graphite text.
- **Line and strong line:** quiet panel structure versus visible input edges. Forms and keyboard focus must remain distinguishable in both modes.

**The Theme Pair Rule.** Use semantic colour roles from the active appearance system. Each action carries its theme's paired text colour; each learning ground has a corresponding dark ground. Legacy lime selector names are compatibility names, not the current palette.

Status colours remain semantic and labelled: green success, warm warning, red danger, blue information and violet supporting status. Their source tokens live in `src/appearance.css`; do not substitute a pastel card colour for an error or success state.

## Typography

**Display Font:** local Space Grotesk, with Inter and sans-serif fallbacks.
**Body Font:** local Inter, with Arial and sans-serif fallbacks.

Space Grotesk gives titles a clear, softly geometric shape. Inter handles readings, forms, navigation, table values and metadata. Both families are bundled as local WOFF2 assets; the older theme stylesheet's font declaration is superseded by the imported refined stylesheet.

### Hierarchy
- **Display:** the public hero uses the frontmatter display role. At the narrow public breakpoint it becomes a smaller fluid heading with a slightly looser line-height.
- **Headline:** role-dashboard page headings use the recorded headline role. Mobile headings settle at about 32px; the selected message thread uses a smaller conversation title instead of the large page introduction.
- **Title:** shared panel headings use the recorded title role. Current-course titles are larger, using a fluid 29–43px scale and tight tracking; large desktop and mobile have local adjustments.
- **Body:** the base is the recorded body role. Operational explanations commonly use 12–14px with generous line-height; message text uses 13px and a 1.8 line-height. Reading density varies by component rather than inheriting display sizing.
- **Label:** primary controls use the recorded label role; filters, chips and metadata are smaller. Tiny legacy metadata is not a general text-size prescription for new screens. Mobile message input uses 16px text.

**The Role Rule.** Use Space Grotesk for hierarchy and Inter for reading and interaction. Keep meaningful category and status metadata near the title it describes; do not restore decorative above-title eyebrows removed in the reviewed dashboard surfaces.

## Layout

The trainee home starts with a wide current-course feature beside an expandable module path. A four-column measure strip follows, then courses, next steps and the personal goal. The main stage uses an asymmetric grid with a recurring 22px gap. At 1050px the principal dashboard grids stack; at 650px course cards, paths and supporting sections become one column, while summary measures remain two columns. Mobile page gutters are 18px. The source minimum body width is 360px.

Staff retain a desktop left navigation rail and a content container capped at 1600px. Trainer and admin overviews share filters, summary measures, chart, follow-up list and trainee table, while the measures and primary actions differ by role. The rail becomes a menu on narrow screens. Tables scroll inside labelled regions; their width must not create page overflow. Mobile overview export occupies its own full-width row.

Individual progress places assessment comparison and attempt history beside course/module completion and attendance. Feedback and next steps form a shared outer section with unfilled articles separated by rules. On mobile the profile, filters and evidence sections stack.

Below 650px the trainee header's desktop navigation yields to a fixed, labelled dock. The shell reserves bottom space; the dock has a safe-area-aware bottom offset and a maximum width of 470px. Profile gives access to additional destinations. In a selected mobile conversation, the large introduction and New message CTA are hidden, Back remains visible, and the thread height follows the viewport so the full composer sits above the dock.

Desktop messaging uses a 310px conversation rail and a flexible thread inside one bounded container. At 1050px the rail narrows to 250px; mobile shows either the conversation list or the selected thread. Message history scrolls independently of the header and composer.

The public page retains its wider editorial composition, split hero and bounded product preview, with a 1360px container and its own 1100/820/520px breakpoints. Public composition remains scoped to that surface. The shared spacing values record recurring distances, not a newly imposed universal grid.

## Elevation & Depth

Most depth comes from tonal grounds, thin borders and nested content hierarchy. Learning panels are calm at rest; course cards receive an inset boundary on hover. Popovers, dialogs and the mobile dock use the shared diffuse shadow, dark in dark mode and faint green-grey in light mode. The featured artwork uses a small soft shadow and slight rotation. No hard offset shadow system is established.

The public Learn/Practise/Grow journey remains the largest motion treatment. Workspace changes use a short fade, module expansion uses a brief opacity/position transition, and ordinary controls acknowledge hover/press states. The shared motion configuration follows the user's reduced-motion preference; CSS removes relevant spatial transitions. There is no perpetual decorative loop.

**The Quiet Depth Rule.** Use colour, borders and spacing to establish the normal panel hierarchy. Reserve the shared ambient shadow for floating surfaces and the existing artwork treatment.

## Shapes

Primary actions are softly rounded rectangles, with a smaller radius than the panels containing them. Fields and chips use tighter curves; summary cards, course cards and outer panels use progressively broader corners. The current-course feature is the broadest recurring panel. Selected modules use a rounded tonal inset. Existing secondary legacy controls may remain pill-like; that does not make one universal pill radius the system.

Course artwork is locally cropped into the feature's rounded arch-like frame, with a small rotation. Other course-art placements preserve their own contain or cover treatment. Reuse the supplied assets and the established component framing rather than replacing the sculptural material.

## Components

### Buttons

Primary actions use orange with the paired theme text colour, the recorded action radius and a shared minimum height of 44px. Local compact controls have their own dimensions. Subtle actions use the panel surface and a quiet border. Primary hover retains the semantic accent and may brighten; text links use orange ink. Focus is a visible 2px semantic outline with an offset; disabled controls reduce opacity and stop presenting an action cursor. Preserve explicit saving, retry and failure text.

### Chips

Category and status chips use a compact rounded rectangle with an explicit label. A white or dark panel ground keeps them distinct inside pastel panels. Metric segments and selected navigation controls use stronger selected fills. Unread counts are filled orange count badges; direct-message Sent/Read states have accessible text alongside the check icons.

### Cards / Containers

Shared panels use a thin line, the recorded panel radius and 25px desktop padding, tightening on smaller screens. Summary measures use the metric radius; course and batch cards use related rounded shapes. The current-course panel combines title, category, lesson, action and progress in one hierarchy. Feedback articles are unfilled, separated by a line inside their outer panel; do not recreate the removed nested-card treatment.

### Inputs / Fields

Inputs use semantic field or panel fills, readable text and the stronger field boundary. Labels sit above filters and form fields. Selects and filters are 44px high in the new dashboard views. Message input is a resizable bordered textarea with a character count, disabled-empty Send action and Ctrl/Command+Enter support. Dialogs use the raised surface, visible border, constrained viewport height and a dim backdrop. Error, loading and empty states remain explicit.

### Navigation

Trainees use compact horizontal navigation on desktop and the labelled mobile dock on narrow screens. Staff use a left rail with a soft-orange selected row, becoming a menu on mobile. Active states have fill and text treatment as well as icons. Conversation selection uses a soft-orange row, with a dedicated Back action on mobile. The public header, sign-in and role headers expose the shared Light/Dark/System control; its saved preference belongs to the browser, with System as the default.

### Learning evidence

Score, errors and time can be switched without changing the chosen comparison group. Chart labels and value tables remain readable in both themes. A learner comparison selects one assessment; attendance and completion show denominators and absent-data states. Progress bars and status labels complement the numeric evidence. Do not visually merge a missing result with a recorded zero.

### Lesson video and conversations

Lesson video uses native controls in a bounded 16:9 stage, contain fitting, an explicit course-video label and a footer for private playback-save status, English captions and previous/next actions. Playback position is distinct from lesson completion. Missing local media and save failures have readable messages and a retry path.

Messaging stays inside the same colour, type and shape system. Incoming bubbles use a muted surface; outgoing bubbles use peach and an asymmetric lower corner. Sender, time and direct read state remain available. The log, earlier-message control, new-message prompt and composer are separate functional regions. Text is preserved and wraps within bubbles. The UI labels its three-second active-thread refresh; it must not imply instantaneous delivery.

## Do's and Don'ts

### Do:
- **Do** preserve the approved ivory/orange/pastel and graphite-green theme pair, local fonts and tactile course assets.
- **Do** keep the current lesson, useful next action and explainable progress central to the relevant role.
- **Do** use semantic theme roles for text, fields, focus, charts, actions and status.
- **Do** retain labels, chart-value tables, local table scrolling and explicit loading, empty, saving and error feedback.
- **Do** keep mobile navigation and the selected conversation's full composer reachable together.
- **Do** label public preview records as illustrative and keep operational values connected to authorised records.

### Don't:
- **Don't** restore the superseded lime/charcoal identity from old documentation or compatibility selector names.
- **Don't** replace the approved fonts or tactile course artwork without a new identity decision.
- **Don't** fabricate customer proof, operational metrics, AI assistants, scanner controls or upgrade prompts.
- **Don't** add the rejected moving ticker or perpetual decorative animation.
- **Don't** promote legacy decorative eyebrows, tiny metadata or a visual defect into a reusable design rule.
- **Don't** describe scoped fix-review verdicts as full-surface visual or accessibility approval.
