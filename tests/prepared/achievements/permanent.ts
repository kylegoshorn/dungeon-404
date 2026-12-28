// SPRINT 1 PREPARATION · what a student would read on the thirteen badges that become automatic. NOT part of the application.
// Names, rarity and pictures stay as they are today. Only the requirement and earned texts change, because the rule changes:
// today they say "Teacher confirms …" or "approved for credit". Grade 6 reads about weekly typing, never about Bell Work.
import type { Grade } from './rules.ts'

type Text = { name: string; rarity: string; glyph: string; color: string; requirement: (g: Grade, n: number) => string; done: (g: Grade) => string }
const six = (g: Grade) => g === '6th'
const t = (name: string, rarity: string, glyph: string, color: string, requirement: Text['requirement'], done: Text['done'] | string): Text => ({ name, rarity, glyph, color, requirement, done: typeof done === 'string' ? () => done : done })

export const PERMANENT_TEXT: Record<string, Text> = {
  'ach-tutorial-wasnt-optional': t('The Tutorial Wasn\'t Optional', 'common', 'book', '#3fa7ff', () => 'Finish the welcome tour.', 'You finished the welcome tour.'),
  'ach-great-question': t('Great Question, Crawler', 'common', 'megaphone', '#3fa7ff', () => 'Ask a question your teacher recognizes with XP.', 'You asked a question that helped the class.'),
  'ach-helpful-crawler': t('Officially Helpful Crawler', 'uncommon', 'envelope', '#4fd18b', (_, n) => `Get recognized for helping a classmate on ${n} different days.`, 'You helped classmates understand something without doing it for them.'),
  'ach-focused-like-a-laser': t('Focused Like a Laser', 'uncommon', 'eye', '#ef3e4a', (_, n) => `Get recognized for focused work on ${n} different days.`, 'You stayed locked in during class.'),
  'ach-keyboard-gladiator': t('Keyboard Gladiator', 'rare', 'keyboard', '#b46bff', (_, n) => `Finish your weekly typing in ${n} different weeks. They do not have to be in a row.`, 'You finished your weekly typing again and again.'),
  'ach-home-row-hero': t('Home Row Hero', 'uncommon', 'keyboard', '#22c7b8', (_, n) => `Finish your weekly typing in ${n} weeks of one quarter.`, 'You kept up your weekly typing.'),
  'ach-mini-challenge-master': t('Mini-Challenge Master', 'rare', 'flag', '#22c7b8', () => 'Complete every required mini-challenge of a quarter. There have to be at least two.', 'You completed every required mini-challenge of a quarter.'),
  'ach-bell-first-signal': t('First Signal Received', 'common', 'headset', '#5fd3c6', g => six(g) ? 'Finish your weekly typing for the first time.' : 'Send in your first Bell Work answer.', g => six(g) ? 'You finished your first week of typing.' : 'You sent in your first Bell Work answer.'),
  'ach-bell-on-time-streak': t('Before the Bell', 'uncommon', 'clock', '#f2c14e', (g, n) => six(g) ? `Finish your weekly typing in ${n} different weeks.` : `Send in ${n} Bell Work answers on time. They do not have to be in a row.`, g => six(g) ? 'You were ready at the keyboard, week after week.' : 'You were ready before the bell, again and again.'),
  'ach-bell-full-week': t('Full Week Uplink', 'uncommon', 'clipboard', '#7cc46b', g => six(g) ? 'Finish your weekly typing and take part in every lesson check of the same week. Days you were absent or excused do not count against you.' : 'Complete one week without a missing Bell Work answer. Days you were absent or excused do not count against you.', g => (six(g) ? 'One whole week, typing and lesson checks complete.' : 'One whole week, no missing Bell Work.')),
  'ach-bell-world-complete': t('World Log Complete', 'rare', 'map', '#6ea8ff', g => `${six(g) ? 'Finish your weekly typing in every week of one world.' : 'Complete the weeks of one world without a missing Bell Work answer.'} Weeks you were away do not count against you.`, 'One world, no gaps in the log.'),
  'ach-bell-quarter-complete': t('Quarter Archive Sealed', 'epic', 'book', '#b46bff', (g, n) => `${six(g) ? `Finish your weekly typing in every week of a quarter, at least ${n}.` : `Finish a quarter with ${n} complete weeks and no missing Bell Work answer.`} Weeks you were away do not count against you.`, 'A whole quarter, sealed and filed.'),
  'ach-bell-makeup-recovery': t('Signal Recovered', 'common', 'loop', '#ff9f6b', g => six(g) ? 'After an absence, still finish the typing of that week.' : 'After an absence, send in the makeup answer your teacher opened for you.', 'You came back and closed the gap.'),
}
