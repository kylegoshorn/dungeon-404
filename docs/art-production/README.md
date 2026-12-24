# Artwork production

**Status: the pipeline is ready. No fitted painting exists yet, so real painting validation is PENDING.** Until paintings are approved, worn gear shows as a round badge beside the character.

| I want to | Open |
|---|---|
| Make pictures in ChatGPT | [KIT-START-HERE.md](KIT-START-HERE.md), and the file `dungeon-404-chatgpt-art-production-kit.zip` |
| See what to make, in which order | [QUEUE.md](QUEUE.md) |
| Look at all artwork on my Mac | [ART_CENTER.md](ART_CENTER.md) |
| Understand how paintings are checked | [IMPORTER.md](IMPORTER.md) |
| Bring the first painting in, step by step | [FIRST_PAINTING.md](FIRST_PAINTING.md) |
| Know which character can wear what | [COMPATIBILITY.md](COMPATIBILITY.md) |
| Follow the five planned seasons | [seasons/](seasons/) (all hidden) |
| See iPad speed and safety rules | [PERFORMANCE.md](PERFORMANCE.md) |
| See screenshots | [SCREENSHOTS.md](SCREENSHOTS.md) |
| Read results and limits | [REPORT.md](REPORT.md), [VALIDATION_REPORT.md](VALIDATION_REPORT.md) |

## From picture to game
1. Kyle makes the picture in ChatGPT with the kit.
2. Kyle uploads it to Claude, or puts it in the Artwork Production Center.
3. The importer checks it. A refused picture never reaches the game, and the report says why.
4. Kyle looks at before and after, and approves.
5. Only then is it integrated, tested and committed on a branch. Going live is a separate release.

## Two rules that do not change
- The game keeps the **original** character everywhere outside the repaint area, even if the painting changed something there.
- An inventory picture is never placed on a character as if it were worn.
