import {test} from 'node:test'
import assert from 'node:assert/strict'
import {missionLines,progressPercent} from '../src/app/display/lesson/mission-model.ts'
test('mission cards preserve every agenda line',()=>{assert.deepEqual(missionLines('1. Bell Work\n- Python\n• Exit ticket\n\nProject time'),['Bell Work','Python','Exit ticket','Project time'])})
test('curriculum completion is bounded and not inferred from the date',()=>{assert.equal(progressPercent(0,44),0);assert.equal(progressPercent(22,44),50);assert.equal(progressPercent(0,0),0);assert.equal(progressPercent(45,44),100)})
