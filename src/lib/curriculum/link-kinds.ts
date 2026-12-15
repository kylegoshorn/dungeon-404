// Shared by server and client code.
export const LINK_KINDS = ['cfu', 'project', 'mini-challenge', 'quiz', 'boss', 'canvas', 'code-org', 'slides', 'resource'] as const
export const LINK_LABEL: Record<(typeof LINK_KINDS)[number], string> = {
  cfu: 'CFU lesson', project: 'Project', 'mini-challenge': 'Mini-challenge', quiz: 'Quiz', boss: 'Boss assessment',
  canvas: 'Canvas', 'code-org': 'Code.org', slides: 'Slides', resource: 'Resource',
}
