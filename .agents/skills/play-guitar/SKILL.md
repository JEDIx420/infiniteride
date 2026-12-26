---
name: play-guitar
description: Implement or review the Infinite Ride acoustic guitar, performance interaction, keyboard picking, trackpad sweeps, multi-touch and Web Audio responsiveness.
---

# Play the travel guitar

Read [the instrument brief](../../../docs/design.md#guitar-as-an-instrument) and [the study guide](../../../docs/starting-build.md). In a web checkout trace `web/instrument.js` → `web/audio.js`, then the animation and gig callback in `web/main.js`. Keep practice available after dismounting.

1. Normalize each attack to string index 0–5 from bass to treble, fret, velocity, direction, source and audio-context time. Snapshot the fingering on attack. A muted string emits nothing. Chord selection is silent. The camera, map and ride actions must release their inputs when the instrument opens.
2. Keyboard maps 1–6 to voicings, Q W E R T Y to strings, Down or Space and Up to opposing strokes. Ignore unintended key repeats. Expose labelled buttons and remapping. Make the same actions reachable with a single pointer.
3. Track each finger independently with pointer capture. Interpolate every string crossed by a rapid sweep exactly once in each direction. One finger can change chords while another strums. Clear on cancel, lost capture, blur and exit. Scope scroll interception to the strings, normalize wheel units and reject inertial tails. Keep browser zoom outside the instrument.
4. Resume audio from a gesture. Precompute or cache excitation buffers, schedule attacks against the audio clock and damp the old voice on that string. Keep the UI and wrist animation synchronized to the same events. Avoid blocking the main thread on a six-string attack. Preserve player control over timing and avoid any built-in song.
5. Test isolated picks, one full sweep in both directions, a partial reverse, simultaneous pointers, a muted string, wheel inertia, rotation, a call interruption, mute and exit. Check no stuck keys, duplicate payouts or late visual strikes. A paid set awards once after 18 sounding attacks. Practice has no cash effect.

Return the input-event trace, scheduled attacks, gig receipt count, measured latency method, clipping observations, devices tested and any unverified paths. Never present scheduling delay as measured speaker latency.
