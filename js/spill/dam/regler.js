/*
 * Dam i hytta: reglene og datamotstanderen. Har ingen grafikk, så filen kan også testes i Node.
 *
 * Engelsk dam (checkers) på 8 x 8 ruter: brikker går og slår bare skrått forover. En dame går og slår
 * i alle retninger, men bare ett felt om gangen. Man må slå når man kan, og fortsette så lenge det er
 * mer å slå med samme brikke. Kommer en brikke til siste rad, blir den dame og trekket er over.
 *
 * Brettet er 64 tall: 1 = spillerens brikke, 2 = spillerens dame, -1 og -2 = motstanderens, 0 = tomt.
 * Rute 0 er øverst til venstre. Spilleren (1) sitter nederst og går mot rad 0.
 */
(function (root) {
  "use strict";

  const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  // STEP[rute][retning] = naboruta, og JUMP = ruta bak den (-1 hvis den er utenfor brettet)
  const reach = (n) => Array.from({ length: 64 }, (_, s) => DIRS.map(([dr, dc]) => {
    const r = (s >> 3) + dr * n, c = (s & 7) + dc * n;
    return r >= 0 && c >= 0 && r < 8 && c < 8 ? r * 8 + c : -1;
  }));
  const STEP = reach(1), JUMP = reach(2);
  // Retningene en brikke kan gå: retning 0 og 1 er oppover, 2 og 3 er nedover
  const first = (p) => (p === -1 ? 2 : 0);
  const end = (p) => (p === 1 ? 2 : 4);

  function startBoard() {
    const b = new Int8Array(64);
    for (let s = 0; s < 64; s++) {
      const r = s >> 3;
      if (((r + (s & 7)) & 1) === 0) continue; // bare de mørke rutene
      if (r < 3) b[s] = -1;
      if (r > 4) b[s] = 1;
    }
    return b;
  }

  const crowns = (p, to) => (p === 1 && to < 8) || (p === -1 && to > 55);

  // Alle hopp videre fra en rute. Finnes det ingen, er slaget ferdig og legges i out.
  function jumps(b, at, p, path, taken, out) {
    let found = false;
    if (!taken.length || !crowns(p, at)) {
      for (let d = first(p); d < end(p); d++) {
        const hit = STEP[at][d], to = JUMP[at][d];
        if (to < 0 || b[hit] * p >= 0 || b[to] !== 0 || taken.includes(hit)) continue;
        found = true;
        path.push(to);
        taken.push(hit);
        jumps(b, to, p, path, taken, out);
        path.pop();
        taken.pop();
      }
    }
    if (!found && taken.length) out.push({ from: path[0], path: path.slice(1), taken: taken.slice() });
  }

  // Lovlige trekk: { from, path: [ruter man lander på], taken: [ruter som slås] }
  function moves(b, side) {
    const out = [];
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (p * side <= 0) continue;
      b[s] = 0; // brikken står ikke i veien for seg selv
      jumps(b, s, p, [s], [], out);
      b[s] = p;
    }
    if (out.length) return out;
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (p * side <= 0) continue;
      for (let d = first(p); d < end(p); d++) {
        const to = STEP[s][d];
        if (to >= 0 && b[to] === 0) out.push({ from: s, path: [to], taken: [] });
      }
    }
    return out;
  }

  // Gjør trekket på brettet og gir tilbake det som trengs for å angre det
  function play(b, m) {
    const p = b[m.from], to = m.path[m.path.length - 1];
    const undo = { p, to, took: m.taken.map((s) => b[s]) };
    b[m.from] = 0;
    for (const s of m.taken) b[s] = 0;
    b[to] = crowns(p, to) ? p * 2 : p;
    return undo;
  }
  function takeBack(b, m, u) {
    b[u.to] = 0;
    b[m.from] = u.p;
    m.taken.forEach((s, i) => { b[s] = u.took[i]; });
  }

  // ---------- Datamotstanderen ----------
  // Hvor god stillingen er for "side", i hundredels brikker
  function evaluate(b, side) {
    let sum = 0, mine = 0, theirs = 0;
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (!p) continue;
      const r = s >> 3, c = s & 7;
      const mid = c > 1 && c < 6 && r > 1 && r < 6 ? 5 : 0;
      let v;
      if (p === 1) v = 100 + (7 - r) * 3 + mid + (r === 7 ? 9 : 0);
      else if (p === -1) v = 100 + r * 3 + mid + (r === 0 ? 9 : 0);
      else v = 150 + mid * 2; // damen er sterkest midt på brettet
      if (p > 0) { sum += v; mine += v; } else { sum -= v; theirs += v; }
    }
    // Den som leder, tjener på å bytte brikker
    sum += ((mine - theirs) * 40) / (mine + theirs + 1);
    return sum * side;
  }
  const WIN = 100000;

  function search(b, side, depth, alpha, beta, ply) {
    const list = moves(b, side);
    if (!list.length) return ply - WIN;
    // Ikke stopp midt i en slagveksling
    if (depth <= 0 && (!list[0].taken.length || ply > 24)) return evaluate(b, side);
    if (list[0].taken.length > 0 && list.length > 1) list.sort((x, y) => y.taken.length - x.taken.length);
    for (const m of list) {
      const u = play(b, m);
      const v = -search(b, -side, depth - 1, -beta, -alpha, ply + 1);
      takeBack(b, m, u);
      if (v > alpha) {
        alpha = v;
        if (alpha >= beta) break;
      }
    }
    return alpha;
  }

  /*
   * Nivåene. depth = så mange trekk fram maskinen ser, slip = hvor ofte den spiller uten å tenke seg om,
   * blur = hvor mye den bommer på vurderingen (i hundredels brikker), ms = lengste tenketid.
   */
  const LEVELS = {
    lett: { depth: 1, slip: 0.3, blur: 60, ms: 200 },
    middels: { depth: 3, slip: 0.05, blur: 18, ms: 400 },
    vanskelig: { depth: 16, slip: 0, blur: 0, ms: 1300 },
  };

  // Samme søk, men tar en pause (yield) etter hver lille gren
  function* deepSearch(b, side, depth, alpha, beta, ply) {
    if (depth <= 3) {
      const v = search(b, side, depth, alpha, beta, ply);
      yield;
      return v;
    }
    const list = moves(b, side);
    if (!list.length) return ply - WIN;
    for (const m of list) {
      const u = play(b, m);
      const v = -(yield* deepSearch(b, -side, depth - 1, -beta, -alpha, ply + 1));
      takeBack(b, m, u);
      if (v > alpha) {
        alpha = v;
        if (alpha >= beta) break;
      }
    }
    return alpha;
  }

  /*
   * Tenker i små biter, så bildet på skjermen ikke fryser. Kall run(ms) til den gir et trekk.
   * seen(b, side) sier hvor mange ganger en stilling har vært på brettet, så maskinen ikke går i ring når den leder.
   */
  function think(board, side, levelKey, seen, random) {
    const L = LEVELS[levelKey];
    const rnd = random || Math.random;
    const b = board.slice();
    const list = moves(b, side).map((m) => ({ m, v: 0, noise: (rnd() - 0.5) * 2 * L.blur, order: rnd() }));
    list.sort((x, y) => x.order - y.order); // tilfeldig rekkefølge, så to partier ikke blir like
    let best = list[0], depth = 0, spent = 0, finished = list.length < 2;
    if (!finished && rnd() < L.slip) finished = true;

    function* work() {
      while (depth < L.depth) {
        let alpha = -Infinity;
        for (const e of list) {
          const u = play(b, e.m);
          const again = seen && seen(b, -side) > 0;
          // Trekk som får støy eller gjentar en stilling, må regnes helt ut. Resten kan forkastes tidlig.
          const exact = L.blur > 0 || again;
          let v = -(yield* deepSearch(b, -side, depth, -Infinity, exact ? Infinity : -alpha, 1));
          takeBack(b, e.m, u);
          if (!exact && v <= alpha) v = alpha - 1;
          if (again) v = v > 0 ? v * 0.5 - 25 : v + 5;
          e.v = v + e.noise;
          alpha = Math.max(alpha, e.v);
        }
        list.sort((x, y) => y.v - x.v); // beste trekk først i neste runde
        best = list[0];
        depth++;
        if (Math.abs(best.v) > WIN - 100) return;
      }
    }
    const job = work();
    return {
      get depth() { return depth; },
      run(ms) {
        const t0 = performance.now();
        let t = t0;
        while (!finished && t - t0 < ms) {
          finished = job.next().done;
          t = performance.now();
        }
        spent += t - t0;
        return finished || (spent >= L.ms && depth > 0) ? best && best.m : null;
      },
    };
  }

  const api = { startBoard, moves, play, takeBack, crowns, evaluate, think, LEVELS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Dam = root.Dam || {}).rules = api;
})(typeof window === "undefined" ? globalThis : window);
