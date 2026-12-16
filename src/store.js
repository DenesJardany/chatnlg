import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createSeedData } from './seed.js';

export const EMAIL_REGEX = /^[a-z0-9._-]+@nlgbp\.hu$/i;

export class Store {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.dbPath = path.join(dataDir, 'db.json');
    this.data = null;
    this.load();
  }

  load() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    if (!fs.existsSync(this.dbPath)) {
      this.data = createSeedData();
      this.save();
    } else {
      const raw = fs.readFileSync(this.dbPath, 'utf8');
      this.data = JSON.parse(raw);
    }
  }

  save() {
    const tmp = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.dbPath);
  }

  id(prefix) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }

  getStateForUser(userId) {
    const user = this.data.users.find((u) => u.id === userId) || null;
    const teams = this.data.teams.filter((t) => {
      if (!user) return false;
      if (user.role === 'teacher') {
        return t.teacherId === user.id || t.memberIds.includes(user.id);
      }
      return t.memberIds.includes(user.id);
    });

    const teamIds = new Set(teams.map((t) => t.id));
    const posts = this.data.posts
      .filter((p) => teamIds.has(p.teamId))
      .sort((a, b) => b.createdAt - a.createdAt);

    const sheets = this.data.sheets.filter((s) => {
      if (!user) return false;
      if (s.authorId === user.id) return true;
      if (s.teamId && teamIds.has(s.teamId) && s.published) return true;
      return false;
    });

    const chats = this.data.chats.filter(
      (c) => user && c.participantIds.includes(user.id)
    );

    return {
      school: this.data.school,
      currentUser: user,
      users: this.data.users,
      teams,
      allTeams: this.data.teams,
      posts,
      sheets,
      chats
    };
  }

  loginOrRegister({ email, name, role, classGroup, entryYear }) {
    const normalized = String(email || '').trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalized)) {
      throw new Error('School email must end with @nlgbp.hu (e.g. n.janos24@nlgbp.hu)');
    }

    let user = this.data.users.find((u) => u.email.toLowerCase() === normalized);
    if (user) {
      return user;
    }

    const displayName = String(name || '').trim() || this.#deriveNameFromEmail(normalized);
    const localPart = normalized.split('@')[0];
    const detectedYear = localPart.match(/(\d{2})$/)?.[1];
    const finalRole = role === 'teacher' || (!role && !detectedYear) ? 'teacher' : 'student';
    const finalClass = String(classGroup || (finalRole === 'student' ? '11.B' : 'Staff')).trim();

    const parts = displayName.split(/\s+/).filter(Boolean);
    const initials = parts.length >= 2
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : displayName.slice(0, 2).toUpperCase();

    const palette = ['#7c3aed', '#2563eb', '#059669', '#d97706', '#e11d48', '#0891b2'];
    user = {
      id: this.id('u'),
      name: displayName,
      email: normalized,
      role: finalRole,
      classGroup: finalClass,
      entryYear: entryYear ? Number(entryYear) : detectedYear ? Number(detectedYear) : undefined,
      initials,
      color: palette[this.data.users.length % palette.length],
      status: 'online',
      bio: finalRole === 'teacher'
        ? 'Tanár · Nagy László Gimnázium'
        : `${finalClass} tanuló · Nagy László Gimnázium`
    };
    this.data.users.push(user);

    // Auto-enroll new student in matching class teams, or give teacher access to class teams
    for (const team of this.data.teams) {
      if (finalRole === 'student' && team.classGroup === finalClass) {
        if (!team.memberIds.includes(user.id)) team.memberIds.push(user.id);
      }
    }

    this.save();
    return user;
  }

  #deriveNameFromEmail(email) {
    const local = email.split('@')[0].replace(/\d+$/, '');
    return local
      .split('.')
      .filter(Boolean)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(' ');
  }

  createTeam({ name, subject, classGroup, badge, badgeBg, description, creatorId }) {
    const creator = this.data.users.find((u) => u.id === creatorId);
    if (!creator) throw new Error('User not found');
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Team name is required');

    const team = {
      id: this.id('t'),
      name: cleanName,
      subject: String(subject || 'Általános').trim(),
      classGroup: String(classGroup || '11.B').trim(),
      badge: String(badge || cleanName.slice(0, 2)).trim().toUpperCase().slice(0, 4),
      badgeBg: badgeBg || '#5b5fc7',
      teacherId: creator.role === 'teacher' ? creator.id : 'u-palfi',
      memberIds: Array.from(new Set([creator.id])),
      hiddenBy: [],
      description: String(description || '').trim()
    };

    // Include students of that classGroup if teacher creates a class team
    if (creator.role === 'teacher') {
      for (const u of this.data.users) {
        if (u.role === 'student' && u.classGroup === team.classGroup && !team.memberIds.includes(u.id)) {
          team.memberIds.push(u.id);
        }
      }
    }

    this.data.teams.push(team);
    this.save();
    return team;
  }

  joinTeam({ teamId, userId }) {
    const team = this.data.teams.find((t) => t.id === teamId);
    if (!team) throw new Error('Team not found');
    if (!team.memberIds.includes(userId)) {
      team.memberIds.push(userId);
      this.save();
    }
    return team;
  }

  toggleHideTeam({ teamId, userId }) {
    const team = this.data.teams.find((t) => t.id === teamId);
    if (!team) throw new Error('Team not found');
    if (!Array.isArray(team.hiddenBy)) team.hiddenBy = [];
    const idx = team.hiddenBy.indexOf(userId);
    if (idx === -1) team.hiddenBy.push(userId);
    else team.hiddenBy.splice(idx, 1);
    this.save();
    return team;
  }

  createPost({ teamId, authorId, title, body, sheetId }) {
    const team = this.data.teams.find((t) => t.id === teamId);
    if (!team) throw new Error('Team not found');
    const cleanBody = String(body || '').trim();
    const cleanTitle = String(title || '').trim();
    if (!cleanBody && !cleanTitle && !sheetId) {
      throw new Error('Post content is required');
    }

    const post = {
      id: this.id('post'),
      teamId,
      authorId,
      title: cleanTitle,
      body: cleanBody,
      sheetId: sheetId || null,
      createdAt: Date.now(),
      reactions: {},
      replies: []
    };
    this.data.posts.unshift(post);
    this.save();
    return post;
  }

  addReply({ postId, authorId, body }) {
    const post = this.data.posts.find((p) => p.id === postId);
    if (!post) throw new Error('Post not found');
    const cleanBody = String(body || '').trim();
    if (!cleanBody) throw new Error('Reply cannot be empty');
    const reply = {
      id: this.id('rep'),
      authorId,
      body: cleanBody,
      createdAt: Date.now()
    };
    post.replies.push(reply);
    this.save();
    return { post, reply };
  }

  toggleReaction({ postId, userId, emoji }) {
    const post = this.data.posts.find((p) => p.id === postId);
    if (!post) throw new Error('Post not found');
    if (!post.reactions) post.reactions = {};
    if (!post.reactions[emoji]) post.reactions[emoji] = [];
    const list = post.reactions[emoji];
    const idx = list.indexOf(userId);
    if (idx === -1) list.push(userId);
    else list.splice(idx, 1);
    if (list.length === 0) delete post.reactions[emoji];
    this.save();
    return post;
  }

  openOrCreateChat({ userId, targetUserId, targetEmail }) {
    let target = null;
    if (targetUserId) {
      target = this.data.users.find((u) => u.id === targetUserId);
    } else if (targetEmail) {
      const normalized = String(targetEmail).trim().toLowerCase();
      target = this.data.users.find((u) => u.email.toLowerCase() === normalized);
      if (!target) {
        if (!EMAIL_REGEX.test(normalized)) {
          throw new Error('Please enter a valid @nlgbp.hu school email');
        }
        // Auto-create directory entry for valid @nlgbp.hu recipient
        target = this.loginOrRegister({ email: normalized });
      }
    }
    if (!target) throw new Error('Recipient not found');

    let chat = this.data.chats.find(
      (c) =>
        c.participantIds.length === 2 &&
        c.participantIds.includes(userId) &&
        c.participantIds.includes(target.id)
    );
    if (!chat) {
      chat = {
        id: this.id('c'),
        participantIds: [userId, target.id],
        title: null,
        messages: []
      };
      this.data.chats.push(chat);
      this.save();
    }
    return { chat, target };
  }

  sendMessage({ chatId, senderId, text, sheetId }) {
    const chat = this.data.chats.find((c) => c.id === chatId);
    if (!chat) throw new Error('Chat not found');
    const cleanText = String(text || '').trim();
    if (!cleanText && !sheetId) throw new Error('Message cannot be empty');
    const message = {
      id: this.id('m'),
      senderId,
      text: cleanText,
      sheetId: sheetId || null,
      createdAt: Date.now()
    };
    chat.messages.push(message);
    this.save();
    return { chat, message };
  }

  saveSheet(payload) {
    const { id, title, kind, teamId, authorId, published, pages } = payload;
    const author = this.data.users.find((u) => u.id === authorId);
    if (!author) throw new Error('Author not found');

    const now = Date.now();
    if (id) {
      const existing = this.data.sheets.find((s) => s.id === id);
      if (existing) {
        // Only author can overwrite; others should clone
        if (existing.authorId !== authorId) {
          throw new Error('Only the author can modify the original sheet. Make a personal copy instead.');
        }
        existing.title = String(title || existing.title).trim();
        existing.kind = kind || existing.kind;
        existing.teamId = teamId !== undefined ? teamId : existing.teamId;
        existing.published = published !== undefined ? Boolean(published) : existing.published;
        existing.pages = Array.isArray(pages) ? pages : existing.pages;
        existing.updatedAt = now;
        this.save();
        return existing;
      }
    }

    const sheet = {
      id: this.id('s'),
      title: String(title || 'Untitled Sheet').trim(),
      kind: kind || (pages?.[0]?.type ?? 'whiteboard'),
      teamId: teamId || null,
      authorId,
      published: Boolean(published),
      createdAt: now,
      updatedAt: now,
      pages: Array.isArray(pages) && pages.length ? pages : [
        {
          id: this.id('p'),
          type: kind || 'whiteboard',
          name: 'Page 1',
          strokes: [],
          notes: [],
          graphConfig: kind === 'graph'
            ? { xMin: -8, xMax: 8, yMin: -6, yMax: 6, showGrid: true, functions: [{ id: 'fn-1', expr: 'x^2 - 4', color: '#60a5fa', label: 'f(x)' }] }
            : undefined
        }
      ]
    };
    this.data.sheets.unshift(sheet);
    this.save();
    return sheet;
  }

  publishSheetToTeam({ sheetId, teamId, authorId, postTitle, postBody }) {
    const sheet = this.data.sheets.find((s) => s.id === sheetId);
    if (!sheet) throw new Error('Sheet not found');
    const author = this.data.users.find((u) => u.id === authorId);
    if (!author || author.role !== 'teacher') {
      throw new Error('Only teachers can publish sheets to a team');
    }
    sheet.teamId = teamId;
    sheet.published = true;
    sheet.updatedAt = Date.now();
    this.save();

    const post = this.createPost({
      teamId,
      authorId,
      title: postTitle || `Új tanári lap: ${sheet.title}`,
      body: postBody || `Megosztottam a(z) "${sheet.title}" című ${sheet.kind} anyagot. Nyissátok meg alább!`,
      sheetId: sheet.id
    });
    return { sheet, post };
  }

  cloneSheetForUser({ sheetId, userId }) {
    const src = this.data.sheets.find((s) => s.id === sheetId);
    if (!src) throw new Error('Sheet not found');
    const now = Date.now();
    const copy = {
      ...JSON.parse(JSON.stringify(src)),
      id: this.id('s'),
      title: `${src.title} (Saját másolat)`,
      authorId: userId,
      teamId: null,
      published: false,
      createdAt: now,
      updatedAt: now
    };
    this.data.sheets.unshift(copy);
    this.save();
    return copy;
  }
}
