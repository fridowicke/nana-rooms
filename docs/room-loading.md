# Room assets and preloading

## Publishing scans and objects

Replace the original GLBs in `public/assets/`, `public/rooms/` and
`public/rooms/mobile/` as before. Keep the desktop and phone variants in
their respective paths. `npm run build` creates additional `.meshopt.glb`
files only in the output directory. Content hashes version both forms
automatically. Older tabs and browsers without WebAssembly can still use
the originals. Unsupported layouts fall back to the source file.

`scripts/encode-models.js` encodes vertex data with ATTRIBUTES and the
index sequence with INDICES. It decodes and checks every buffer view before
publishing, including the unmodified embedded images. No vertex reordering,
quantization or texture resizing is involved. `node --test tests/*.test.js`
also checks the results through the Three.js loader.

Use the same `?edit=1#room-N` editor and publish its exported JSON at
`public/hotspots/room-N.json`. The build adds ordered triangle lists only
to the output copy. It reuses verified data in `scripts/hotspot-memberships.json`
when both source models, ordered ids and strokes, picker code and Three.js
revision still match. For changed inputs the build runs the regular picker
in headless Chromium or Chrome. Its local page only sees the picker,
Three.js modules and source models. No browser is required for unchanged
inputs. If a browser or WebGL is unavailable, the viewer replays the
strokes. To explicitly regenerate the checked-in selections, run
`npm run build -- --mode bake-hotspots` with Chrome or Playwright Chromium
installed. Normal publishing needs no extra command.

The viewer checks the expanded positions in draw order, world transform,
material side, picker version and width, Three.js revision, strokes, ids
and triangle lists. It rejects stale, malformed or out-of-range data.
Bump `PICK_VERSION` when changing the selection algorithm. The editor
always uses live replay. Click and hover picking still use the current
camera and the existing GPU buffers. Overlap order is unchanged.

## Loading

The built page starts one low-priority fetch preload on the house routes
once the narrator model has loaded and only if React has yet to mount.
It uses the same touch query, width threshold,
URL and credentials as the viewer. Room and About links skip it.
`src/roomAssets.js` shares parsed models between background preparation
and `useLoader`. The small Meshopt decoder loads with the first encoded
model request.

`src/modelPreloading.js` waits until the current scene is ready, then downloads
one predicted room at a time during browser idle time. Door hover (180 ms dwell),
navigation-button hover/focus and pointer-down prioritize the likely destination.
Opening a room keeps its in-flight request, or cancels an unrelated speculative
download. Desktop retains completed models for later visits. Phones retain only
the current and previous decoded scene, clearing R3F's cache and closing images
when older models are evicted. A cancelled download can be retried; any late
decoded result is disposed safely.

Desktop prepares four rooms after home and two after each room. Phones and coarse
pointer devices disable speculative decoding, including hover/focus preparation,
to avoid competing with interaction or consuming memory before navigation.
Other devices with at most 4 GB reported memory prepare two after home and one
after each room. 3G or at most 2 GB reported memory limits preparation to one.
Save-Data and 2G disable speculation. Hidden tabs and offline events pause downloads.

The removed preview launcher no longer needs its old video preload, which used to
compete with model downloads even on direct room links.

## Preparing graphics for navigation

The room viewer keeps one Canvas/WebGL renderer between rooms. The scene, camera,
picker and per-visit game/editor state reset for each room. Prepared models also
populate R3F's Suspense cache and preload their hotspot metadata; each visit still
revalidates published hotspots and respects local editor drafts.

`src/gpuRoomCache.js` prepares the intended next room's textures and materials
using that renderer. Work starts during browser idle time after 500 ms without
camera movement, pointer movement/presses or keyboard activity, and follows the
same visibility/data-saving policy as downloads. Desktop retains at most three
GPU rooms (allowing previous/current/next); mobile or at most 4 GB reported memory
retains two. Phones skip speculative GPU preparation. Eviction releases GPU
resources. Home uses a separate renderer and is excluded from GPU preparation.

Phone canvases render on demand and cap pixel ratio at 1.5 with multisample
antialiasing disabled. Orbit damping and keyboard movement request their own
frames. Finger drags skip expensive door hover raycasts and hotspot hover GPU
readbacks; taps, reactions and hints still work. Drawing-buffer preservation is
retained because navigation copies the last rendered frame into the transition.

The transition cover copies the canvas into another canvas, preserving pixels
without synchronous PNG encoding. No extra texture reduction or geometry changes
are involved.

## Validation on 2026-10-02

Under a shared 2 MiB/s (16.8 Mbps) server limit for rooms and the old preview video,
with HTTP caching disabled, direct entry into AIKO changed from 27.8 seconds to
5.3 seconds until the loading cursor cleared and two animation frames elapsed.
The model transfer alone changed from 25.9 seconds / 20.3 MB to 4.2 seconds / 8.4 MB.
Navigation into a prepared MOENE took 0.89 seconds without a second model request.
These are local desktop measurements, not a guarantee for every device/network.

A subsequent instrumented local comparison of a prepared AIKO → MOENE navigation
measured 496 ms before graphics preparation and 56 ms afterwards (8.9× faster).
Repeat prepared navigation took 50 ms; the mobile viewport check took 47 ms. The original transition included a 217 ms
texture upload and 96.5 ms PNG encoding; the new transition reused the renderer,
performed no room texture upload, and copied the frame in 0.5 ms. Measurement ends
two animation frames after the transition cover and loading cursor disappear.
Rooms clicked before GPU preparation finishes still perform the remaining work
on entry. Rapid navigation, reactions, game resets and mobile framing were checked.

`node --test tests/*.test.js` covers scheduling, navigation cancellation,
in-flight reuse, stale completion, retries and adaptive policy. Every optimized
GLB was also compared with its original: all non-image buffer-view bytes and
normalized GLB metadata matched.

## Regenerating textures

Use `scripts/resize-room-textures.py` with Python and Pillow against the original
8K scans from Git. Without `--write`, it only reports estimated sizes. The script
rejects already resized scans to prevent repeated JPEG compression and verifies
that geometry is unchanged before writing each GLB.

`scripts/create-mobile-models.py` generates the phone variants from the retained
desktop assets and verifies every non-image buffer byte and normalized metadata.
