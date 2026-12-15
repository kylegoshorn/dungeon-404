import type { IconName } from './icon'

export type Group = {
  name: string
  icon: IconName
  items: [label: string, href?: string][]
}
export const teacherGroups: Group[] = [
  {
    name: 'Command Center',
    icon: 'command',
    items: [
      ['Today’s Classroom', '/teacher'],
      ['Quick Actions', '/teacher/quick-actions'],
      ['Recent Activity', '/teacher/activity'],
    ],
  },
  {
    name: 'Classroom',
    icon: 'people',
    items: [
      ['Class Rosters', '/teacher/rosters'],
      ['Seating Chart', '/teacher/seating'],
      ['Quick XP', '/teacher/seating?mode=xp'],
      ['Roster Import', '/teacher/roster-import'],
      ['Weekly XP Import', '/teacher/xp-import'],
      ['Project Help', '/teacher/help'],
      ['Student Management', '/teacher/students'],
      ['Student Accounts', '/teacher/accounts'],
    ],
  },
  {
    name: 'Learning',
    icon: 'book',
    items: [
      ['Check for Understanding', '/teacher/cfu'],
      ['Curriculum Library', '/teacher/cfu#curriculum'],
      ['Question Banks', '/teacher/cfu#question-bank'],
      ['Academic Objectives', '/teacher/objectives'],
      ['Pacing Guide & Curriculum', '/teacher/curriculum'],
      ['Class Pacing & Today', '/teacher/pacing'],
      ['Lesson Library & Today', '/teacher/lessons'],
      ['Live Bell Work & Recap', '/teacher/bell-work'],
      ['Weekly Grading Center', '/teacher/grading'],
      ['Gemini Grading Workflow', '/teacher/grading/export'],
      ['Canvas Grade Export', '/teacher/grading/canvas'],
      ['Bell Work Reports', '/teacher/reports'],
      ['East Time Teams', '/teacher/east-time'],
      ['Projects', '/teacher/projects'],
    ],
  },
  {
    name: 'Weekly Activities',
    icon: 'radio',
    items: [
      ['The Broadcast Room', '/teacher/broadcast'],
      ['Student Showcase', '/teacher/showcase'],
      ['Weekly Awards', '/teacher/awards'],
      ['Hall of Legends', '/teacher/legends'],
    ],
  },
  {
    name: 'Dungeon Management',
    icon: 'map',
    items: [
      ['Campaigns', '/teacher/campaign'],
      ['Floors', '/teacher/campaign#floors'],
      ['Bosses', '/teacher/studio?kind=boss'],
      ['Events', '/teacher/events'],
      ['Loot and Rewards', '/teacher/rewards'],
      ['Achievements', '/teacher/studio?kind=achievement'],
      ['Companions', '/teacher/studio?kind=companion'],
    ],
  },
  {
    name: 'Analytics',
    icon: 'chart',
    items: [
      ['Student Progress', '/teacher/progress'],
      ['CFU History', '/teacher/cfu#history'],
      ['XP History', '/teacher/activity#recent-xp'],
      ['Rankings', '/teacher/rankings'],
      ['Grade Leaderboards', '/teacher/leaderboards'],
    ],
  },
  {
    name: 'Administration',
    icon: 'settings',
    items: [
      ['Content Studio', '/teacher/studio'],
      ['Quarterly Setup', '/teacher/quarter-setup'],
      ['Seasons', '/teacher/campaign#seasons'],
      ['Automation Center','/teacher/season-control'],
      ['Artwork', '/teacher/artwork'],
      ['Audit History', '/teacher/audit'],
      ['Settings', '/teacher/settings'],
      ['Sign-in Security', '/teacher/security'],
      ['Projector Display', '/display'],
      ['Checkpoint Projector', '/display/checkpoint'],
      ['Classroom Display Tools'],
      ['Mission Timer', '/teacher/timer'],
    ],
  },
]
export const studentGroups: Group[] = [
  {
    name: 'Overview',
    icon: 'command',
    items: [
      ['Crawler Dashboard', '/crawler'],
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
    items: [['The Broadcast Room', '/crawler/broadcast']],
  },
  {
    name: 'Collection',
    icon: 'box',
    items: [
      ['Inventory', '/crawler/inventory'],
      ['Loot Vault', '/crawler/loot'],
      ['Crawler Codex', '/crawler/codex'],
      ['Companions', '/crawler/codex?tab=companion'],
      ['Achievements', '/crawler/codex?tab=achievement'],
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
