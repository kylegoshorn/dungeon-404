# How the paintings are made here

Not part of the website. Needs its own Python with `bpy` (Blender 5), `diffusers`, `torch`, `opencv-python-headless`, `pillow` and `numpy`, about 16 GB of memory, and SDXL base 1.0 in `SDXL_MODEL`. It costs nothing to run. One helmet takes 6 to 9 minutes on 4 processor cores.

Run everything in an empty work folder (`P` is this folder):

| Step | Command | Result |
|---|---|---|
| 1. Helmet as a 3D object, sized, tilted and lit for one head | `python $P/helmet.py human r_human.png 3 96` | `r_human.png` |
| 2. Underpainting: old headwear removed, new hair, contact shadow, helmet | `python $P/under.py human` | `u_human*.png`, `m_human.png` |
| 3. Paint-over inside the mask | `python $P/paint.py $P/helmets.json` | `p_human_a.png` |
| 4. Cut-out, original pixels outside the area, transparent 1024 px canvas | `python $P/finish.py human p_human_a.png` | `delivered/race-human-boy__….png` |
| 5. The importer decides | `python3 scripts/premium/equip-import.py check <picture>` | Pass or refuse |

`human`, `robot`, `raccoon` and `slime` are the boys. `humang`, `robotg`, `raccoong` and `slimeg` are the girls.

## Every other hat, and the helmet on the girls

| Step | Command | Result |
|---|---|---|
| 1. The head without its old headwear, once per character | `python $P/bare.py human`, paint `b_human.in.png` inside `b_human.mask.png`, `python $P/bare.py human b_human.out.png` | `b_human.png` |
| 2. The hat as a 3D object for this head | `python $P/headwear.py crown human h_crown_human.png 3 40` (`crown`, `propeller`, `wizard`, `tophat`, `pirate`), or `helmet.py humang h_viking_humang.png 3 40` | `h_*.png` |
| 3. Hat on the head, contact shadow, mask | `python $P/fit.py under crown human` | `u_*.png`, `m_*.png` |
| 4. Paint-over | `python $P/paint.py <list>` | `o_*.png` |
| 5. Finish | `python $P/fit.py done crown human o_crown_human.png` | `delivered/*.png` |

Capes: `cape.py gold human c_gold_human_back.png - 2 40`, `cape.py gold human - c_gold_human_front.png 2 40` (`gold` or `violet`), `drape.py under gold human`, paint, `drape.py done gold human <painted>`. The long sheet lies behind the body, the mantle on the shoulders.

## The hair-aware fit (earlier attempt, human boy, not used)

The first hats were measured on the outline of the hair. Hair is puffy, so they sat high, level and too wide. The new fit measures the skull, and it takes the angle from the character's own cap: low at the back, high at the forehead.

| Step | Command | Result |
|---|---|---|
| 1. Hair pressed onto the skull. The fringe and the curls that already fell out from under the old cap keep every original pixel | `python $P/pressed.py humanfit` (needs `b_human.png`) | `b_humanfit.png`, `c_humanfit.png` |
| 2. The hat, as wide as the head and tilted like the cap | `python $P/headwear.py crown humanfit h_crown_humanfit.png 3 40`, or `helmet.py humanfit h_viking_humanfit.png 3 64` | `h_*_humanfit.png` |
| 3. A dark seam under the rim and a soft shadow away from the light | `python $P/fit.py under crown humanfit` | `u_*`, `m_*` |
| 4. and 5. | as above | `delivered-fit/*.png` |

`humanfit` in `heads.py` holds the measurements of the skull. `FIT='{"roll": -12}'` in front of a command tries another angle without changing a file. The repaint area and the protected face are the same as before.

## The headwear-ready head (human boy and girl, approved by Kyle on December 27, 2026)

Replaces the hair-aware fit. The hair is changed first, then the hat is made for that head.

| Step | Command | Result |
|---|---|---|
| 1. Flat hair on the skull as an underpainting | `python $P/ready.py under humanready` (girl: `humangready`, needs `b_humang.png`) | `y_*.png`, `y_*_flat.png`, `y_*_mask.png` |
| 2. Paint-over of the hair | `python $P/paint.py jobs.json` with `y_*_flat.png` and `y_*_mask.png`, strength .6 (girl .45) | `o_*.png` |
| 3. Clean cut-out | `python $P/ready.py done humanready o_humanready.png <folder>` | `b_*.png`, `c_*.png`, `<portrait>__headwear-ready.png` |
| 4. The hat around the head | `python $P/helmet.py humanready h_viking_humanready.png 4 64`, or `headwear.py crown humanready ...` | `h_*.png` |
| 5. Contact, paint-over, finish | `fit.py under`, `paint.py` with strength .36 (Thinking Cap .30), `fit.py done` | `delivered-ready/*.png` |

- `lean(back, yaw)` in `heads.py` turns "leans back 10 degrees" into the two angles that belong together. Do not set a sideways tilt alone
- An invisible head inside each hat hides the back of the rim, so the hat goes around the head
- The references are internal. Do not copy them into `public/`
- `fit.py done` for the crown and the helmet of the boy was run with `.55`, for the Thinking Cap with `.5`
- `CAP_SIZE=.88` in front of `headwear.py`, `fit.py` and the paint-over makes the Thinking Cap 12% smaller (`.92` and `.85` are the other two pilots). Without it, everything comes out as before

### The last four hats of the human boy
| Step | Command | Result |
|---|---|---|
| 1. | `python $P/headwear.py wizard humanready h_wizard_humanready.png 4 64` (also `tophat`, `pirate`, `propeller`) | `h_*.png` |
| 2. | `python $P/fit.py under wizard humanready` | `u_*.png`, `m_*.png` |
| 3. | `paint.py` with strength .36 | `o_*.png` |
| 4. | `python $P/fit.py done wizard humanready o_wizard_humanready.png .5` | the painting for the importer |

Brims are a little narrower on the headwear-ready heads (`headwear.py`), and `fit.py` closes tiny holes where a brim meets the hair. Both apply only there. Every earlier hat still comes out the same, pixel by pixel.

### The human girl's six hats and two capes
The same steps with `humangready` instead of `humanready`, and `cape.py` / `drape.py` with `humang`. Same models, prompts and strengths as for the boy, `CAP_SIZE=.88` for the Thinking Cap. Her capes use her own neck, shoulder, arm and backpack measurements. Settings and source pictures: `art-production/pilots/human-girl-equipment`

## Skin tones (human boy and girl, approved by Kyle on December 27, 2026)
| Command | Result |
|---|---|
| `python $P/skin.py mask <folder>` | The two skin regions as pictures |
| `python $P/skin.py files <folder>` | 12 characters and 12 headwear-ready heads, large and small, as the game would load them |
| `python $P/skin.py equipment <folder>` | Hats and capes without any skin in them, plus `layers.json` with the measurements |

**For new human equipment:** paint it on the headwear-ready head and import it as usual. `scripts/premium/layers.py` takes the skin out, so one painting fits all six tones. `skin.py equipment` is the earlier prototype; it repeats the approved examples. Details: `docs/art-marathon/skin-tones/PLAN.md`.

`heads.py` holds the measurements of the eight heads, `b3d.py` the shared 3D helpers. `objects3d.py` models the Thinking Cap, the scarf and the flag; `flag_crest.py` draws the crest with its nine stars. The models carry no letters, so none can appear by accident.

## Collectibles
 `collectibles.json` holds the 12 collectible proposals, `seasons.json` the 30 seasonal objects. `object.py` cuts an object out. A stopped list goes on where it was. Run nothing else that needs much memory at the same time.

## Seasonal pictures
`seasons.json` is painted over the small approved designs. `season.py <id>` finishes one: the shape and the outline come from the design, the surface from the painting. Look at `z.png` afterwards. If the painter broke a detail, add its place to `BACK` and run it again. `../season-review.py <season>` draws the review board.

## Everyday treasures and wide scenes
`everyday3d.py monocle|envelope|visitor|rubberband <out.png>` builds four everyday treasures in Blender. The envelope was built and not proposed, because today's picture is better.

`wide.py start <picture>` puts a square background in the middle of a wide canvas and fills both sides with its mirrored, softened edges. `wide.json` holds the painting jobs: the middle may change only a little, the sides a lot. `wide.py finish <picture>` cuts the result to exactly 3 : 2 and enlarges it from 1248 x 832 to 1536 x 1024. **Look for letters in signs and screens:** the image model likes to invent them. `neonsign.py` replaced such a sign with light tubes. `blueprintfix.py` took the border lines of the square blueprint out of the wide one.
