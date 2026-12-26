# Runs → Map · Mobile UX review

Claude Opus 5.6 reviewed the source and design notes at `dec22e0` on 26 December 2026. This is an edited summary of its findings and proposals. The implementation notes below were added after the review. The reviewer did not run a device study.

## Main finding

The screen asked runners to work out three things at once. What am I looking at? How do I change the map? What happens when I tap a path? The controls gave equal prominence to everyday actions and specialist options. Several described the next action without showing the current state.

| Priority | What Opus found | Proposed change |
| --- | --- | --- |
| 1 | The map always started with streets hidden, even when Settings said Streets. A failed load removed the control for the rest of the visit. | Start with streets when permitted. Draw routes immediately. Keep an offline view, a retry and a way back to privacy settings. |
| 2 | Heatmap, Streets and the counting switch competed with the route. The old layout reserved up to 176 points of vertical space for controls and the key. | Put route display, counting and background choices in one Layers sheet. Keep a single tappable heat key. |
| 3 | Two corner icons looked like fullscreen. One hid the list and the other changed the camera. | Put a chevron on the list and use a route icon for fitting the selected runs. |
| 4 | History behaved differently from the other three tabs. It moved the camera and changed the layer. “Tap a path to compare” actually opened a list of nearby runs. | Keep Runs, Courses and Segments together. Put the count on the selected tab. Open History beside the dates, retain playback when expanded and restore the previous view on exit. |
| 5 | App colours can be hard to read over a street style with different brightness. | Choose route and heat colours for the actual map. Offer a theme-matched default, a light style, a dark style, a colour style and a local route view. |

## What changed

The five recommendations above are implemented. [Run map](RUN-MAP.md) describes the controls. The saved style applies across installed native maps. Choosing a background in Layers affects only that visit. Existing offline and privacy choices take precedence. Older backups keep the same map preference field.

The labelled Layers control adds a tap for switching to heat. It keeps the purpose visible on a phone. The History clock saves a tab but may be harder to discover. Date presets and short comparisons fit in the header. Long ranges use a shorter label and remain available through the date picker and accessibility label.

## What to check with runners

- **First visit** — Can a runner find a familiar path, open its runs and choose a stretch without help? If people miss path tapping, try a one-time hint after the first map loads.
- **Repeat visit** — Can they find History and return to the same view? If the clock is overlooked, try a labelled History action on wider phones.
- **Frequent heatmap use** — Does the extra tap get in the way? Test a direct shortcut before adding another permanent button.
- **Device coverage** — Check large text and screen readers, slow or intermittent connections, iOS and a large saved library with live tiles. The existing benchmark in the map notes used a local background.
