# 3D Snow Globe · Santa's Workshop

A cinematic 3D snow globe that slowly turns on a festive table in Santa's workshop at the North Pole. Every model, texture, light and note of music is generated in code. There are no image, model or audio files.

```bash
npm start
```

That one command installs dependencies on the first run, starts the dev server and opens the browser. Click anywhere to start the music.

## What you'll see

Every 5 seconds the globe gently shakes. The snow whirls up, and the old scene melts into the new one through the swirl. The four scenes play in a seamless 20-second loop:

1. **Winter mountains.** Snowy peaks, snow-laden spruces, a frozen lake and a tiny cabin.
2. **Santa's workshop.** Santa waves next to his sleigh and reindeer (Rudolph included) under the northern lights.
3. **City at night.** Santa's sleigh sweeps over a lit-up skyline with a sparkle trail, moving traffic, blinking beacons and a giant plaza tree.
4. **Christmas Eve at home.** A family with two children and their dog stands by the tree, with a crackling fire, stockings and presents.

## Controls

| Input | Action |
| --- | --- |
| Drag | Orbit a full 360° |
| Scroll / pinch | Zoom in and out |
| Idle for 3.5 s | The slow automatic orbit resumes |
| Sound button / `M` | Toggle the music |

## Rendering the video

```bash
npm run capture                                   # out/snowglobe.mp4, 40 s, 1920x1080, 30 fps, with audio
npm run capture -- --width 1280 --height 720 --seconds 20
npm run capture -- --stills 2.5,7.5,12.5,17.5     # PNG stills of each scene
```

The capture script serves the app with Vite and drives headless Chromium frame by frame at exact times, so the output is deterministic. It renders the soundtrack offline with `OfflineAudioContext` and encodes everything with ffmpeg (your system ffmpeg, or the bundled `ffmpeg-static`). The video is 40 seconds long: that's two visual loops and one full pass of the song, so the MP4 itself loops seamlessly.

## How it's made

- **Glass.** `MeshPhysicalMaterial` with full transmission, a thick water-filled IOR (1.34) for the lens-like refraction of the interior, and a procedural image-based-lighting environment for reflections. An additive Fresnel shell keeps the silhouette glinting from every angle.
- **Snow.** 2,600 GPU particles whose motion is a closed-form function of time. Each flake falls at a speed that repeats exactly every 20 s, so the loop is seamless and the CPU does no work. A shake blends every flake into a swirling vortex cloud, and as that relaxes back into the gentle fall it reads as snow settling.
- **Scene changes.** Each scene's materials are patched with a world-space noise dissolve with a faint warm edge, cross-faded under the whirling snow. The interior turntable brings each scene in facing the camera.
- **Shake.** The globe rocks on its base with layered damped oscillations, and the interior lags slightly behind the glass like water would.
- **City lights.** Canvas-painted facades with emissive window maps (warm and cool, some floors dark), instanced street lamps, moving head- and tail-light traffic, blinking aviation beacons and a warm light-pollution haze. All of it is picked up by bloom.
- **Look.** ACES tone mapping, bloom, shallow depth of field on the workshop, chromatic fringe, vignette, film grain and a warm/cool split tone.
- **Music.** "Jingle Bells" (public domain) arranged for a synthesized music box with sleigh bells, bass, a string pad, a convolution reverb and a glass-chime shimmer on every shake. It's scheduled against the animation clock so the shakes land on the beat.
- **Performance.** Static meshes are merged per material, which cuts draw calls by about 6x. Snow is fully on the GPU. Adaptive quality lowers the resolution and then the depth of field if a laptop GPU struggles.

## Project layout

```
src/main.js            renderer, post-processing, timeline, camera, capture hooks
src/globe.js           glass, walnut base, snow particles
src/room.js            Santa's workshop, table props, lights, environment map
src/figures.js         Santa, reindeer, sleigh, people, dog, trees, gifts
src/scenes/*.js        the four globe scenes + shared sky dome / ground / flame
src/textures.js        canvas-painted textures (wood, plaid, facades, wallpaper...)
src/audio.js           Web Audio synthesizer and Jingle Bells arrangement
scripts/capture.mjs    MP4 / still renderer
```
