'use client'
// The last resort: replaces the whole document when even the site's outer layout failed.
import { PageProblem } from '@/components/page-problem'
import './globals.css'
export default function GlobalError() { return <html lang="en"><body><title>Dungeon 404</title><PageProblem /></body></html> }
