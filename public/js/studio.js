import { compileExpression } from './mathParser.js';

const SWATCHES = [
  '#f8fafc', '#1e293b', '#60a5fa', '#34d399', '#fbbf24',
  '#f472b6', '#a78bfa', '#f87171', '#fb923c', '#2dd4bf'
];

const FN_COLORS = ['#60a5fa', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb7185'];

const KIND_LABELS = {
  whiteboard: 'Whiteboard',
  graph: 'Graph Calculator',
  squared: 'Squared Page (Kockás)',
  lined: 'Lined Page (Vonalas)',
  blank: 'Blank Page (Sima)'
};

function defaultGraphConfig() {
  return {
    xMin: -8,
    xMax: 8,
    yMin: -6,
    yMax: 6,
    showGrid: true,
    functions: [
      { id: 'fn-1', expr: 'x^2 - 4', color: '#60a5fa', label: 'f(x)' }
    ]
  };
}

function makePage(type, index) {
  return {
    id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    name: `${KIND_LABELS[type] || type} ${index}`,
    strokes: [],
    notes: [],
    graphConfig: type === 'graph' ? defaultGraphConfig() : undefined
  };
}

export class Studio {
  constructor({ onSave, onPublish, onClone, toast }) {
    this.onSave = onSave;
    this.onPublish = onPublish;
    this.onClone = onClone;
    this.toast = toast;

    this.overlay = document.getElementById('studio-overlay');
    this.canvas = document.getElementById('studio-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.notesLayer = document.getElementById('notes-layer');
    this.readout = document.getElementById('graph-readout');

    this.titleInput = document.getElementById('studio-title');
    this.modePill = document.getElementById('studio-mode-pill');
    this.readonlyPill = document.getElementById('studio-readonly-pill');
    this.toolbar = document.getElementById('studio-toolbar');
    this.graphPanel = document.getElementById('graph-panel');
    this.pagesTabs = document.getElementById('studio-pages-tabs');
    this.addPageControls = document.getElementById('studio-add-page-controls');

    this.saveBtn = document.getElementById('studio-save-btn');
    this.publishBtn = document.getElementById('studio-publish-btn');
    this.cloneBtn = document.getElementById('studio-clone-btn');
    this.exportBtn = document.getElementById('studio-export-btn');

    this.sheet = null;
    this.currentUser = null;
    this.activePageIdx = 0;
    this.readOnly = false;

    this.tool = 'pen';
    this.color = '#60a5fa';
    this.strokeWidth = 3;
    this.drawing = false;
    this.activeStroke = null;
    this.panStart = null;
    this.hoverPos = null;
    this.undoStacks = new Map();
    this.redoStacks = new Map();

    this.#bindEvents();
    this.#renderSwatches();
  }

  #bindEvents() {
    document.getElementById('studio-close').addEventListener('click', () => this.close());

    this.toolbar.querySelectorAll('.tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.readOnly && btn.dataset.tool !== 'pan') return;
        this.setTool(btn.dataset.tool);
      });
    });

    const strokeInput = document.getElementById('stroke-size');
    const strokeVal = document.getElementById('stroke-val');
    strokeInput.addEventListener('input', () => {
      this.strokeWidth = Number(strokeInput.value);
      strokeVal.textContent = String(this.strokeWidth);
    });

    document.getElementById('studio-undo').addEventListener('click', () => this.undo());
    document.getElementById('studio-redo').addEventListener('click', () => this.redo());
    document.getElementById('studio-clear').addEventListener('click', () => this.clearPage());

    document.getElementById('btn-add-page').addEventListener('click', () => {
      if (this.readOnly) return;
      const type = document.getElementById('add-page-type').value;
      const page = makePage(type, this.sheet.pages.length + 1);
      this.sheet.pages.push(page);
      this.activePageIdx = this.sheet.pages.length - 1;
      this.renderPageUI();
    });

    this.saveBtn.addEventListener('click', async () => {
      if (this.readOnly) return;
      this.sheet.title = this.titleInput.value.trim() || 'Untitled Sheet';
      const saved = await this.onSave(this.sheet);
      if (saved) {
        this.sheet = JSON.parse(JSON.stringify(saved));
        this.toast('Sheet saved');
      }
    });

    this.publishBtn.addEventListener('click', async () => {
      if (this.readOnly) return;
      this.sheet.title = this.titleInput.value.trim() || 'Untitled Sheet';
      const saved = await this.onSave(this.sheet);
      if (saved) {
        this.sheet = JSON.parse(JSON.stringify(saved));
        this.onPublish(this.sheet);
      }
    });

    this.cloneBtn.addEventListener('click', async () => {
      const cloned = await this.onClone(this.sheet);
      if (cloned) {
        this.open(cloned, this.currentUser);
      }
    });

    this.exportBtn.addEventListener('click', () => this.exportPng());

    // Graph controls
    document.getElementById('btn-add-fn').addEventListener('click', () => this.addGraphFunction());
    document.getElementById('new-fn-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.addGraphFunction();
    });
    document.getElementById('btn-reset-view').addEventListener('click', () => {
      const page = this.currentPage();
      if (!page?.graphConfig) return;
      Object.assign(page.graphConfig, { xMin: -8, xMax: 8, yMin: -6, yMax: 6 });
      this.syncGraphPanel();
      this.redraw();
    });

    ['g-xmin', 'g-xmax', 'g-ymin', 'g-ymax'].forEach((id) => {
      document.getElementById(id).addEventListener('change', () => {
        const page = this.currentPage();
        if (!page?.graphConfig) return;
        const xMin = Number(document.getElementById('g-xmin').value);
        const xMax = Number(document.getElementById('g-xmax').value);
        const yMin = Number(document.getElementById('g-ymin').value);
        const yMax = Number(document.getElementById('g-ymax').value);
        if (xMax > xMin && yMax > yMin) {
          page.graphConfig.xMin = xMin;
          page.graphConfig.xMax = xMax;
          page.graphConfig.yMin = yMin;
          page.graphConfig.yMax = yMax;
          this.redraw();
        }
      });
    });

    document.getElementById('g-grid').addEventListener('change', (e) => {
      const page = this.currentPage();
      if (!page?.graphConfig) return;
      page.graphConfig.showGrid = e.target.checked;
      this.redraw();
    });

    document.getElementById('btn-eval-x').addEventListener('click', () => this.evaluateAtX());
    document.getElementById('eval-x-input').addEventListener('input', () => this.evaluateAtX());

    // Canvas pointer events
    this.canvas.addEventListener('pointerdown', (e) => this.#onPointerDown(e));
    window.addEventListener('pointermove', (e) => this.#onPointerMove(e));
    window.addEventListener('pointerup', () => this.#onPointerUp());
    this.canvas.addEventListener('wheel', (e) => this.#onWheel(e), { passive: false });
    window.addEventListener('resize', () => {
      if (!this.overlay.classList.contains('hidden')) {
        this.#resizeCanvas();
      }
    });
  }

  #renderSwatches() {
    const container = document.getElementById('color-swatches');
    container.innerHTML = '';
    for (const c of SWATCHES) {
      const btn = document.createElement('button');
      btn.className = `swatch ${c === this.color ? 'active' : ''}`;
      btn.style.background = c;
      btn.title = c;
      btn.addEventListener('click', () => {
        this.color = c;
        container.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
        btn.classList.add('active');
      });
      container.appendChild(btn);
    }
  }

  setTool(tool) {
    this.tool = tool;
    this.toolbar.querySelectorAll('.tool-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
    this.canvas.style.cursor = tool === 'pan' ? 'grab' : tool === 'text' ? 'text' : 'crosshair';
  }

  open(sheetOrKind, currentUser) {
    this.currentUser = currentUser;
    if (typeof sheetOrKind === 'string') {
      const kind = sheetOrKind;
      this.sheet = {
        id: null,
        title: `New ${KIND_LABELS[kind] || 'Sheet'}`,
        kind,
        teamId: null,
        authorId: currentUser.id,
        published: false,
        pages: [makePage(kind, 1)]
      };
    } else {
      this.sheet = JSON.parse(JSON.stringify(sheetOrKind));
    }

    this.readOnly = Boolean(this.sheet.id && this.sheet.authorId !== currentUser.id);
    this.activePageIdx = 0;
    this.undoStacks.clear();
    this.redoStacks.clear();

    this.titleInput.value = this.sheet.title;
    this.titleInput.disabled = this.readOnly;
    this.readonlyPill.classList.toggle('hidden', !this.readOnly);
    this.saveBtn.classList.toggle('hidden', this.readOnly);
    this.cloneBtn.classList.toggle('hidden', !this.readOnly);
    this.publishBtn.classList.toggle('hidden', this.readOnly || currentUser.role !== 'teacher');
    this.addPageControls.classList.toggle('hidden', this.readOnly);

    // Disable editing tools in read-only mode, allow Pan/Trace
    this.toolbar.querySelectorAll('.tool-btn').forEach((btn) => {
      const allow = !this.readOnly || btn.dataset.tool === 'pan';
      btn.disabled = !allow;
      btn.style.opacity = allow ? '1' : '0.35';
    });
    document.getElementById('studio-undo').disabled = this.readOnly;
    document.getElementById('studio-redo').disabled = this.readOnly;
    document.getElementById('studio-clear').disabled = this.readOnly;

    this.overlay.classList.remove('hidden');
    requestAnimationFrame(() => {
      this.#resizeCanvas();
      this.renderPageUI();
    });
  }

  close() {
    this.overlay.classList.add('hidden');
    this.readout.classList.add('hidden');
  }

  currentPage() {
    return this.sheet?.pages?.[this.activePageIdx] || null;
  }

  renderPageUI() {
    const page = this.currentPage();
    if (!page) return;

    this.modePill.textContent = KIND_LABELS[page.type] || page.type;
    if (this.readOnly) {
      this.setTool('pan');
    } else if (page.type === 'lined' || page.type === 'squared' || page.type === 'blank') {
      // Pick dark ink on light paper if currently pure white
      if (this.color === '#f8fafc') this.color = '#1e293b';
      if (this.tool === 'pan') this.setTool('pen');
    } else {
      if (this.color === '#1e293b') this.color = '#60a5fa';
    }

    this.pagesTabs.innerHTML = '';
    this.sheet.pages.forEach((p, idx) => {
      const tab = document.createElement('button');
      tab.className = `page-tab ${idx === this.activePageIdx ? 'active' : ''}`;
      tab.textContent = `${idx + 1}. ${p.name || KIND_LABELS[p.type]}`;
      tab.addEventListener('click', () => {
        this.activePageIdx = idx;
        this.renderPageUI();
      });
      this.pagesTabs.appendChild(tab);
    });

    const isGraph = page.type === 'graph';
    this.graphPanel.classList.toggle('hidden', !isGraph);
    this.readout.classList.toggle('hidden', !isGraph);
    if (isGraph) {
      if (!page.graphConfig) page.graphConfig = defaultGraphConfig();
      this.syncGraphPanel();
    }

    this.renderNotes();
    this.redraw();
  }

  syncGraphPanel() {
    const page = this.currentPage();
    if (!page?.graphConfig) return;
    const gc = page.graphConfig;

    document.getElementById('g-xmin').value = gc.xMin;
    document.getElementById('g-xmax').value = gc.xMax;
    document.getElementById('g-ymin').value = gc.yMin;
    document.getElementById('g-ymax').value = gc.yMax;
    document.getElementById('g-grid').checked = gc.showGrid !== false;

    const list = document.getElementById('graph-fn-list');
    list.innerHTML = '';
    gc.functions.forEach((fnObj, idx) => {
      const row = document.createElement('div');
      row.className = 'fn-row';
      const dot = document.createElement('span');
      dot.className = 'fn-dot';
      dot.style.background = fnObj.color;

      const input = document.createElement('input');
      input.className = 'fn-expr';
      input.value = fnObj.expr;
      input.disabled = this.readOnly;
      input.addEventListener('change', () => {
        fnObj.expr = input.value.trim();
        this.redraw();
        this.evaluateAtX();
      });

      row.appendChild(dot);
      row.appendChild(input);

      if (!this.readOnly) {
        const del = document.createElement('button');
        del.className = 'btn btn-sm btn-ghost';
        del.textContent = '×';
        del.addEventListener('click', () => {
          gc.functions.splice(idx, 1);
          this.syncGraphPanel();
          this.redraw();
        });
        row.appendChild(del);
      }
      list.appendChild(row);
    });

    document.getElementById('new-fn-input').disabled = this.readOnly;
    document.getElementById('btn-add-fn').disabled = this.readOnly;
    this.evaluateAtX();
  }

  addGraphFunction() {
    if (this.readOnly) return;
    const page = this.currentPage();
    if (!page?.graphConfig) return;
    const input = document.getElementById('new-fn-input');
    const expr = input.value.trim();
    if (!expr) return;
    try {
      compileExpression(expr);
    } catch (err) {
      this.toast(`Math syntax error: ${err.message}`, true);
      return;
    }
    const idx = page.graphConfig.functions.length;
    page.graphConfig.functions.push({
      id: `fn-${Date.now()}`,
      expr,
      color: FN_COLORS[idx % FN_COLORS.length],
      label: `f${idx + 1}(x)`
    });
    input.value = '';
    this.syncGraphPanel();
    this.redraw();
  }

  evaluateAtX() {
    const page = this.currentPage();
    const out = document.getElementById('eval-results');
    if (!page?.graphConfig || !out) return;
    const xVal = Number(document.getElementById('eval-x-input').value);
    if (Number.isNaN(xVal)) {
      out.textContent = 'Enter a valid number for x';
      return;
    }
    out.innerHTML = '';
    for (const fnObj of page.graphConfig.functions) {
      const line = document.createElement('div');
      try {
        const fn = compileExpression(fnObj.expr);
        const y = fn(xVal);
        line.style.color = fnObj.color;
        line.textContent = `${fnObj.expr}  =>  ${Number.isFinite(y) ? y.toFixed(4).replace(/\.?0+$/, '') : 'undefined'}`;
      } catch {
        line.style.color = '#f87171';
        line.textContent = `${fnObj.expr} => syntax error`;
      }
      out.appendChild(line);
    }
  }

  #resizeCanvas() {
    const stage = document.getElementById('canvas-stage');
    const rect = stage.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(300, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(240, Math.floor(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewWidth = rect.width;
    this.viewHeight = rect.height;
    this.redraw();
  }

  #getCanvasPoint(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }

  #pushUndo(page) {
    const stack = this.undoStacks.get(page.id) || [];
    stack.push(JSON.stringify(page.strokes));
    if (stack.length > 40) stack.shift();
    this.undoStacks.set(page.id, stack);
    this.redoStacks.set(page.id, []);
  }

  undo() {
    const page = this.currentPage();
    if (!page || this.readOnly) return;
    const stack = this.undoStacks.get(page.id) || [];
    if (!stack.length) return;
    const redo = this.redoStacks.get(page.id) || [];
    redo.push(JSON.stringify(page.strokes));
    this.redoStacks.set(page.id, redo);
    page.strokes = JSON.parse(stack.pop());
    this.redraw();
  }

  redo() {
    const page = this.currentPage();
    if (!page || this.readOnly) return;
    const redo = this.redoStacks.get(page.id) || [];
    if (!redo.length) return;
    const stack = this.undoStacks.get(page.id) || [];
    stack.push(JSON.stringify(page.strokes));
    this.undoStacks.set(page.id, stack);
    page.strokes = JSON.parse(redo.pop());
    this.redraw();
  }

  clearPage() {
    const page = this.currentPage();
    if (!page || this.readOnly) return;
    this.#pushUndo(page);
    page.strokes = [];
    page.notes = [];
    this.renderNotes();
    this.redraw();
  }

  #onPointerDown(e) {
    const page = this.currentPage();
    if (!page) return;
    const pt = this.#getCanvasPoint(e);

    if (this.tool === 'pan') {
      if (page.type === 'graph') {
        this.panStart = { pt, gc: { ...page.graphConfig } };
        this.canvas.style.cursor = 'grabbing';
      }
      return;
    }

    if (this.readOnly) return;

    if (this.tool === 'text') {
      const note = {
        id: `n-${Date.now()}`,
        x: Math.max(16, pt.x - 20),
        y: Math.max(16, pt.y - 12),
        text: 'Type note...',
        color: this.color
      };
      page.notes.push(note);
      this.renderNotes(note.id);
      return;
    }

    if (this.tool === 'eraser') {
      this.#pushUndo(page);
      this.drawing = true;
      this.#eraseNear(page, pt);
      return;
    }

    this.#pushUndo(page);
    this.drawing = true;
    this.activeStroke = {
      tool: this.tool,
      color: this.color,
      width: this.tool === 'highlighter' ? this.strokeWidth * 4 : this.strokeWidth,
      points: [pt]
    };
    page.strokes.push(this.activeStroke);
    this.redraw();
  }

  #onPointerMove(e) {
    const page = this.currentPage();
    if (!page) return;
    const pt = this.#getCanvasPoint(e);

    if (page.type === 'graph') {
      this.hoverPos = pt;
      this.#updateGraphReadout(page, pt);
    }

    if (this.panStart && page.type === 'graph') {
      const dx = pt.x - this.panStart.pt.x;
      const dy = pt.y - this.panStart.pt.y;
      const xSpan = this.panStart.gc.xMax - this.panStart.gc.xMin;
      const ySpan = this.panStart.gc.yMax - this.panStart.gc.yMin;
      const wx = -(dx / this.viewWidth) * xSpan;
      const wy = (dy / this.viewHeight) * ySpan;
      page.graphConfig.xMin = Number((this.panStart.gc.xMin + wx).toFixed(3));
      page.graphConfig.xMax = Number((this.panStart.gc.xMax + wx).toFixed(3));
      page.graphConfig.yMin = Number((this.panStart.gc.yMin + wy).toFixed(3));
      page.graphConfig.yMax = Number((this.panStart.gc.yMax + wy).toFixed(3));
      this.syncGraphPanel();
      this.redraw();
      return;
    }

    if (!this.drawing) return;

    if (this.tool === 'eraser') {
      this.#eraseNear(page, pt);
      return;
    }

    if (this.activeStroke) {
      if (this.tool === 'pen' || this.tool === 'highlighter') {
        this.activeStroke.points.push(pt);
      } else {
        this.activeStroke.points[1] = pt;
      }
      this.redraw();
    }
  }

  #onPointerUp() {
    if (this.panStart) {
      this.panStart = null;
      this.canvas.style.cursor = 'grab';
    }
    this.drawing = false;
    this.activeStroke = null;
  }

  #onWheel(e) {
    const page = this.currentPage();
    if (!page || page.type !== 'graph') return;
    e.preventDefault();
    const gc = page.graphConfig;
    const factor = e.deltaY > 0 ? 1.12 : 0.88;
    const cx = (gc.xMin + gc.xMax) / 2;
    const cy = (gc.yMin + gc.yMax) / 2;
    const halfW = ((gc.xMax - gc.xMin) / 2) * factor;
    const halfH = ((gc.yMax - gc.yMin) / 2) * factor;
    gc.xMin = Number((cx - halfW).toFixed(3));
    gc.xMax = Number((cx + halfW).toFixed(3));
    gc.yMin = Number((cy - halfH).toFixed(3));
    gc.yMax = Number((cy + halfH).toFixed(3));
    this.syncGraphPanel();
    this.redraw();
  }

  #eraseNear(page, pt) {
    const threshold = 16;
    const before = page.strokes.length;
    page.strokes = page.strokes.filter((s) =>
      !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < threshold)
    );
    if (page.strokes.length !== before) {
      this.redraw();
    }
  }

  #updateGraphReadout(page, pt) {
    const gc = page.graphConfig;
    if (!gc || !this.viewWidth || !this.viewHeight) return;
    const x = gc.xMin + (pt.x / this.viewWidth) * (gc.xMax - gc.xMin);
    const y = gc.yMax - (pt.y / this.viewHeight) * (gc.yMax - gc.yMin);
    const parts = [`Cursor: (${x.toFixed(2)}, ${y.toFixed(2)})`];
    for (const fnObj of gc.functions) {
      try {
        const val = compileExpression(fnObj.expr)(x);
        if (Number.isFinite(val)) {
          parts.push(`${fnObj.expr}: ${val.toFixed(2)}`);
        }
      } catch {
        // ignore invalid
      }
    }
    this.readout.textContent = parts.join('   |   ');
  }

  renderNotes(focusId = null) {
    const page = this.currentPage();
    this.notesLayer.innerHTML = '';
    if (!page) return;
    const isLight = page.type === 'blank' || page.type === 'lined' || page.type === 'squared';

    for (const note of page.notes || []) {
      const box = document.createElement('div');
      box.className = `canvas-note ${isLight ? 'light-paper' : ''}`;
      box.style.left = `${note.x}px`;
      box.style.top = `${note.y}px`;
      box.style.color = note.color || (isLight ? '#1e293b' : '#f8fafc');

      if (this.readOnly) {
        box.textContent = note.text;
      } else {
        const del = document.createElement('button');
        del.className = 'note-del-btn';
        del.textContent = '×';
        del.addEventListener('click', (ev) => {
          ev.stopPropagation();
          page.notes = page.notes.filter((n) => n.id !== note.id);
          this.renderNotes();
        });
        box.appendChild(del);

        const ta = document.createElement('textarea');
        ta.value = note.text;
        ta.addEventListener('input', () => {
          note.text = ta.value;
        });
        box.appendChild(ta);

        // Dragging note by box edge
        box.addEventListener('pointerdown', (ev) => {
          if (ev.target === ta || ev.target === del) return;
          ev.preventDefault();
          const startX = ev.clientX - note.x;
          const startY = ev.clientY - note.y;
          const onMove = (mEv) => {
            note.x = Math.max(4, mEv.clientX - startX);
            note.y = Math.max(4, mEv.clientY - startY);
            box.style.left = `${note.x}px`;
            box.style.top = `${note.y}px`;
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });

        if (note.id === focusId) {
          requestAnimationFrame(() => ta.focus());
        }
      }

      this.notesLayer.appendChild(box);
    }
  }

  redraw() {
    const page = this.currentPage();
    if (!page || !this.viewWidth || !this.viewHeight) return;
    const ctx = this.ctx;
    const w = this.viewWidth;
    const h = this.viewHeight;

    ctx.clearRect(0, 0, w, h);
    this.#drawBackground(ctx, page, w, h);

    if (page.type === 'graph') {
      this.#drawGraph(ctx, page.graphConfig, w, h);
    }

    for (const stroke of page.strokes || []) {
      this.#drawStroke(ctx, stroke);
    }
  }

  #drawBackground(ctx, page, w, h) {
    if (page.type === 'whiteboard') {
      ctx.fillStyle = '#131722';
      ctx.fillRect(0, 0, w, h);
      // Subtle dot matrix
      ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
      for (let x = 24; x < w; x += 28) {
        for (let y = 24; y < h; y += 28) {
          ctx.fillRect(x, y, 1.5, 1.5);
        }
      }
      return;
    }

    if (page.type === 'graph') {
      ctx.fillStyle = '#0d1321';
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (page.type === 'blank') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (page.type === 'lined') {
      ctx.fillStyle = '#fffef8';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#bfdbfe';
      ctx.lineWidth = 1;
      for (let y = 44; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // Red margin line
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(84, 0);
      ctx.lineTo(84, h);
      ctx.stroke();
      return;
    }

    if (page.type === 'squared') {
      ctx.fillStyle = '#fafafa';
      ctx.fillRect(0, 0, w, h);
      const step = 22;
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += step) {
        ctx.strokeStyle = x % (step * 5) === 0 ? '#94a3b8' : '#dbeafe';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += step) {
        ctx.strokeStyle = y % (step * 5) === 0 ? '#94a3b8' : '#dbeafe';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }
  }

  #drawGraph(ctx, gc, w, h) {
    if (!gc) return;
    const { xMin, xMax, yMin, yMax } = gc;
    const toPxX = (x) => ((x - xMin) / (xMax - xMin)) * w;
    const toPxY = (y) => ((yMax - y) / (yMax - yMin)) * h;

    const chooseStep = (span) => {
      const raw = span / 10;
      const pow = Math.pow(10, Math.floor(Math.log10(raw)));
      const norm = raw / pow;
      if (norm < 1.5) return pow;
      if (norm < 3.5) return 2 * pow;
      if (norm < 7.5) return 5 * pow;
      return 10 * pow;
    };

    const stepX = chooseStep(xMax - xMin);
    const stepY = chooseStep(yMax - yMin);

    if (gc.showGrid !== false) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      const startX = Math.ceil(xMin / stepX) * stepX;
      for (let x = startX; x <= xMax; x += stepX) {
        const px = toPxX(x);
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
        ctx.stroke();
      }
      const startY = Math.ceil(yMin / stepY) * stepY;
      for (let y = startY; y <= yMax; y += stepY) {
        const py = toPxY(y);
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
        ctx.stroke();
      }
    }

    // Axes
    const originX = toPxX(0);
    const originY = toPxY(0);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.lineWidth = 1.5;
    if (originY >= 0 && originY <= h) {
      ctx.beginPath();
      ctx.moveTo(0, originY);
      ctx.lineTo(w, originY);
      ctx.stroke();
    }
    if (originX >= 0 && originX <= w) {
      ctx.beginPath();
      ctx.moveTo(originX, 0);
      ctx.lineTo(originX, h);
      ctx.stroke();
    }

    // Tick labels
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px ui-monospace, Consolas, monospace';
    const labelY = Math.min(Math.max(originY + 14, 14), h - 6);
    for (let x = Math.ceil(xMin / stepX) * stepX; x <= xMax; x += stepX) {
      if (Math.abs(x) < 1e-9) continue;
      ctx.fillText(Number(x.toFixed(2)).toString(), toPxX(x) + 3, labelY);
    }
    const labelX = Math.min(Math.max(originX + 6, 6), w - 36);
    for (let y = Math.ceil(yMin / stepY) * stepY; y <= yMax; y += stepY) {
      if (Math.abs(y) < 1e-9) continue;
      ctx.fillText(Number(y.toFixed(2)).toString(), labelX, toPxY(y) - 3);
    }

    // Functions
    for (const fnObj of gc.functions || []) {
      let fn;
      try {
        fn = compileExpression(fnObj.expr);
      } catch {
        continue;
      }
      ctx.save();
      ctx.strokeStyle = fnObj.color || '#60a5fa';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      let started = false;
      let prevY = null;
      const samples = Math.max(400, Math.floor(w));
      for (let i = 0; i <= samples; i++) {
        const px = (i / samples) * w;
        const x = xMin + (i / samples) * (xMax - xMin);
        const y = fn(x);
        if (!Number.isFinite(y) || Math.abs(y) > 1e6) {
          started = false;
          prevY = null;
          continue;
        }
        const py = toPxY(y);
        if (prevY !== null && Math.abs(py - prevY) > h * 0.7) {
          started = false;
        }
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
        prevY = py;
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  #drawStroke(ctx, s) {
    const pts = s.points || [];
    if (!pts.length) return;
    ctx.save();
    ctx.strokeStyle = s.color || '#60a5fa';
    ctx.lineWidth = s.width || 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (s.tool === 'highlighter') {
      ctx.globalAlpha = 0.32;
    }

    if (s.tool === 'pen' || s.tool === 'highlighter') {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    } else if (pts.length >= 2) {
      const a = pts[0];
      const b = pts[pts.length - 1];
      if (s.tool === 'line') {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      } else if (s.tool === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const head = 12 + s.width;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - head * Math.cos(angle - Math.PI / 6), b.y - head * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - head * Math.cos(angle + Math.PI / 6), b.y - head * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
      } else if (s.tool === 'rect') {
        ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
      } else if (s.tool === 'circle') {
        const rx = Math.abs(b.x - a.x) / 2;
        const ry = Math.abs(b.y - a.y) / 2;
        const cx = (a.x + b.x) / 2;
        const cy = (a.y + b.y) / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  exportPng() {
    const page = this.currentPage();
    if (!page) return;
    // Render notes onto a temporary composite canvas for export
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = this.canvas.width;
    exportCanvas.height = this.canvas.height;
    const ectx = exportCanvas.getContext('2d');
    ectx.drawImage(this.canvas, 0, 0);
    const dpr = window.devicePixelRatio || 1;
    ectx.scale(dpr, dpr);
    for (const n of page.notes || []) {
      ectx.fillStyle = n.color || '#f8fafc';
      ectx.font = '14px Segoe UI, sans-serif';
      n.text.split('\n').forEach((line, idx) => {
        ectx.fillText(line, n.x + 6, n.y + 18 + idx * 18);
      });
    }
    const link = document.createElement('a');
    link.download = `${(this.sheet.title || 'chatnlg-sheet').replace(/[^a-z0-9_-]+/gi, '_')}.png`;
    link.href = exportCanvas.toDataURL('image/png');
    link.click();
    this.toast('Exported PNG image');
  }
}
