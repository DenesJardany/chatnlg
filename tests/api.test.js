import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.js';
import { compileExpression } from '../public/js/mathParser.js';

async function startTempServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chatnlg-test-'));
  const { server } = createAppServer({ dataDir: tmpDir });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    baseUrl,
    cleanup: () =>
      new Promise((resolve) => {
        server.close(() => {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          resolve();
        });
      })
  };
}

async function reqJson(baseUrl, urlPath, method = 'GET', body = null) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('mathParser evaluates polynomials, trig, constants, and implicit multiplication', () => {
  const f1 = compileExpression('x^2 - 4');
  assert.equal(f1(2), 0);
  assert.equal(f1(-3), 5);

  const f2 = compileExpression('2x + 3(x - 1)');
  assert.equal(f2(4), 17);

  const f3 = compileExpression('sin(pi / 2) + cos(0)');
  assert.ok(Math.abs(f3(0) - 2) < 1e-9);

  assert.throws(() => compileExpression('2 * (x + 1'));
});

test('NLG email validation and student/teacher bootstrap', async () => {
  const { baseUrl, cleanup } = await startTempServer();
  try {
    // Reject non-nlgbp.hu email
    const bad = await reqJson(baseUrl, '/api/auth/login', 'POST', {
      email: 'student@gmail.com',
      name: 'Invalid'
    });
    assert.equal(bad.status, 400);

    // Accept valid student @nlgbp.hu email
    const good = await reqJson(baseUrl, '/api/auth/login', 'POST', {
      email: 'k.bence24@nlgbp.hu',
      name: 'Kovács Bence',
      role: 'student',
      classGroup: '11.B'
    });
    assert.equal(good.status, 200);
    assert.equal(good.data.user.email, 'k.bence24@nlgbp.hu');
    assert.ok(good.data.state.teams.some((t) => t.name.includes('11.B digitális kultúra')));

    // Teacher bootstrap includes multiple classes (11.B, 10.B)
    const teacherBoot = await reqJson(baseUrl, '/api/bootstrap?userId=u-palfi');
    assert.equal(teacherBoot.status, 200);
    assert.ok(teacherBoot.data.teams.some((t) => t.classGroup === '11.B'));
    assert.ok(teacherBoot.data.teams.some((t) => t.classGroup === '10.B'));
  } finally {
    await cleanup();
  }
});

test('Chatting via @nlgbp.hu, team posting, teacher sheets & student viewing/cloning', async () => {
  const { baseUrl, cleanup } = await startTempServer();
  try {
    // 1. Student opens chat with teacher by email and sends a message
    const chatRes = await reqJson(baseUrl, '/api/chats/open', 'POST', {
      userId: 'u-njanos',
      targetEmail: 'h.eszter@nlgbp.hu'
    });
    assert.equal(chatRes.status, 200);
    const chatId = chatRes.data.chat.id;

    const msgRes = await reqJson(baseUrl, '/api/chats/message', 'POST', {
      chatId,
      senderId: 'u-njanos',
      text: 'Jó napot Tanárnő!'
    });
    assert.equal(msgRes.status, 201);
    assert.equal(msgRes.data.message.text, 'Jó napot Tanárnő!');

    // 2. Teacher creates a multi-page sheet (graph + squared + lined + blank) and publishes to 11.B math
    const saveSheet = await reqJson(baseUrl, '/api/sheets', 'POST', {
      title: 'Trigonometria gyakorlás',
      kind: 'graph',
      authorId: 'u-palfi',
      pages: [
        {
          id: 'pg-1',
          type: 'graph',
          name: 'Szinusz hullám',
          graphConfig: {
            xMin: -6,
            xMax: 6,
            yMin: -2,
            yMax: 2,
            showGrid: true,
            functions: [{ id: 'fn-1', expr: 'sin(x)', color: '#60a5fa', label: 'f(x)' }]
          },
          strokes: [],
          notes: []
        },
        { id: 'pg-2', type: 'squared', name: 'Kockás jegyzet', strokes: [], notes: [] },
        { id: 'pg-3', type: 'lined', name: 'Vonalas jegyzet', strokes: [], notes: [] },
        { id: 'pg-4', type: 'blank', name: 'Sima rajzlap', strokes: [], notes: [] }
      ]
    });
    assert.equal(saveSheet.status, 200);
    const sheetId = saveSheet.data.sheet.id;

    const pubRes = await reqJson(baseUrl, '/api/sheets/publish', 'POST', {
      sheetId,
      teamId: 't-matek',
      authorId: 'u-palfi',
      postTitle: 'Új szinusz függvény lap',
      postBody: 'Nézzétek meg a mellékelt lapokat!'
    });
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.data.post.sheetId, sheetId);

    // 3. Student sees the published sheet and post in bootstrap
    const studentBoot = await reqJson(baseUrl, '/api/bootstrap?userId=u-njanos');
    assert.ok(studentBoot.data.sheets.some((s) => s.id === sheetId));
    assert.ok(studentBoot.data.posts.some((p) => p.id === pubRes.data.post.id));

    // 4. Student cannot overwrite teacher's sheet directly, must clone
    const overwriteAttempt = await reqJson(baseUrl, '/api/sheets', 'POST', {
      id: sheetId,
      title: 'Hacked',
      authorId: 'u-njanos',
      pages: []
    });
    assert.equal(overwriteAttempt.status, 400);

    const cloneRes = await reqJson(baseUrl, '/api/sheets/clone', 'POST', {
      sheetId,
      userId: 'u-njanos'
    });
    assert.equal(cloneRes.status, 201);
    assert.equal(cloneRes.data.sheet.authorId, 'u-njanos');
    assert.equal(cloneRes.data.sheet.pages.length, 4);

    // 5. Student replies and reacts to the teacher's post
    const replyRes = await reqJson(baseUrl, '/api/posts/reply', 'POST', {
      postId: pubRes.data.post.id,
      authorId: 'u-njanos',
      body: 'Köszönjük, megnyitottam!'
    });
    assert.equal(replyRes.status, 201);

    const reactRes = await reqJson(baseUrl, '/api/posts/react', 'POST', {
      postId: pubRes.data.post.id,
      userId: 'u-njanos',
      emoji: '👍'
    });
    assert.equal(reactRes.status, 200);
    assert.deepEqual(reactRes.data.post.reactions['👍'], ['u-njanos']);
  } finally {
    await cleanup();
  }
});
