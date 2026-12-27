import { folds, validateLayout, widgets } from '../data/layout.mjs';

type WidgetId = keyof typeof widgets;
type Device = 'desktop' | 'mobile';
type Widget = {id: WidgetId; visible: boolean; width?: 'quarter' | 'third' | 'half' | 'full'; expanded?: boolean};
type Layouts = Record<Device, Widget[]>;
type FileData = {content: string; sha: string};
type Repository = {default_branch: string; permissions?: {push?: boolean}};

const root = document.querySelector<HTMLElement>('#admin')!;
const repository = root.dataset.repository ?? '';
const login = document.querySelector<HTMLElement>('#login')!;
const editor = document.querySelector<HTMLElement>('#editor')!;
const loginForm = document.querySelector<HTMLFormElement>('#login-form')!;
const layoutForm = document.querySelector<HTMLFormElement>('#layout-form')!;
const input = document.querySelector<HTMLInputElement>('#access-token')!;
const logout = document.querySelector<HTMLButtonElement>('#logout')!;
const list = document.querySelector<HTMLUListElement>('#widget-list')!;
const preview = document.querySelector<HTMLElement>('#layout-preview')!;
const status = document.querySelector<HTMLOutputElement>('#status')!;
const accountLabel = document.querySelector<HTMLElement>('#account')!;
const repoPath = '/repos/' + repository.split('/').map(encodeURIComponent).join('/');
const layoutPath = repoPath + '/contents/src/data/layout.json';

const devices = layoutForm.querySelectorAll<HTMLButtonElement>('[data-device]');
const deviceGuide = document.querySelector<HTMLElement>('#device-guide')!;
const previewTitle = document.querySelector<HTMLElement>('#preview-title')!;
let session: {token: string; branch: string; sha: string} | undefined;
let layouts: Layouts = {desktop: [], mobile: []};
let device: Device = 'desktop';
let saving = false;

function tell(message: string, error = false) {
  status.textContent = message;
  status.dataset.error = String(error);
}

class ApiError extends Error {
  status: number;
  constructor(status: number) {
    super(status === 401 ? 'GitHub 토큰이 유효하지 않거나 만료됐어요.' :
      status === 403 ? 'GitHub에서 권한을 거부했어요. 토큰의 저장소와 쓰기 권한을 확인해 주세요.' :
      status === 404 ? '저장소나 배치 파일에 접근할 수 없어요. 토큰의 저장소 범위를 확인해 주세요.' :
      'GitHub 요청에 실패했어요. 잠시 후 다시 시도해 주세요.');
    this.status = status;
  }
}

async function github<T>(path: string, token: string, body?: object): Promise<T> {
  const response = await fetch('https://api.github.com' + path, {
    method: body ? 'PUT' : 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      ...(body && {'Content-Type': 'application/json'}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    redirect: 'error',
  });
  if (!response.ok) throw new ApiError(response.status);
  return response.json();
}

function renderPreview() {
  preview.replaceChildren(...layouts[device].filter(widget => widget.visible).map(widget => {
    const tile = document.createElement('span');
    tile.className = widget.width ?? 'full';
    tile.textContent = widgets[widget.id];
    if (widget.expanded !== undefined) {
      const hint = document.createElement('small');
      hint.textContent = (widget.id === 'calendar' ? '중요 일정 ' : '') + (widget.expanded ? '펼침' : '접힘');
      tile.append(hint);
    }
    return tile;
  }));
}

function renderList(focusIndex?: number, focusDirection?: string) {
  const layout = layouts[device];
  const screen = device === 'desktop' ? 'PC' : '모바일';
  for (const button of devices) {
    button.disabled = saving;
    button.setAttribute('aria-pressed', String(button.dataset.device === device));
  }
  deviceGuide.textContent = device === 'desktop'
    ? '화살표로 순서를 바꾸고 각 위젯의 너비와 표시 여부를 정해요.'
    : '모바일은 한 열로 보여요. 순서와 표시 여부를 바꾸고, 링크 목록과 중요 일정을 처음에 접을지 펼칠지 정해요.';
  preview.dataset.device = device;
  previewTitle.textContent = screen + ' 배치 미리보기';
  list.setAttribute('aria-label', screen + ' 위젯 순서');
  list.replaceChildren();
  layout.forEach((widget, index) => {
    const row = document.createElement('li');
    row.className = 'admin-row';
    const name = document.createElement('strong');
    name.textContent = widgets[widget.id];
    row.append(name);

    for (const [label, delta, arrow] of [['위로', -1, '↑'], ['아래로', 1, '↓']] as const) {
      const move = document.createElement('button');
      move.type = 'button';
      move.className = 'button quiet';
      move.textContent = arrow;
      move.setAttribute('aria-label', `${name.textContent} ${label} 이동`);
      const destination = index + delta;
      move.disabled = saving || destination < 0 || destination >= layout.length;
      move.addEventListener('click', () => {
        [layout[index], layout[destination]] = [layout[destination], layout[index]];
        renderList(destination, label);
      });
      row.append(move);
      if (focusIndex === index && focusDirection === label && !move.disabled) queueMicrotask(() => move.focus());
    }

    const options = document.createElement('div');
    if (widget.width) {
      const size = document.createElement('select');
      size.setAttribute('aria-label', name.textContent + ' 너비');
      size.add(new Option('전체 너비', 'full'));
      size.add(new Option('절반 너비', 'half'));
      size.add(new Option('1/3 너비', 'third'));
      size.add(new Option('1/4 너비', 'quarter'));
      size.value = widget.width;
      size.disabled = saving;
      size.addEventListener('change', () => {
        widget.width = size.value as Widget['width'];
        renderPreview();
      });
      options.append(size);
    } else if (widget.expanded !== undefined) {
      const fold = document.createElement('select');
      fold.setAttribute('aria-label', folds[widget.id as keyof typeof folds] + ' 기본 상태');
      const prefix = widget.id === 'calendar' ? '중요 일정 ' : '';
      fold.add(new Option(prefix + '접힘', 'false'));
      fold.add(new Option(prefix + '펼침', 'true'));
      fold.value = String(widget.expanded);
      fold.disabled = saving;
      fold.addEventListener('change', () => {
        widget.expanded = fold.value === 'true';
        renderPreview();
      });
      options.append(fold);
    }
    row.append(options);

    const label = document.createElement('label');
    const visible = document.createElement('input');
    visible.type = 'checkbox';
    visible.checked = widget.visible;
    visible.disabled = saving;
    visible.setAttribute('aria-label', name.textContent + ' 표시');
    visible.addEventListener('change', () => {
      widget.visible = visible.checked;
      renderPreview();
    });
    label.append(visible, '표시');
    row.append(label);
    list.append(row);
    if (focusIndex === index && !row.querySelector('button:focus')) {
      queueMicrotask(() => {
        if (!row.contains(document.activeElement)) row.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
      });
    }
  });
  renderPreview();
}

for (const button of devices) {
  button.addEventListener('click', () => {
    if (saving || device === button.dataset.device) return;
    device = button.dataset.device as Device;
    renderList();
  });
}

function closeSession() {
  session = undefined;
  layouts = {desktop: [], mobile: []};
  list.replaceChildren();
  preview.replaceChildren();
  editor.hidden = true;
  login.hidden = false;
  input.value = '';
  input.focus();
}

if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) {
  loginForm.hidden = true;
  tell('배포용 GitHub 저장소를 연결하면 관리자 로그인을 사용할 수 있어요.');
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  const candidate = input.value.trim();
  input.value = '';
  if (!/^github_pat_[A-Za-z0-9_]+$/.test(candidate)) {
    tell('GitHub의 Fine-grained personal access token을 입력해 주세요.', true);
    return;
  }
  const submit = loginForm.querySelector<HTMLButtonElement>('button')!;
  submit.disabled = true;
  input.disabled = true;
  tell('GitHub 계정과 저장소 권한을 확인하는 중이에요.');
  try {
    const [user, repo] = await Promise.all([
      github<{login: string}>('/user', candidate),
      github<Repository>(repoPath, candidate),
    ]);
    if (!repo.permissions?.push) throw new Error('이 저장소에 쓰기 권한이 있는 계정으로 로그인해 주세요.');
    const file = await github<FileData>(layoutPath + '?ref=' + encodeURIComponent(repo.default_branch), candidate);
    const raw = new TextDecoder().decode(Uint8Array.from(atob(file.content), char => char.charCodeAt(0)));
    layouts = validateLayout(JSON.parse(raw)) as Layouts;
    device = matchMedia('(max-width: 670px)').matches ? 'mobile' : 'desktop';
    session = {token: candidate, branch: repo.default_branch, sha: file.sha};
    accountLabel.textContent = '@' + user.login;
    renderList();
    login.hidden = true;
    editor.hidden = false;
    logout.focus();
    tell('로그인했어요.');
  } catch (error) {
    tell(error instanceof Error ? error.message : '로그인에 실패했어요.', true);
  } finally {
    submit.disabled = false;
    input.disabled = false;
  }
});

logout.addEventListener('click', () => {
  closeSession();
  tell('로그아웃했어요.');
});

layoutForm.addEventListener('submit', async event => {
  event.preventDefault();
  const current = session;
  if (!current || saving) return;
  const submit = layoutForm.querySelector<HTMLButtonElement>('[type=submit]')!;
  saving = true;
  submit.disabled = true;
  logout.disabled = true;
  renderList();
  tell('위젯 배치를 저장하는 중이에요.');
  try {
    const json = JSON.stringify(validateLayout(layouts), null, 2) + '\n';
    const content = btoa(Array.from(new TextEncoder().encode(json), byte => String.fromCharCode(byte)).join(''));
    const result = await github<{content: {sha: string}}>(layoutPath, current.token, {
      message: 'Update guidebook widget layout',
      content,
      branch: current.branch,
      sha: current.sha,
    });
    current.sha = result.content.sha;
    tell('저장했어요. GitHub Actions 배포가 완료되면 사이트에 반영돼요.');
  } catch (error) {
    if (error instanceof ApiError && (error.status === 409 || error.status === 422)) {
      tell('다른 변경과 충돌했거나 보호된 브랜치예요. 배치를 다시 불러오려면 로그아웃 후 로그인해 주세요.', true);
    } else if (error instanceof ApiError && error.status === 401) {
      closeSession();
      tell(error.message, true);
    } else {
      tell(error instanceof Error ? error.message : '배치 저장에 실패했어요.', true);
    }
  } finally {
    saving = false;
    submit.disabled = false;
    logout.disabled = false;
    if (session) {
      renderList();
      submit.focus();
    }
  }
});

window.addEventListener('pagehide', () => {
  if (session) closeSession();
  input.value = '';
});
