# FitOut design system

FitOut is a private fitting room for one person. Its main job is picking today's outfit in seconds by swiping.
The look borrows from the atelier: hang tags, fabric on white, a rail of hangers.

## Color

| Token | Hex | Use |
|---|---|---|
| Papaya | #FDF0D5 | Ground of every screen |
| Prussian navy | #003049 | Text, primary buttons, hang tags, selected states |
| Flag red | #C1121F | Save, love, alerts, the update action. Nothing else |
| Molten lava | #780000 | Pressed and destructive confirmation |
| Steel blue | #669BBC | Secondary icons, focus ring, empty-slot plus |
| White | #FFFFFF | Surfaces that hold photos (bands, favorites) |
| Light grey | #ECEDEF | Photo well of the wardrobe cards |

## Type

There is one family, Instrument Sans Variable, which has a width axis.
- **Display:** weight 650 at `font-stretch: 75%`, for the logo, titles, section heads, hang tags and the empty-state headline.
- **Text:** normal width at 15/1.4.
- **Numbers:** counters use `tabular-nums`.

Use sentence case everywhere. Labels are never all caps, and lists are joined with commas, not middle dots.

## Shape

| Element | Radius |
|---|---|
| Chips, segments, buttons | Pill |
| Icon buttons | Circle |
| Bands, sheets, inputs | 14 px |
| Wardrobe cards | Square |

There are no shadows. Gradients appear only as the transparency checkerboard in Refine.

## The memorable element

Each home band is a garment on a rail:
- **Hang tag:** the category name sits on a navy tag with a punched hole.
- **3D swipe:** while you swipe, the garment turns on its hanger in 3D (rotateY, pivot at the top).

Keep everything else quiet.

## Motion

The only motion is a response to touch:
- swipe and turn;
- button press (scale 0.97);
- sheets.

With `prefers-reduced-motion`, everything snaps and stays flat.

## Copy

English, plain verbs. A button says what it does: "Add a piece", "Update".
- **Empty screens:** invite her to act.
- **Errors:** say what to do next.
