// Veil Reach — all canvas drawing. One job: turn the game state into the
// 1280x720 frame the player sees (world + HUD + title/pause/win/lost screens).
// It reads game state only; it never changes it.
window.Veil = window.Veil || {};

(function (Veil) {
  'use strict';

  var VIEW_W = 1280;
  var VIEW_H = 720;

  // The SCAN button lives here; main.js uses this exact rect for clicks.
  var SCAN_RECT = { x: 1154, y: 660, w: 110, h: 44 };

  // Palette: deep-space navy, warm starlight, amber UI, one colour per resource.
  var INK = '#050814';
  var PANEL = 'rgba(5, 10, 26, 0.72)';
  var PANEL_LINE = 'rgba(148, 184, 255, 0.35)';
  var TEXT = '#e8eefc';
  var DIM = '#9db1d8';
  var AMBER = '#f2c14e';
  var SKY = '#7fc4e8';
  var GREEN = '#58d68d';
  var RED = '#ff6b5e';

  var RESOURCE_COLORS = {
    'ferrite': '#c96a3b',
    'cryo-water': '#6fb7d9',
    'xenocrystal': '#9b7ede'
  };

  var RESOURCE_LABELS = {
    'ferrite': 'Ferrite',
    'cryo-water': 'Cryo-water',
    'xenocrystal': 'Xenocrystal'
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function resourceColor(kind) {
    return RESOURCE_COLORS[kind] || '#8a93a8';
  }

  function resourceLabel(kind) {
    return RESOURCE_LABELS[kind] || kind;
  }

  // "T- 29:00" style clock: seconds left -> M:SS.
  function fmtClock(seconds) {
    var s = Math.max(0, Math.ceil(seconds));
    var m = Math.floor(s / 60);
    var rest = s % 60;
    return 'T- ' + m + ':' + (rest < 10 ? '0' : '') + rest;
  }

  // Shorten a log line to fit a pixel width, cutting at a word edge with '…'.
  function fitLine(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    var words = text.split(' ');
    var out = '';
    for (var i = 0; i < words.length; i++) {
      var next = out ? out + ' ' + words[i] : words[i];
      if (ctx.measureText(next + ' …').width > maxWidth) break;
      out = next;
    }
    if (!out) out = text.slice(0, 12);
    return out + ' …';
  }

  function circle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }

  function ring(ctx, x, y, r, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    circle(ctx, x, y, r);
    ctx.stroke();
  }

  function fillCircle(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    circle(ctx, x, y, r);
    ctx.fill();
  }

  function bar(ctx, x, y, w, h, frac, fill, back) {
    ctx.fillStyle = back;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
    ctx.strokeStyle = 'rgba(232, 238, 252, 0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = PANEL;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PANEL_LINE;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  function text(ctx, str, x, y, font, color, align) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  // A body label that never runs off the screen edge: clamp its centre so
  // the whole string stays inside the viewport, and drop below the body
  // when it would collide with the top bar.
  function label(ctx, str, x, y, font, color, belowY) {
    if (y < 58 && belowY !== undefined) y = belowY;
    ctx.font = font;
    var w = ctx.measureText(str).width;
    var cx = clamp(x, w / 2 + 8, VIEW_W - w / 2 - 8);
    text(ctx, str, cx, y, font, color, 'center');
  }

  // World -> screen: the camera holds the centre of the 1280x720 view.
  function toScreen(game, wx, wy) {
    return {
      x: wx - (game.camera.x - VIEW_W / 2),
      y: wy - (game.camera.y - VIEW_H / 2)
    };
  }

  // Screen -> world: the inverse, for click handling.
  function screenToWorld(sx, sy, game) {
    return {
      x: game.camera.x - VIEW_W / 2 + sx,
      y: game.camera.y - VIEW_H / 2 + sy
    };
  }

  // A radial glow: a big soft disc fading to transparent.
  function glow(ctx, x, y, r, inner, outer) {
    var g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    circle(ctx, x, y, r);
    ctx.fill();
  }

  // ---------------------------------------------------------------- stars ---

  function drawBackground(ctx, game) {
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    var stars = game.world.stars;
    var t = game.time;
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var p = toScreen(game, s.x, s.y);
      if (p.x < -4 || p.x > VIEW_W + 4 || p.y < -4 || p.y > VIEW_H + 4) continue;
      var tw = 0.45 + 0.35 * Math.sin(t * 0.7 + s.tw);
      ctx.fillStyle = 'rgba(232, 238, 252, ' + tw.toFixed(2) + ')';
      ctx.fillRect(p.x, p.y, s.r, s.r);
    }
  }

  // Orbit guides: faint circles so the player can read the system's shape.
  function drawOrbits(ctx, game) {
    var star = game.world.star;
    var c = toScreen(game, star.x, star.y);
    var bodies = game.world.planets.concat(game.world.depots);
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      ctx.strokeStyle = 'rgba(148, 184, 255, 0.10)';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 8]);
      circle(ctx, c.x, c.y, b.orbit);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Waystation orbit, slightly brighter: it is the way home.
    ctx.strokeStyle = 'rgba(242, 193, 78, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 7]);
    circle(ctx, c.x, c.y, game.world.waystation.orbit);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // ------------------------------------------------------------- the star ---

  function drawStar(ctx, game) {
    var cfg = Veil.Config.world;
    var star = game.world.star;
    var c = toScreen(game, star.x, star.y);
    // Halo: the scoop band 205-340u, drawn as a soft ring.
    glow(ctx, c.x, c.y, cfg.starHaloOuter * 1.15, 'rgba(255, 214, 130, 0.20)', 'rgba(255, 214, 130, 0)');
    ring(ctx, c.x, c.y, cfg.starHaloOuter, 'rgba(255, 214, 130, 0.28)', 1);
    ring(ctx, c.x, c.y, cfg.starHaloInner, 'rgba(255, 214, 130, 0.18)', 1);
    // The star itself: bright core, warm rim.
    glow(ctx, c.x, c.y, star.r * 1.6, 'rgba(255, 246, 214, 0.85)', 'rgba(255, 214, 130, 0)');
    fillCircle(ctx, c.x, c.y, star.r, '#fff6d6');
    ring(ctx, c.x, c.y, star.r, 'rgba(255, 220, 140, 0.6)', 2);
    if (c.x > -star.r && c.x < VIEW_W + star.r && c.y > -star.r && c.y < VIEW_H + star.r) {
      label(ctx, 'ILYRA', c.x, c.y + star.r + 22, 'bold 13px sans-serif', AMBER);
    }
  }

  // -------------------------------------------------------------- planets ---

  function planetColor(p) {
    if (!p.scanned) return '#5a6274';
    return resourceColor(p.kind);
  }

  // A planet: shaded sphere with craters, a storm swirl when it has one,
  // a gold ring once surveyed, and its label above.
  function drawPlanet(ctx, game, p) {
    var pos = toScreen(game, p.x, p.y);
    if (pos.x < -p.r - 140 || pos.x > VIEW_W + p.r + 140 ||
        pos.y < -p.r - 40 || pos.y > VIEW_H + p.r + 40) {
      return;
    }
    var base = planetColor(p);
    // Sphere: base disc, darker rim, light from the star's direction.
    fillCircle(ctx, pos.x, pos.y, p.r, base);
    var star = game.world.star;
    var dist = Math.max(1, Veil.dist(star.x, star.y, p.x, p.y));
    var lx = (star.x - p.x) / dist;
    var ly = (star.y - p.y) / dist;
    var shade = ctx.createRadialGradient(
      pos.x + lx * p.r * 0.45, pos.y + ly * p.r * 0.45, p.r * 0.1,
      pos.x, pos.y, p.r
    );
    shade.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
    shade.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
    shade.addColorStop(1, 'rgba(0, 0, 10, 0.45)');
    ctx.fillStyle = shade;
    circle(ctx, pos.x, pos.y, p.r);
    ctx.fill();
    // Craters: seeded by orbit index so they never move.
    var rng = Veil.RNG.makeRng(p.orbitIndex * 7919 + 13);
    ctx.fillStyle = 'rgba(0, 0, 10, 0.25)';
    for (var i = 0; i < 4; i++) {
      var a = rng.next() * Math.PI * 2;
      var d = rng.next() * p.r * 0.55;
      var cr = p.r * (0.12 + rng.next() * 0.14);
      circle(ctx, pos.x + Math.cos(a) * d, pos.y + Math.sin(a) * d, cr);
      ctx.fill();
    }
    // Ion storm: a dashed swirl ring.
    if (p.storm) {
      ctx.strokeStyle = 'rgba(255, 107, 94, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 7]);
      circle(ctx, pos.x, pos.y, p.r + 10);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Surveyed: a gold ring.
    if (p.surveyed) {
      ring(ctx, pos.x, pos.y, p.r + 4, AMBER, 2);
    }
    // Label: name + resource once scanned, '?' before that.
    var labelText;
    if (p.scanned) {
      labelText = p.name + ' — ' + resourceLabel(p.resource) + ', ' + p.units + ' units' +
        (p.surveyed ? ' ✓' : '');
    } else {
      labelText = p.name + ' — ?';
    }
    label(ctx, labelText, pos.x, pos.y - p.r - 10, '13px sans-serif', TEXT, pos.y + p.r + 20);
  }

  // ------------------------------------------------------------ anomalies ---

  function drawAnomaly(ctx, game, a) {
    // The Pale Veil stays hidden until scanned: nothing to draw yet.
    if (a.hidden && !a.scanned) return;
    var pos = toScreen(game, a.x, a.y);
    if (pos.x < -a.r - 120 || pos.x > VIEW_W + a.r + 120 ||
        pos.y < -a.r - 40 || pos.y > VIEW_H + a.r + 40) {
      return;
    }
    if (a.kind === 'derelict') {
      // Hollow Choir: a broken ring station, grey plates + amber lights.
      ring(ctx, pos.x, pos.y, a.r * 0.8, '#8a93a8', 5);
      ring(ctx, pos.x, pos.y, a.r * 0.45, '#6a7284', 3);
      fillCircle(ctx, pos.x, pos.y, 7, AMBER);
      ctx.fillStyle = '#3a4152';
      ctx.fillRect(pos.x - a.r * 0.8, pos.y - 4, a.r * 0.5, 8);
      ctx.fillRect(pos.x + a.r * 0.3, pos.y - 4, a.r * 0.5, 8);
    } else if (a.kind === 'comet') {
      // Ashen Comet: a bright head with a fading tail away from the star.
      var star = game.world.star;
      var dx = a.x - star.x;
      var dy = a.y - star.y;
      var len = Math.hypot(dx, dy) || 1;
      var tx = pos.x + (dx / len) * a.r * 2.4;
      var ty = pos.y + (dy / len) * a.r * 2.4;
      var tail = ctx.createLinearGradient(pos.x, pos.y, tx, ty);
      tail.addColorStop(0, 'rgba(180, 220, 255, 0.8)');
      tail.addColorStop(1, 'rgba(180, 220, 255, 0)');
      ctx.strokeStyle = tail;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      fillCircle(ctx, pos.x, pos.y, a.r * 0.45, '#dfe9ff');
      fillCircle(ctx, pos.x, pos.y, a.r * 0.25, '#ffffff');
    } else if (a.kind === 'nebula') {
      // The Pale Veil: a pale violet cloud, denser at the core.
      glow(ctx, pos.x, pos.y, a.r, 'rgba(178, 156, 232, 0.30)', 'rgba(178, 156, 232, 0)');
      glow(ctx, pos.x, pos.y, a.r * 0.55, 'rgba(214, 196, 255, 0.28)', 'rgba(214, 196, 255, 0)');
      ring(ctx, pos.x, pos.y, a.r, 'rgba(214, 196, 255, 0.4)', 1);
    }
    if (a.relicTaken) {
      ring(ctx, pos.x, pos.y, a.r + 6, AMBER, 2);
    }
    var labelText = a.scanned ? a.name + (a.relicTaken ? ' ✓' : '') : a.name + ' — ?';
    label(ctx, labelText, pos.x, pos.y - a.r - 10, '13px sans-serif', TEXT, pos.y + a.r + 20);
  }

  // ------------------------------------------------- waystation and depots ---

  function drawWaystation(ctx, game) {
    var w = game.world.waystation;
    var pos = toScreen(game, w.x, w.y);
    ring(ctx, pos.x, pos.y, w.r, AMBER, 3);
    ring(ctx, pos.x, pos.y, w.r * 0.55, 'rgba(242, 193, 78, 0.6)', 1);
    fillCircle(ctx, pos.x, pos.y, 8, '#dfe9ff');
    ctx.strokeStyle = 'rgba(242, 193, 78, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pos.x - w.r, pos.y);
    ctx.lineTo(pos.x + w.r, pos.y);
    ctx.moveTo(pos.x, pos.y - w.r);
    ctx.lineTo(pos.x, pos.y + w.r);
    ctx.stroke();
    label(ctx, 'Waystation Kestrel', pos.x, pos.y - w.r - 10, '13px sans-serif', AMBER, pos.y + w.r + 20);
  }

  function drawDepots(ctx, game) {
    for (var i = 0; i < game.world.depots.length; i++) {
      var d = game.world.depots[i];
      var pos = toScreen(game, d.x, d.y);
      if (pos.x < -60 || pos.x > VIEW_W + 60 || pos.y < -60 || pos.y > VIEW_H + 60) continue;
      // A fuel drum: small square tank with a green cross.
      ctx.fillStyle = '#2c4a63';
      ctx.fillRect(pos.x - 13, pos.y - 13, 26, 26);
      ctx.strokeStyle = SKY;
      ctx.lineWidth = 2;
      ctx.strokeRect(pos.x - 13.5, pos.y - 13.5, 27, 27);
      ctx.strokeStyle = GREEN;
      ctx.beginPath();
      ctx.moveTo(pos.x - 7, pos.y);
      ctx.lineTo(pos.x + 7, pos.y);
      ctx.moveTo(pos.x, pos.y - 7);
      ctx.lineTo(pos.x, pos.y + 7);
      ctx.stroke();
      label(ctx, 'Depot', pos.x, pos.y - 20, '12px sans-serif', SKY, pos.y + 30);
    }
  }

  // Asteroid belt: grey rocks drifting on their band.
  function drawBelt(ctx, game) {
    var belt = game.world.belt;
    for (var i = 0; i < belt.length; i++) {
      var rock = belt[i];
      var pos = toScreen(game, rock.x, rock.y);
      if (pos.x < -40 || pos.x > VIEW_W + 40 || pos.y < -40 || pos.y > VIEW_H + 40) continue;
      fillCircle(ctx, pos.x, pos.y, rock.r, '#6a7284');
      fillCircle(ctx, pos.x - rock.r * 0.25, pos.y - rock.r * 0.25, rock.r * 0.55, '#7d8698');
    }
  }

  // ----------------------------------------------------------------- ship ---

  // The SS Kestrel: a white dart with a thrust flame, a soft shield ring
  // while its post-hit immunity is up, and a red blink when the hull is low.
  function drawShip(ctx, game) {
    var ship = game.ship;
    var pos = toScreen(game, ship.x, ship.y);
    var a = ship.angle;
    // Immunity shimmer.
    if (ship.immune > 0) {
      ring(ctx, pos.x, pos.y, 24, 'rgba(127, 196, 232, 0.5)', 2);
    }
    // Thrust flame, flickering with time.
    if (game.thrusting) {
      var fl = 14 + 5 * Math.sin(game.time * 31);
      ctx.fillStyle = 'rgba(255, 170, 60, 0.9)';
      ctx.beginPath();
      ctx.moveTo(pos.x - Math.cos(a) * 12, pos.y - Math.sin(a) * 12);
      ctx.lineTo(pos.x - Math.cos(a) * (12 + fl) + Math.sin(a) * 5, pos.y - Math.sin(a) * (12 + fl) - Math.cos(a) * 5);
      ctx.lineTo(pos.x - Math.cos(a) * (12 + fl) - Math.sin(a) * 5, pos.y - Math.sin(a) * (12 + fl) + Math.cos(a) * 5);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a dart pointing along the ship's nose.
    var nose = { x: pos.x + Math.cos(a) * 16, y: pos.y + Math.sin(a) * 16 };
    var left = { x: pos.x + Math.cos(a + 2.5) * 12, y: pos.y + Math.sin(a + 2.5) * 12 };
    var right = { x: pos.x + Math.cos(a - 2.5) * 12, y: pos.y + Math.sin(a - 2.5) * 12 };
    var back = { x: pos.x - Math.cos(a) * 8, y: pos.y - Math.sin(a) * 8 };
    var lowHull = ship.hull < 30 && Math.sin(game.time * 8) > 0;
    ctx.fillStyle = lowHull ? RED : '#eef3ff';
    ctx.strokeStyle = '#8a93a8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(nose.x, nose.y);
    ctx.lineTo(left.x, left.y);
    ctx.lineTo(back.x, back.y);
    ctx.lineTo(right.x, right.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cockpit dot.
    fillCircle(ctx, pos.x + Math.cos(a) * 6, pos.y + Math.sin(a) * 6, 3, SKY);
  }

  // Scan pulse: an expanding ring around the ship, fading as it grows.
  function drawScan(ctx, game) {
    var scan = game.scan;
    if (!scan.active) return;
    var cfg = Veil.Config.scan;
    var frac = clamp(scan.t / cfg.expandSeconds, 0, 1);
    var ship = game.ship;
    var pos = toScreen(game, ship.x, ship.y);
    var r = 30 + frac * cfg.range;
    ring(ctx, pos.x, pos.y, r, 'rgba(127, 196, 232, ' + (0.8 * (1 - frac)).toFixed(2) + ')', 2);
    ring(ctx, pos.x, pos.y, r * 0.6, 'rgba(127, 196, 232, ' + (0.4 * (1 - frac)).toFixed(2) + ')', 1);
  }

  // Nav beacon: a dashed line from the ship to the clicked body.
  function drawBeacon(ctx, game) {
    if (!game.beacon) return;
    var ship = game.ship;
    var a = toScreen(game, ship.x, ship.y);
    var b = toScreen(game, game.beacon.x, game.beacon.y);
    ctx.strokeStyle = 'rgba(242, 193, 78, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    // Diamond marker on the beacon itself.
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y - 7);
    ctx.lineTo(b.x + 7, b.y);
    ctx.lineTo(b.x, b.y + 7);
    ctx.lineTo(b.x - 7, b.y);
    ctx.closePath();
    ctx.fill();
  }

  // Survey ring: a shrinking gold circle on the body being surveyed.
  function drawSurveyTarget(ctx, game) {
    var target = game.survey.target;
    if (!target || game.survey.progress <= 0) return;
    var cfg = Veil.Config.planets;
    var pos = toScreen(game, target.body.x, target.body.y);
    var frac = clamp(game.survey.progress / cfg.surveySeconds, 0, 1);
    var r = (target.body.r || 40) + 16;
    ctx.strokeStyle = 'rgba(242, 193, 78, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();
    ring(ctx, pos.x, pos.y, r, 'rgba(242, 193, 78, 0.25)', 1);
  }

  // ------------------------------------------------------------------ HUD ---

  function cargoText(game) {
    var u = game.cargo.units || {};
    return 'Ferrite ' + (u.ferrite || 0) +
      ' · Cryo ' + (u['cryo-water'] || 0) +
      ' · Xeno ' + (u.xenocrystal || 0) +
      '  |  Cargo value ' + Math.floor(game.cargo.value || 0) + ' cr';
  }

  // Top bar: credits + cargo left, objectives centre, clock + fuel/hull right.
  function drawTopBar(ctx, game) {
    ctx.fillStyle = 'rgba(5, 8, 20, 0.82)';
    ctx.fillRect(0, 0, VIEW_W, 46);
    ctx.strokeStyle = PANEL_LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 46.5);
    ctx.lineTo(VIEW_W, 46.5);
    ctx.stroke();

    text(ctx, 'CREDITS ' + Math.floor(game.credits), 14, 29, 'bold 16px sans-serif', AMBER, 'left');
    text(ctx, cargoText(game), 150, 29, '14px sans-serif', TEXT, 'left');
    text(ctx, 'Survey ' + game.surveyedCount + '/8 · Relics ' + game.relics + '/3',
      VIEW_W / 2, 29, 'bold 15px sans-serif', TEXT, 'center');

    text(ctx, fmtClock(game.clock), 920, 29, 'bold 15px sans-serif', TEXT, 'left');
    text(ctx, 'FUEL ' + Math.round(game.ship.fuel), 1000, 18, 'bold 11px sans-serif', SKY, 'left');
    bar(ctx, 1000, 22, 110, 9, game.ship.fuel / 100, SKY, 'rgba(127, 196, 232, 0.2)');
    var hullColor = game.ship.hull < 30 ? RED : GREEN;
    text(ctx, 'HULL ' + Math.round(game.ship.hull), 1140, 18, 'bold 11px sans-serif', hullColor, 'left');
    bar(ctx, 1140, 22, 110, 9, game.ship.hull / 100, hullColor, 'rgba(88, 214, 141, 0.2)');
  }

  // Ship log, bottom-left above the minimap: last 4 entries, word-edge cut.
  function drawLog(ctx, game) {
    var x = 14;
    var y = 56;
    text(ctx, 'SHIP LOG', x, y, 'bold 11px sans-serif', DIM, 'left');
    ctx.font = '13px monospace';
    var lines = game.log.slice(-4);
    for (var i = 0; i < lines.length; i++) {
      var line = fitLine(ctx, lines[i], 330);
      text(ctx, line, x, y + 18 + i * 18, '13px monospace', TEXT, 'left');
    }
  }

  // Minimap, bottom-left: the whole system shrunk, '?' for unscanned bodies,
  // a white frame for the camera's current view.
  function drawMinimap(ctx, game) {
    var mw = 200;
    var mh = 140;
    var mx = 14;
    var my = VIEW_H - mh - 14;
    var world = game.world;
    panel(ctx, mx, my, mw, mh);
    text(ctx, 'MAP', mx + 6, my + 14, 'bold 10px sans-serif', DIM, 'left');
    var sx = mw / world.width;
    var sy = mh / world.height;
    function dot(wx, wy, color, r) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(mx + wx * sx, my + wy * sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    dot(world.star.x, world.star.y, '#fff6d6', 4);
    for (var i = 0; i < world.planets.length; i++) {
      var p = world.planets[i];
      dot(p.x, p.y, p.scanned ? resourceColor(p.kind) : '#5a6274', p.surveyed ? 4 : 3);
      if (!p.scanned) {
        text(ctx, '?', mx + p.x * sx + 5, my + p.y * sy + 3, '10px sans-serif', DIM, 'left');
      }
    }
    for (var j = 0; j < world.anomalies.length; j++) {
      var a = world.anomalies[j];
      if (a.hidden && !a.scanned) continue;
      dot(a.x, a.y, a.relicTaken ? AMBER : '#b29ce8', 3);
      if (!a.scanned) {
        text(ctx, '?', mx + a.x * sx + 5, my + a.y * sy + 3, '10px sans-serif', DIM, 'left');
      }
    }
    dot(world.waystation.x, world.waystation.y, AMBER, 3);
    for (var k = 0; k < world.depots.length; k++) {
      dot(world.depots[k].x, world.depots[k].y, SKY, 3);
    }
    // The ship, white, on top.
    dot(game.ship.x, game.ship.y, '#ffffff', 3);
    // Camera frame.
    ctx.strokeStyle = 'rgba(232, 238, 252, 0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      mx + (game.camera.x - VIEW_W / 2) * sx,
      my + (game.camera.y - VIEW_H / 2) * sy,
      VIEW_W * sx, VIEW_H * sy
    );
  }

  // Context prompt, bottom-centre: what to do with the current target.
  function drawPrompt(ctx, game) {
    var target = game.survey.target;
    if (!target) return;
    var msg = '';
    if (target.kind === 'planet') {
      var p = target.body;
      if (p.surveyed) return;
      msg = game.tooFastHint
        ? 'Too fast to survey — brake (S) to hold steady'
        : 'Hold E to survey ' + p.name;
    } else if (target.kind === 'anomaly') {
      msg = game.tooFastHint
        ? 'Too fast to recover — brake (S) to hold steady'
        : 'Hold E to recover the relic shard';
    } else if (target.kind === 'waystation') {
      msg = 'Hold E to dock at Waystation Kestrel';
    } else if (target.kind === 'depot') {
      msg = 'Hold E to refuel at the depot';
    }
    if (!msg) return;
    ctx.font = '14px sans-serif';
    var w = ctx.measureText(msg).width + 28;
    panel(ctx, (VIEW_W - w) / 2, 622, w, 34);
    text(ctx, msg, VIEW_W / 2, 644, '14px sans-serif', TEXT, 'center');
  }

  // Survey progress bar, bottom-centre, while a survey runs.
  function drawSurveyBar(ctx, game) {
    if (!game.survey.target || game.survey.progress <= 0) return;
    var cfg = Veil.Config.planets;
    var frac = clamp(game.survey.progress / cfg.surveySeconds, 0, 1);
    var w = 220;
    var x = (VIEW_W - w) / 2;
    var y = 668;
    panel(ctx, x - 12, y - 6, w + 24, 40);
    text(ctx, 'Surveying Target… ' + Math.round(frac * 100) + '%', VIEW_W / 2, y + 12, 'bold 13px sans-serif', SKY, 'center');
    bar(ctx, x, y + 18, w, 8, frac, SKY, 'rgba(127, 196, 232, 0.2)');
  }

  // SCAN button, bottom-right: label changes with the scan state.
  function drawScanButton(ctx, game) {
    var r = SCAN_RECT;
    var label = 'SCAN';
    var active = false;
    if (game.scan.active) {
      label = 'SCANNING…';
      active = true;
    } else if (game.scan.cooldown > 0) {
      label = 'SCAN ' + Math.ceil(game.scan.cooldown) + 's';
    }
    ctx.fillStyle = active ? 'rgba(127, 196, 232, 0.25)' : 'rgba(5, 10, 26, 0.8)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = active ? SKY : PANEL_LINE;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w, r.h);
    text(ctx, label, r.x + r.w / 2, r.y + 28, 'bold 14px sans-serif', active ? SKY : TEXT, 'center');
  }

  // Discovery toast, top-centre, while it lasts.
  function drawToast(ctx, game) {
    if (!game.toast) return;
    ctx.font = 'bold 15px sans-serif';
    var w = ctx.measureText(game.toast.text).width + 36;
    panel(ctx, (VIEW_W - w) / 2, 58, w, 36);
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 1;
    ctx.strokeRect((VIEW_W - w) / 2 + 0.5, 58.5, w, 36);
    text(ctx, game.toast.text, VIEW_W / 2, 81, 'bold 15px sans-serif', AMBER, 'center');
  }

  // Status flags: scooping, heat, storm, nebula, low fuel.
  function drawStatus(ctx, game) {
    var flags = [];
    if (game.scooping) flags.push('Scooping fuel from the halo');
    if (game.overheating) flags.push('Too close to the star — hull burning');
    if (game.inStorm) flags.push('Ion storm — hull taking damage');
    if (game.inNebula) flags.push('Nebula radiation — hull taking damage');
    if (game.ship.fuel < 28) flags.push('Fuel low — scoop at the star or dock at a depot');
    if (!flags.length) return;
    ctx.font = '13px sans-serif';
    var y = 108;
    for (var i = 0; i < flags.length; i++) {
      var w = ctx.measureText(flags[i]).width + 24;
      panel(ctx, 14, y, w, 28);
      text(ctx, flags[i], 26, y + 19, '13px sans-serif', flags[i].indexOf('damage') >= 0 || flags[i].indexOf('burning') >= 0 ? RED : AMBER, 'left');
      y += 34;
    }
  }

  // --------------------------------------------------------------- screens ---

  // Dim the world behind a panel so the panel reads first.
  function dim(ctx, alpha) {
    ctx.fillStyle = 'rgba(5, 8, 20, ' + alpha + ')';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function centrePanel(ctx, w, h) {
    var x = (VIEW_W - w) / 2;
    var y = (VIEW_H - h) / 2;
    panel(ctx, x, y, w, h);
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    return { x: x, y: y };
  }

  function drawTitle(ctx, game) {
    drawBackground(ctx, game);
    drawStar(ctx, game);
    dim(ctx, 0.65);
    text(ctx, 'VEIL REACH', VIEW_W / 2, 210, 'bold 64px sans-serif', '#ffffff', 'center');
    text(ctx, "A Surveyor's Run", VIEW_W / 2, 252, 'bold 26px sans-serif', AMBER, 'center');
    text(ctx, 'Pilot Rook Venn — skiff SS Kestrel — Cartographers’ Guild',
      VIEW_W / 2, 312, '17px sans-serif', TEXT, 'center');
    text(ctx, 'Survey all 8 worlds. Recover 3 relic shards. Dock home.',
      VIEW_W / 2, 340, '17px sans-serif', TEXT, 'center');
    var pulse = 0.65 + 0.35 * Math.sin(game.time * 3);
    text(ctx, 'Press Enter or click to launch', VIEW_W / 2, 414,
      'bold 20px sans-serif', 'rgba(232, 238, 252, ' + pulse.toFixed(2) + ')', 'center');
    text(ctx, 'WASD / Arrows fly · SPACE scan · E dock / survey · S brake · P pause · M mute',
      VIEW_W / 2, 462, '14px sans-serif', DIM, 'center');
    if (game.best !== null && game.best !== undefined) {
      text(ctx, 'Best score: ' + game.best, VIEW_W / 2, 500, '14px sans-serif', AMBER, 'center');
    }
  }

  function drawPause(ctx, game) {
    drawWorld(ctx, game);
    drawHud(ctx, game);
    dim(ctx, 0.55);
    var box = centrePanel(ctx, 420, 190);
    text(ctx, 'PAUSED', VIEW_W / 2, box.y + 70, 'bold 36px sans-serif', '#ffffff', 'center');
    text(ctx, 'Press P or click to resume', VIEW_W / 2, box.y + 115,
      '16px sans-serif', TEXT, 'center');
    text(ctx, 'M mute · WASD fly · SPACE scan · E dock', VIEW_W / 2, box.y + 148,
      '13px sans-serif', DIM, 'center');
  }

  function drawWin(ctx, game) {
    drawWorld(ctx, game);
    dim(ctx, 0.6);
    var score = game.finalScore || Veil.computeScore(game);
    var box = centrePanel(ctx, 460, 330);
    text(ctx, 'MISSION COMPLETE', VIEW_W / 2, box.y + 62, 'bold 34px sans-serif', AMBER, 'center');
    text(ctx, 'Welcome home, Rook Venn.', VIEW_W / 2, box.y + 102, '17px sans-serif', TEXT, 'center');
    text(ctx, 'Cargo credits: ' + score.credits, VIEW_W / 2, box.y + 152, '16px sans-serif', TEXT, 'center');
    text(ctx, 'Time bonus: ' + score.timeBonus, VIEW_W / 2, box.y + 182, '16px sans-serif', TEXT, 'center');
    text(ctx, 'Hull bonus: ' + score.hullBonus, VIEW_W / 2, box.y + 212, '16px sans-serif', TEXT, 'center');
    text(ctx, 'TOTAL SCORE: ' + score.total, VIEW_W / 2, box.y + 252, 'bold 22px sans-serif', AMBER, 'center');
    var best = Math.max(game.best || 0, score.total);
    text(ctx, 'Best score: ' + best, VIEW_W / 2, box.y + 282, '15px sans-serif', SKY, 'center');
    text(ctx, 'Press Enter to fly again', VIEW_W / 2, box.y + 314, 'bold 16px sans-serif', TEXT, 'center');
  }

  function drawLost(ctx, game) {
    drawWorld(ctx, game);
    dim(ctx, 0.6);
    var box = centrePanel(ctx, 460, 250);
    text(ctx, 'MISSION FAILED', VIEW_W / 2, box.y + 62, 'bold 34px sans-serif', RED, 'center');
    text(ctx, game.lostReason || 'The Kestrel is lost.', VIEW_W / 2, box.y + 104,
      '17px sans-serif', TEXT, 'center');
    text(ctx, 'Surveyed ' + game.surveyedCount + '/8 worlds · Relics ' + game.relics + '/3',
      VIEW_W / 2, box.y + 140, '15px sans-serif', DIM, 'center');
    text(ctx, 'Press Enter to try again', VIEW_W / 2, box.y + 196, 'bold 16px sans-serif', TEXT, 'center');
  }

  // ------------------------------------------------------------------ main ---

  // The world layer: everything positioned in world space.
  function drawWorld(ctx, game) {
    drawBackground(ctx, game);
    drawOrbits(ctx, game);
    drawBelt(ctx, game);
    drawStar(ctx, game);
    for (var i = 0; i < game.world.planets.length; i++) {
      drawPlanet(ctx, game, game.world.planets[i]);
    }
    for (var j = 0; j < game.world.anomalies.length; j++) {
      drawAnomaly(ctx, game, game.world.anomalies[j]);
    }
    drawWaystation(ctx, game);
    drawDepots(ctx, game);
    drawBeacon(ctx, game);
    drawSurveyTarget(ctx, game);
    drawScan(ctx, game);
    drawShip(ctx, game);
  }

  // The HUD layer: everything fixed to the screen.
  function drawHud(ctx, game) {
    drawTopBar(ctx, game);
    drawLog(ctx, game);
    drawStatus(ctx, game);
    drawMinimap(ctx, game);
    drawPrompt(ctx, game);
    drawSurveyBar(ctx, game);
    drawScanButton(ctx, game);
    drawToast(ctx, game);
  }

  // One entry point: main.js calls this every frame with the canvas context.
  function draw(ctx, game) {
    if (game.screen === 'title') {
      drawTitle(ctx, game);
      return;
    }
    if (game.screen === 'pause') {
      drawPause(ctx, game);
      return;
    }
    if (game.screen === 'win') {
      drawWin(ctx, game);
      return;
    }
    if (game.screen === 'lost') {
      drawLost(ctx, game);
      return;
    }
    drawWorld(ctx, game);
    drawHud(ctx, game);
  }

  Veil.Render = {
    draw: draw,
    scanButtonRect: SCAN_RECT,
    screenToWorld: screenToWorld
  };
})(window.Veil);
