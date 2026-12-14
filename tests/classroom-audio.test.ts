import {test} from 'node:test'
import assert from 'node:assert/strict'
import {loadPrefs,savePrefs,setClassQuiet,DEFAULT_PREFS,reducedMotion} from '../src/lib/client/sfx.ts'
test('class quiet is additive, suppresses motion and preserves personal audio settings',()=>{
 const data=new Map<string,string>()
 const previous={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage,CustomEvent:globalThis.CustomEvent}
 Object.assign(globalThis,{window:{dispatchEvent(){},matchMedia:()=>({matches:false})},document:{documentElement:{dataset:{}}},localStorage:{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)},CustomEvent:class{constructor(name:string,options:unknown){}}})
 try {
 setClassQuiet(false);savePrefs({...DEFAULT_PREFS,voiceVolume:.3,quiet:false})
 setClassQuiet(true);assert.equal(loadPrefs().quiet,true);assert.equal(reducedMotion(),true)
 savePrefs({...loadPrefs(),subtitles:false})
 setClassQuiet(false);assert.equal(loadPrefs().quiet,false);assert.equal(loadPrefs().voiceVolume,.3);assert.equal(loadPrefs().subtitles,false)
 savePrefs({...loadPrefs(),quiet:true});setClassQuiet(true);setClassQuiet(false);assert.equal(loadPrefs().quiet,true)
 }finally{Object.assign(globalThis,previous)}
})
