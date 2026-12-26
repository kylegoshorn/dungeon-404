# How the painted helmets are made here

Not part of the website. Needs its own Python with `bpy` (Blender 5), `diffusers`, `torch`, `opencv-python-headless`, `pillow` and `numpy`, about 16 GB of memory, and SDXL base 1.0 in `SDXL_MODEL`. It costs nothing to run. One helmet takes 6 to 9 minutes on 4 processor cores.

Run everything in an empty work folder (`P` is this folder):

| Step | Command | Result |
|---|---|---|
| 1. Helmet as a 3D object, sized, tilted and lit for one head | `python $P/helmet.py human r_human.png 3 96` | `r_human.png` |
| 2. Underpainting: old headwear removed, new hair, contact shadow, helmet | `python $P/under.py human` | `u_human*.png`, `m_human.png` |
| 3. Paint-over inside the mask | `python $P/paint.py $P/helmets.json` | `p_human_a.png` |
| 4. Cut-out, original pixels outside the area, transparent 1024 px canvas | `python $P/finish.py human p_human_a.png` | `delivered/race-human-boy__….png` |
| 5. The importer decides | `python3 scripts/premium/equip-import.py check <picture>` | Pass or refuse |

`human`, `robot`, `raccoon` and `slime` are prepared. The helmet itself is one object, so further heads reuse it with new measurements. `collectibles.json` holds the 12 collectible proposals, `seasons.json` the 30 seasonal objects. `object.py` cuts an object out. A stopped list goes on where it was. Run nothing else that needs much memory at the same time.
