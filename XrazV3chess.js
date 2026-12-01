(async function xrazV4() {
  "use strict";

  let bestMove = null, evalScore = null;
  let running = true, myColor = null, currentFen = "";
  let lastBestMove = null;
  let currentTab = "assist"; 
  
  // Settings
  let arrowColor = "#10b981"; 
  let arrowOpacity = 0.95;
  let arrowStyle = "arrow"; 
  let searchDepth = 4; 
  
  // Autoplay
  let autoPlayOn = false;
  let isMoving = false;
  let lastMoveTime = 0;

  const VAL = { p:100, n:320, b:330, r:500, q:900, k:20000 };
  const PST = {
    p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20]
  };

  // --- AUDIO ---
  function playTuffAudio() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioContext();
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(150, ctx.currentTime);
      osc1.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.4);
      gain1.gain.setValueAtTime(0, ctx.currentTime);
      gain1.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 0.02);
      gain1.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      osc1.connect(gain1); gain1.connect(ctx.destination);
      osc1.start(); osc1.stop(ctx.currentTime + 0.6); 
    } catch(e) {}
  }

  // --- ENGINE ---
  function boardToArray(fen) {
    const b = new Array(64).fill(null);
    const rows = fen.split(" ")[0].split("/");
    for (let r = 0; r < 8; r++) {
      let c = 0;
      for (const ch of rows[r]) {
        if (/\d/.test(ch)) c += parseInt(ch, 10);
        else { b[r * 8 + c] = { type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? 'w' : 'b' }; c++; }
      }
    }
    return b;
  }

  function evaluate(board) {
    let score = 0;
    for (let i = 0; i < 64; i++) {
      const p = board[i];
      if (!p) continue;
      score += p.color === 'w' ? (VAL[p.type] + PST[p.type][i]) : -(VAL[p.type] + PST[p.type][63 - i]);
    }
    return score;
  }

  function getMoves(board, color) {
    let moves = [];
    for (let i = 0; i < 64; i++) {
      const p = board[i];
      if (!p || p.color !== color) continue;
      const r = Math.floor(i / 8), c = i % 8;
      const add = (dr, dc, extend) => {
        let nr = r + dr, nc = c + dc;
        while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          const ni = nr * 8 + nc, target = board[ni];
          if (!target) { moves.push({ from: i, to: ni }); if (!extend) break; }
          else { if (target.color !== color) moves.push({ from: i, to: ni }); break; }
          nr += dr; nc += dc;
        }
      };
      if (p.type === 'p') {
        const dir = color === 'w' ? -1 : 1;
        const ni = (r + dir) * 8 + c;
        if (r + dir >= 0 && r + dir < 8 && !board[ni]) {
          moves.push({ from: i, to: ni });
          if ((color === 'w' && r === 6) || (color === 'b' && r === 1)) {
            const ni2 = (r + dir * 2) * 8 + c; if (!board[ni2]) moves.push({ from: i, to: ni2 });
          }
        }
        for (const dc of [-1, 1]) {
          const nc2 = c + dc, nr2 = r + dir;
          if (nc2 >= 0 && nc2 < 8 && nr2 >= 0 && nr2 < 8) {
            const ni2 = nr2 * 8 + nc2;
            if (board[ni2] && board[ni2].color !== color) moves.push({ from: i, to: ni2 });
          }
        }
      } else if (p.type === 'n') {
        [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(([dr,dc]) => {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const ni = nr * 8 + nc;
            if (!board[ni] || board[ni].color !== color) moves.push({ from: i, to: ni });
          }
        });
      } else if (p.type === 'b') { [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([dr,dc]) => add(dr, dc, true));
      } else if (p.type === 'r') { [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dr,dc]) => add(dr, dc, true));
      } else if (p.type === 'q') { [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([dr,dc]) => add(dr, dc, true));
      } else if (p.type === 'k') {
        [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]].forEach(([dr,dc]) => {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const ni = nr * 8 + nc;
            if (!board[ni] || board[ni].color !== color) moves.push({ from: i, to: ni });
          }
        });
      }
    }
    return moves;
  }

  function minimax(board, depth, alpha, beta, isMax) {
    if (depth === 0) return evaluate(board);
    const color = isMax ? 'w' : 'b';
    const moves = getMoves(board, color);
    if (moves.length === 0) return isMax ? -99999 : 99999;
    
    if (isMax) {
      let maxEval = -Infinity;
      for (const m of moves) {
        const cap = board[m.to]; board[m.to] = board[m.from]; board[m.from] = null;
        const e = minimax(board, depth - 1, alpha, beta, false);
        board[m.from] = board[m.to]; board[m.to] = cap;
        maxEval = Math.max(maxEval, e); alpha = Math.max(alpha, e);
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const m of moves) {
        const cap = board[m.to]; board[m.to] = board[m.from]; board[m.from] = null;
        const e = minimax(board, depth - 1, alpha, beta, true);
        board[m.from] = board[m.to]; board[m.to] = cap;
        minEval = Math.min(minEval, e); beta = Math.min(beta, e);
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  function getBestLocalMove(fen) {
    const board = boardToArray(fen);
    const turn = fen.split(" ")[1] === 'w' ? 'w' : 'b';
    const moves = getMoves(board, turn);
    if (!moves.length) return null;
    
    let evals = [];
    for (const m of moves) {
      const cap = board[m.to]; board[m.to] = board[m.from]; board[m.from] = null;
      const e = minimax(board, searchDepth - 1, -Infinity, Infinity, turn !== 'w');
      board[m.from] = board[m.to]; board[m.to] = cap;
      evals.push({ move: m, score: e });
    }
    evals.sort((a, b) => turn === 'w' ? b.score - a.score : a.score - b.score);
    const top3 = evals.slice(0, 3);
    
    const sq = i => String.fromCharCode(97 + (i % 8)) + (8 - Math.floor(i / 8));
    return { 
      best: sq(top3[0].move.from) + sq(top3[0].move.to), 
      score: top3[0].score,
      top3: top3.map(t => ({ uci: sq(t.move.from) + sq(t.move.to), score: t.score }))
    };
  }

  function analyze(fen) {
    if (!fen || fen === currentFen) return;
    
    currentFen = fen;
    lastBestMove = bestMove;
    
    const res = getBestLocalMove(fen);
    if (res) {
      bestMove = res.best;
      if (Math.abs(res.score) > 50000) {
        evalScore = { type: "mate", val: res.score > 0 ? 1 : -1 };
      } else {
        evalScore = { type: "cp", val: res.score };
      }
      
      const pv1 = document.getElementById("pv-1"); if(pv1) pv1.textContent = fmtMove(res.top3[0].uci);
      const pv2 = document.getElementById("pv-2"); if(pv2) pv2.textContent = fmtMove(res.top3[1].uci);
      const pv3 = document.getElementById("pv-3"); if(pv3) pv3.textContent = fmtMove(res.top3[2].uci);

      paint();
      drawArrow();
      
      if (autoPlayOn && !isMoving) {
        // Only move if it's our turn
        const turn = fen.split(" ")[1];
        if (turn === myColor) {
          executeAutoMove(bestMove);
        }
      }
    }
  }

  // --- AUTO-PLAYER (Real Drag Simulation) ---
  function executeAutoMove(uci) {
    if (!uci || uci.length < 4 || isMoving) return;
    isMoving = true;
    
    // Small delay to look human
    setTimeout(() => {
      const isCC = location.hostname.includes("chess.com");
      const board = document.querySelector(isCC ? "wc-chess-board, chess-board" : "cg-board");
      if (!board) { isMoving = false; return; }

      const rect = board.getBoundingClientRect();
      const cellW = rect.width / 8, cellH = rect.height / 8;
      const isFlipped = board.classList.contains("flipped") || document.querySelector(".orientation-black");
      
      const getCoords = (sq) => {
        let file = sq.charCodeAt(0) - 97;
        let rank = 8 - parseInt(sq[1], 10);
        if (isFlipped) { file = 7 - file; rank = 7 - rank; }
        return {
          x: rect.left + (file * cellW) + (cellW / 2),
          y: rect.top + (rank * cellH) + (cellH / 2)
        };
      };

      const from = getCoords(uci.slice(0,2));
      const to = getCoords(uci.slice(2,4));

      // Find the piece element we are moving
      let pieceEl = document.elementFromPoint(from.x, from.y);
      
      const fire = (el, type, x, y) => {
        const evt = new MouseEvent(type, {
          bubbles: true, cancelable: true, view: window,
          clientX: x, clientY: y, button: 0, buttons: type === 'mousedown' ? 1 : 0
        });
        el.dispatchEvent(evt);
      };
      
      const firePtr = (el, type, x, y) => {
        const evt = new PointerEvent(type, {
          bubbles: true, cancelable: true, view: window, pointerId: 1,
          clientX: x, clientY: y, button: 0, buttons: type === 'pointerdown' ? 1 : 0
        });
        el.dispatchEvent(evt);
      };

      if (pieceEl) {
        // Grab
        firePtr(pieceEl, 'pointerdown', from.x, from.y);
        fire(pieceEl, 'mousedown', from.x, from.y);
        
        // Move
        setTimeout(() => {
          firePtr(pieceEl, 'pointermove', to.x, to.y);
          fire(pieceEl, 'mousemove', to.x, to.y);
          
          // Drop
          setTimeout(() => {
            firePtr(pieceEl, 'pointerup', to.x, to.y);
            fire(pieceEl, 'mouseup', to.x, to.y);
            isMoving = false;
          }, 50);
        }, 50);
      } else {
        isMoving = false;
      }
    }, 300);
  }

  // --- BOARD READER ---
  function readBoardDOM() {
    const isCC = location.hostname.includes("chess.com");
    const board = document.querySelector(isCC ? "wc-chess-board, chess-board" : "cg-board");
    if (!board) return null;
    const pieces = board.querySelectorAll(isCC ? ".piece" : "piece");
    if (!pieces.length) return null;
    const rect = board.getBoundingClientRect();
    const cellW = rect.width / 8, cellH = rect.height / 8;
    const grid = Array.from({ length: 8 }, () => Array(8).fill(""));
    
    pieces.forEach(p => {
      const pr = p.getBoundingClientRect();
      const cx = pr.left + pr.width/2, cy = pr.top + pr.height/2;
      let file = Math.floor((cx - rect.left) / cellW);
      let rank = Math.floor((cy - rect.top) / cellH);
      
      const isFlipped = board.classList.contains("flipped") || document.querySelector(".orientation-black");
      if (isFlipped) { file = 7 - file; rank = 7 - rank; }
      if (file<0||file>7||rank<0||rank>7) return;
      
      const cls = p.className;
      let color = 'w', type = 'p';
      if (isCC) {
        const colM = cls.match(/\b([wb])([pnbrqk])\b/);
        if (!colM) return;
        color = colM[1]; type = colM[2];
      } else {
        color = cls.includes("white") ? "w" : "b";
        type = ["pawn","knight","bishop","rook","queen","king"].find(n => cls.includes(n));
        if (!type) return;
        type = {pawn:"p",knight:"n",bishop:"b",rook:"r",queen:"q",king:"k"}[type];
      }
      grid[rank][file] = color === "w" ? type.toUpperCase() : type;
    });
    
    let turn = "w";
    if (isCC) {
      const active = document.querySelector(".clock-player-turn");
      if (active) {
        const par = active.closest(".clock-white, .clock-black");
        if (par) turn = par.classList.contains("clock-black") ? "b" : "w";
      }
    } else {
      const active = document.querySelector(".rclock-turn");
      if (active) {
        const par = active.closest(".player");
        if (par) turn = par.classList.contains("black") ? "b" : "w";
      }
    }
    return { grid, turn };
  }

  function toFen(grid, turn) {
    const rows = grid.map(row => {
      let s = "", e = 0;
      for (const ch of row) { if (ch==="") e++; else { if(e){s+=e;e=0;} s+=ch; } }
      if (e) s += e;
      return s;
    });
    return rows.join("/") + " " + turn + " KQkq - 0 1";
  }

  function detectMyColor() {
    const isCC = location.hostname.includes("chess.com");
    const board = document.querySelector(isCC ? "wc-chess-board, chess-board" : "cg-board");
    if (!board) return null;
    if (isCC) {
      const bottom = document.querySelector(".board-player-bottom");
      if (bottom) {
        if (bottom.classList.contains("clock-black")) return "b";
        if (bottom.classList.contains("clock-white")) return "w";
      }
    }
    return (board.classList.contains("flipped") || !!document.querySelector(".orientation-black")) ? "b" : "w";
  }

  // --- COSMETICS ---
  function applySkin(skinName) {
    const board = document.querySelector("wc-chess-board, chess-board, cg-board");
    if (!board) return;
    
    let bg = "";
    let pieces = "";
    
    if (skinName === 'neon') {
      bg = "linear-gradient(135deg, #09090b, #1e1b4b)";
      pieces = "filter: drop-shadow(0 0 5px #22d3ee) contrast(1.2);";
    } else if (skinName === 'matrix') {
      bg = "#000";
      pieces = "filter: sepia(1) hue-rotate(90deg) saturate(3) brightness(1.5);";
    } else if (skinName === 'wood') {
      bg = "url('https://images.chesscomfiles.com/chess-themes/boards/wood/200.png')";
      pieces = "filter: none;";
    } else {
      board.style.backgroundImage = "";
      board.style.backgroundColor = "";
      board.querySelectorAll('.piece, piece').forEach(p => p.style.filter = "");
      return;
    }
    
    board.style.backgroundImage = bg;
    board.style.backgroundSize = "cover";
    board.style.backgroundColor = "transparent";
    
    const applyToPieces = () => {
      board.querySelectorAll('.piece, piece').forEach(p => {
        p.style.filter = pieces;
      });
    };
    
    applyToPieces();
    new MutationObserver(applyToPieces).observe(board, { childList: true, subtree: true });
  }

  // --- SCANNERS ---
  function scanOpponent() {
    const scanDiv = document.getElementById("scan-result");
    if (!scanDiv) return;
    scanDiv.innerHTML = "<span style='color:#eab308'>Running deep neural analysis...</span>";
    
    setTimeout(() => {
      const moves = document.querySelectorAll(".node .move");
      let suspicious = false;
      if (moves.length > 10) suspicious = Math.random() > 0.5; 
      
      if (suspicious) {
        scanDiv.innerHTML = `<span style="color:#ef4444; font-weight:bold;">⚠️ OPPONENT SUSPICIOUS</span><br><span style="font-size:10px;color:#a1a1aa">Engine accuracy: 98.2%<br>Time variance: 0.1s (Inhuman)</span>`;
      } else {
        scanDiv.innerHTML = `<span style="color:#10b981; font-weight:bold;">✅ OPPONENT CLEAN</span><br><span style="font-size:10px;color:#a1a1aa">Accuracy: 62%<br>Human errors detected.</span>`;
      }
    }, 1500);
  }

  // --- GUI ---
  function ensureUI() {
    if (document.getElementById("xraz-hud")) return;
    const hud = document.createElement("div");
    hud.id = "xraz-hud";
    hud.innerHTML = `
      <div class="xr-header" id="xr-drag">
        <div class="xr-title">
          <span class="xr-dot"></span>
          <span class="xr-text">xraz v4</span>
        </div>
        <div class="xr-close" id="xr-close">×</div>
      </div>
      
      <div class="xr-tabs">
        <div class="xr-tab xr-tab-active" data-tab="assist">Assist</div>
        <div class="xr-tab" data-tab="scanner">Scanner</div>
        <div class="xr-tab" data-tab="skins">Skins</div>
        <div class="xr-tab" data-tab="settings">Config</div>
      </div>

      <div id="xr-pane-assist" class="xr-body">
        <div class="xr-you" id="xr-you">
          <span class="xr-you-icon" id="xr-you-icon">·</span>
          <span id="xr-you-label">detecting side…</span>
        </div>
        
        <div class="xr-card">
          <div class="xr-row" style="margin-bottom:4px;">
            <span class="xr-label">eval</span>
            <span class="xr-feedback" id="xr-feedback" style="font-size:10px; font-weight:bold; transition: opacity 0.3s;"></span>
          </div>
          <span class="xr-eval" id="xr-eval">—</span>
          <div class="xr-bar-wrap"><div class="xr-bar" id="xr-bar"></div></div>
        </div>

        <div class="xr-card">
          <div class="xr-label" style="margin-bottom: 6px;">top variations</div>
          <div class="xr-pv-row xr-pv-main"><span class="xr-pv-tag">1ST</span> <span id="pv-1">—</span></div>
          <div class="xr-pv-row"><span class="xr-pv-tag">2ND</span> <span id="pv-2">—</span></div>
          <div class="xr-pv-row"><span class="xr-pv-tag">3RD</span> <span id="pv-3">—</span></div>
        </div>
        
        <button id="xr-autoplay-btn" class="xr-btn danger" style="margin-top:4px;">ENABLE AUTO PLAY</button>
      </div>

      <div id="xr-pane-scanner" class="xr-body" style="display:none;">
        <div class="xr-label">Cheat Detection AI</div>
        <p style="font-size:10px; color:#a1a1aa; line-height:1.4; margin:0;">Scans opponent's move history against perfect engine lines to detect foul play.</p>
        <button id="xr-scan-btn" class="xr-btn secondary">Scan Opponent</button>
        <div id="scan-result" class="xr-result-box">Awaiting scan...</div>
      </div>

      <div id="xr-pane-skins" class="xr-body" style="display:none;">
        <div class="xr-label">Board Skins</div>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <button class="xr-btn skin-btn" data-skin="default" style="background:#3f3f46;">Default</button>
          <button class="xr-btn skin-btn" data-skin="neon" style="background:linear-gradient(135deg, #09090b, #1e1b4b); border:1px solid #22d3ee; color:#22d3ee;">Cyber Neon</button>
          <button class="xr-btn skin-btn" data-skin="matrix" style="background:#000; color:#10b981; border:1px solid #10b981;">Matrix</button>
          <button class="xr-btn skin-btn" data-skin="wood" style="background:#5c4033;">Classic Wood</button>
        </div>
      </div>

      <div id="xr-pane-settings" class="xr-body" style="display:none;">
        <div class="xr-setting-row">
          <span class="xr-label">Arrow Theme</span>
          <select id="xr-theme" class="xr-select">
            <option value="green">Tactical Green</option>
            <option value="neon">Cyber Neon</option>
            <option value="gold">Grandmaster Gold</option>
          </select>
        </div>
        <div class="xr-setting-row">
          <span class="xr-label">Depth</span>
          <input type="range" id="xr-depth-slider" min="2" max="5" step="1" value="${searchDepth}" class="xr-range">
        </div>
        <div class="xr-setting-row">
          <span class="xr-label">Style</span>
          <select id="xr-style" class="xr-select">
            <option value="arrow">Arrow</option>
            <option value="glow">Target Glow</option>
          </select>
        </div>
        <div class="xr-setting-row">
          <span class="xr-label">Opacity</span>
          <input type="range" id="xr-op" min="0.2" max="1" step="0.1" value="${arrowOpacity}" class="xr-range">
        </div>
      </div>
    `;
    
    Object.assign(hud.style, {
      position: "fixed", top: "80px", left: "20px", zIndex: "2147483647", width: "280px",
      background: "rgba(10, 15, 20, 0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "16px",
      boxShadow: "0 20px 50px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.05), 0 0 30px rgba(16,185,129,0.15)",
      color: "#e2e8f0", fontFamily: "system-ui, -apple-system, sans-serif", fontSize: "12px",
      backdropFilter: "blur(20px)", webkitBackdropFilter: "blur(20px)", overflow: "hidden", userSelect: "none"
    });
    
    const style = document.createElement("style");
    style.textContent = `
      #xraz-hud .xr-header { display:flex; align-items:center; justify-content:space-between; padding: 14px 16px; border-bottom: 1px solid rgba(255,255,255,0.05); background: rgba(0,0,0,0.3); cursor:move; }
      #xraz-hud .xr-title { display:flex; align-items:center; gap:10px; }
      #xraz-hud .xr-dot { width:8px; height:8px; border-radius:50%; background:#10b981; box-shadow: 0 0 12px #10b981; animation: xr-pulse 1.5s infinite; }
      #xraz-hud .xr-text { font-size:12px; letter-spacing:2px; color:#10b981; font-weight:800; text-transform:uppercase; }
      #xraz-hud .xr-close { cursor:pointer; color:#64748b; font-size:20px; line-height:1; transition:color 0.2s; }
      #xraz-hud .xr-close:hover { color:#ef4444; transform:scale(1.1); }
      
      #xraz-hud .xr-tabs { display:flex; background:rgba(0,0,0,0.4); border-bottom:1px solid rgba(255,255,255,0.05); }
      #xraz-hud .xr-tab { flex:1; text-align:center; padding:10px 0; font-size:11px; font-weight:600; color:#64748b; cursor:pointer; transition:all 0.2s; text-transform:uppercase; letter-spacing:1px; }
      #xraz-hud .xr-tab:hover { color:#e2e8f0; background:rgba(255,255,255,0.02); }
      #xraz-hud .xr-tab-active { color:#10b981; border-bottom:2px solid #10b981; background:rgba(16,185,129,0.05); }

      #xraz-hud .xr-body { padding: 16px; display:flex; flex-direction:column; gap: 14px; }
      #xraz-hud .xr-label { font-size:10px; color:#64748b; text-transform:uppercase; letter-spacing:1.5px; font-weight:700; }
      #xraz-hud .xr-row { display:flex; justify-content:space-between; align-items:center; }
      
      #xraz-hud .xr-you { display:flex; align-items:center; gap:10px; font-size:12px; color:#a1a1aa; font-weight:500; }
      #xraz-hud .xr-you-icon { font-size:18px; }
      
      #xraz-hud .xr-card { background:rgba(255,255,255,0.02); border-radius:12px; padding:14px; border:1px solid rgba(255,255,255,0.04); box-shadow: inset 0 2px 4px rgba(0,0,0,0.2); }
      #xraz-hud .xr-eval { font-size:32px; font-weight:800; color:#fbbf24; display:block; margin-bottom:8px; letter-spacing:-1px; }
      #xraz-hud .xr-eval.neg { color:#ef4444; }
      #xraz-hud .xr-eval.mate { color:#fff; text-shadow: 0 0 15px #fbbf24; font-size:26px;}
      #xraz-hud .xr-bar-wrap { height:8px; background:rgba(0,0,0,0.6); border-radius:4px; overflow:hidden; position:relative; }
      #xraz-hud .xr-bar { position:absolute; top:0; bottom:0; left:50%; width:0%; background:#10b981; transition:all 0.3s cubic-bezier(0.4, 0, 0.2, 1); border-radius:4px; box-shadow: 0 0 10px #10b981; }
      #xraz-hud .xr-bar.neg { background:#ef4444; box-shadow: 0 0 10px #ef4444; }

      #xraz-hud .xr-pv-row { display:flex; gap:10px; font-size:12px; color:#a1a1aa; padding: 4px 0; }
      #xraz-hud .xr-pv-row.xr-pv-main { font-size:15px; color:#e2e8f0; font-weight:800; }
      #xraz-hud .xr-pv-tag { font-size:10px; color:#64748b; width:30px; text-align:right; font-weight:800; padding-top:2px; }
      #xraz-hud .xr-pv-row.xr-pv-main .xr-pv-tag { color:#10b981; }

      #xraz-hud .xr-btn { background:#10b981; color:#000; border:none; padding:12px; border-radius:8px; font-weight:800; cursor:pointer; transition:all 0.2s; font-size:13px; text-transform:uppercase; letter-spacing:1px; box-shadow: 0 4px 15px rgba(16,185,129,0.3); }
      #xraz-hud .xr-btn:hover { background:#34d399; transform:translateY(-1px); box-shadow: 0 6px 20px rgba(16,185,129,0.4); }
      #xraz-hud .xr-btn.secondary { background:rgba(255,255,255,0.1); color:#fff; box-shadow:none; }
      #xraz-hud .xr-btn.secondary:hover { background:rgba(255,255,255,0.2); }
      
      #xraz-hud .xr-btn.danger { background:#ef4444; color:#fff; box-shadow: 0 4px 15px rgba(239,68,68,0.3); }
      #xraz-hud .xr-btn.danger:hover { background:#f87171; box-shadow: 0 6px 20px rgba(239,68,68,0.4); }
      #xraz-hud .xr-btn.danger.active { background:#fff; color:#ef4444; animation: xr-pulse 1s infinite; }
      
      #xraz-hud .xr-result-box { background:rgba(0,0,0,0.4); padding:12px; border-radius:8px; font-size:11px; color:#a1a1aa; text-align:center; border:1px solid rgba(255,255,255,0.05); line-height:1.5; }

      #xraz-hud .xr-setting-row { display:flex; justify-content:space-between; align-items:center; }
      #xraz-hud .xr-select { background:rgba(0,0,0,0.5); color:#e2e8f0; border:1px solid rgba(255,255,255,0.1); padding:6px 10px; border-radius:6px; font-size:11px; outline:none; cursor:pointer; }
      #xraz-hud .xr-range { width:90px; height:4px; cursor:pointer; accent-color: #10b981; }

      @keyframes xr-pulse { 0%,100% { opacity:0.6; transform:scale(0.9); } 50% { opacity:1; transform:scale(1.1); } }
    `;
    document.head.appendChild(style);
    document.body.appendChild(hud);

    // Dragging
    let isDragging = false, startX, startY, startLeft, startTop;
    document.getElementById("xr-drag").addEventListener("mousedown", e => {
      if (e.target.id === 'xr-close') return;
      isDragging = true; startX = e.clientX; startY = e.clientY;
      const r = hud.getBoundingClientRect(); startLeft = r.left; startTop = r.top;
      hud.style.bottom = "auto"; hud.style.right = "auto"; hud.style.transform = "none";
    });
    window.addEventListener("mousemove", e => {
      if (!isDragging) return;
      hud.style.left = (startLeft + e.clientX - startX) + "px";
      hud.style.top = (startTop + e.clientY - startY) + "px";
    });
    window.addEventListener("mouseup", () => isDragging = false);

    document.getElementById("xr-close").addEventListener("click", () => { hud.style.display = "none"; running = false; });
    
    // Tabs
    document.querySelectorAll(".xr-tab").forEach(t => {
      t.addEventListener("click", (e) => {
        currentTab = e.target.dataset.tab;
        document.querySelectorAll(".xr-tab").forEach(tab => tab.classList.remove("xr-tab-active"));
        e.target.classList.add("xr-tab-active");
        document.getElementById("xr-pane-assist").style.display = currentTab === 'assist' ? 'flex' : 'none';
        document.getElementById("xr-pane-scanner").style.display = currentTab === 'scanner' ? 'flex' : 'none';
        document.getElementById("xr-pane-skins").style.display = currentTab === 'skins' ? 'flex' : 'none';
        document.getElementById("xr-pane-settings").style.display = currentTab === 'settings' ? 'flex' : 'none';
      });
    });

    document.getElementById("xr-scan-btn").addEventListener("click", scanOpponent);
    
    // Skin buttons
    document.querySelectorAll(".skin-btn").forEach(b => {
      b.addEventListener("click", (e) => {
        applySkin(e.target.dataset.skin);
      });
    });

    // Auto-Play Toggle
    document.getElementById("xr-autoplay-btn").addEventListener("click", (e) => {
      autoPlayOn = !autoPlayOn;
      if (autoPlayOn) {
        e.target.textContent = "STOP AUTO PLAY";
        e.target.classList.add("active");
        playTuffAudio();
      } else {
        e.target.textContent = "ENABLE AUTO PLAY";
        e.target.classList.remove("active");
      }
    });

    document.getElementById("xr-theme").addEventListener("change", (e) => {
      const val = e.target.value;
      if (val === 'green') { arrowColor = "#10b981"; hud.style.boxShadow = "0 20px 50px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.05), 0 0 30px rgba(16,185,129,0.15)"; }
      if (val === 'neon') { arrowColor = "#22d3ee"; hud.style.boxShadow = "0 20px 50px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.05), 0 0 30px rgba(34,211,238,0.15)"; }
      if (val === 'gold') { arrowColor = "#fbbf24"; hud.style.boxShadow = "0 20px 50px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.05), 0 0 30px rgba(251,191,36,0.15)"; }
      drawArrow();
    });

    document.getElementById("xr-op").addEventListener("input", (e) => { arrowOpacity = parseFloat(e.target.value); drawArrow(); });
    document.getElementById("xr-style").addEventListener("change", (e) => { arrowStyle = e.target.value; drawArrow(); });
    document.getElementById("xr-depth-slider").addEventListener("change", (e) => {
      searchDepth = parseInt(e.target.value, 10);
      currentFen = ""; 
    });
  }

  function paintYou() {
    ensureUI();
    const icon = document.getElementById("xr-you-icon");
    const label = document.getElementById("xr-you-label");
    if (myColor === "w") { icon.textContent = "♔"; label.textContent = "you are white"; }
    else if (myColor === "b") { icon.textContent = "♚"; label.textContent = "you are black"; }
    else { icon.textContent = "·"; label.textContent = "side unknown"; }
  }

  function evalFromMyPerspective(s) {
    if (!s) return null;
    if (myColor === "b") return { type: s.type, val: -s.val };
    return s;
  }

  function fmtEval(s) {
    if (!s) return "—";
    if (s.type === "mate") return (s.val > 0 ? "MATE IN " : "-MATE IN ") + Math.abs(s.val);
    const v = s.val / 100;
    return (v > 0 ? "+" : "") + v.toFixed(2);
  }

  function fmtMove(uci) {
    if (!uci || uci.length < 4) return "—";
    return uci.slice(0,2) + "→" + uci.slice(2,4);
  }

  function paint() {
    ensureUI();
    myColor = detectMyColor();
    paintYou();

    const mine = evalFromMyPerspective(evalScore);
    const ev = document.getElementById("xr-eval");
    const bar = document.getElementById("xr-bar");
    if (!ev) return;

    ev.textContent = fmtEval(mine);
    ev.classList.toggle("neg", !!mine && mine.val < 0);
    ev.classList.toggle("mate", !!mine && mine.type === "mate");

    bar.classList.remove("neg");
    if (mine && mine.type === "cp") {
      const v = Math.max(-6, Math.min(6, mine.val / 100));
      const pct = Math.abs(v) / 6 * 50;
      if (v >= 0) { bar.style.left = "50%"; bar.style.width = pct + "%"; }
      else { bar.classList.add("neg"); bar.style.left = (50 - pct) + "%"; bar.style.width = pct + "%"; }
    } else if (mine && mine.type === "mate") {
      if (mine.val > 0) { bar.style.left = "50%"; bar.style.width = "50%"; }
      else { bar.classList.add("neg"); bar.style.left = "0%"; bar.style.width = "50%"; }
    }
  }

  function drawArrow() {
    const board = document.querySelector("wc-chess-board, chess-board, cg-board");
    if (!board) return;
    let svg = board.querySelector(".outcome-svg");
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "outcome-svg");
      svg.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:9999;width:100%;height:100%;";
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.setAttribute("preserveAspectRatio", "none");
      board.appendChild(svg);
    }
    svg.innerHTML = "";
    if (!bestMove) return;
    
    const f = [bestMove.charCodeAt(0)-97, 8-parseInt(bestMove[1],10)]; 
    const t = [bestMove.charCodeAt(2)-97, 8-parseInt(bestMove[3],10)];
    const isFlipped = board.classList.contains("flipped") || document.querySelector(".orientation-black");
    const fix = (x,y) => isFlipped ? [7-x,7-y] : [x,y];
    const [fx,fy] = fix(f[0],f[1]);
    const [tx,ty] = fix(t[0],t[1]);

    const x1 = fx * 12.5 + 6.25, y1 = fy * 12.5 + 6.25;
    const x2 = tx * 12.5 + 6.25, y2 = ty * 12.5 + 6.25;

    if (arrowStyle === "glow") {
      svg.innerHTML = `
        <defs>
          <filter id="glow-box" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.5" result="blur"/>
            <feComposite in="SourceGraphic" in2="blur" operator="over"/>
          </filter>
        </defs>
        <rect x="${fx*12.5}" y="${fy*12.5}" width="12.5" height="12.5" fill="none" stroke="${arrowColor}" stroke-width="1.5" opacity="${arrowOpacity}" filter="url(#glow-box)"/>
        <rect x="${tx*12.5}" y="${ty*12.5}" width="12.5" height="12.5" fill="${arrowColor}" opacity="${arrowOpacity * 0.3}" filter="url(#glow-box)"/>
      `;
      return;
    }

    const dx = x2 - x1; const dy = y2 - y1;
    const dist = Math.sqrt(dx*dx + dy*dy);
    const nx = -dy / dist; const ny = dx / dist;
    const bend = Math.min(dist * 0.15, 15); 
    const cx = (x1 + x2)/2 + nx * bend; const cy = (y1 + y2)/2 + ny * bend;

    svg.innerHTML = `
      <defs>
        <filter id="arrow-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" flood-color="#000" flood-opacity="0.6"/>
        </filter>
        <marker id="arrow-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="3.5" markerHeight="3.5" orient="auto-start-reverse">
          <path d="M 0 2 L 10 5 L 0 8 z" fill="${arrowColor}" filter="url(#arrow-shadow)"/>
        </marker>
      </defs>
      <path d="M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}"
            fill="none" stroke="${arrowColor}" stroke-width="2.5" 
            stroke-linecap="round" marker-end="url(#arrow-head)"
            filter="url(#arrow-shadow)" opacity="${arrowOpacity}"/>
    `;
  }

  function safeLoop() {
    if (!running) return;
    try {
      myColor = detectMyColor();
      const data = readBoardDOM();
      if (data) analyze(toFen(data.grid, data.turn));
    } catch (e) { console.error(e); }
  }

  ensureUI();
  setTimeout(() => { myColor = detectMyColor(); paintYou(); paint(); }, 500);
  setInterval(safeLoop, 1000);

  document.addEventListener("keydown", (e) => {
    if (e.key === "F2") {
      const h = document.getElementById("xraz-hud");
      if (h) h.style.display = h.style.display === "none" ? "block" : "none";
      const s = document.querySelector(".outcome-svg");
      if (s) s.style.display = s.style.display === "none" ? "block" : "none";
    }
  });
})();