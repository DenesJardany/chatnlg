const CONSTANTS = {
  pi: Math.PI,
  e: Math.E
};

const FUNCTIONS = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil
};

function tokenize(expr) {
  const tokens = [];
  let i = 0;
  const s = String(expr || '').trim();

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < s.length && /[0-9.]/.test(s[i])) {
        num += s[i++];
      }
      const val = Number(num);
      if (Number.isNaN(val)) throw new Error(`Invalid number: ${num}`);
      tokens.push({ type: 'num', value: val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (i < s.length && /[a-zA-Z]/.test(s[i])) {
        ident += s[i++];
      }
      tokens.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }
    if ('+-*/^()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected character: ${ch}`);
  }

  // Insert implicit multiplication tokens
  const expanded = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const curr = tokens[idx];
    const prev = expanded[expanded.length - 1];
    if (prev) {
      const prevIsValue =
        prev.type === 'num' ||
        (prev.type === 'ident' && !(prev.value in FUNCTIONS)) ||
        (prev.type === 'op' && prev.value === ')');
      const currStartsValue =
        curr.type === 'num' ||
        curr.type === 'ident' ||
        (curr.type === 'op' && curr.value === '(');

      if (prevIsValue && currStartsValue) {
        expanded.push({ type: 'op', value: '*' });
      }
    }
    expanded.push(curr);
  }
  return expanded;
}

export function compileExpression(expr) {
  const tokens = tokenize(expr);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr() {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      const l = left;
      const r = right;
      left = op === '+' ? (x) => l(x) + r(x) : (x) => l(x) - r(x);
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parsePower();
      const l = left;
      const r = right;
      left = op === '*' ? (x) => l(x) * r(x) : (x) => l(x) / r(x);
    }
    return left;
  }

  function parsePower() {
    let base = parseUnary();
    if (peek()?.type === 'op' && peek().value === '^') {
      consume();
      const exp = parsePower(); // right-associative
      const b = base;
      return (x) => Math.pow(b(x), exp(x));
    }
    return base;
  }

  function parseUnary() {
    if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const inner = parseUnary();
      return op === '-' ? (x) => -inner(x) : inner;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.type === 'num') {
      consume();
      const val = tok.value;
      return () => val;
    }

    if (tok.type === 'op' && tok.value === '(') {
      consume();
      const inner = parseExpr();
      if (peek()?.type !== 'op' || peek().value !== ')') {
        throw new Error('Missing closing parenthesis');
      }
      consume();
      return inner;
    }

    if (tok.type === 'ident') {
      consume();
      if (tok.value === 'x') {
        return (x) => x;
      }
      if (tok.value in CONSTANTS) {
        const c = CONSTANTS[tok.value];
        return () => c;
      }
      if (tok.value in FUNCTIONS) {
        const fn = FUNCTIONS[tok.value];
        if (peek()?.type === 'op' && peek().value === '(') {
          consume();
          const arg = parseExpr();
          if (peek()?.type !== 'op' || peek().value !== ')') {
            throw new Error(`Missing ')' after ${tok.value}(`);
          }
          consume();
          return (x) => fn(arg(x));
        }
        const arg = parseUnary();
        return (x) => fn(arg(x));
      }
      throw new Error(`Unknown identifier: ${tok.value}`);
    }

    throw new Error(`Unexpected token: ${tok.value}`);
  }

  if (tokens.length === 0) return () => NaN;
  const fn = parseExpr();
  if (pos < tokens.length) {
    throw new Error(`Unexpected token: ${tokens[pos].value}`);
  }
  return fn;
}
