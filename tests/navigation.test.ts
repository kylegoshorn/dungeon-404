import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  teacherGroups,
  studentGroups,
} from '../src/components/navigation/groups.ts'

test('teacher navigation keeps disabled future tools distinct from working routes', () => {
  const items = teacherGroups.flatMap((g) => g.items)
  assert.equal(teacherGroups.length, 7)
  assert.deepEqual(
    items
      .filter(([, href]) => !href)
      .map(([label]) => label)
      .sort(),
    [
      'Classroom Display Tools',
      'Grade Leaderboards',
      'Mission Timer',
      'Student Showcase',
      'Weekly Awards',
    ],
  )
  for (const [, href] of items)
    if (href) assert.match(href, /^\/(teacher|display)([/?#]|$)/)
})
test('crawler navigation exposes every group and only crawler destinations or sign out', () => {
  assert.deepEqual(
    studentGroups.map((g) => g.name),
    [
      'Overview',
      'Character',
      'Adventure',
      'Learning',
      'Entertainment',
      'Collection',
      'Rankings',
      'Profile',
    ],
  )
  for (const [, href] of studentGroups.flatMap((g) => g.items))
    assert.match(href!, /^(\/crawler([/?#]|$)|logout$)/)
})
test('each destination has one canonical navigation entry per role', () => {
  for (const groups of [teacherGroups, studentGroups]) {
    const urls = groups
      .flatMap((g) => g.items.map(([, href]) => href))
      .filter(Boolean)
    assert.equal(new Set(urls).size, urls.length)
  }
})
