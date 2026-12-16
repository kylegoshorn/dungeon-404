// Classroom sound policy (pure; shared by the server and the teacher's control).
//  mute      · nothing plays anywhere: student devices and the projector (H.A.L.L., chimes, effects).
//  projector · recommended: student devices stay silent; the projector may play H.A.L.L. and the timer chime.
//  students  · student devices may play audio, subject to each student's own sound settings.
// Teacher restrictions always win over a student's preferences; visual notices and written messages stay on.
export const AUDIO_MODES = ['mute', 'projector', 'students'] as const
export type AudioMode = (typeof AUDIO_MODES)[number]
export const AUDIO_LABEL: Record<AudioMode, string> = { mute: 'Mute everybody', projector: 'Projector only', students: 'Allow student audio' }
export const AUDIO_HELP: Record<AudioMode, string> = {
  mute: 'No sound on student devices or the projector. Notices still appear on screen.',
  projector: 'Recommended. Student devices stay silent; the projector can play H.A.L.L. and the timer chime.',
  students: 'Student devices may play sound, within each student’s own sound settings.',
}
export const isAudioMode = (v: unknown): v is AudioMode => typeof v === 'string' && (AUDIO_MODES as readonly string[]).includes(v)
/** Student devices are silent unless the teacher allows student audio. */
export const studentsQuiet = (m: AudioMode) => m !== 'students'
/** The projector is silent only when everybody is muted. */
export const projectorQuiet = (m: AudioMode) => m === 'mute'
