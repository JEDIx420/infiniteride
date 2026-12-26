# Rider assets

The runtime uses local files. The source downloads listed below were retrieved on 2026-12-26 and are dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The game uses original apparel, helmet, gloves, eyes, hair, luggage, instrument, poses and shaders.

## Face

- [MakeHuman base mesh](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj) and [macrodetail targets](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/targets/macrodetails), MakeHuman team. The [asset licence](https://static.makehumancommunity.org/about/license.html) applies to the mesh and targets. No MakeHuman program code is distributed here.
- [MakeHuman Skins 02](https://static.makehumancommunity.org/assets/assetpacks/skins02.html), **mindfront_skin_male_african_middleage** by Mindfront. The project uses only the face and scalp area from the 2048² diffuse and normal atlases. The converted colour texture measures 748 × 1400 pixels and the normal map measures 374 × 700 pixels.
- The offline converter blends three adult targets, isolates the facial UV island, scales and rotates it into metres and encodes the result in `portrait.js`. The runtime adds the eyes, brows, stubble, swept hair and blinking. Both tourer GLBs retain the facial geometry and UVs. The WebP textures are shared across detail levels.

## Woven panels and leather

| Source | Artist | Use |
| --- | --- | --- |
| [Denim Fabric](https://polyhaven.com/a/denim_fabric) | Rob Tuytel | Dyed jacket, trousers and gloves |
| [Rough Linen](https://polyhaven.com/a/rough_linen) | colormass, photography. Rico Cilliers, processing. | Panniers, case covers, zip pockets and pack webbing |
| [Brown Leather](https://polyhaven.com/a/brown_leather) | Rob Tuytel | Boot leather, protective panels and tabs |

The [Poly Haven asset licence](https://polyhaven.com/license) permits adaptation and redistribution. The runtime maps come from 1K JPEG diffuse, OpenGL normal and roughness layers. Colour and normal maps are 512² WebP and roughness maps are 256² WebP. The material shader normalises luminance for each fabric and applies the scan to the authored panel colours. Texture coordinates are projected in physical units before export. Only the colour maps use sRGB.

## Rebuilding

The checked-in assets work without external services. For an offline rebuild, use a local `build/rider/` directory and put the following inputs there.

1. Copy the pinned MakeHuman `base.obj` and `asian-male-young.target`, `african-male-young.target` and `caucasian-male-young.target` files there, preserving those filenames.
2. Extract `skin_male_african_middleage.png` and `skin_male_african_middleage_NRM.png` from the [Skins 02 archive](https://files.makehumancommunity.org/asset_packs/skins02/skins02_cc0.zip).
3. Take the 1K JPEG links under Diffuse, nor_gl and Rough in the Poly Haven metadata for [denim](https://api.polyhaven.com/files/denim_fabric), [linen](https://api.polyhaven.com/files/rough_linen) and [leather](https://api.polyhaven.com/files/brown_leather). Use the prefixes `denim_fabric-`, `rough_linen-` and `leather-`, each followed by `diff.jpg`, `nor_gl.jpg` or `rough.jpg`. For leather the colour file is `leather-albedo.jpg`.
4. With Node and `cwebp` installed, run `node tools/rider.mjs` from the repository root. Then run `node tools/model.mjs` to regenerate and validate the tourer and armature GLBs. This build used Blender 5.2.3 LTS. Editable Blender scenes stay in `build/`.
