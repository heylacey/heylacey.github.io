/* classic_puzzle.js — interlocking DOM jigsaw for puzzle_hub.html */
(function () {
  "use strict";

  var mhypot = Math.hypot, mmin = Math.min, mmax = Math.max, mround = Math.round,
    mfloor = Math.floor, mabs = Math.abs, msqrt = Math.sqrt;

  function lerp(p0, p1, alpha) {
    return { x: p0.x * (1 - alpha) + p1.x * alpha, y: p0.y * (1 - alpha) + p1.y * alpha };
  }

  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRng(seed) {
    var base = mulberry32(seed >>> 0);
    return {
      seed: seed >>> 0,
      alea: function (min, max) {
        if (typeof max === "undefined") return min * base();
        return min + (max - min) * base();
      },
      intAlea: function (min, max) {
        if (typeof max === "undefined") { max = min; min = 0; }
        return mfloor(min + (max - min) * base());
      }
    };
  }

  function linearAsCubic(A, B) {
    return [
      { x: A.x + (B.x - A.x) / 3, y: A.y + (B.y - A.y) / 3 },
      { x: A.x + 2 * (B.x - A.x) / 3, y: A.y + 2 * (B.y - A.y) / 3 },
      B
    ];
  }

  function quadAsCubic(A, Q, B) {
    return [
      { x: A.x + 2 / 3 * (Q.x - A.x), y: A.y + 2 / 3 * (Q.y - A.y) },
      { x: B.x + 2 / 3 * (Q.x - B.x), y: B.y + 2 / 3 * (Q.y - B.y) },
      B
    ];
  }

  /** Real interlocking knob/socket tab along an edge */
  function applyInterlockingTab(side, pStart, pEnd, ca, cb, seamType, tabSize) {
    if (seamType === 0) {
      side.points = [pStart, pEnd];
      side.type = "d";
      return;
    }
    var elen = mhypot(pEnd.x - pStart.x, pEnd.y - pStart.y);
    var tx = (pEnd.x - pStart.x) / elen;
    var ty = (pEnd.y - pStart.y) / elen;
    var midE = lerp(pStart, pEnd, 0.5);
    var midO = lerp(ca, cb, 0.5);
    var vx = midO.x - midE.x, vy = midO.y - midE.y;
    var vlen = mhypot(vx, vy) || 1;
    vx /= vlen; vy /= vlen;
    var ox = -vx, oy = -vy;
    var span = elen * 0.22;
    var a = { x: midE.x - tx * span / 2, y: midE.y - ty * span / 2 };
    var b = { x: midE.x + tx * span / 2, y: midE.y + ty * span / 2 };
    var peak = { x: midE.x + ox * seamType * tabSize * 0.88, y: midE.y + oy * seamType * tabSize * 0.88 };
    var L1 = linearAsCubic(pStart, a);
    var Q = quadAsCubic(a, peak, b);
    var L2 = linearAsCubic(b, pEnd);
    side.points = [pStart].concat(L1, Q, L2);
    side.type = "z";
  }

  /* ── geometry ── */

  function Point(x, y) {
    this.x = x;
    this.y = y;
  }

  function Side() {
    this.type = "d";
    this.points = [];
  }

  Side.prototype.reversed = function () {
    var ns = new Side();
    ns.type = this.type;
    ns.points = this.points.slice().reverse();
    return ns;
  };

  Side.prototype.drawSrcPath = function (ctx, first, ox, oy) {
    ox = ox || 0; oy = oy || 0;
    if (!this.points.length) return;
    if (first) ctx.moveTo(this.points[0].x + ox, this.points[0].y + oy);
    if (this.type === "d") {
      if (this.points.length > 1) {
        ctx.lineTo(this.points[1].x + ox, this.points[1].y + oy);
      }
    } else {
      for (var k = 1; k < this.points.length - 1; k += 3) {
        ctx.bezierCurveTo(
          this.points[k].x + ox, this.points[k].y + oy,
          this.points[k + 1].x + ox, this.points[k + 1].y + oy,
          this.points[k + 2].x + ox, this.points[k + 2].y + oy
        );
      }
    }
  };

  function Piece(kx, ky) {
    this.kx = kx;
    this.ky = ky;
    this.ts = new Side();
    this.rs = new Side();
    this.bs = new Side();
    this.ls = new Side();
    this.theDiv = null;
    this.hitPath = null;
    this._hitCanvas = null;
    this.pad = 0;
    this.pieceW = 0;
    this.pieceH = 0;
    this.poly = null;
  }

  Piece.prototype.drawPath = function (ctx, ox, oy) {
    this.ts.drawSrcPath(ctx, true, ox, oy);
    this.rs.drawSrcPath(ctx, false, ox, oy);
    this.bs.drawSrcPath(ctx, false, ox, oy);
    this.ls.drawSrcPath(ctx, false, ox, oy);
    ctx.closePath();
  };

  Piece.prototype.targetLeft = function (puzzle) {
    return puzzle.assemblyOffX + this.kx * puzzle.dx - this.pad;
  };

  Piece.prototype.targetTop = function (puzzle) {
    return puzzle.assemblyOffY + this.ky * puzzle.dy - this.pad;
  };

  Piece.prototype.insidePiece = function (x, y) {
    if (!this.theDiv || !this.hitPath || !this._hitCanvas) return false;
    var left = parseFloat(this.theDiv.style.left) || 0;
    var top = parseFloat(this.theDiv.style.top) || 0;
    var lx = x - left;
    var ly = y - top;
    if (lx < 0 || ly < 0 || lx > this.pieceW || ly > this.pieceH) return false;
    return this._hitCanvas.getContext("2d").isPointInPath(this.hitPath, lx, ly);
  };

  function computeNxNy(npieces, width, height) {
    var kx, ky, err, errmin = 1e9, ncv, nch, bestNx = 4, bestNy = 4;
    var nHPieces = mround(msqrt(npieces * width / height));
    var nVPieces = mround(npieces / nHPieces);
    for (ky = 0; ky < 5; ky++) {
      ncv = nVPieces + ky - 2;
      for (kx = 0; kx < 5; kx++) {
        nch = nHPieces + kx - 2;
        if (nch < 1 || ncv < 1) continue;
        err = (nch * height) / ncv / width;
        err = err + 1 / err - 2;
        err += mabs(1 - (nch * ncv) / npieces);
        if (err < errmin) { errmin = err; bestNx = nch; bestNy = ncv; }
      }
    }
    return { nx: bestNx, ny: bestNy };
  }

  function buildPieceMatrix(npieces, imgW, imgH, rng) {
    var coeffDecentr = 0.12;
    var g = computeNxNy(npieces, imgW, imgH);
    var nx = g.nx, ny = g.ny, width = imgW, height = imgH;
    var dx = width / nx, dy = height / ny;
    var tabSize = mmin(dx, dy) * 0.22;
    var horz = [], vert = [], ky, kx;

    for (ky = 0; ky < ny - 1; ky++) {
      horz[ky] = [];
      for (kx = 0; kx < nx; kx++) horz[ky][kx] = rng.intAlea(2) ? 1 : -1;
    }
    for (ky = 0; ky < ny; ky++) {
      vert[ky] = [];
      for (kx = 0; kx < nx - 1; kx++) vert[ky][kx] = rng.intAlea(2) ? 1 : -1;
    }

    var corners = [], np, pieces = [];
    for (ky = 0; ky <= ny; ++ky) {
      corners[ky] = [];
      for (kx = 0; kx <= nx; ++kx) {
        corners[ky][kx] = new Point(
          (kx + rng.alea(-coeffDecentr, coeffDecentr)) * dx,
          (ky + rng.alea(-coeffDecentr, coeffDecentr)) * dy
        );
        if (kx === 0) corners[ky][kx].x = 0;
        if (kx === nx) corners[ky][kx].x = width;
        if (ky === 0) corners[ky][kx].y = 0;
        if (ky === ny) corners[ky][kx].y = height;
      }
    }

    for (ky = 0; ky < ny; ++ky) {
      pieces[ky] = [];
      for (kx = 0; kx < nx; ++kx) {
        np = new Piece(kx, ky);
        if (ky === 0) {
          np.ts.points = [corners[ky][kx], corners[ky][kx + 1]];
          np.ts.type = "d";
        } else {
          np.ts = pieces[ky - 1][kx].bs.reversed();
        }
        np.rs.points = [corners[ky][kx + 1], corners[ky + 1][kx + 1]];
        np.rs.type = "d";
        if (kx < nx - 1) {
          applyInterlockingTab(np.rs,
            corners[ky][kx + 1], corners[ky + 1][kx + 1],
            corners[ky][kx], corners[ky + 1][kx],
            vert[ky][kx], tabSize);
        }
        if (kx === 0) {
          np.ls.points = [corners[ky + 1][kx], corners[ky][kx]];
          np.ls.type = "d";
        } else {
          np.ls = pieces[ky][kx - 1].rs.reversed();
        }
        np.bs.points = [corners[ky + 1][kx + 1], corners[ky + 1][kx]];
        np.bs.type = "d";
        if (ky < ny - 1) {
          applyInterlockingTab(np.bs,
            corners[ky + 1][kx + 1], corners[ky + 1][kx],
            corners[ky][kx + 1], corners[ky][kx],
            horz[ky][kx], tabSize);
        }
        pieces[ky][kx] = np;
      }
    }
    return { pieces: pieces, nx: nx, ny: ny, dx: dx, dy: dy };
  }

  function buildPieceMatrixFromSeed(npieces, imgW, imgH, seed) {
    return buildPieceMatrix(npieces, imgW, imgH, makeRng(seed));
  }

  function pieceBounds(piece, srcDx, srcDy) {
    var pad = mmin(srcDx, srcDy) * 0.35;
    return {
      pad: pad,
      minx: piece.kx * srcDx - pad,
      miny: piece.ky * srcDy - pad,
      maxx: (piece.kx + 1) * srcDx + pad,
      maxy: (piece.ky + 1) * srcDy + pad
    };
  }

  function renderPieceCanvas(piece, srcImg, srcDx, srcDy, scale) {
    var b = pieceBounds(piece, srcDx, srcDy);
    var pw = (b.maxx - b.minx) * scale;
    var ph = (b.maxy - b.miny) * scale;
    var c = document.createElement("canvas");
    c.width = mmax(1, mround(pw));
    c.height = mmax(1, mround(ph));
    var ctx = c.getContext("2d");
    var clip = new Path2D();
    piece.drawPath(clip, (-b.minx) * scale, (-b.miny) * scale);

    ctx.save();
    ctx.clip(clip);
    ctx.drawImage(
      srcImg,
      b.minx, b.miny, b.maxx - b.minx, b.maxy - b.miny,
      0, 0, pw, ph
    );
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1.4;
    ctx.stroke(clip);
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 0.9;
    ctx.stroke(clip);
    ctx.restore();

    piece.pad = b.pad * scale;
    piece.pieceW = pw;
    piece.pieceH = ph;
    piece.hitPath = clip;

    var hitC = document.createElement("canvas");
    hitC.width = c.width;
    hitC.height = c.height;
    piece._hitCanvas = hitC;

    return c;
  }

  function PolyPiece(initialPiece) {
    this.pieces = [initialPiece];
    this.gridLocked = false;
    initialPiece.poly = this;
  }

  PolyPiece.prototype.getOrigin = function (puzzle) {
    var p = this.pieces[0];
    var left = parseFloat(p.theDiv.style.left) || 0;
    var top = parseFloat(p.theDiv.style.top) || 0;
    return {
      x: left - p.targetLeft(puzzle),
      y: top - p.targetTop(puzzle)
    };
  };

  PolyPiece.prototype.setOrigin = function (puzzle, ox, oy) {
    var self = this;
    this.pieces.forEach(function (pc) {
      pc.theDiv.style.left = (pc.targetLeft(puzzle) + ox) + "px";
      pc.theDiv.style.top = (pc.targetTop(puzzle) + oy) + "px";
      pc.theDiv.style.zIndex = self.gridLocked ? "2" : "10";
    });
  };

  PolyPiece.prototype.moveBy = function (puzzle, dx, dy) {
    this.pieces.forEach(function (pc) {
      var left = parseFloat(pc.theDiv.style.left) || 0;
      var top = parseFloat(pc.theDiv.style.top) || 0;
      pc.theDiv.style.left = (left + dx) + "px";
      pc.theDiv.style.top = (top + dy) + "px";
      pc.theDiv.style.zIndex = "100";
    });
  };

  PolyPiece.prototype.ifNear = function (other, puzzle) {
    if (this.gridLocked || other.gridLocked) return false;
    var o1 = this.getOrigin(puzzle);
    var o2 = other.getOrigin(puzzle);
    if (mhypot(o1.x - o2.x, o1.y - o2.y) >= puzzle.dConnect) return false;
    var p1, p2, k, ko;
    for (k = this.pieces.length - 1; k >= 0; k--) {
      p1 = this.pieces[k];
      for (ko = other.pieces.length - 1; ko >= 0; ko--) {
        p2 = other.pieces[ko];
        if (p1.kx === p2.kx && mabs(p1.ky - p2.ky) === 1) return true;
        if (p1.ky === p2.ky && mabs(p1.kx - p2.kx) === 1) return true;
      }
    }
    return false;
  };

  PolyPiece.prototype.snapTo = function (other, puzzle) {
    var best = null, bestD = 1e9, k, ko, a, b, dx, dy, d;
    for (k = 0; k < this.pieces.length; k++) {
      a = this.pieces[k];
      for (ko = 0; ko < other.pieces.length; ko++) {
        b = other.pieces[ko];
        if (a.kx === b.kx && mabs(a.ky - b.ky) === 1) {
          dx = (b.kx - a.kx) * puzzle.dx;
          dy = (b.ky - a.ky) * puzzle.dy;
        } else if (a.ky === b.ky && mabs(a.kx - b.kx) === 1) {
          dx = (b.kx - a.kx) * puzzle.dx;
          dy = (b.ky - a.ky) * puzzle.dy;
        } else continue;
        var o2 = other.getOrigin(puzzle);
        var targetOx = o2.x - dx;
        var targetOy = o2.y - dy;
        var o1 = this.getOrigin(puzzle);
        d = mhypot(o1.x - targetOx, o1.y - targetOy);
        if (d < bestD) { bestD = d; best = { ox: targetOx, oy: targetOy }; }
      }
    }
    if (best) this.setOrigin(puzzle, best.ox, best.oy);
  };

  /* ── Puzzle ── */

  function Puzzle(params) {
    this.container = typeof params.idiv === "string"
      ? document.getElementById(params.idiv)
      : (params.container || params.idiv);
    if (!this.container) throw new Error("Puzzle container not found.");
    this.hubMode = !!params.hubMode;
    this.rewardVideoUrl = params.rewardVideoUrl || "";
    this.assemblyAccent = params.assemblyAccent || "";
    this.nbPieces = params.npieces || 25;
    this.randomSeed = params.randomSeed != null ? params.randomSeed : Date.now();
    this.rng = makeRng(this.randomSeed);
    this.polyPieces = [];
    this.pieceMove = null;
    this.mouseOffsX = 0;
    this.mouseOffsY = 0;
    this.dragging = false;
    this._listeners = [];
    this.srcImage = new Image();
    var self = this;

    this.srcImage.crossOrigin = "anonymous";
    this.srcImage.onload = function () {
      self.srcWidth = self.srcImage.naturalWidth;
      self.srcHeight = self.srcImage.naturalHeight;
      self.initGame(params.width || window.innerWidth, params.height || window.innerHeight);
    };
    this.srcImage.onerror = function () {
      console.error("classic_puzzle: could not load image.");
    };
    this.srcImage.src = params.img || params.image || "";
  }

  Puzzle.prototype.initGame = function (viewW, viewH) {
    var self = this;
    this.container.innerHTML = "";
    this.container.style.position = "absolute";
    this.container.style.width = "100%";
    this.container.style.height = "100%";
    this.container.style.overflow = "hidden";

    var matrix = buildPieceMatrix(this.nbPieces, this.srcWidth, this.srcHeight, this.rng);
    this.nx = matrix.nx;
    this.ny = matrix.ny;
    this.srcDx = matrix.dx;
    this.srcDy = matrix.dy;

    var margin = 28;
    var maxW = viewW - margin * 2;
    var maxH = viewH - margin * 2 - 72;
    var scale = mmin(maxW / this.srcWidth, maxH / this.srcHeight, 1);
    var dispW = this.srcWidth * scale;
    var dispH = this.srcHeight * scale;
    this.scale = scale;
    this.dx = this.srcDx * scale;
    this.dy = this.srcDy * scale;
    this.assemblyOffX = mround((viewW - dispW) / 2);
    this.assemblyOffY = mround((viewH - dispH) / 2 + 16);
    this.dCoupling = mmax(10, mmin(this.dx, this.dy) * 0.38);
    this.dConnect = mmax(14, mmin(this.dx, this.dy) * 0.5);

    this.buildTrays(viewW, viewH);
    this.buildAssemblyFrame(dispW, dispH);
    this.buildMenu();
    this.polyPieces = [];

    var ky, kx, pc, pp, div, canvas;
    for (ky = 0; ky < this.ny; ky++) {
      for (kx = 0; kx < this.nx; kx++) {
        pc = matrix.pieces[ky][kx];
        canvas = renderPieceCanvas(pc, this.srcImage, this.srcDx, this.srcDy, scale);
        div = document.createElement("div");
        div.className = "puzzle-piece";
        div.style.position = "absolute";
        div.style.touchAction = "none";
        div.style.cursor = "grab";
        div.appendChild(canvas);
        pc.theDiv = div;
        this.piecesLayer.appendChild(div);
        pp = new PolyPiece(pc);
        this.polyPieces.push(pp);
      }
    }

    this.scatterPieces(viewW, viewH);
    this.bindEvents();
  };

  Puzzle.prototype.buildTrays = function (viewW, viewH) {
    this.piecesLayer = document.createElement("div");
    this.piecesLayer.className = "puzzle-pieces-layer";
    this.piecesLayer.style.position = "absolute";
    this.piecesLayer.style.inset = "0";
    this.piecesLayer.style.overflow = "hidden";
    this.container.appendChild(this.piecesLayer);

    var zones = [
      { cls: "tray-left", left: 0, top: 56, width: mmax(120, viewW * 0.22), height: viewH - 56 },
      { cls: "tray-right", left: viewW - mmax(120, viewW * 0.22), top: 56, width: mmax(120, viewW * 0.22), height: viewH - 56 },
      { cls: "tray-bottom", left: mmax(120, viewW * 0.22), top: viewH - mmax(100, viewH * 0.22), width: viewW - mmax(240, viewW * 0.44), height: mmax(100, viewH * 0.22) }
    ];
    this.trayZones = zones;
    zones.forEach(function (z) {
      var el = document.createElement("div");
      el.className = "puzzle-tray " + z.cls;
      el.style.position = "absolute";
      el.style.left = z.left + "px";
      el.style.top = z.top + "px";
      el.style.width = z.width + "px";
      el.style.height = z.height + "px";
      el.setAttribute("aria-hidden", "true");
      this.container.appendChild(el);
    }, this);
  };

  Puzzle.prototype.buildAssemblyFrame = function (dispW, dispH) {
    this.assemblyFrame = document.createElement("div");
    this.assemblyFrame.className = "puzzle-assembly-frame";
    this.assemblyFrame.style.position = "absolute";
    this.assemblyFrame.style.left = this.assemblyOffX + "px";
    this.assemblyFrame.style.top = this.assemblyOffY + "px";
    this.assemblyFrame.style.width = dispW + "px";
    this.assemblyFrame.style.height = dispH + "px";
    this.assemblyFrame.style.pointerEvents = "none";
    if (this.assemblyAccent) this.assemblyFrame.style.setProperty("--assembly-accent", this.assemblyAccent);

    var ghost = document.createElement("canvas");
    ghost.className = "puzzle-ghost";
    ghost.width = mmax(1, mround(dispW));
    ghost.height = mmax(1, mround(dispH));
    ghost.style.position = "absolute";
    ghost.style.inset = "0";
    ghost.style.width = "100%";
    ghost.style.height = "100%";
    ghost.getContext("2d").drawImage(this.srcImage, 0, 0, dispW, dispH);
    this.assemblyFrame.appendChild(ghost);
    this.container.appendChild(this.assemblyFrame);
  };

  Puzzle.prototype.buildMenu = function () {
    var menu = document.createElement("div");
    menu.id = "divmenu";
    var title = document.createElement("div");
    title.className = "title";
    title.textContent = "☰ Menu";
    title.addEventListener("click", function (ev) {
      ev.stopPropagation();
      menu.classList.toggle("open");
    });
    var back = document.createElement("div");
    back.className = "line";
    back.style.top = "36px";
    back.textContent = "Back to gallery";
    back.addEventListener("click", function () {
      if (typeof window.exitPuzzleToHub === "function") window.exitPuzzleToHub();
    });
    var shuffle = document.createElement("div");
    shuffle.className = "line";
    shuffle.style.top = "68px";
    shuffle.textContent = "Shuffle pieces";
    shuffle.addEventListener("click", function () {
      menu.classList.remove("open");
      this.scatterPieces(window.innerWidth, window.innerHeight);
    }.bind(this));
    menu.appendChild(title);
    menu.appendChild(back);
    menu.appendChild(shuffle);
    this.container.appendChild(menu);
    this.menu = menu;
  };

  Puzzle.prototype.scatterPieces = function (viewW, viewH) {
    var self = this;
    var zones = this.trayZones || [
      { left: 8, top: 70, width: viewW * 0.2, height: viewH * 0.7 },
      { left: viewW * 0.78, top: 70, width: viewW * 0.2, height: viewH * 0.7 },
      { left: viewW * 0.22, top: viewH * 0.78, width: viewW * 0.56, height: viewH * 0.18 }
    ];
    this.polyPieces.forEach(function (pp) {
      if (pp.gridLocked) return;
      var z = zones[self.rng.intAlea(zones.length)];
      var pc = pp.pieces[0];
      var ax = z.left + self.rng.alea(12, mmax(20, z.width - pc.pieceW - 12));
      var ay = z.top + self.rng.alea(12, mmax(20, z.height - pc.pieceH - 12));
      var ox = ax - pc.targetLeft(self);
      var oy = ay - pc.targetTop(self);
      pp.setOrigin(self, ox, oy);
    });
  };

  Puzzle.prototype.relativeCoords = function (ev) {
    var r = this.container.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };

  Puzzle.prototype.lookForPiece = function (event) {
    var x = event.x - this.mouseOffsX;
    var y = event.y - this.mouseOffsY;
    for (var kp = this.polyPieces.length - 1; kp >= 0; kp--) {
      if (this.polyPieces[kp].gridLocked) continue;
      var pieces = this.polyPieces[kp].pieces;
      for (var kn = pieces.length - 1; kn >= 0; kn--) {
        if (pieces[kn].insidePiece(x, y)) return { pp: kp, pc: kn };
      }
    }
    return false;
  };

  Puzzle.prototype.merge = function (idxA, idxB) {
    if (idxA === idxB) return;
    var a = this.polyPieces[idxA];
    var b = this.polyPieces[idxB];
    if (!a || !b) return;
    b.pieces.forEach(function (pc) {
      pc.poly = a;
      a.pieces.push(pc);
    });
    this.polyPieces.splice(idxB, 1);
    if (this.pieceMove && this.pieceMove.pp === idxB) this.pieceMove.pp = idxA;
    else if (this.pieceMove && this.pieceMove.pp > idxB) this.pieceMove.pp--;
    this.checkWin();
  };

  Puzzle.prototype.tryMerges = function (idx) {
    var pp = this.polyPieces[idx];
    if (!pp || pp.gridLocked) return;
    var merged = true;
    while (merged) {
      merged = false;
      for (var k = 0; k < this.polyPieces.length; k++) {
        if (k === idx) continue;
        if (pp.ifNear(this.polyPieces[k], this)) {
          pp.snapTo(this.polyPieces[k], this);
          this.merge(idx, k);
          merged = true;
          break;
        }
      }
    }
  };

  Puzzle.prototype.checkWin = function () {
    if (this.polyPieces.length !== 1) return;
    var pp = this.polyPieces[0];
    if (pp.pieces.length !== this.nx * this.ny) return;
    var o = pp.getOrigin(this);
    if (mabs(o.x) > this.dCoupling || mabs(o.y) > this.dCoupling) return;
    if (this.rewardVideoUrl) {
      window.dispatchEvent(new CustomEvent("puzzleRewardVideo", { detail: { url: this.rewardVideoUrl } }));
    } else {
      window.dispatchEvent(new CustomEvent("puzzleComplete", { detail: {} }));
    }
  };

  Puzzle.prototype.mouseUpGame = function () {
    if (this.pieceMove == null) return;
    var idx = this.pieceMove.pp;
    this.tryMerges(idx);
    this.pieceMove = null;
    this.dragging = false;
  };

  Puzzle.prototype.onPointerDown = function (ev) {
    if (this.menu && this.menu.classList.contains("open") &&
        ev.target.closest && ev.target.closest("#divmenu")) return;
    var pos = this.relativeCoords(ev);
    var savedOffX = this.mouseOffsX;
    var savedOffY = this.mouseOffsY;
    this.mouseOffsX = 0;
    this.mouseOffsY = 0;
    var hit = this.lookForPiece({ x: pos.x, y: pos.y });
    if (!hit) {
      this.mouseOffsX = savedOffX;
      this.mouseOffsY = savedOffY;
      return;
    }
    var pp = this.polyPieces[hit.pp];
    if (pp.gridLocked) return;
    var pc = pp.pieces[hit.pc];
    var left = parseFloat(pc.theDiv.style.left) || 0;
    var top = parseFloat(pc.theDiv.style.top) || 0;
    this.mouseOffsX = pos.x - left;
    this.mouseOffsY = pos.y - top;
    this.pieceMove = hit;
    this.dragging = true;
    this._lastX = pos.x;
    this._lastY = pos.y;
    pc.theDiv.classList.add("is-dragging");
    try { this.container.setPointerCapture(ev.pointerId); } catch (e) {}
    ev.preventDefault();
  };

  Puzzle.prototype.onPointerMove = function (ev) {
    if (!this.dragging || this.pieceMove == null) return;
    var pos = this.relativeCoords(ev);
    var dx = pos.x - this._lastX;
    var dy = pos.y - this._lastY;
    this._lastX = pos.x;
    this._lastY = pos.y;
    var pp = this.polyPieces[this.pieceMove.pp];
    if (pp && !pp.gridLocked) pp.moveBy(this, dx, dy);
    ev.preventDefault();
  };

  Puzzle.prototype.onPointerUp = function (ev) {
    if (!this.dragging) return;
    if (this.pieceMove != null) {
      var pp = this.polyPieces[this.pieceMove.pp];
      if (pp) pp.pieces.forEach(function (pc) {
        if (pc.theDiv) pc.theDiv.classList.remove("is-dragging");
      });
    }
    try { this.container.releasePointerCapture(ev.pointerId); } catch (e) {}
    this.mouseUpGame();
    ev.preventDefault();
  };

  Puzzle.prototype.bindEvents = function () {
    var self = this;
    function add(el, type, fn, opts) {
      el.addEventListener(type, fn, opts);
      self._listeners.push({ el: el, type: type, fn: fn, opts: opts });
    }
    add(this.container, "pointerdown", function (e) { self.onPointerDown(e); });
    add(window, "pointermove", function (e) { self.onPointerMove(e); });
    add(window, "pointerup", function (e) { self.onPointerUp(e); });
    add(window, "pointercancel", function (e) { self.onPointerUp(e); });
  };

  Puzzle.prototype.removeAllListeners = function () {
    this._listeners.forEach(function (l) {
      l.el.removeEventListener(l.type, l.fn, l.opts);
    });
    this._listeners = [];
  };

  Puzzle.prototype.next = function () {
    return buildPieceMatrix(this.nbPieces, this.srcWidth || 1, this.srcHeight || 1, this.rng);
  };

  window.Point = Point;
  window.Side = Side;
  window.Piece = Piece;
  window.Puzzle = Puzzle;
  window.ClassicPuzzle = {
    Point: Point,
    Side: Side,
    Piece: Piece,
    Puzzle: Puzzle,
    makeRng: makeRng,
    computeNxNy: computeNxNy,
    buildPieceMatrix: buildPieceMatrix,
    buildPieceMatrixFromSeed: buildPieceMatrixFromSeed
  };
})();
