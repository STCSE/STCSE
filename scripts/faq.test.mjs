import test from 'node:test';
import assert from 'node:assert/strict';
import { readFaq, dateLabel } from './faq.mjs';

const heading = {type:'heading_2', heading_2:{}, title:'입학 준비'};
const question = {type:'toggle', id:'aa-bb', title:'⭐ 맥북도 괜찮나요?', children:['네!']};
const parse = blocks => readFaq(blocks, block => block.title, async children => children.join(''));

test('FAQ는 분류와 토글 순서를 유지하고 홈 별표를 질문에서 제거한다', async () => {
  const rows = await parse([heading, question, {...heading, title:'학교생활'}, {...question,id:'c',title:'학식은?'}]);
  assert.deepEqual(rows[0], {id:'q-aabb',category:'입학 준비',question:'맥북도 괜찮나요?',featured:true,html:'네!'});
  assert.equal(rows[1].category,'학교생활');
  assert.equal(rows[1].featured,false);
});
test('원문이 비었거나 답변이 없는 토글은 게시하지 않는다', async () => {
  await assert.rejects(parse([heading]));
  await assert.rejects(parse([heading, {...question,children:[]}]));
});
test('노션 날짜 범위는 월이 바뀌는 경우에도 마지막 날을 표시한다', () => {
  assert.equal(dateLabel({start:'2027-02-17',end:'2027-02-19'}),'2월 17일~19일');
  assert.equal(dateLabel({start:'2027-02-28',end:'2027-03-02'}),'2월 28일~3월 2일');
});
