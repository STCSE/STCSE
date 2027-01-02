// Keep day-only Notion ranges readable in Korean, including the end date.
export function dateLabel({start, end}) {
  if (!/^\d{4}-\d\d-\d\d$/.test(start) || (end && end.length !== 10)) return;
  const day = date => Number(date.slice(8)) + '일';
  const label = date => Number(date.slice(5,7)) + '월 ' + day(date);
  if (!end || start === end) return label(start);
  if (start.slice(0,4) !== end.slice(0,4)) return start + ' ~ ' + end;
  return label(start) + '~' + (start.slice(0,7) === end.slice(0,7) ? day(end) : label(end));
}

export async function readFaq(blocks, text, render) {
  const items = [];
  let category = '';
  for (const block of blocks) {
    if (block.type.startsWith('heading_') && !block[block.type].is_toggleable) {
      category = text(block);
      continue;
    }
    if (block.type !== 'toggle' && !block[block.type]?.is_toggleable) continue;
    const title = text(block);
    const question = title.replace(/^⭐️?\s*/u,'');
    const html = await render(block.children);
    if (!category || !question || !html) throw new Error('FAQ의 분류, 질문, 답변을 확인해 주세요.');
    items.push({id:'q-' + block.id.replaceAll('-',''), category, question, featured:question !== title, html});
  }
  if (!items.length) throw new Error('노션 FAQ에 질문 토글이 없어요.');
  return items;
}
