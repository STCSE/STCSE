export const sectionNames = {
  events: '학생회 행사',
  life: '대학 생활',
  tips: '꿀팁 게시판',
  clubs: '과동아리',
};

export const groups = {
  events: '즐거운 학생회 주관 행사',
  life: '슬기로운 서울과기대 생활',
  tips: '선배가 알려주는 꿀팁 게시판',
  clubs: '컴퓨터공학과 동아리(과동아리)',
};

export const widgets = {
  welcome: '인사말',
  school: '학교 링크',
  council: '학생회 링크',
  registration: '수강신청 안내',
  faq: '자주 묻는 질문',
  calendar: '일정 한 눈에 보기',
  ...groups,
  history: '가이드북 하단 문구',
};

export const folds = {
  school: '학교 링크',
  council: '학생회 링크',
  calendar: '중요 일정',
};

function validateWidgets(value, mobile) {
  if (!Array.isArray(value)) throw new Error('위젯 구성이 올바르지 않아요.');
  const seen = new Set();
  const entries = value.map(({id, width, visible, expanded = false}) => {
    if (!Object.hasOwn(widgets, id) || seen.has(id) || typeof visible !== 'boolean') {
      throw new Error('위젯 설정을 확인해 주세요.');
    }
    seen.add(id);
    if (mobile) {
      if (typeof expanded !== 'boolean') throw new Error('모바일 펼침 설정을 확인해 주세요.');
      return Object.hasOwn(folds, id) ? {id, visible, expanded} : {id, visible};
    }
    if (!['quarter','third','half','full'].includes(width)) throw new Error('PC 위젯 너비를 확인해 주세요.');
    return {id, width, visible};
  });
  if (seen.size !== Object.keys(widgets).length) throw new Error('누락된 위젯이 있어요. 배치 파일을 확인해 주세요.');
  return entries;
}

export function validateLayout(value) {
  // Older releases stored a single list shared by both screens.
  const {desktop, mobile} = Array.isArray(value) ? {desktop: value, mobile: value} : value;
  return {desktop: validateWidgets(desktop, false), mobile: validateWidgets(mobile, true)};
}

// Render each widget once. Keep visible mobile neighbours adjacent for the section dividers.
export function homeWidgets(layout, credit) {
  const show = item => item.visible && (item.id !== 'history' || credit);
  const desktop = layout.desktop.filter(show);
  const mobile = layout.mobile.filter(show);
  const ids = new Set([...mobile, ...desktop].map(item => item.id));
  return [...ids].map(id => {
    const order = desktop.findIndex(item => item.id === id);
    const phone = mobile.find(item => item.id === id);
    const visibility = !phone ? 'desktop-only' : order < 0 ? 'mobile-only' : '';
    return {id, order, width: desktop[order]?.width, visibility, expanded: phone?.expanded ?? false};
  });
}
