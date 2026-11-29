import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateAmount} from './form-controls.mjs';
test('supports four arithmetic operators',()=>{
 assert.equal(calculateAmount('5+3'),8);
 assert.equal(calculateAmount('10−2×3'),4);
 assert.equal(calculateAmount('12÷2+1'),7);
 assert.equal(calculateAmount('10/2*3'),15);
});
test('validates bad inputs',()=>{
 assert.throws(()=>calculateAmount('5/0'),/zero/);
 assert.throws(()=>calculateAmount(''),/valid/);
 assert.throws(()=>calculateAmount('5++2'),/valid/);
 assert.throws(()=>calculateAmount('0'),/greater/);
});

test('accepts comma decimals from regional iPhone keyboards',()=>{
 assert.equal(calculateAmount('12,50'),12.5);
 assert.equal(calculateAmount('0,75'),0.75);
 assert.equal(calculateAmount('12,50+2,25'),14.75);
 assert.equal(calculateAmount('12,50×2'),25);
 assert.equal(calculateAmount('10÷2,5'),4);
 assert.equal(calculateAmount('12.50+2,25'),14.75);
});
test('rejects malformed decimal separators without silently saving a wrong number',()=>{
 assert.throws(()=>calculateAmount('12,3,4'),/valid/);
 assert.throws(()=>calculateAmount('12,.5'),/valid/);
 assert.throws(()=>calculateAmount(',5,4'),/valid/);
});
