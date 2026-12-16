import { Studio } from './studio.js';

const KIND_META = {
  whiteboard: { label: 'Whiteboard', icon: '🖍️', strip: 'strip-whiteboard' },
  graph: { label: 'Graph Calculator', icon: '📈', strip: 'strip-graph' },
  squared: { label: 'Squared Page (Kockás)', icon: '▦', strip: 'strip-squared' },
  lined: { label: 'Lined Page (Vonalas)', icon: '☰', strip: 'strip-lined' },
  blank: { label: 'Blank Page (Sima)', icon: '📄', strip: 'strip-blank' }
};

const state = {
  userId: localStorage.getItem('chatnlg_user_id') || 'u-njanos',
  data: null,
  view: 'teams',
  selectedTeamId: null,
  teamTab: 'posts',
  selectedChatId: null,
  chatFilter: 'all',
  showHiddenTeams: false,
  history: [],
  historyIdx: -1
};

const mainEl = document.getElementById('main-content');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalCard = document.getElementById('modal-card');
const searchInput = document.getElementById('global-search');
const searchDropdown = document.getElementById('search-dropdown');

function toast(msg, isError = false) {
  const box = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${isError ? 'error' : ''}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const payload = await res.json();
  if (!res.ok) throw new Error(payload.error || 'Request failed');
  return payload;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function findUser(id) {
  return state.data?.users.find((u) => u.id === id) || {
    id,
    name: 'Unknown',
    email: 'unknown@nlgbp.hu',
    role: 'student',
    initials: '??',
    color: '#6b7280'
  };
}

function findSheet(id) {
  return state.data?.sheets.find((s) => s.id === id) || null;
}

const studio = new Studio({
  toast,
  onSave: async (sheet) => {
    try {
      const { sheet: saved } = await api('/api/sheets', {
        method: 'POST',
        body: JSON.stringify({
          ...sheet,
          authorId: state.data.currentUser.id
        })
      });
      await refreshData();
      return saved;
    } catch (err) {
      toast(err.message, true);
      return null;
    }
  },
  onPublish: (sheet) => openPublishModal(sheet),
  onClone: async (sheet) => {
    try {
      const { sheet: copy } = await api('/api/sheets/clone', {
        method: 'POST',
        body: JSON.stringify({
          sheetId: sheet.id,
          userId: state.data.currentUser.id
        })
      });
      await refreshData();
      toast('Personal copy created in your Boards!');
      return copy;
    } catch (err) {
      toast(err.message, true);
      return null;
    }
  }
});

async function refreshData() {
  state.data = await api(`/api/bootstrap?userId=${encodeURIComponent(state.userId)}`);
  if (!state.data.currentUser) {
    state.userId = 'u-njanos';
    localStorage.setItem('chatnlg_user_id', state.userId);
    state.data = await api(`/api/bootstrap?userId=${encodeURIComponent(state.userId)}`);
  }
  renderTopUser();
  renderCurrentView();
}

function renderTopUser() {
  const u = state.data.currentUser;
  const av = document.getElementById('current-avatar');
  av.textContent = u.initials;
  av.style.background = u.color;
  document.getElementById('current-name').textContent = u.name;
  document.getElementById('current-role-badge').textContent =
    u.role === 'teacher' ? `Teacher · ${u.email}` : `Student · ${u.classGroup}`;
}

function navigate(view, opts = {}, pushHistory = true) {
  state.view = view;
  if (opts.teamId !== undefined) state.selectedTeamId = opts.teamId;
  if (opts.teamTab !== undefined) state.teamTab = opts.teamTab;
  if (opts.chatId !== undefined) state.selectedChatId = opts.chatId;

  if (pushHistory) {
    state.history = state.history.slice(0, state.historyIdx + 1);
    state.history.push({
      view: state.view,
      selectedTeamId: state.selectedTeamId,
      teamTab: state.teamTab,
      selectedChatId: state.selectedChatId
    });
    state.historyIdx = state.history.length - 1;
  }

  document.getElementById('btn-back').disabled = state.historyIdx <= 0;
  document.getElementById('btn-fwd').disabled = state.historyIdx >= state.history.length - 1;

  document.querySelectorAll('.rail-btn[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });

  renderCurrentView();
}

function renderCurrentView() {
  if (!state.data) return;
  if (state.view === 'teams') {
    if (state.selectedTeamId) renderTeamDetail();
    else renderTeamsGrid();
  } else if (state.view === 'chat') {
    renderChatView();
  } else if (state.view === 'sheets') {
    renderSheetsHub();
  } else if (state.view === 'directory') {
    renderDirectoryView();
  } else if (state.view === 'activity') {
    renderActivityView();
  }
}

/* ---------------- TEAMS GRID (Subjects for Students, Classes for Teachers) ---------------- */
function renderTeamsGrid() {
  const user = state.data.currentUser;
  const isTeacher = user.role === 'teacher';
  const myTeams = state.data.teams;

  const visibleTeams = myTeams.filter((t) => !(t.hiddenBy || []).includes(user.id));
  const hiddenTeams = myTeams.filter((t) => (t.hiddenBy || []).includes(user.id));

  let bodyHtml = '';
  if (isTeacher) {
    // Teacher view: sorted & grouped by classes
    const groups = new Map();
    const sorted = [...visibleTeams].sort((a, b) => a.classGroup.localeCompare(b.classGroup) || a.name.localeCompare(b.name));
    for (const t of sorted) {
      if (!groups.has(t.classGroup)) groups.set(t.classGroup, []);
      groups.get(t.classGroup).push(t);
    }
    if (groups.size === 0) {
      bodyHtml = `<div class="empty-state">No active teams yet. Click "Join or create team" to add a class.</div>`;
    } else {
      for (const [cls, list] of groups.entries()) {
        bodyHtml += `
          <div class="section-toggle" style="cursor:default">
            <span>▾ Class ${escapeHtml(cls)}</span>
            <span class="pill pill-teacher">${list.length} team${list.length > 1 ? 's' : ''}</span>
          </div>
          <div class="teams-grid">${list.map((t) => renderTeamCard(t)).join('')}</div>
        `;
      }
    }
  } else {
    // Student view: sorted by subjects (Tanórák)
    const sorted = [...visibleTeams].sort((a, b) => a.subject.localeCompare(b.subject));
    bodyHtml = `
      <div class="section-toggle" style="cursor:default">
        <span>▾ Tanórák · Sorted by Subjects</span>
        <span class="pill pill-student">${sorted.length} subjects</span>
      </div>
      <div class="teams-grid">${sorted.map((t) => renderTeamCard(t)).join('')}</div>
    `;
  }

  if (hiddenTeams.length > 0) {
    bodyHtml += `
      <button id="toggle-hidden-btn" class="section-toggle">
        <span>${state.showHiddenTeams ? '▾' : '›'} Rejtett / Hidden (${hiddenTeams.length})</span>
      </button>
      ${state.showHiddenTeams ? `<div class="teams-grid">${hiddenTeams.map((t) => renderTeamCard(t, true)).join('')}</div>` : ''}
    `;
  }

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Csapatok · Teams</h1>
        <div class="view-subtitle">
          ${isTeacher
            ? `Teacher view (${escapeHtml(user.name)}) — Teams organized by classes`
            : `Student view (${escapeHtml(user.name)} · ${escapeHtml(user.classGroup)}) — Teams sorted by subjects`}
        </div>
      </div>
      <div class="header-actions">
        ${isTeacher ? `<button id="btn-quick-board" class="btn btn-secondary">✏️ Open Whiteboard / Graph</button>` : ''}
        <button id="btn-join-create-team" class="btn btn-secondary">👥 Join or create team</button>
      </div>
    </div>
    <div class="scroll-pane">${bodyHtml}</div>
  `;

  document.getElementById('btn-join-create-team').addEventListener('click', openTeamJoinCreateModal);
  document.getElementById('btn-quick-board')?.addEventListener('click', () => studio.open('whiteboard', user));
  document.getElementById('toggle-hidden-btn')?.addEventListener('click', () => {
    state.showHiddenTeams = !state.showHiddenTeams;
    renderTeamsGrid();
  });

  mainEl.querySelectorAll('.team-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.team-more-btn')) return;
      navigate('teams', { teamId: card.dataset.teamId, teamTab: 'posts' });
    });
  });

  mainEl.querySelectorAll('.team-more-btn').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await api('/api/teams/hide', {
        method: 'POST',
        body: JSON.stringify({ teamId: btn.dataset.teamId, userId: user.id })
      });
      await refreshData();
    });
  });
}

function renderTeamCard(team, isHidden = false) {
  const postsCount = state.data.posts.filter((p) => p.teamId === team.id).length;
  const sheetsCount = state.data.sheets.filter((s) => s.teamId === team.id && s.published).length;
  return `
    <div class="team-card" data-team-id="${team.id}">
      <div class="team-card-top">
        <div class="team-badge" style="background:${team.badgeBg}">${escapeHtml(team.badge)}</div>
        <div class="team-card-info">
          <div class="team-card-title">${escapeHtml(team.name)}</div>
          <div class="team-card-sub">${escapeHtml(team.subject)} · ${escapeHtml(team.classGroup)}</div>
        </div>
        <button class="team-more-btn" data-team-id="${team.id}" title="${isHidden ? 'Unhide team' : 'Hide team'}">
          ${isHidden ? '👁' : '⋯'}
        </button>
      </div>
      <div class="team-card-footer">
        <div class="team-quick-icons">
          <span title="Posts">💬 ${postsCount}</span>
          <span title="Whiteboards & Sheets">📐 ${sheetsCount}</span>
          <span title="Members">👥 ${team.memberIds.length}</span>
        </div>
        <span style="font-size:11px; color:var(--text-muted)">Open ›</span>
      </div>
    </div>
  `;
}

/* ---------------- TEAM DETAIL (Posts, Sheets & Boards, Members) ---------------- */
function renderTeamDetail() {
  const team = state.data.teams.find((t) => t.id === state.selectedTeamId);
  if (!team) {
    state.selectedTeamId = null;
    renderTeamsGrid();
    return;
  }

  const user = state.data.currentUser;
  const teacher = findUser(team.teacherId);
  const teamPosts = state.data.posts.filter((p) => p.teamId === team.id);
  const teamSheets = state.data.sheets.filter((s) => s.teamId === team.id && s.published);

  let tabContent = '';
  if (state.teamTab === 'posts') {
    const teacherSheets = state.data.sheets.filter((s) => s.authorId === user.id || (s.teamId === team.id && s.published));
    tabContent = `
      <div class="posts-feed">
        <div class="composer-card">
          <input id="post-title-input" type="text" placeholder="Announcement / Post subject (optional)..." />
          <textarea id="post-body-input" rows="2" placeholder="Start a new post in ${escapeHtml(team.name)}..."></textarea>
          <div class="composer-footer">
            <div style="display:flex; gap:8px; align-items:center; flex:1; min-width:220px;">
              <select id="post-attach-sheet" style="max-width:280px;">
                <option value="">Attach a sheet / whiteboard (optional)...</option>
                ${teacherSheets.map((s) => `<option value="${s.id}">${escapeHtml(s.title)} (${KIND_META[s.kind]?.label || s.kind})</option>`).join('')}
              </select>
              ${user.role === 'teacher' ? `<button id="btn-inline-new-sheet" class="btn btn-sm btn-secondary">+ Create Board/Sheet</button>` : ''}
            </div>
            <button id="btn-submit-post" class="btn btn-primary">Post</button>
          </div>
        </div>

        ${teamPosts.length === 0
          ? `<div class="empty-state">No posts in this team yet. Start the conversation above!</div>`
          : teamPosts.map((p) => renderPostCard(p)).join('')}
      </div>
    `;
  } else if (state.teamTab === 'sheets') {
    tabContent = `
      <div style="max-width:1040px; margin:0 auto;">
        ${user.role === 'teacher' ? `
          <div class="composer-card" style="margin-bottom:18px;">
            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
              <div>
                <strong>Teacher Classroom Studio</strong>
                <div class="view-subtitle">Create a Whiteboard, Graph Calculation, Blank, Lined, or Squared page and post it for ${escapeHtml(team.classGroup)} students.</div>
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button class="btn btn-sm btn-primary new-sheet-kind" data-kind="whiteboard">🖍️ Whiteboard</button>
                <button class="btn btn-sm btn-primary new-sheet-kind" data-kind="graph">📈 Graph Calc</button>
                <button class="btn btn-sm btn-secondary new-sheet-kind" data-kind="squared">▦ Squared</button>
                <button class="btn btn-sm btn-secondary new-sheet-kind" data-kind="lined">☰ Lined</button>
                <button class="btn btn-sm btn-secondary new-sheet-kind" data-kind="blank">📄 Blank</button>
              </div>
            </div>
          </div>
        ` : `
          <div style="margin-bottom:14px; color:var(--text-secondary); font-size:13px;">
            Click any sheet below to open your teacher's Whiteboard, Graph Calculation, or Notebook Page. You can also make your own copy to take notes!
          </div>
        `}
        ${teamSheets.length === 0
          ? `<div class="empty-state">No sheets published to this team yet.</div>`
          : `<div class="cards-grid">${teamSheets.map((s) => renderSheetCard(s)).join('')}</div>`}
      </div>
    `;
  } else {
    const members = team.memberIds.map((id) => findUser(id));
    tabContent = `
      <div class="cards-grid" style="max-width:960px; margin:0 auto;">
        ${members.map((m) => `
          <div class="person-card">
            <div style="display:flex; align-items:center; gap:12px;">
              <div class="avatar lg" style="background:${m.color}">${escapeHtml(m.initials)}</div>
              <div>
                <div style="font-weight:700">${escapeHtml(m.name)}</div>
                <div style="font-size:12px; color:var(--accent-bright)">${escapeHtml(m.email)}</div>
                <div style="margin-top:4px;">
                  <span class="pill ${m.role === 'teacher' ? 'pill-teacher' : 'pill-student'}">
                    ${m.role === 'teacher' ? 'Teacher' : `Student · ${escapeHtml(m.classGroup)}`}
                  </span>
                </div>
              </div>
            </div>
            ${m.id !== user.id ? `<button class="btn btn-sm btn-secondary msg-person-btn" data-user-id="${m.id}">💬 Message ${escapeHtml(m.name.split(' ')[0])}</button>` : ''}
          </div>
        `).join('')}
      </div>
    `;
  }

  mainEl.innerHTML = `
    <div class="team-detail-layout">
      <aside class="team-sidebar">
        <button id="btn-all-teams" class="btn btn-sm btn-ghost" style="justify-content:flex-start;">‹ All teams</button>
        <div class="team-sidebar-head">
          <div class="team-badge" style="width:42px; height:42px; font-size:14px; background:${team.badgeBg}">${escapeHtml(team.badge)}</div>
          <div style="min-width:0;">
            <div style="font-weight:700; font-size:13px;">${escapeHtml(team.name)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(teacher.name)}</div>
          </div>
        </div>
        <div style="font-size:11px; color:var(--text-muted); padding:0 4px;">CHANNELS</div>
        <button class="channel-btn ${state.teamTab === 'posts' ? 'active' : ''}" data-tab="posts">
          <span># Általános / General</span>
          <span class="pill">${teamPosts.length}</span>
        </button>
        <button class="channel-btn ${state.teamTab === 'sheets' ? 'active' : ''}" data-tab="sheets">
          <span>📐 Sheets & Whiteboard</span>
          <span class="pill">${teamSheets.length}</span>
        </button>
        <button class="channel-btn ${state.teamTab === 'members' ? 'active' : ''}" data-tab="members">
          <span>👥 Members</span>
          <span class="pill">${team.memberIds.length}</span>
        </button>
        <div style="margin-top:auto; font-size:11px; color:var(--text-muted); line-height:1.4; padding:6px;">
          ${escapeHtml(team.description || '')}
        </div>
      </aside>

      <div class="team-main">
        <div class="tab-strip">
          <button class="tab-btn ${state.teamTab === 'posts' ? 'active' : ''}" data-tab="posts">Posts</button>
          <button class="tab-btn ${state.teamTab === 'sheets' ? 'active' : ''}" data-tab="sheets">Sheets & Whiteboard (${teamSheets.length})</button>
          <button class="tab-btn ${state.teamTab === 'members' ? 'active' : ''}" data-tab="members">Members (${team.memberIds.length})</button>
        </div>
        <div class="scroll-pane">${tabContent}</div>
      </div>
    </div>
  `;

  document.getElementById('btn-all-teams').addEventListener('click', () => {
    navigate('teams', { teamId: null });
  });

  mainEl.querySelectorAll('[data-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      state.teamTab = el.dataset.tab;
      renderTeamDetail();
    });
  });

  document.getElementById('btn-inline-new-sheet')?.addEventListener('click', () => {
    studio.open('whiteboard', user);
  });

  document.getElementById('btn-submit-post')?.addEventListener('click', async () => {
    const title = document.getElementById('post-title-input').value;
    const body = document.getElementById('post-body-input').value;
    const sheetId = document.getElementById('post-attach-sheet').value || null;
    try {
      await api('/api/posts', {
        method: 'POST',
        body: JSON.stringify({ teamId: team.id, authorId: user.id, title, body, sheetId })
      });
      await refreshData();
      toast('Post published');
    } catch (err) {
      toast(err.message, true);
    }
  });

  mainEl.querySelectorAll('.new-sheet-kind').forEach((btn) => {
    btn.addEventListener('click', () => studio.open(btn.dataset.kind, user));
  });

  bindPostInteractions();
  bindSheetCards();
  mainEl.querySelectorAll('.msg-person-btn').forEach((btn) => {
    btn.addEventListener('click', () => startChatWith({ targetUserId: btn.dataset.userId }));
  });
}

function renderPostCard(post) {
  const author = findUser(post.authorId);
  const sheet = post.sheetId ? findSheet(post.sheetId) : null;
  const userId = state.data.currentUser.id;
  const emojis = ['👍', '❤️', '🎉', '🤔'];

  return `
    <article class="post-card" data-post-id="${post.id}">
      <div class="post-head">
        <div class="post-author">
          <div class="avatar" style="background:${author.color}">${escapeHtml(author.initials)}</div>
          <div>
            <div class="post-author-name">
              ${escapeHtml(author.name)}
              <span class="pill ${author.role === 'teacher' ? 'pill-teacher' : 'pill-student'}" style="margin-left:6px;">
                ${author.role === 'teacher' ? 'Teacher' : author.classGroup}
              </span>
            </div>
            <div class="post-time">${escapeHtml(author.email)} · ${formatDateTime(post.createdAt)}</div>
          </div>
        </div>
      </div>

      ${post.title ? `<h3 class="post-title">${escapeHtml(post.title)}</h3>` : ''}
      ${post.body ? `<div class="post-body">${escapeHtml(post.body)}</div>` : ''}

      ${sheet ? `
        <div class="sheet-attachment-card open-sheet-btn" data-sheet-id="${sheet.id}">
          <div style="display:flex; align-items:center; gap:12px;">
            <span style="font-size:22px;">${KIND_META[sheet.kind]?.icon || '📄'}</span>
            <div>
              <div style="font-weight:700;">${escapeHtml(sheet.title)}</div>
              <div style="font-size:12px; color:var(--text-muted);">
                ${KIND_META[sheet.kind]?.label || sheet.kind} · ${sheet.pages.length} page${sheet.pages.length > 1 ? 's' : ''} · Click to open
              </div>
            </div>
          </div>
          <button class="btn btn-sm btn-primary">Open Sheet</button>
        </div>
      ` : ''}

      <div class="post-reactions">
        ${emojis.map((em) => {
          const list = post.reactions?.[em] || [];
          const reacted = list.includes(userId);
          return `<button class="react-btn ${reacted ? 'reacted' : ''}" data-post-id="${post.id}" data-emoji="${em}">${em} ${list.length || ''}</button>`;
        }).join('')}
      </div>

      <div class="replies-list">
        ${(post.replies || []).map((r) => {
          const ru = findUser(r.authorId);
          return `
            <div class="reply-item">
              <div class="avatar sm" style="background:${ru.color}">${escapeHtml(ru.initials)}</div>
              <div style="flex:1;">
                <div style="font-size:12px;"><strong>${escapeHtml(ru.name)}</strong> <span style="color:var(--text-muted);">${formatTime(r.createdAt)}</span></div>
                <div style="font-size:13px; margin-top:2px;">${escapeHtml(r.body)}</div>
              </div>
            </div>
          `;
        }).join('')}

        <form class="reply-form" data-post-id="${post.id}">
          <input type="text" placeholder="Reply to thread..." />
          <button type="submit" class="btn btn-sm btn-secondary">Reply</button>
        </form>
      </div>
    </article>
  `;
}

function bindPostInteractions() {
  mainEl.querySelectorAll('.react-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api('/api/posts/react', {
        method: 'POST',
        body: JSON.stringify({
          postId: btn.dataset.postId,
          userId: state.data.currentUser.id,
          emoji: btn.dataset.emoji
        })
      });
      await refreshData();
    });
  });

  mainEl.querySelectorAll('.reply-form').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = form.querySelector('input');
      const body = input.value.trim();
      if (!body) return;
      await api('/api/posts/reply', {
        method: 'POST',
        body: JSON.stringify({
          postId: form.dataset.postId,
          authorId: state.data.currentUser.id,
          body
        })
      });
      await refreshData();
    });
  });

  mainEl.querySelectorAll('.open-sheet-btn').forEach((el) => {
    el.addEventListener('click', () => {
      const sheet = findSheet(el.dataset.sheetId);
      if (sheet) studio.open(sheet, state.data.currentUser);
    });
  });
}

/* ---------------- CHAT VIEW (Teachers & Students via @nlgbp.hu) ---------------- */
function renderChatView() {
  const user = state.data.currentUser;
  const chats = state.data.chats.map((c) => {
    const peerId = c.participantIds.find((id) => id !== user.id) || user.id;
    const peer = findUser(peerId);
    const last = c.messages[c.messages.length - 1];
    return { chat: c, peer, last };
  });

  const filtered = chats.filter(({ peer }) => {
    if (state.chatFilter === 'teachers') return peer.role === 'teacher';
    if (state.chatFilter === 'students') return peer.role === 'student';
    return true;
  }).sort((a, b) => (b.last?.createdAt || 0) - (a.last?.createdAt || 0));

  if (!state.selectedChatId && filtered.length > 0) {
    state.selectedChatId = filtered[0].chat.id;
  }

  const activeEntry = chats.find((c) => c.chat.id === state.selectedChatId) || null;

  mainEl.innerHTML = `
    <div class="chat-layout">
      <aside class="chat-list-pane">
        <div class="chat-list-head">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <strong style="font-size:16px;">Csevegés · Chat</strong>
            <button id="btn-new-chat" class="btn btn-sm btn-primary">+ New Chat</button>
          </div>
          <div class="filter-pills">
            <button class="filter-pill ${state.chatFilter === 'all' ? 'active' : ''}" data-filter="all">All</button>
            <button class="filter-pill ${state.chatFilter === 'teachers' ? 'active' : ''}" data-filter="teachers">Teachers</button>
            <button class="filter-pill ${state.chatFilter === 'students' ? 'active' : ''}" data-filter="students">Students</button>
          </div>
        </div>

        <div class="chat-list">
          ${filtered.length === 0
            ? `<div class="empty-state">No chats in this filter yet. Click "+ New Chat" to message via @nlgbp.hu email.</div>`
            : filtered.map(({ chat, peer, last }) => `
              <div class="chat-row ${chat.id === state.selectedChatId ? 'active' : ''}" data-chat-id="${chat.id}">
                <div class="avatar" style="background:${peer.color}">${escapeHtml(peer.initials)}</div>
                <div class="chat-row-body">
                  <div class="chat-row-name">
                    <span>${escapeHtml(peer.name)}</span>
                    <span class="pill ${peer.role === 'teacher' ? 'pill-teacher' : 'pill-student'}">${peer.role === 'teacher' ? 'Teacher' : peer.classGroup}</span>
                  </div>
                  <div class="chat-row-preview">
                    ${last ? escapeHtml(last.text || 'Attached sheet') : escapeHtml(peer.email)}
                  </div>
                </div>
              </div>
            `).join('')}
        </div>
      </aside>

      <section class="chat-thread-pane">
        ${activeEntry ? renderChatThread(activeEntry) : `<div class="empty-state">Select a conversation or start a new chat by @nlgbp.hu email.</div>`}
      </section>
    </div>
  `;

  document.getElementById('btn-new-chat').addEventListener('click', openNewChatModal);
  mainEl.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.chatFilter = btn.dataset.filter;
      renderChatView();
    });
  });

  mainEl.querySelectorAll('.chat-row').forEach((row) => {
    row.addEventListener('click', () => {
      state.selectedChatId = row.dataset.chatId;
      renderChatView();
    });
  });

  const msgForm = document.getElementById('chat-msg-form');
  if (msgForm) {
    const msgsEl = document.getElementById('chat-messages');
    msgsEl.scrollTop = msgsEl.scrollHeight;
    msgForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('chat-msg-input');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      await api('/api/chats/message', {
        method: 'POST',
        body: JSON.stringify({
          chatId: activeEntry.chat.id,
          senderId: user.id,
          text
        })
      });
      await refreshData();
    });
  }

  mainEl.querySelectorAll('.open-sheet-btn').forEach((el) => {
    el.addEventListener('click', () => {
      const sheet = findSheet(el.dataset.sheetId);
      if (sheet) studio.open(sheet, user);
    });
  });
}

function renderChatThread({ chat, peer }) {
  const userId = state.data.currentUser.id;
  return `
    <div class="chat-thread-header">
      <div style="display:flex; align-items:center; gap:10px;">
        <div class="avatar" style="background:${peer.color}">${escapeHtml(peer.initials)}</div>
        <div>
          <div style="font-weight:700;">${escapeHtml(peer.name)}</div>
          <div style="font-size:12px; color:var(--accent-bright);">${escapeHtml(peer.email)} · ${peer.role === 'teacher' ? 'Teacher' : `Student (${escapeHtml(peer.classGroup)})`}</div>
        </div>
      </div>
      <span class="pill ${peer.role === 'teacher' ? 'pill-teacher' : 'pill-student'}">${peer.role === 'teacher' ? 'NLG Teacher' : 'NLG Student'}</span>
    </div>

    <div id="chat-messages" class="chat-messages">
      ${chat.messages.length === 0
        ? `<div class="empty-state">Say hello to ${escapeHtml(peer.name)} (${escapeHtml(peer.email)})!</div>`
        : chat.messages.map((m) => {
            const mine = m.senderId === userId;
            const sender = findUser(m.senderId);
            const sheet = m.sheetId ? findSheet(m.sheetId) : null;
            return `
              <div class="msg-row ${mine ? 'mine' : ''}">
                <div class="msg-meta">${escapeHtml(sender.name)} · ${formatTime(m.createdAt)}</div>
                <div class="msg-bubble">
                  ${escapeHtml(m.text)}
                  ${sheet ? `<div class="open-sheet-btn" data-sheet-id="${sheet.id}" style="margin-top:6px; text-decoration:underline; cursor:pointer;">📐 Open Sheet: ${escapeHtml(sheet.title)}</div>` : ''}
                </div>
              </div>
            `;
          }).join('')}
    </div>

    <form id="chat-msg-form" class="chat-input-bar">
      <input id="chat-msg-input" type="text" placeholder="Type a message to ${escapeHtml(peer.name)}..." autocomplete="off" />
      <button type="submit" class="btn btn-primary">Send</button>
    </form>
  `;
}

/* ---------------- BOARDS & SHEETS HUB ---------------- */
function renderSheetsHub() {
  const user = state.data.currentUser;
  const sheets = [...state.data.sheets].sort((a, b) => b.updatedAt - a.updatedAt);

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Whiteboard, Graphs & Sheets</h1>
        <div class="view-subtitle">
          ${user.role === 'teacher'
            ? 'Create interactive Whiteboards, Function Graphs, Squared, Lined, or Blank pages and post them to your classes.'
            : 'Open teacher sheets published to your teams, inspect graphs, or create personal study pages.'}
        </div>
      </div>
      <div class="header-actions" style="flex-wrap:wrap;">
        <button class="btn btn-sm btn-primary new-sheet-kind" data-kind="whiteboard">🖍️ Whiteboard</button>
        <button class="btn btn-sm btn-primary new-sheet-kind" data-kind="graph">📈 Graph Calc</button>
        <button class="btn btn-sm btn-secondary new-sheet-kind" data-kind="squared">▦ Squared</button>
        <button class="btn btn-sm btn-secondary new-sheet-kind" data-kind="lined">☰ Lined</button>
        <button class="btn btn-sm btn-secondary new-sheet-kind" data-kind="blank">📄 Blank</button>
      </div>
    </div>
    <div class="scroll-pane">
      ${sheets.length === 0
        ? `<div class="empty-state">No sheets yet. Choose a template above to get started!</div>`
        : `<div class="cards-grid">${sheets.map((s) => renderSheetCard(s)).join('')}</div>`}
    </div>
  `;

  mainEl.querySelectorAll('.new-sheet-kind').forEach((btn) => {
    btn.addEventListener('click', () => studio.open(btn.dataset.kind, user));
  });
  bindSheetCards();
}

function renderSheetCard(sheet) {
  const meta = KIND_META[sheet.kind] || KIND_META.whiteboard;
  const author = findUser(sheet.authorId);
  const team = state.data.teams.find((t) => t.id === sheet.teamId);
  return `
    <div class="sheet-card" data-sheet-id="${sheet.id}">
      <div class="sheet-preview-strip ${meta.strip}">
        <span>${meta.icon} ${meta.label}</span>
        <span style="font-size:11px; opacity:0.8;">${sheet.pages.length} page${sheet.pages.length > 1 ? 's' : ''}</span>
      </div>
      <div style="font-weight:700; font-size:14px;">${escapeHtml(sheet.title)}</div>
      <div style="display:flex; align-items:center; justify-content:space-between; font-size:12px; color:var(--text-muted);">
        <span>By ${escapeHtml(author.name)}</span>
        <span>${formatDateTime(sheet.updatedAt)}</span>
      </div>
      ${team ? `<span class="pill" style="align-self:flex-start;">${escapeHtml(team.name)}</span>` : `<span class="pill pill-student" style="align-self:flex-start;">Personal Draft</span>`}
    </div>
  `;
}

function bindSheetCards() {
  mainEl.querySelectorAll('.sheet-card').forEach((card) => {
    card.addEventListener('click', () => {
      const sheet = findSheet(card.dataset.sheetId);
      if (sheet) studio.open(sheet, state.data.currentUser);
    });
  });
}

/* ---------------- SCHOOL DIRECTORY (@nlgbp.hu) ---------------- */
function renderDirectoryView() {
  const user = state.data.currentUser;
  const teachers = state.data.users.filter((u) => u.role === 'teacher');
  const students = state.data.users.filter((u) => u.role === 'student');

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">NLG School Directory (@nlgbp.hu)</h1>
        <div class="view-subtitle">Nagy László Általános Iskola és Gimnázium · Format: initial.lastnameXX@nlgbp.hu</div>
      </div>
      <div class="header-actions">
        <button id="btn-email-chat" class="btn btn-primary">✉️ Message by @nlgbp.hu</button>
      </div>
    </div>
    <div class="scroll-pane">
      <div class="section-toggle" style="cursor:default">▾ Teachers (${teachers.length})</div>
      <div class="cards-grid" style="margin-bottom:22px;">
        ${teachers.map((u) => renderPersonCard(u, user)).join('')}
      </div>

      <div class="section-toggle" style="cursor:default">▾ Students (${students.length})</div>
      <div class="cards-grid">
        ${students.map((u) => renderPersonCard(u, user)).join('')}
      </div>
    </div>
  `;

  document.getElementById('btn-email-chat').addEventListener('click', openNewChatModal);
  mainEl.querySelectorAll('.msg-person-btn').forEach((btn) => {
    btn.addEventListener('click', () => startChatWith({ targetUserId: btn.dataset.userId }));
  });
}

function renderPersonCard(person, currentUser) {
  return `
    <div class="person-card">
      <div style="display:flex; align-items:center; gap:12px;">
        <div class="avatar lg" style="background:${person.color}">${escapeHtml(person.initials)}</div>
        <div style="min-width:0;">
          <div style="font-weight:700;">${escapeHtml(person.name)}</div>
          <div style="font-size:12px; color:var(--accent-bright);">${escapeHtml(person.email)}</div>
          <div style="font-size:11px; color:var(--text-muted); margin-top:3px;">${escapeHtml(person.bio || '')}</div>
        </div>
      </div>
      <div style="display:flex; align-items:center; justify-content:space-between; margin-top:auto;">
        <span class="pill ${person.role === 'teacher' ? 'pill-teacher' : 'pill-student'}">
          ${person.role === 'teacher' ? 'Teacher' : `Student · ${escapeHtml(person.classGroup)}`}
        </span>
        ${person.id !== currentUser.id
          ? `<button class="btn btn-sm btn-secondary msg-person-btn" data-user-id="${person.id}">💬 Message</button>`
          : `<span style="font-size:11px; color:var(--text-muted);">You</span>`}
      </div>
    </div>
  `;
}

/* ---------------- ACTIVITY FEED ---------------- */
function renderActivityView() {
  const posts = [...state.data.posts].sort((a, b) => b.createdAt - a.createdAt);
  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Tevékenység · Activity</h1>
        <div class="view-subtitle">Recent team posts, teacher sheets, and replies across Nagy László Gimnázium</div>
      </div>
    </div>
    <div class="scroll-pane">
      <div class="posts-feed">
        ${posts.map((p) => {
          const team = state.data.teams.find((t) => t.id === p.teamId);
          const author = findUser(p.authorId);
          return `
            <div class="post-card" style="cursor:pointer;" data-team-id="${p.teamId}">
              <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
                <span class="pill">${escapeHtml(team?.name || 'Team')}</span>
                <span class="post-time">${formatDateTime(p.createdAt)}</span>
              </div>
              <div style="font-weight:700; margin-bottom:4px;">${escapeHtml(author.name)}: ${escapeHtml(p.title || 'Posted an update')}</div>
              <div style="font-size:13px; color:var(--text-secondary);">${escapeHtml(p.body)}</div>
              ${p.sheetId ? `<div style="margin-top:8px; font-size:12px; color:var(--accent-bright);">📐 Includes attached sheet — click to open team</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  mainEl.querySelectorAll('.post-card[data-team-id]').forEach((card) => {
    card.addEventListener('click', () => {
      navigate('teams', { teamId: card.dataset.teamId, teamTab: 'posts' });
    });
  });
}

/* ---------------- MODALS ---------------- */
function openModal(html) {
  modalCard.innerHTML = html;
  modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  modalBackdrop.classList.add('hidden');
  modalCard.innerHTML = '';
}

modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

function openAccountModal() {
  const users = state.data.users;
  openModal(`
    <h2>ChatNLG — NLG Account & Role Switcher</h2>
    <div style="font-size:12px; color:var(--text-secondary);">
      Switch instantly between Student & Teacher accounts, or sign in with any <code>@nlgbp.hu</code> email (e.g. <code>n.janos24@nlgbp.hu</code>).
    </div>

    <div class="quick-account-list">
      ${users.map((u) => `
        <button class="quick-account-btn" data-switch-id="${u.id}">
          <div style="display:flex; align-items:center; gap:10px;">
            <div class="avatar sm" style="background:${u.color}">${escapeHtml(u.initials)}</div>
            <div>
              <div style="font-weight:600;">${escapeHtml(u.name)}</div>
              <div style="font-size:11px; color:var(--accent-bright);">${escapeHtml(u.email)}</div>
            </div>
          </div>
          <span class="pill ${u.role === 'teacher' ? 'pill-teacher' : 'pill-student'}">
            ${u.role === 'teacher' ? 'Teacher' : `Student · ${escapeHtml(u.classGroup)}`}
          </span>
        </button>
      `).join('')}
    </div>

    <hr style="border:none; border-top:1px solid var(--border); width:100%; margin:4px 0;" />

    <form id="custom-login-form" style="display:flex; flex-direction:column; gap:10px;">
      <div style="font-weight:600; font-size:13px;">Sign in / Register with @nlgbp.hu</div>
      <div class="form-field">
        <label>School Email (format: initial.lastnameXX@nlgbp.hu)</label>
        <input id="login-email" type="email" placeholder="e.g. n.janos24@nlgbp.hu" required />
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label>Full Name</label>
          <input id="login-name" type="text" placeholder="Nagy János" />
        </div>
        <div class="form-field">
          <label>Role</label>
          <select id="login-role">
            <option value="student">Student</option>
            <option value="teacher">Teacher</option>
          </select>
        </div>
      </div>
      <div class="form-field">
        <label>Class (e.g. 11.B)</label>
        <input id="login-class" type="text" value="11.B" />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="modal-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Sign In</button>
      </div>
    </form>
  `);

  document.getElementById('modal-cancel').addEventListener('click', closeModal);
  modalCard.querySelectorAll('[data-switch-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.userId = btn.dataset.switchId;
      localStorage.setItem('chatnlg_user_id', state.userId);
      state.selectedTeamId = null;
      state.selectedChatId = null;
      closeModal();
      await refreshData();
      toast(`Signed in as ${state.data.currentUser.name}`);
    });
  });

  document.getElementById('custom-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const { user } = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: document.getElementById('login-email').value,
          name: document.getElementById('login-name').value,
          role: document.getElementById('login-role').value,
          classGroup: document.getElementById('login-class').value
        })
      });
      state.userId = user.id;
      localStorage.setItem('chatnlg_user_id', state.userId);
      state.selectedTeamId = null;
      state.selectedChatId = null;
      closeModal();
      await refreshData();
      toast(`Welcome, ${user.name}!`);
    } catch (err) {
      toast(err.message, true);
    }
  });
}

function openNewChatModal() {
  const others = state.data.users.filter((u) => u.id !== state.data.currentUser.id);
  openModal(`
    <h2>New Chat via NLG Email</h2>
    <form id="new-chat-email-form" style="display:flex; flex-direction:column; gap:10px;">
      <div class="form-field">
        <label>Enter @nlgbp.hu email (Teacher or Student)</label>
        <input id="chat-target-email" type="email" placeholder="e.g. p.attila@nlgbp.hu or k.dora24@nlgbp.hu" required />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="modal-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Start Chat</button>
      </div>
    </form>

    <div style="font-size:12px; color:var(--text-muted); font-weight:600;">Or pick from Nagy László Gimnázium Directory:</div>
    <div class="quick-account-list">
      ${others.map((u) => `
        <button class="quick-account-btn" data-pick-uid="${u.id}">
          <div style="display:flex; align-items:center; gap:10px;">
            <div class="avatar sm" style="background:${u.color}">${escapeHtml(u.initials)}</div>
            <div>
              <div style="font-weight:600;">${escapeHtml(u.name)}</div>
              <div style="font-size:11px; color:var(--accent-bright);">${escapeHtml(u.email)}</div>
            </div>
          </div>
          <span class="pill ${u.role === 'teacher' ? 'pill-teacher' : 'pill-student'}">
            ${u.role === 'teacher' ? 'Teacher' : u.classGroup}
          </span>
        </button>
      `).join('')}
    </div>
  `);

  document.getElementById('modal-cancel').addEventListener('click', closeModal);
  document.getElementById('new-chat-email-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('chat-target-email').value;
    await startChatWith({ targetEmail: email });
    closeModal();
  });
  modalCard.querySelectorAll('[data-pick-uid]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await startChatWith({ targetUserId: btn.dataset.pickUid });
      closeModal();
    });
  });
}

async function startChatWith({ targetUserId, targetEmail }) {
  try {
    const { chat } = await api('/api/chats/open', {
      method: 'POST',
      body: JSON.stringify({
        userId: state.data.currentUser.id,
        targetUserId,
        targetEmail
      })
    });
    await refreshData();
    navigate('chat', { chatId: chat.id });
  } catch (err) {
    toast(err.message, true);
  }
}

function openTeamJoinCreateModal() {
  const user = state.data.currentUser;
  const myTeamIds = new Set(state.data.teams.map((t) => t.id));
  const joinable = (state.data.allTeams || []).filter((t) => !myTeamIds.has(t.id));

  openModal(`
    <h2>Join or Create Team</h2>
    ${joinable.length ? `
      <div style="font-size:12px; color:var(--text-secondary); font-weight:600;">Available School Teams</div>
      <div class="quick-account-list">
        ${joinable.map((t) => `
          <div class="quick-account-btn" style="cursor:default;">
            <div>
              <div style="font-weight:600;">${escapeHtml(t.name)}</div>
              <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(t.subject)} · ${escapeHtml(t.classGroup)}</div>
            </div>
            <button class="btn btn-sm btn-primary join-team-btn" data-team-id="${t.id}">Join</button>
          </div>
        `).join('')}
      </div>
    ` : ''}

    <form id="create-team-form" style="display:flex; flex-direction:column; gap:10px; margin-top:4px;">
      <div style="font-weight:600; font-size:13px;">Create New Team</div>
      <div class="form-field">
        <label>Team Name</label>
        <input id="new-team-name" type="text" placeholder="e.g. 11.B angol haladó" required />
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label>Subject</label>
          <input id="new-team-subject" type="text" placeholder="Angol nyelv" required />
        </div>
        <div class="form-field">
          <label>Class</label>
          <input id="new-team-class" type="text" value="11.B" required />
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="modal-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Create Team</button>
      </div>
    </form>
  `);

  document.getElementById('modal-cancel').addEventListener('click', closeModal);
  modalCard.querySelectorAll('.join-team-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api('/api/teams/join', {
        method: 'POST',
        body: JSON.stringify({ teamId: btn.dataset.teamId, userId: user.id })
      });
      closeModal();
      await refreshData();
      toast('Joined team!');
    });
  });

  document.getElementById('create-team-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/teams', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('new-team-name').value,
          subject: document.getElementById('new-team-subject').value,
          classGroup: document.getElementById('new-team-class').value,
          creatorId: user.id
        })
      });
      closeModal();
      await refreshData();
      toast('Team created!');
    } catch (err) {
      toast(err.message, true);
    }
  });
}

function openPublishModal(sheet) {
  const teams = state.data.teams;
  openModal(`
    <h2>Post Sheet to Team</h2>
    <div style="font-size:13px; color:var(--text-secondary);">
      Publish <strong>${escapeHtml(sheet.title)}</strong> so students in the selected class/team can open it immediately.
    </div>
    <form id="publish-sheet-form" style="display:flex; flex-direction:column; gap:10px;">
      <div class="form-field">
        <label>Target Team / Class</label>
        <select id="pub-team-id" required>
          ${teams.map((t) => `<option value="${t.id}" ${t.id === state.selectedTeamId ? 'selected' : ''}>${escapeHtml(t.name)} (${escapeHtml(t.classGroup)})</option>`).join('')}
        </select>
      </div>
      <div class="form-field">
        <label>Post Title</label>
        <input id="pub-title" type="text" value="Új tanári anyag: ${escapeHtml(sheet.title)}" required />
      </div>
      <div class="form-field">
        <label>Message for Students</label>
        <textarea id="pub-body" rows="3">Feltöltöttem a mai órai anyagot (${escapeHtml(sheet.title)}). Nyissátok meg alább!</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="modal-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Publish & Post</button>
      </div>
    </form>
  `);

  document.getElementById('modal-cancel').addEventListener('click', closeModal);
  document.getElementById('publish-sheet-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const teamId = document.getElementById('pub-team-id').value;
      await api('/api/sheets/publish', {
        method: 'POST',
        body: JSON.stringify({
          sheetId: sheet.id,
          teamId,
          authorId: state.data.currentUser.id,
          postTitle: document.getElementById('pub-title').value,
          postBody: document.getElementById('pub-body').value
        })
      });
      closeModal();
      studio.close();
      await refreshData();
      navigate('teams', { teamId, teamTab: 'posts' });
      toast('Sheet published to team!');
    } catch (err) {
      toast(err.message, true);
    }
  });
}

/* ---------------- GLOBAL SEARCH & NAVIGATION WIRING ---------------- */
function updateSearchResults() {
  const q = searchInput.value.trim().toLowerCase();
  if (!q || !state.data) {
    searchDropdown.classList.add('hidden');
    return;
  }

  const items = [];
  for (const u of state.data.users) {
    if (u.id !== state.data.currentUser.id && (u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))) {
      items.push({
        type: 'person',
        label: `${u.name} (${u.email})`,
        tag: u.role === 'teacher' ? 'Teacher' : `Student · ${u.classGroup}`,
        action: () => startChatWith({ targetUserId: u.id })
      });
    }
  }
  for (const t of state.data.teams) {
    if (t.name.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q) || t.classGroup.toLowerCase().includes(q)) {
      items.push({
        type: 'team',
        label: t.name,
        tag: `${t.subject} · ${t.classGroup}`,
        action: () => navigate('teams', { teamId: t.id, teamTab: 'posts' })
      });
    }
  }
  for (const s of state.data.sheets) {
    if (s.title.toLowerCase().includes(q)) {
      items.push({
        type: 'sheet',
        label: s.title,
        tag: KIND_META[s.kind]?.label || s.kind,
        action: () => studio.open(s, state.data.currentUser)
      });
    }
  }

  if (items.length === 0) {
    searchDropdown.innerHTML = `<div class="search-item" style="color:var(--text-muted); cursor:default;">No matches for "${escapeHtml(q)}"</div>`;
  } else {
    searchDropdown.innerHTML = '';
    items.slice(0, 8).forEach((item) => {
      const row = document.createElement('div');
      row.className = 'search-item';
      row.innerHTML = `<span>${escapeHtml(item.label)}</span><span class="pill">${escapeHtml(item.tag)}</span>`;
      row.addEventListener('click', () => {
        searchDropdown.classList.add('hidden');
        searchInput.value = '';
        item.action();
      });
      searchDropdown.appendChild(row);
    });
  }
  searchDropdown.classList.remove('hidden');
}

searchInput.addEventListener('input', updateSearchResults);
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-box')) searchDropdown.classList.add('hidden');
});

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
    e.preventDefault();
    searchInput.focus();
  }
});

document.querySelectorAll('.rail-btn[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const view = btn.dataset.view;
    navigate(view, view === 'teams' ? { teamId: null } : {});
  });
});

document.getElementById('btn-rail-studio').addEventListener('click', () => {
  if (state.data?.currentUser) studio.open('whiteboard', state.data.currentUser);
});

document.getElementById('btn-role-switch').addEventListener('click', openAccountModal);

document.getElementById('btn-back').addEventListener('click', () => {
  if (state.historyIdx > 0) {
    state.historyIdx--;
    const snap = state.history[state.historyIdx];
    navigate(snap.view, {
      teamId: snap.selectedTeamId,
      teamTab: snap.teamTab,
      chatId: snap.selectedChatId
    }, false);
  }
});

document.getElementById('btn-fwd').addEventListener('click', () => {
  if (state.historyIdx < state.history.length - 1) {
    state.historyIdx++;
    const snap = state.history[state.historyIdx];
    navigate(snap.view, {
      teamId: snap.selectedTeamId,
      teamTab: snap.teamTab,
      chatId: snap.selectedChatId
    }, false);
  }
});

// Live SSE sync across browser tabs
const evtSource = new EventSource('/api/events');
evtSource.addEventListener('sync', () => {
  refreshData().catch(() => {});
});

// Boot
refreshData().then(() => navigate('teams', { teamId: null }));
