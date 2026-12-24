# Bad Dog: project rules

- Third person, full 3D, cinematic, sunset Miami look. Never top-down.
- The lead is Joel's real dog Rufus: 13 lb Yorkie-poo, charcoal wavy coat, silver muzzle and brows, white chest patch, floppy ears, brown eyes, tongue out, stars-and-stripes collar, bone tag. He must look like him, not like a generic dog. Smooth or blobby fur reads as "wonky": hair is wavy locks (`src/hair.js`), with only a thin undercoat.
- Do not commit photos of Rufus, or any text from his real tag (it shows an address).
- Metres. +z is forward for cars and animals. Ocean is -x, north is -z. Numbers live in `src/layout.js`.
- Physics is a fixed 120 Hz step in `src/main.js`; never tie it to frame rate.
- Two quality levels in `Q` (`src/main.js`). Check both when changing visuals.
- `window.__game` exposes state and `tick(n)` for automated tests.
- Animals come from rigged models or a sculpt, never from stacked primitives.

## Ideas not built yet
Damage and health, cops on foot, more missions, building interiors, garage, a chihuahua model for Beans, squirrel model (a small fox stands in), gamepad support, saving progress.
