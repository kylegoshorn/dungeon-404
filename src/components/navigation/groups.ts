import type { IconName } from './icon'

export type Group = {
  name: string
  icon: IconName
  /** Workspace landing page (hub). Teacher workspaces only. */
  hub?: string
  /** Shown smaller and last: infrequent administration. */
  secondary?: boolean
  /** [label, href, one-line description shown on the workspace hub] */
  items: [label: string, href?: string, hint?: string][]
}
/** Persistent top toolbar: exactly four everyday workspaces. The left sidebar keeps everything else. */
// The six permanent daily shortcuts (label, href, icon, follows the grade/class selection, short label for phones).
export const teacherToolbar: [label: string, href: string, icon: IconName, classScoped: boolean, short: string][] = [
  ['Display', '/teacher/display', 'display', false, 'Display'],
  ['Bell Work', '/teacher/bell-display?tab=responses', 'book', true, 'Bell'],
  ['XP', '/teacher/xp', 'star', true, 'XP'],
  ['CFU', '/teacher/cfu', 'check', true, 'CFU'],
  ['Curriculum', '/teacher/curriculum/dashboard', 'map', false, 'Curric'],
  ['East Time', '/teacher/east-time', 'clock', false, 'East'], // East Time teams are independent of the CS class period
]
/** Primary classroom workflow; existing administration remains available in the sidebar. */
export const cockpitToolbar: [label: string, href: string, icon: IconName, classScoped: boolean, short: string][] = [
  ['Morning Setup', '/teacher/display', 'display', false, 'Morning'],
  ['Teach Live', '/teacher/teach-live', 'people', false, 'Teach'], // selects the scheduled class itself (Phase G)
  ['CFU', '/teacher/cfu', 'check', false, 'CFU'], // selects the scheduled grade and class itself (Phase G)
  ['Broadcast', '/teacher/broadcast', 'radio', false, 'Music'],
  ['Timer', '/teacher/timer', 'clock', false, 'Timer'],
]
// Simplified teacher experience: six daily workspaces + a quieter Settings & Administration area.
// Every functional destination of the previous menu is still listed exactly once (tests/navigation.test.ts).
export const teacherGroups: Group[] = [
  {
    name: 'Command Center',
    icon: 'command',
    hub: '/teacher',
    items: [
      ['Command Center', '/teacher', 'Daily preparation, shared projector and classroom tools'],
      ['Today’s Classroom', '/teacher/today', 'Period-specific lesson, Bell Work, attendance and overview'],
      ['Teach Live', '/teacher/teach-live', 'Private live classroom management'],
      ['Attention', '/teacher/attention', 'Classroom alerts and follow-up (also shown in Teach Live)'],
      ['Display Control Center', '/teacher/display', 'Prepare all grades and control the extended screen manually'],
      ['Bell Work & Display', '/teacher/bell-display', 'Today’s lesson, display customization and responses'],
      ['Live Bell Work & Attendance', '/teacher/bell-work', 'Live responses, attendance and the recap'],
      ['Timers', '/teacher/timer', 'Start, pause, extend and project a timer'],
      ['Live CFU', '/teacher/cfu', 'Launch a check for understanding'],
      ['Classroom Display', '/display', 'Projector view of the published lesson'],
      ['Checkpoint Projector', '/display/checkpoint', 'Projector view of the live CFU'],
    ],
  },
  {
    name: 'My Classes',
    icon: 'people',
    hub: '/teacher/workspace/classes',
    items: [
      ['Classroom Management', '/teacher/classrooms', 'Your class periods: six-class template, rename, archive, quarterly transition'],
      ['Academic Calendar', '/teacher/calendar', 'Holidays, breaks, closures, Wednesday schedules and two-hour delays; lessons move with a preview'],
      ['Rehearsal', '/teacher/rehearsal', 'Preview any date and class (Bell Work, lesson, CFU, progression) without changing anything'],
      ['Student Enrollment', '/teacher/enrollment', 'Class codes, open or lock registration, approve new crawlers'],
      ['Class Rosters', '/teacher/rosters', 'Who is in each class period'],
      ['Student Management', '/teacher/students', 'Add, move, edit or deactivate students'],
      ['Student Accounts', '/teacher/accounts', 'Sign-in names and access codes'],
      ['Roster Import', '/teacher/roster-import', 'Add a class from a CSV file'],
      ['XP', '/teacher/xp', 'Weekly upload, class lists and the seating chart'],
      ['Seating Chart', '/teacher/seating', 'Seats, project help and quick XP'],
      ['Quick XP', '/teacher/seating?mode=xp', 'Award XP from the seating chart'],
      ['Weekly XP Import', '/teacher/xp-import', 'Bulk XP from a spreadsheet'],
      ['Project Help', '/teacher/help', 'Help overrides and history'],
      ['Recent Activity', '/teacher/activity', 'XP and reward activity for this class'],
    ],
  },
  {
    name: 'Curriculum & Pacing',
    icon: 'book',
    hub: '/teacher/workspace/curriculum',
    items: [
      ['The Anarchist’s Cookbook', '/teacher/cookbook', 'Your personal teaching playbook: sequence, dates, lesson content and private notes'],
      ['Pacing Dashboard', '/teacher/curriculum/dashboard', 'The quarter at a glance for each grade'],
      ['Class Pacing', '/teacher/pacing', 'Each class period’s own plan: shift, make-up and flex days'],
      ['Import or Update Pacing Guide', '/teacher/curriculum', 'Upload the workbook, review, then apply'],
      ['Lesson Library', '/teacher/lessons', 'Every lesson and its display'],
      ['CFU Question Banks', '/teacher/cfu#question-bank', 'Questions for checks for understanding'],
      ['Curriculum Library', '/teacher/cfu#curriculum', 'CFU curriculum units'],
      ['Academic Objectives', '/teacher/objectives', 'Objectives and verification'],
      ['Projects', '/teacher/projects', 'Projects by campaign'],
    ],
  },
  {
    name: 'Bell Work & Reports',
    icon: 'chart',
    hub: '/teacher/workspace/grading',
    items: [
      ['Weekly Bell Work Export', '/teacher/grading/export', 'One Excel workbook for all Grade 7 or Grade 8 periods, plus Gemini instructions'],
      ['Bell Work Reports', '/teacher/reports', 'Completion and response reports'],
      ['Student Progress', '/teacher/progress', 'Each student’s progress'],
      ['XP History', '/teacher/activity#recent-xp', 'Every XP change'],
      ['CFU History', '/teacher/cfu#history', 'Past checks for understanding'],
      ['Rankings', '/teacher/rankings', 'Class rankings and analytics'],
    ],
  },
  {
    name: 'East Time',
    icon: 'clock',
    hub: '/teacher/east-time',
    items: [
      ['Today', '/teacher/east-time', 'Today’s reports for the selected team'],
      ['Display', '/teacher/east-time?tab=display', 'Team slides and daily study-hall activity'],
      ['History', '/teacher/east-time?tab=history', 'Past reports with search and filters'],
      ['Roster', '/teacher/east-time?tab=manage&section=roster', 'Students and sign-in information'],
      ['Core Teachers & Accounts', '/teacher/east-time?tab=manage&section=teachers', 'Core teachers and portal accounts'],
      ['Team Settings', '/teacher/east-time?tab=manage&section=team', 'Days, holidays, deadline and email time'],
      ['Email Settings', '/teacher/east-time?tab=manage&section=email', 'Apps Script connection and notification history'],
    ],
  },
  {
    name: 'Dungeon Management',
    icon: 'map',
    hub: '/teacher/workspace/dungeon',
    items: [
      ['Worlds and Campaigns', '/teacher/campaign', 'Campaigns and their worlds'],
      ['Floors', '/teacher/campaign#floors', 'Floors within each world'],
      ['Boss Encounters', '/teacher/studio?kind=boss', 'Boss content'],
      ['Events', '/teacher/events', 'Dungeon events'],
      ['Loot and Rewards', '/teacher/rewards', 'Loot boxes and rewards'],
      ['Achievements', '/teacher/studio?kind=achievement', 'Achievement content'],
      ['Automatic Achievements', '/teacher/achievements', 'Switches, preview, weekly typing and award history'],
      ['Companions', '/teacher/studio?kind=companion', 'Companion content'],
      ['The Broadcast Room', '/teacher/broadcast', 'Weekly broadcast'],
      ['Weekly Awards', '/teacher/awards', 'Weekly student awards'],
      ['Student Showcase', '/teacher/showcase', 'Featured student work'],
      ['Hall of Legends', '/teacher/legends', 'Hall of Legends'],
      ['Leaderboards', '/teacher/leaderboards', 'Grade leaderboards'],
    ],
  },
  {
    name: 'Settings & Administration',
    icon: 'settings',
    hub: '/teacher/workspace/admin',
    secondary: true,
    items: [
      ['Quarterly Setup', '/teacher/quarter-setup', 'Start a new quarter'],
      ['Seasons', '/teacher/campaign#seasons', 'Season dates'],
      ['Automation Center', '/teacher/season-control', 'Calendar automation (paused until reviewed)'],
      ['Content Studio', '/teacher/studio', 'All game content'],
      ['Artwork', '/teacher/artwork', 'Artwork library'],
      ['Quick Actions', '/teacher/quick-actions', 'Bulk classroom shortcuts'],
      ['Audit History', '/teacher/audit', 'Who changed what'],
      ['Settings', '/teacher/settings', 'Application settings'],
      ['Sign-in Security', '/teacher/security', 'Passwords and sessions'],
      // Optional, for past records only. The weekly routine is Bell Work & Reports > Weekly Bell Work Export.
      ['Earlier Grading Records', '/teacher/grading', 'Optional: past policies, scores and approvals'],
      ['Earlier Grading Batches', '/teacher/grading/batches', 'Optional: past workbooks with a policy, and imported suggestions'],
      ['Gemini CSV', '/teacher/grading/gemini', 'Optional: the older nine-column file'],
      ['Local Canvas Mapping', '/teacher/grading/canvas-mapping', 'Optional: match scores to Canvas on this device only'],
      ['Canvas Grade Export', '/teacher/grading/canvas', 'Optional: Canvas file from approved records'],
    ],
  },
]
export const studentGroups: Group[] = [
  {
    name: 'Overview',
    icon: 'command',
    items: [
      ['Today', '/crawler'],
      ['Activity Feed', '/crawler/feed'],
      ['Orientation', '/crawler/welcome'],
    ],
  },
  {
    name: 'Character',
    icon: 'badge',
    items: [
      ['My Crawler', '/crawler/identity'],
      ['Race and Class', '/crawler/character'],
      ['Customization', '/crawler/inventory#equipment'],
      ['Titles', '/crawler/codex?tab=title'],
    ],
  },
  {
    name: 'Adventure',
    icon: 'map',
    items: [
      ['Dungeon Map', '/crawler/map'],
      ['Quests', '/crawler/quests'],
      ['Boss Encounters', '/crawler/bosses'],
      ['Events', '/crawler/events'],
    ],
  },
  {
    name: 'Learning',
    icon: 'book',
    items: [
      ['Live Checkpoint', '/crawler/checkpoint'],
      ['Academic Objectives', '/crawler/objectives'],
      ['Projects', '/crawler/projects'],
    ],
  },
  {
    name: 'Entertainment',
    icon: 'radio',
    items: [['Song of the Week', '/crawler/broadcast']],
  },
  {
    name: 'Collection',
    icon: 'box',
    items: [
      ['Collection Gallery', '/crawler/collection'],
      ['Inventory', '/crawler/inventory'],
      ['Loot Vault', '/crawler/loot'],
      ['Crawler Codex', '/crawler/codex'],
      ['Companions', '/crawler/codex?tab=companion'],
      ['Achievements', '/crawler/codex?tab=achievement'], // while the automatic achievements are off
      ['Achievements', '/crawler/achievements'], // while they are on; the layout shows exactly one of the two
      ['Hall of Legends', '/crawler/legends'],
      ['Student Showcase', '/crawler/showcase'],
    ],
  },
  {
    name: 'Rankings',
    icon: 'chart',
    items: [
      ['Class Rankings', '/crawler/rankings'],
      ['Leaderboards', '/crawler/leaderboards'],
      ['Season Progress', '/crawler/season'],
    ],
  },
  {
    name: 'Profile',
    icon: 'settings',
    items: [
      ['Settings', '/crawler/preferences'],
      ['Accessibility', '/crawler/preferences#accessibility'],
      ['Sound Controls', '/crawler/preferences#sound'],
      ['Sign Out', 'logout'],
    ],
  },
]

// Student entry points reuse existing routes; the full navigation remains available.
export const studentPrimary = [
  ['Today', '/crawler'],
  ['Crawler', '/crawler/identity'],
  ['Activities', '/crawler/checkpoint'],
  ['Collection', '/crawler/inventory'],
  ['Profile', '/crawler/preferences'],
] as const
