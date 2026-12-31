/*
 * Dam i hytta: reglene og datamotstanderen. Har ingen grafikk, så filen kan også testes i Node.
 *
 * Vanlig dam på 8 x 8 ruter: brikker går skrått forover, men kan slå både forover og bakover.
 * Man må slå når man kan, og fortsette så lenge det er mer å slå. En dame går så langt hun vil.
 * Slåtte brikker blir liggende til trekket er ferdig, og kan ikke hoppes over to ganger.
 *
 * Brettet er 64 tall: 1 = spillerens brikke, 2 = spillerens dame, -1 og -2 = motstanderens, 0 = tomt.
 * Rute 0 er øverst til venstre. Spilleren (1) sitter nederst og går mot rad 0.
 */
(function (root) {
  "use strict";

  const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  // RAY[rute][retning] = rutene bortover i den retningen
  const RAY = [];
  for (let s = 0; s < 64; s++) {
    RAY.push(DIRS.map(([dr, dc]) => {
      const out = [];
      for (let r = (s >> 3) + dr, c = (s & 7) + dc; r >= 0 && c >= 0 && r < 8 && c < 8; r += dr, c += dc) out.push(r * 8 + c);
      return out;
    }));
  }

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

  // Alle hopp videre fra en rute. Finner de ingen, er slaget ferdig og legges i out.
  function jumps(b, at, king, side, path, taken, out) {
    let found = false;
    for (let d = 0; d < 4; d++) {
      const ray = RAY[at][d];
      let i = 0;
      if (king) while (i < ray.length && b[ray[i]] === 0) i++;
      if (i + 1 >= ray.length) continue;
      const hit = ray[i];
      if (b[hit] * side >= 0 || taken.includes(hit) || b[ray[i + 1]] !== 0) continue;
      found = true;
      taken.push(hit);
      const lands = [];
      for (let j = i + 1; j < ray.length && b[ray[j]] === 0; j++) {
        lands.push(ray[j]);
        if (!king) break;
      }
      // En dame må lande der hun kan slå videre, hvis det finnes en slik rute
      const further = lands.length > 1 ? lands.filter((l) => canJump(b, l, side, taken)) : lands;
      for (const l of further.length ? further : lands) {
        path.push(l);
        jumps(b, l, king, side, path, taken, out);
        path.pop();
      }
      taken.pop();
    }
    if (!found && taken.length) out.push({ from: path[0], path: path.slice(1), taken: taken.slice() });
  }
  function canJump(b, at, side, taken) {
    for (let d = 0; d < 4; d++) {
      const ray = RAY[at][d];
      let i = 0;
      while (i < ray.length && b[ray[i]] === 0) i++;
      if (i + 1 < ray.length && b[ray[i]] * side < 0 && !taken.includes(ray[i]) && b[ray[i + 1]] === 0) return true;
    }
    return false;
  }

  // Lovlige trekk: { from, path: [ruter man lander på], taken: [ruter som slås] }
  function moves(b, side) {
    const out = [];
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (p * side <= 0) continue;
      b[s] = 0; // brikken står ikke i veien for seg selv
      jumps(b, s, p === 2 || p === -2, side, [s], [], out);
      b[s] = p;
    }
    if (out.length) return out;
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (p * side <= 0) continue;
      const king = p === 2 || p === -2;
      const from = king ? 0 : side > 0 ? 0 : 2, to = king ? 4 : from + 2;
      for (let d = from; d < to; d++) {
        const ray = RAY[s][d];
        for (let j = 0; j < ray.length && b[ray[j]] === 0; j++) {
          out.push({ from: s, path: [ray[j]], taken: [] });
          if (!king) break;
        }
      }
    }
    return out;
  }

  const crowns = (p, to) => (p === 1 && to < 8) || (p === -1 && to > 55);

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
      else v = 290 + mid + (r === 7 - c ? 12 : 0); // damen trives på den lange diagonalen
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
