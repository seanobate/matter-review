import test from 'node:test';
import assert from 'node:assert/strict';
import {selectDocuments} from '../dist/library.mjs';
const data = [
 {filename:'Bill 10',category:'Medical Bill',origin:'Harbor',text:'PI-1042',facts:[{status:'Approved'},{status:'Escalated'}],createdAt:'2026-10-19'},
 {filename:'Bill 2',category:'Receipt',text:'treatment',origin:'Harbor',facts:[{status:'Pending Review'}],createdAt:'2026-10-12'},
 {filename:'Notes',category:'Other',text:'none',facts:[],createdAt:'2026-10-21'}
];
test('saved search includes sender and custom categories and intersects with a field status', () => {
 assert.deepEqual(selectDocuments(data,' harbor ','pending'),[data[1]]);
 assert.deepEqual(selectDocuments(data,'receipt'),[data[1]]);
 assert.deepEqual(selectDocuments(data,'','flagged'),[data[0]]);
 assert.deepEqual(selectDocuments(data,'','complete'),[data[0]]);
});
test('sorting saved reviews keeps stored order, and sorts names numerically', () => {
 assert.deepEqual(selectDocuments(data),[data[2],data[0],data[1]]);
 assert.deepEqual(selectDocuments(data,'','','oldest'),[data[1],data[0],data[2]]);
 assert.deepEqual(selectDocuments(data,'','','name'),[data[1],data[0],data[2]]);
 assert.equal(data[0].filename,'Bill 10');
});
