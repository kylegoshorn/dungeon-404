"""Measurements of the eight heads, in portrait pixels.
cx, cy: middle of the opening; rx: half its width; ry: depth against width; yaw, roll: how the head is turned; n: 2 = round, 5 = box;
top: how far hair, fur or body reaches above the opening (in rx); tall: hats lower than usual (1 = normal); crop: square that is rendered (x, y, width)."""
POSE = {
    'item':      dict(cx=0, cy=0, rx=100, ry=1.0, yaw=9, roll=0, n=2.0, top=.55, tall=1.0, crop=(-132, -188, 264)),   # not a head: the piece alone, for the inventory picture
 'human':     dict(cx=398, cy=103.5, rx=61.5, ry=.98, yaw=27, roll=1.6,   n=2.05, top=.62, tall=1.0, crop=(258, -120, 290)),
 'humang':    dict(cx=396, cy=98,    rx=60.5, ry=.98, yaw=27, roll=2.0,   n=2.05, top=.58, tall=1.0, crop=(256, -125, 290)),
 'robot':     dict(cx=381, cy=101,   rx=56,   ry=.92, yaw=21, roll=-4.8,  n=5.2,  top=0,   tall=1.0, crop=(236, -125, 290)),
 'robotg':    dict(cx=391, cy=100,   rx=58,   ry=.92, yaw=21, roll=-3.4,  n=5.2,  top=0,   tall=1.0, crop=(246, -125, 290)),
 'raccoon':   dict(cx=393, cy=107,   rx=57,   ry=.98, yaw=30, roll=-13,   n=2.1,  top=.42, tall=1.0, crop=(248, -120, 290)),
 'raccoong':  dict(cx=396, cy=103,   rx=48,   ry=.98, yaw=30, roll=-12,   n=2.1,  top=.42, tall=1.0, crop=(256, -120, 280)),
 'slime':     dict(cx=377, cy=126,   rx=117,  ry=.98, yaw=30, roll=-19,   n=2.05, top=.26, tall=.80, crop=(120, -215, 500)),
 'slimeg':    dict(cx=386, cy=124,   rx=112,  ry=.98, yaw=30, roll=-17,   n=2.05, top=.26, tall=.80, crop=(130, -215, 500)),
}
# The hair-aware fit (December 27): a hat is measured on the skull, not on the outline of the hair. The opening is as wide as the head from the forehead to the back,
# it lies where the boy's own cap lies (low at the back, high at the forehead), and the hair under it is pressed flat. 'humanfit' is the same portrait as 'human'.
POSE['humanfit'] = dict(cx=394.5, cy=104, rx=52, ry=.98, yaw=27, roll=-14.5, pitch=5, n=2.05, top=.60, tall=1.0, crop=(263, -105, 262))
FIT = {('viking', 'humanfit'): dict(rx=53, cx=395), ('cap', 'humanfit'): dict(rx=50.5, cy=103, pitch=4)}   # what differs from hat to hat
def pose(item, who):
    import json, os; return {**POSE[who], **FIT.get((item, who), {}), **(json.loads(os.environ['FIT']) if os.environ.get('FIT') else {})}   # FIT='{"roll": -8}': to try something out
# portrait pixels that a hat sits higher than the opening, so that its brim stays clear of the face
LIFT = {('wizard', 'robot'): 4, ('wizard', 'robotg'): 4, ('cap', 'robot'): 9, ('cap', 'human'): 10, ('cap', 'raccoon'): 1}
# portrait, square of the 1024 canvas that is painted at 1024 px (portrait pixels x, y, width)
REGION = {'human': ('race-human-boy', (243, -112, 320)), 'humanfit': ('race-human-boy', (243, -112, 320)), 'robot': ('race-robot-boy', (226, -122, 320)), 'raccoon': ('race-raccoonfolk-boy', (214, -92, 330)), 'slime': ('race-slime-boy', (150, -168, 440)),
          'humang': ('race-human-girl', (240, -115, 320)), 'robotg': ('race-robot-girl', (232, -122, 320)), 'raccoong': ('race-raccoonfolk-girl', (226, -112, 340)), 'slimeg': ('race-slime-girl', (150, -168, 440))}
