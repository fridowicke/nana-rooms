import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { ScanPicker } from '../src/scanPicker.js'

function makePicker(indices = [0, 1, 2, 0, 2, 3]) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3))
  geometry.setIndex(indices)
  return new ScanPicker(null, new THREE.Mesh(geometry))
}

const stroke = { cam: { aspect: 1 }, poly: [[0, 0], [1, 1], [1, 0]] }
const hotspots = [{ id: 'one', strokes: [stroke] }, { id: 'two', unlisted: true, strokes: [stroke, { ...stroke, op: 'sub' }] }]
const faces = [[0, 1], [1]]
const entry = { faces, key: makePicker().membershipKey(hotspots, faces) }

test('a different scan, triangle order, transform or material side invalidates a selection', () => {
  const reversed = makePicker([0, 2, 3, 0, 1, 2])
  assert.equal(reversed.readMemberships(hotspots, [entry]), null)
  const picker = makePicker()
  picker.mesh.position.x = 1
  assert.equal(picker.readMemberships(hotspots, [entry]), null)
  picker.mesh.position.x = 0
  picker.mesh.material.side = THREE.DoubleSide
  assert.equal(picker.readMemberships(hotspots, [entry]), null)
  const changed = makePicker()
  changed.mesh.geometry.attributes.position.setX(0, 0.00001)
  assert.equal(new ScanPicker(null, changed.mesh).readMemberships(hotspots, [entry]), null)
})

test('only ordered matching strokes, ids and valid lists are accepted, including unlisted objects', () => {
  const picker = makePicker()
  const read = (objects, entries = [entry]) => picker.readMemberships(objects, entries)
  assert.deepEqual(read(hotspots.map(h => ({ ...h, name: 'renamed', reaction: { type: 'text' } }))), faces)
  assert.equal(read([...hotspots].reverse()), null)
  for (const patch of [{ id: 'other' }, { strokes: [{ ...stroke, op: 'sub' }] }, { strokes: [{ ...stroke, cam: { aspect: 2 } }] }]) {
    assert.equal(read([{ ...hotspots[0], ...patch }, hotspots[1]]), null)
  }
  for (const bad of [null, {}, [], [null], [{ ...entry, faces: [[0], [1]] }]]) {
    assert.equal(read(hotspots, bad), null)
  }
  for (const list of [[-1], [2], [0, 0], [1, 0], [0.5], ['0'], null]) {
    const faces = [list, [1]]
    const invalid = { faces, key: picker.membershipKey(hotspots, faces) }
    assert.equal(read(hotspots, [invalid]), null)
    assert.deepEqual(read(hotspots, [invalid, entry]), entry.faces)
  }
})

test('a cache miss keeps original live add/subtract replay and stroke memoization', () => {
  const picker = makePicker()
  assert.equal(picker.readMemberships(hotspots), null)
  let calls = 0
  picker.pickPolygon = () => ++calls === 1 ? [0, 1] : [0]
  assert.deepEqual([...picker.facesForHotspot(hotspots[1])], [1])
  assert.deepEqual([...picker.facesForHotspot(hotspots[1])], [1])
  assert.equal(calls, 2)
})

test('publishing refreshes the cache on source, model or selection changes', async () => {
  const { bakeKey } = await import('../scripts/bake-hotspots.js')
  const models = { phone: 'v1', desktop: 'v2' }
  const key = (source, versions = models, items = hotspots) => bakeKey(source, versions, ['phone', 'desktop'], items)
  const before = key('picker')
  assert.notEqual(key('changed picker'), before)
  assert.notEqual(key('picker', { ...models, phone: 'v3' }), before)
  assert.notEqual(key('picker', { ...models, desktop: 'v4' }), before)
  assert.notEqual(key('picker', models, [...hotspots].reverse()), before)
  assert.notEqual(key('picker', models, [{ ...hotspots[0], strokes: [] }, hotspots[1]]), before)
  assert.equal(key('picker', models, hotspots.map(h => ({ ...h, name: 'new label' }))), before)
})
