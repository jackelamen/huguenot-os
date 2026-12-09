// Tests for reminder times (supabase/functions/_shared/when.js). Run: node qa/when.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseWhen, atMs, whenLabel, kstParts } from '../supabase/functions/_shared/when.js';

// Wednesday 9 Dec 2026, 10:18 KST
const NOW = new Date('2026-12-09T01:18:00Z');
const P = (s) => { const r = parseWhen(s, NOW); return r && [r.date, r.time, r.title]; };

test('English: times, days and the title', () => {
  assert.deepEqual(P('Hey, remind me to call Dr. Kim at three o\'clock this afternoon'), ['2026-12-09', '15:00', 'Call Dr. Kim']);
  assert.deepEqual(P('remind me to send the invoice at 3pm'), ['2026-12-09', '15:00', 'Send the invoice']);
  assert.deepEqual(P('Remind me at 3 to check stock'), ['2026-12-09', '15:00', 'Check stock']);
  assert.deepEqual(P('remind me tomorrow at 9:30 am to email Jungwoo'), ['2026-12-10', '09:30', 'Email Jungwoo']);
  assert.deepEqual(P('remind me in 30 minutes to stretch'), ['2026-12-09', '10:48', 'Stretch']);
  assert.deepEqual(P('remind me in an hour to call back'), ['2026-12-09', '11:18', 'Call back']);
  assert.deepEqual(P('remind me on Friday to follow up on receivables'), ['2026-12-11', '09:00', 'Follow up on receivables']);
  assert.deepEqual(P('remind me next Monday at 2pm about the warehouse'), ['2026-12-14', '14:00', 'The warehouse']);
  assert.deepEqual(P('remind me at 9 to open the mail'), ['2026-12-10', '09:00', 'Open the mail']);
  assert.deepEqual(P('Call the bank Dec 15 at noon'), ['2026-12-15', '12:00', 'Call the bank']);
  assert.deepEqual(P('Pay rent 2027-01-05 18:00'), ['2027-01-05', '18:00', 'Pay rent']);
  assert.deepEqual(P('remind me tonight at 8 to read the contract'), ['2026-12-09', '20:00', 'Read the contract']);
});

test('Korean: times, days and the title', () => {
  assert.deepEqual(P('오후 3시에 김 원장님께 전화하라고 알려 줘'), ['2026-12-09', '15:00', '김 원장님께 전화하기']);
  assert.deepEqual(P('내일 오전 9시 반에 정우님께 메일 보내기 알려줘'), ['2026-12-10', '09:30', '정우님께 메일 보내기']);
  assert.deepEqual(P('30분 뒤에 재고 확인하라고 알려 줘'), ['2026-12-09', '10:48', '재고 확인하기']);
  assert.deepEqual(P('금요일에 미수금 확인하라고 알려 줘'), ['2026-12-11', '09:00', '미수금 확인하기']);
  assert.deepEqual(P('다음 주 월요일 2시에 창고 미팅 알림 설정해 줘'), ['2026-12-14', '14:00', '창고 미팅']);
  assert.deepEqual(P('12월 15일 정오에 은행 가기'), ['2026-12-15', '12:00', '은행 가기']);
  assert.deepEqual(P('세 시에 회의 자료 출력'), ['2026-12-09', '15:00', '회의 자료 출력']);
});

test('no time words: not a reminder', () => {
  assert.equal(parseWhen('What is overdue for me?', NOW), null);
  assert.equal(parseWhen('', NOW), null);
});

test('KST maths and labels', () => {
  assert.equal(kstParts(NOW).time, '10:18');
  assert.equal(atMs('2026-12-09', '15:00'), Date.parse('2026-12-09T06:00:00Z'));
  assert.ok(isNaN(atMs('2026-12-09', '3pm')));
  assert.equal(whenLabel('2026-12-09', '15:00', 'en', NOW), 'Today 3:00 PM');
  assert.equal(whenLabel('2026-12-10', '09:30', 'ko', NOW), '내일 오전 9:30');
  assert.equal(whenLabel('2026-12-11', '09:00', 'en', NOW), 'Fri, Dec 11 9:00 AM');
});

test('explicitTime is false when only a day was named', () => {
  assert.equal(parseWhen('remind me Friday to call', NOW).explicitTime, false);
  assert.equal(parseWhen('remind me at 3 to call', NOW).explicitTime, true);
  assert.equal(parseWhen('30분 뒤 알려 줘', NOW).explicitTime, true);
});
