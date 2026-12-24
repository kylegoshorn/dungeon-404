# The first genuine painting: Human, Viking helmet

**Kyle needs no Terminal for this.** Upload the picture in the Dungeon 404 chat and write *"Check this painting with the importer."* Claude runs the steps below and stops at step 5 until Kyle says yes or no.

**No genuine painting has been checked yet.** The commands were rehearsed in a throwaway copy with an invented oval, which was never saved in the project.

Run everything from the project folder, in one Terminal window. The first line gives the picture its short name `$N`:
```bash
N=race-human-boy__item-viking-helmet-of-indoor-voice
```
For the other three, use `race-robot-boy__…`, `race-raccoonfolk-boy__…` or `race-slime-boy__…`.

## 1. Import the picture into the inbox
```bash
mkdir -p art-production/inbox
cp "<the picture from ChatGPT>" "art-production/inbox/$N.png"
```
The name decides what the picture is. A JPEG or WebP keeps its own ending.

## 2. Validate it
```bash
python3 scripts/premium/equip-import.py check "art-production/inbox/$N.png"
```
This changes nothing in the game. The reasons and measurements are in `art-production/reports/validation.md`. `REJECT` means: correct the picture in ChatGPT and start again at step 1.

## 3. Make the before-and-after comparison
```bash
python3 scripts/premium/equip-import.py import "art-production/inbox/$N.png"
open "art-production/staging/$N/look.jpg"
```
`import` checks again, then prepares the files and the comparison outside the website. (`open` works on a Mac.)

## 4. Preview it locally
```bash
npm run art:center
```
Open http://127.0.0.1:4040, tab **Make artwork**, choose the picture: the original stands beside the equipped character. Control-C stops it. If Python lives in its own folder on the Mac, start it as described in [ART_CENTER.md](ART_CENTER.md).

## 5. Record Kyle's decision
Only after Kyle has looked at step 3 or 4 and said so:
```bash
python3 scripts/premium/equip-import.py approve "$N" --by Kyle
```
If the report has points to look at, the command lists them and stops. After Kyle has accepted those points, add `--accept-warnings`. The name and time are saved in `art-production/status.json`.

If the answer is no:
```bash
python3 scripts/premium/equip-import.py reject "$N" --why "what has to change"
```

## 6. Integrate it
```bash
python3 scripts/premium/equip-import.py integrate "$N"
```
This is the only step that changes the game files. It refuses anything that is already in the game.

## 7. Test equipping and unequipping
```bash
node --experimental-strip-types --test tests/art-importer.test.ts tests/art-production.test.ts tests/premium-collections.test.ts
npm run build
bash scripts/qa/fitted-painting.sh "$N"
QA_VIEWPORT=portrait bash scripts/qa/fitted-painting.sh "$N"
```
The last two put the helmet on a fictional student, reload, change to another hat, and take it off again. Pictures: `qa-artifacts/fitted/`. They need Chromium for Playwright.

## 8. Commit on the branch
```bash
git add public/art/equipped src/lib/art/stage/equipped-list.ts art-production/status.json
git commit
```
One painting per commit. Add the result to [VALIDATION_REPORT.md](VALIDATION_REPORT.md). **This does not put it on the live site.** That needs its own review and Kyle's written approval.
