import assert from 'node:assert/strict'
import test from 'node:test'
import { filterPlaces, selectionFromParams, selectedParams } from '../src/footprints/rules.ts'

test('detail selections are mutually exclusive, support back-link params, and reject malformed ids', () => {
  assert.deepEqual(selectionFromParams(new URLSearchParams('country=jp')), { kind: 'country', id: 'JP' })
  assert.deepEqual(selectionFromParams(new URLSearchParams('city=23&country=JP')), { kind: 'city', id: '23' })
  assert.equal(selectionFromParams(new URLSearchParams('city=-2')), null)
  assert.equal(selectionFromParams(new URLSearchParams('city=2oops')), null)
  assert.equal(selectedParams({ kind: 'city', id: '3' }).toString(), 'city=3')
})
test('text access finds city aliases and country/region, including countries omitted by map geometry', () => {
  const cities = [{ name: '京都', aliases: ['Kyoto'], region: '京都府', country_code: 'JP', country_name: 'Japan' }]
  assert.equal(filterPlaces(cities, 'kyoto').length, 1)
  assert.equal(filterPlaces(cities, '日本').length, 1)
  assert.equal(filterPlaces(cities, '京都府').length, 1)
  assert.equal(filterPlaces(cities, '法国').length, 0)
  assert.equal(filterPlaces([{ name: 'Monaco', code: 'MC' }], '摩纳哥').length, 1)
})
