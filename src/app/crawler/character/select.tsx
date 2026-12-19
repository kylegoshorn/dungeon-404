'use client'
import {useRouter} from 'next/navigation'
import {CharacterStudio,type CharacterStudioProps} from '@/components/character-studio'
import {chooseIdentityAction} from '@/app/actions/crawler'
import {chooseAppearanceAction} from '@/app/actions/onboarding'
import {play,loadPrefs} from '@/lib/client/sfx'
import {enqueue,nudge} from '@/lib/client/hall'
import {isAppearance} from '@/lib/art/appearance'
type Props=Omit<CharacterStudioProps,'appearance'|'onConfirm'|'onAppearanceChange'|'onCommentary'>&{appearance?:string|null}
export function CharacterSelect(p:Props){const router=useRouter();return <CharacterStudio {...p} appearance={isAppearance(p.appearance)?p.appearance:null}
 onAppearanceChange={async a=>{const r=await chooseAppearanceAction(a);if(r.ok)router.refresh();return r}}
 onConfirm={async draft=>{const r=await chooseIdentityAction(draft.raceId!==p.crawler.raceId?draft.raceId:null,draft.classId!==p.crawler.classId?draft.classId:null);if(r.ok){play('achievement');nudge();router.refresh()}else play('error');return r}}
 onCommentary={text=>{const prefs=loadPrefs();if(prefs.quiet||prefs.muted||!prefs.voice)return;const key='identity-memo:'+Math.floor(Date.now()/12000);enqueue([{id:key,key,kind:'idle',priority:5,tier:'toast',sfx:'blip',headline:'OFFICE OF QUESTIONABLE QUALIFICATIONS',body:text,expression:'amused',lines:[{text,say:text,mood:'deadpan'}],celebrate:false,suspense:false}])}}/>}
