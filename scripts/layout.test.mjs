import test from 'node:test';
import assert from 'node:assert/strict';
import {homeWidgets, validateLayout, widgets} from '../src/data/layout.mjs';

const legacy = Object.keys(widgets).map(id => ({id, width: 'third', visible: true}));

test('단일 설정을 독립적인 두 화면으로 변환하고 모바일 토글은 기본으로 접는다', () => {
  const config = validateLayout(legacy);
  assert.deepEqual(config.desktop, legacy);
  assert.deepEqual(config.mobile.filter(row => row.expanded === false).map(row => row.id), ['school','council','calendar']);
  config.mobile[0].visible = false;
  assert.equal(config.desktop[0].visible, true);
  assert.deepEqual(validateLayout(config), config);
});

test('두 화면의 순서와 표시 여부를 독립적으로 유지하고 각 위젯은 한 번만 출력한다', () => {
  const config = validateLayout(legacy);
  const get = (screen, id) => config[screen].find(row => row.id === id);
  get('desktop', 'calendar').visible = false;
  get('mobile', 'school').visible = false;
  get('mobile', 'calendar').expanded = true;
  get('desktop', 'clubs').visible = get('mobile', 'clubs').visible = false;
  config.desktop.reverse();
  const rows = homeWidgets(validateLayout(config), '');
  assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  assert.ok(!rows.some(row => ['clubs', 'history'].includes(row.id)));
  assert.equal(rows.find(row => row.id === 'calendar').expanded, true);
  assert.deepEqual(rows.filter(row => row.visibility !== 'desktop-only').map(row => row.id),
    config.mobile.filter(row => row.visible && row.id !== 'history').map(row => row.id));
  assert.deepEqual(rows.filter(row => row.visibility !== 'mobile-only').sort((a,b) => a.order - b.order).map(row => row.id),
    config.desktop.filter(row => row.visible && row.id !== 'history').map(row => row.id));
});

test('중복 위젯, 잘못된 PC 너비와 모바일 펼침 설정은 저장하지 않는다', () => {
  const {desktop, mobile} = validateLayout(legacy);
  assert.throws(() => validateLayout({desktop, mobile: [...mobile, mobile[0]]}));
  assert.throws(() => validateLayout({desktop: mobile, mobile}));
  assert.throws(() => validateLayout({desktop, mobile: mobile.map(row => ({...row, expanded:'false'}))}));
});
