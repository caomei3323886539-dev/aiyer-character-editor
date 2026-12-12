import test from 'node:test';
import assert from 'node:assert/strict';
import {experience,weaponCap,nextWeaponAscension,rankMaterial} from '../backend/astral-online/ami-growth-bridge.mjs';
test('AMI approved XP and category isolation',()=>{assert.equal(experience('character',{'001':1,'002':2,'003':1}),57000);assert.equal(experience('weapon',{'006':1,'007':2,'008':1}),37000);for(const q of [{'005':1},{'009':1},{'001':-1},{'001':1.5},{'001':Number.MAX_SAFE_INTEGER},{}])assert.throws(()=>experience('character',q));assert.throws(()=>experience('weapon',{'001':1}));});
test('AMI weapon progression exact gates',()=>{assert.deepEqual([0,1,2].map(weaponCap),[30,40,50]);assert.deepEqual(nextWeaponAscension(30,0),{level:30,stage:1,cap:40,materialId:'005'});assert.equal(nextWeaponAscension(40,1).cap,50);assert.throws(()=>nextWeaponAscension(29,0));assert.throws(()=>nextWeaponAscension(50,2));});
test('AMI magic rank routing',()=>{assert.deepEqual([1,2,3,4,5,6].map(rankMaterial),['011','011','011','011','012','013']);assert.throws(()=>rankMaterial(7));});
