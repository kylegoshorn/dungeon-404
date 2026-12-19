// Backwards-compatible review export command.
import {execFileSync} from 'node:child_process'
execFileSync(process.execPath,['scripts/build-art-studio.mjs'],{stdio:'inherit'})
