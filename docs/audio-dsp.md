# Audio mode DSP chain

[audio-dsp.mmd](audio-dsp.mmd) follows the actual Web Audio connections in
[`src/audio.ts`](../src/audio.ts): `startVoice` builds each voice and
`createMixer` builds the shared bus. Solid arrows carry audio; dashed arrows
connect knobs to the stages they control. Blue circles are knobs; purple boxes
are note preparation (voice allocation and seeded velocity/attack jitter).
Warmth and Space each control several stages, so each has multiple dashed
connections. Live notes, Melody playback, and editor audition
use this chain when Audio output is selected.

## Render

After the development setup in the [README](../README.md#development):

```sh
npm run render:dsp
npm run render:dsp -- /tmp/audio-dsp.png
```

The default output is `docs/audio-dsp.svg`. An optional `.svg` or `.png` path
is resolved from the working directory; missing parent directories are created.
The script uses the pinned Mermaid development dependency and Playwright's
Chromium browser. Rendering needs neither a running app nor network access.
Re-render after editing the Mermaid source. The generated default SVG is ignored
by Git to keep the editable chart as the source of truth.

## Controls and fixed stages

| Stage / control | Behavior |
| --- | --- |
| Voices | 1–32 simultaneous voices, default 8. Reuse release tails first, then steal the oldest held voice with a 5 ms fade. |
| Oscillator / Transpose | Two oscillators per voice share Sin, Tri (default), Saw, or Sqr. Transpose shifts both by −24 to +24 semitones and also shifts the tracked lowpass cutoff. |
| Space: unison | The pair starts in unison through attack, then spreads over decay. At 25% Space, spread is ±5 cents during decay and ±10 cents during release; at 100%, both reach ±25 cents. |
| Frequency / Resonance | Lowpass cutoff is `min(sampleRate / 2, rootHz × 2^(transpose / 12) × frequency / 440)`. Resonance exposes classic linear Q, converted to the Web Audio lowpass Q value with `20 × log10(Q)`. |
| ADSR / velocity | Envelope peak is `(1 / 12) × velocity / 64`. A/D/R are milliseconds; sustain is dB relative to the peak. Note-off starts release immediately. Defaults: A 9 ms, D 900 ms, S −12 dB, R 2200 ms. Exponential ramps use small positive floors. |
| Variance / Seed | Before voice creation, two seeded samples jitter velocity and attack. At 100% Variance: velocity offset is up to ±63.5, clamped to 0–127; attack ranges from 75% to 125%. Live notes advance an LCG; playback hashes Seed and original arrangement start in microseconds, so loops repeat their jitter. |
| Warmth: high notes | Before panning, attenuate notes above A4 by `min(12, max(0, rootNote − 69) × 3 / 12) × warmth / 25` dB. At 25% Warmth this is 3 dB/octave, capped at 12 dB. |
| Space: pan | Pan maps root MIDI notes 41–96 to −1…+1, clamped outside that range, multiplied by `min(1, space / 25)`. At 0% all voices are centered; at 25% and above they use the full keyboard spread. |
| Submix / Gain | Sum the panned voices with a fixed ×0.5 trim, then apply Gain (−12…+12 dB, default 0 dB) before the bus compressor. |
| Bus compressor | Threshold −30 dB, knee 12 dB, ratio 4:1, attack 3 ms, release 200 ms. |
| Brightness | After compression: 400 Hz low shelf at `−24 × brightness / 100` dB, then 2 kHz high shelf at `+24 × brightness / 100` dB. Range −100…+100%, default 0%. Shelf Q is unused. |
| Master makeup | Fixed ×1.6 (about +4.08 dB); feeds the dry path and both parallel sends. |
| Warmth: saturation | Drive is unity through 25%, then rises to +30 dB at 100%. Waveshaper uses `tanh(1.5 × x) / tanh(1.5)` with 4× oversampling. Return gains at 0/25/100% Warmth are 0/0.06/1. |
| Space: hall | Mono send → 180 Hz highpass → 4.5 kHz lowpass (both Q 0.7) → stereo convolver → return. The repeatable 2.4 s impulse includes 20 ms predelay and uses a seed independent of Variance. Return gains at 0/25/100% Space are 0/0.1/6. |
| Warmth: output trim | Dry, saturation, and hall sum at the compensation gain before the limiter. Gains at 0/25/50/75/100% Warmth are 1/1/0.6/0.14/0.04, interpolated in dB. |
| Limiter | Threshold −1 dB, knee 0 dB, ratio 20:1, attack 0 ms, release 50 ms. |
| Soft clip / ceiling | A 4× oversampled soft clip has a −3 dB knee and a normalized tanh shoulder. The final non-oversampled waveshaper has curve `[-peak, 0, peak]`, where `peak = 10^(−1 / 20)`, bounding output samples to −1 dBFS. |

Effect return amounts interpolate linearly from zero to their 25% reference,
then linearly to their 100% maximum. Bus gain/EQ/effect changes, held-note
transpose, pan, and high-note attenuation use a 15 ms smoothing time constant.
The AudioContext uses the output device sample rate and interactive latency.

See [audio-headroom.md](audio-headroom.md) for gain staging measurements.
