import assert from 'node:assert/strict'
import {thaiDay,matchesDay,weekend,validDay,dateRange,monthList} from '../src/lib/dates'
assert.equal(thaiDay('2026-12-31T17:00:00Z'),'2027-01-01')
assert.deepEqual(weekend('2027-01-03'),['2027-01-02','2027-01-03'])
assert.deepEqual(weekend('2027-01-04'),['2027-01-09','2027-01-10'])
assert.ok(matchesDay('2026-12-31','2027-01-04','2027-01-01','weekend',''))
assert.ok(!matchesDay('2027-01-09','2027-01-10','2027-01-01','weekend',''))
assert.ok(!matchesDay('2027-01-02','2027-01-02','2027-01-01','today',''))
assert.ok(matchesDay('2026-12-31','2027-01-02','2027-01-01','today',''))
assert.deepEqual(monthList('2026-12-30',[{startDate:'2026-12-31',endDate:'2027-02-01'}]),['2026-12','2027-01','2027-02'])
assert.ok(!validDay('2027-02-29')&&validDay('2028-02-29'))
assert.match(dateRange(new Date('2026-12-30'),new Date('2027-01-01')), /2569.*2570/)
console.log('Bangkok dates OK')
