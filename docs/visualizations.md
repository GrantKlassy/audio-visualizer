# Ten visualizations

Afterglow and Spectrum are available today. The remaining eight entries are designs for future work, in proposed build order. The goal is to recognize each scene from its silhouette and the way it moves, even with the color turned down.

| Scene | Shape and viewpoint | What the music does | Distinct controls |
| --- | --- | --- | --- |
| 1. Afterglow | A translucent flower opens into a tunnel. The camera drifts across its lip and occasionally enters it. | A kick spreads the whole flower, recoils and sends a luminous ridge down the folds. The edge draws the waveform. | Kick threshold, punch, decay, shake, shockwave, travel |
| 2. Spectrum | A front-facing LED instrument. Rotate it to reveal rows of earlier readings. | Frequency determines the column. Amplitude lights cells, and each new row pushes older music into the distance. | Frequency range, bar count, gap, history speed |
| 3. Undertow | A tilted sheet of liquid silver hangs over a black abyss. The camera can see the surface from underneath. | Bass makes a deep depression. Snare attacks launch intersecting ripples whose caustics sweep the underside. Highs break crests into droplets. | Tension, damping, droplet size, waterline |
| 4. Glasshouse | A floating cluster of faceted optical prisms seen at arm’s length. Light splits into fans of color between neighboring faces. | Stable chords align the facets. Changes in harmonic balance steer the beams. Percussion splits the cluster and it clicks back together. | Refraction, facet scale, separation, reassembly time |
| 5. Night Orchard | A luminous branching canopy grows upward from one crooked root. A low camera peers through gaps between the boughs. | The strongest midrange peaks choose where twigs fork. Low notes bend the trunk. Cymbals release leaves that follow the previous branches. | Branch angle, growth time, leaf lifetime |
| 6. Carbon Paper | A suspended stack of dark, paper-thin relief prints slides past the camera edge-on. | Each strong attack stamps a signed waveform into a fresh sheet. Its depth reflects the peak. Sustained energy fans the stack open and exposes earlier impressions. | Emboss depth, spacing, fan angle, ink decay |
| 7. Fireflies | Clouds of small lanterns cling to drifting invisible surfaces. The camera tracks the gap between two colonies. | Bass scatters a colony outward. Treble synchronizes bursts of light from neighbor to neighbor. Quiet passages let the particles regroup along the surface. | Flock cohesion, signal speed, scatter, light duration |
| 8. Switchyard | Two braided rails fork across a curved horizon. The camera glides low alongside them. | Alternating impulses send opposing trains of light along the rails. A sustained bassline banks the horizon. A sudden spectral change chooses the next fork. | Track spacing, bank limit, glide speed, fork sensitivity |
| 9. Quicksilver | Mirrored droplets orbit a heavy, liquid core. A fixed three-quarter view keeps the gaps and reflections readable. | Sub-bass pulls the droplets together until their surfaces merge. Transients pinch off satellites. Mids etch interference bands across the liquid. | Surface tension, attraction, breakup threshold |
| 10. Shadow Play | A stage of overlapping cutout screens and moving lamps casts impossible shadows through mist. The camera tracks sideways. | The pulse advances the shutters by one step. Voices stretch the silhouettes, and high-frequency attacks briefly bring a distant shadow into focus. | Shutter count, penumbra, lamp speed, haze |

## How to add one scene at a time

Start with Undertow. Its broad horizontal surface and interacting waves give a different reading of a kick from either available scene. First test a single low note, two closely spaced impulses and a slow chord change. Look for waves that cross, interfere and settle. Next check the view from below, then add secondary highlights and droplets within the frame budget.

For each scene, keep its camera, settings and GPU resources in its own preset. Register one stable ID and one entry in the shared picker when it is playable. Color choices, intensity settings and alternate camera positions belong inside that scene. The same audio graph, canvas, fullscreen controls and keyboard navigation serve the entire collection.

Before adding the next entry, compare a quiet passage, a dense mix and isolated transients on both rendering paths. Check the live switch during capture, the hidden controls, a phone in both orientations and the cost of the busiest view. Keep the signature motion legible at the lowest detail setting.
