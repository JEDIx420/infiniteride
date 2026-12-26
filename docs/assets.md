# Production assets for Infinite Ride

*Baseline references and executable tests on this page refer to the optional [pages-study branch](https://github.com/JEDIx420/infiniteride/tree/pages-study). See [setup instructions](starting-build.md).*

[Project](../README.md) · [Riding model](dynamics.md) · [Vehicle and rig](vehicle.md) · [Production plan](build-plan.md)

**Spend detail where the player can stand still.** At the first stop, the shoulder should have a visible edge, the front tyre should sit on gravel, light should move across the fairing, and the player should be able to read the café sign from the road. At the table, a warm cup and a laptop with an active screen establish why the rider stopped. Use that single approach as the reference scene for every asset review.

## Browser and mountain release

See [the shipped asset register](../web/CREDITS.md) and [the rider build](../web/rider/SOURCES.md) for sources, modifications and licenses. The 3D motorcycle is an adapted donor fitted to the game’s touring geometry. The handling parameters are still those of the loaded game bike. The chase and visor views share the same wheel, steering and suspension transforms. The original generated vehicle remains available as a fallback. The loading frame is the dawn render from `node tools/review.mjs cover . poster 1600x900`.

The public runtime includes all finished assets. Rebuilding from original inputs is optional.

1. Install the build tools with `npm install --prefix build/icon sharp@0.34.5 meshoptimizer@0.25.0` and `npm install --prefix build three@0.180.0 gltf-validator@2.0.0-dev.3.10`. Place source downloads under `build/bikes`.
2. Use the linked Objaverse GLB as `r1.glb` with Blender 5.2.3. Run `blender -b --factory-startup --python-exit-code 1 --python tools/motorcycle.py -- build` then `node tools/compress-pass.mjs`. The compressor verifies all 116 decoded buffer views and the 29 named components. Run the rider build separately.
3. For each of jacaranda_tree, island_tree_02, shrub_03, fern_02 and rock_moss_set_01, obtain the Poly Haven 1K glTF and linked binary as `NAME_1k.gltf` and `NAME.bin`. Keep the diffuse JPGs under `textures/` with their original names. Save the 1K alpha layers for the plants as `NAME_alpha.png`. Run `node tools/grove.mjs` to batch three tree detail levels, two shrub, fern and stone detail levels and encoded maps.
4. For `node tools/ridges.mjs`, use Mossy Forest 1K HDR as `mossy_forest.hdr`, Kloppenheim 06 Pure Sky 2K HDR as `sky.hdr` and Rock Face 03 1K diffuse and OpenGL normal JPEGs as `ledge.jpg` and `fracture.jpg`. The runtime blends the scans with procedural terrain and weather.
5. After any public file changes, regenerate the offline list and cache revision with `node tools/offline.mjs` and run the tests before packaging.

## Earlier browser study and sourcing shortlist

The study created its [motorcycle, rider and guitar](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/tourer.js), [venues and props](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/venues.js), [terrain](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/landscape.js) and [foliage](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/vegetation.js) in code. Its reflection environment is generated in [scene.js](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/scene.js). [Sound](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/audio.js) includes the bundled original motor and valley effects plus generated wind, shutter and player-triggered strings. Three.js is vendored with its [MIT licence](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/vendor/LICENSE).

**Mobile release.** The first two entries below ship as 1024² WebP textures in web/art. Asphalt 01 supplies the diffuse and OpenGL normal maps (road and normal) and Forest Ground 04 supplies the diffuse map (ground). The CC0 source JPGs from Poly Haven were encoded with cwebp quality 81. The home screen mark is original SVG artwork. The installer QR encodes the public game URL. The other entries below remain a sourcing shortlist. The listing links lead to the source pages. Use only the actual asset downloads under the terms there. Keep the existing runtime asset as the fallback until its replacement passes the same scene and interaction checks.

### First road and hillside

| Candidate and creator | Role and processing | Mobile starting target |
| --- | --- | --- |
| [Asphalt 01](https://polyhaven.com/a/asphalt_01) · Charlotte Baglioni and Dario Barresi · CC0 | Carry the grain along the road using distance-based UVs. Start near a 2.1 m repeat. Retain generated paint and shoulder masks in a separate layer. Vary low-frequency tint and roughness to break up repeats. In rain, wet the aggregate first and keep lane paint readable. | 1K base colour and normal, 512² packed surface data. Retain generated road markings at all tiers. |
| [Forest Ground 04](https://polyhaven.com/a/forest_ground_04) · Rob Tuytel and Rico Cilliers · CC0 | Dry gravel suits lay-bys and paths. Start near the source's 3.2 m width. Blend toward local red earth below the tea gardens. Keep the walking collision mesh smooth. | 1K colour, 512² normal and roughness. Bake parallax detail into the normal map. |
| [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) · Kless Gyzen · CC0 | Separate the six rocks, place the pivots near ground contact and bury the bases. Keep damp green faces in shade. Use them as a visual boundary between a turnout and a valley footpath. | Shared 1K atlas. Start around 1,200 triangles per near stone, 250 at mid-distance. Use a separate convex collider only for reachable rocks. |
| [Fern 02](https://polyhaven.com/a/fern_02) · Rico Cilliers and Rob Tuytel · CC0 | Use the four clumps near damp culverts and shaded stairs. Retain serrated edges on the nearest leaves. Bake secondary fronds to tightly cropped alpha-tested cards, preserving leaf coverage in mipmaps. Avoid rows of bright ferns in the dry shoulder. | One 1K colour and opacity atlas, optional 512² normal. Target 500 triangles per nearby clump and 60 beyond the footpath. Cull small clumps early. |
| [Mossy Forest](https://polyhaven.com/a/mossy_forest) · Greg Zaal · CC0 | Use a downsampled environment to test visor, clearcoat and water reflections under forest cover. Keep the generated sky, mountains and sun aligned with travel. Do not use the photographed background as a playable landscape. | 1024 × 512 lighting source for a [prefiltered environment](https://threejs.org/docs/pages/PMREMGenerator.html). Generate once per lighting change and dispose of superseded targets. The existing generated reflection map is the cheaper alternative. |

### Rider, gear and stops

| Candidate and creator | Exact use and decision | Runtime target or fallback |
| --- | --- | --- |
| [Bi Stretch](https://polyhaven.com/a/bi_stretch) · colormass and Rico Cilliers · CC0 | Use the 0.3 m textile sample for the jacket's stretch inserts. Adjust thread scale independently from seams. Author ballistic cloth, reflective tape, armour, leather palm grip and zip pulls separately. | 512² tiling weave normal shared across suitable panels. Fade the micro-normal with distance to reduce shimmer. |
| [Clay Roof Tiles 02](https://polyhaven.com/a/clay_roof_tiles_02) · Amal Kumar · CC0 | Weather B-Side and Cloud Rest with the source's 2.5 m coverage. Keep modelled curved eaves, ridge caps and visible undersides. Match the UV slope to tile runoff. | Shared 1K atlas, 512² packed roughness and cavity. Retain authored silhouette at the roof line. |
| [Tea Set 01](https://polyhaven.com/a/tea_set_01) · Rico Cilliers, James Ray Cock and Jurita Burger · CC0 | Extract a ceramic cup and saucer for the lodge. Replace the ornate decoration with a local glaze. For Kaapi, model a stainless steel tumbler and davara from revolved profiles, with rolled rims, nested bases and a separate liquid surface. | Up to 1,500 triangles per near table setting. Share one 512² material atlas and instance distant cups. |
| [Laptop](https://poly.pizza/m/GnbwSUiVty) · Kenney · CC0 | Candidate for distant seating only. For close work, build a slim original, unbranded laptop with rounded aluminium edges, hinge, distinct keys, larger trackpad and an animated screen. Use the existing laptop as the placement guide. No real account, employer or customer details on screen. | 3,000 triangles at the work seat and a 512 × 320 dynamic canvas updated only while visible. At both B-Side and Kaapi the existing table is near local x 1.65 m and z −0.75 m. Face the screen toward +Z. |

**Custom production work.** Create the fully faired bike, rider, luggage, guitar case and stage instrument as a fitted set. Use the [original manufacturer dimensions](https://www.tvsmotor.com/tvs-apache/rr-310) for proportion, then author distinct bodywork, hardware and an unbranded dash. Store the laptop in one side bag while riding. At the work seat, show one laptop on the table and hide its carried counterpart. The guitar case belongs to the shoulder harness. Keep the rear seat bag and both side bags on the parked motorcycle. Test the three-quarter rear view with the rider leaning both ways before authoring the remaining accessories.

The landscape crew should build region-specific tea bushes, coconut palms, banana leaves and tall shade trees. Use a few hand-formed trunk and crown variants per species, plus silhouette-preserving distant meshes. Reject generic conifer forests for the opening tea district. Instance repeated objects in spatial batches using [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) and keep the visible tree canopy separate from the trunk collision footprint.

## Rights and public delivery

- [Poly Haven's asset licence](https://polyhaven.com/license) covers the downloadable CC0 assets. The site's thumbnails, promotional renders, written descriptions and branding have separate terms. Create original previews from the processed assets.
- [CC0](https://creativecommons.org/publicdomain/zero/1.0/) permits reuse and modification without mandatory attribution under copyright. Keep creator credits as provenance. Trademarks and personal rights require separate consideration. Check for third-party marks, photographs and recognisable people before publishing.
- A player can fetch a GLB, texture or audio file directly from the site. For commissioned or purchased material, confirm permission to distribute the actual public game files and any source files intended for the repository. If those rights are unclear, use the original asset or a verified CC0 alternative. Never publish marketplace downloads simply because an account could access them.
- At import, record asset ID, canonical URL, creator, licence link, acquisition date, source checksum, tool versions, edits, generated paths and output sizes. Preserve the original authoring masters outside the deployed site. Retain notices for decoder libraries when introducing them.
- [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) include a 1 GB published-site ceiling and a 100 GB/month soft bandwidth limit. [Git LFS is unavailable for Pages](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage). Ship actual compressed files by relative URL. Test under the repository subpath with an empty cache and external CDNs blocked.

## Import, measure and replace

1. **Measure first.** In Blender, set metres, apply scale, align local axes, place pivots and verify the model beside a 1.365 m wheelbase reference. Preserve the art-facing rig and attachment names through export. Build collision hulls independently from render meshes.
2. **Author the close view.** Use bevels to carry highlights. Bake sculpted surface relief to tangent-space normals. Use true geometry for silhouette edges, guards, cables, cup handles and other elements that need to hold up in a player's photograph. Inspect the rider standing, mounted, leaned, seated at work and performing.
3. **Create distance variants.** Export glTF 2.0 binary files per independently loaded group. Inspect material and mesh counts with [glTF Transform](https://gltf-transform.dev/cli). Remove unused data, weld compatible vertices, resample animation and simplify individual background meshes. Preserve seams, skin weights, sockets and moving parts. Check each output with the [Khronos validator](https://github.com/KhronosGroup/glTF-Validator).
4. **Pack textures.** Use sRGB for colour and emissive artwork. Use linear data for normal and surface channels. Select OpenGL normals, with occlusion in red, roughness in green and metallic in blue. Prepare KTX2 with mipmaps, favouring UASTC for normals and comparing ETC1S for large colour fields. Inspect highlights and foliage after compression. See the [glTF specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) and [Khronos Basis texture extension](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_texture_basisu/README.md).
5. **Bundle and stream.** Add version-matched [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html) and the required local transcoder files before requiring compressed replacements. Detect renderer support, serve decoder assets relative to this project and retain the current model if decoding fails. Load the first bike and road first. Delay close-up table props until a stop approaches.
6. **Verify the swap.** Compare identical camera paths before and after replacement in sun, shade and dusk. Reject intermittent geometry seams, floating feet, handlebar clipping, glass that hides the eyes unnaturally, unreadable signage and tyre highlights that flicker at speed. Also test missing files, interrupted downloads, context recovery and a U-turn during asset loading.

### Mobile memory targets

Target a compressed 3 MB bootstrap and a cumulative 12 MB or less through the first playable frame on mobile. A starting split is 3 MB for application and loaders, 4 MB for the rider and bike, 3 MB for the first ground and vegetation set, 1 MB for venue details and 1 MB for sound. A new region should reuse common kits and fetch only its small local differences. These are proposed allocations for profiling, separate from the decoded GPU budget below.

| Resident resource | Starting allocation |
| --- | ---: |
| Character, motorcycle, luggage and guitar textures | 32 MiB |
| Road, ground and vegetation textures | 36 MiB |
| Current venue, props and signs | 16 MiB |
| Lighting and environment textures | 12 MiB |
| **Texture subtotal** | **96 MiB** |
| Vertex, index, instance and animation buffers | 36 MiB |
| Colour, depth, temporary targets and shadows | 40 MiB |
| Transition headroom for incoming assets | 20 MiB |
| **Total GPU target** | **192 MiB** |

Budget browser overhead, audio and CPU-side decoder buffers separately. A 1024² RGBA8 texture including a full mip chain takes about 5.33 MiB. The same dimensions at 8 bits per texel take about 1.33 MiB. Measure the format actually chosen after transcoding. A small JPEG download can still become a large texture in memory.

Track [renderer statistics](https://threejs.org/docs/pages/WebGLRenderer.html) alongside a resource ledger of actual dimensions, formats and buffer sizes. Test an out-and-back journey across 50 tile boundaries. Live resource counts should settle after revisiting the same route. Release abandoned requests and unreferenced GPU allocations, while keeping shared resources alive for active clones. Reduce distant density and reflection quality before reducing the near rider's silhouette or wheel detail.

## Original field sound pass

Record original isolated effects or commission recordings with documented public distribution rights. Use a controlled session for the engine. Capture steady idle and several sustained load bands, plus start, coast, clutch engagement, upshift, downshift and hot-engine ticks. Crossfade loops by rpm and throttle, vary intake volume with load, and fade engine sound when the rider parks. Use the simulation's gear-change timer to synchronise transients.

For each region, record spatial beds and short details separately. Prioritise rain on the helmet, wet tyre spray, gravel, boots, a side stand, a jacket zip, a steel tumbler, laptop lid and café ceiling fan. Avoid background music, identifying conversations and recognisable radio broadcasts. Keep uncompressed masters outside Pages. Deliver small, loop-tested files and check them on phone speakers, headphones and muted startup. Keep the current synthetic player-controlled guitar responsive while sound assets load. The instrument should always respond to the player's own input.
