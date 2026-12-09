// Tests for company Drive storage rules (supabase/functions/_shared/drive.js). Run: node qa/drive.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as D from '../supabase/functions/_shared/drive.js';

test('names are cleaned for Drive and kept readable', () => {
  assert.equal(D.cleanName('a/b\\c:d*e?"f<g>h|i'), 'a b c d e f g h i');
  assert.equal(D.cleanName('  '), 'file');
  assert.equal(D.cleanName('명함 시안 v2.pdf'), '명함 시안 v2.pdf');
  assert.equal(D.cleanName('x'.repeat(300)).length, 80);
});
test('a task always maps to the same folder', () => {
  assert.deepEqual(D.taskFolder('tsk_1234abcdef', 'Business card layout'), ['Tasks', 'Business card layout · 34abcdef']);
  assert.deepEqual(D.taskFolder('t1', 'A/B'), D.taskFolder('t1', 'A/B'));
  assert.equal(D.taskFolder('', '')[1], 'Task · task');
});
test('only Google resumable addresses are accepted as sessions', () => {
  assert.ok(D.validSession('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&upload_id=AHm-x_1'));
  assert.ok(!D.validSession('https://evil.example/upload/drive/v3/files?upload_id=a'));
  assert.ok(!D.validSession('http://www.googleapis.com/upload/drive/v3/files?upload_id=a'));
  assert.ok(!D.validSession('https://www.googleapis.com/drive/v3/files/abc'));
  assert.ok(!D.validSession(null));
});
test('chunks must be in order, sized in 256 KB steps, and inside the file', () => {
  const total = D.CHUNK * 2 + 1000;
  assert.ok(D.chunkOk(0, D.CHUNK, total));
  assert.ok(D.chunkOk(D.CHUNK * 2, 1000, total)); // last, any size
  assert.ok(!D.chunkOk(0, 1000, total)); // not last and not a multiple of 256 KB
  assert.ok(!D.chunkOk(0, D.CHUNK + 262144, total)); // too big
  assert.ok(!D.chunkOk(-1, D.CHUNK, total));
  assert.ok(!D.chunkOk(0, 10, D.MAX_FILE + 1));
  assert.ok(!D.chunkOk(1.5, 10, 100));
  assert.equal(D.contentRange(0, 10, 100), 'bytes 0-9/100');
  assert.equal(D.chunkCount(D.CHUNK * 2 + 1), 3);
  assert.equal(D.chunkCount(1), 1);
});
