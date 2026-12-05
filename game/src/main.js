(function () {
  'use strict';

  window.Veil = window.Veil || {};
  var Veil = window.Veil;

  function readBest() {
    try {
      var raw = localStorage.getItem('veil-reach.best');
      if (raw === null) return null;
      var parsed = parseInt(raw, 10);
      return isNaN(parsed) ? null : parsed;
    } catch (e) {
      return null;
    }
  }

  function newGame(seed) {
    var world = Veil.buildSystem(seed);
    var ship = Veil.newShip(world);
    var best = readBest();

    return {
      seed: seed,
      world: world,
      ship: ship,
      screen: 'title',
      clock: Veil.Config.mission.clockSeconds,
      elapsed: 0,
      credits: 0,
      cargo: {
        units: { 'ferrite': 0, 'cryo-water': 0, 'xenocrystal': 0 },
        value: 0
      },
      surveyedCount: 0,
      relics: 0,
      scan: { active: false, t: 0, cooldown: 0 },
      survey: { target: null, progress: 0 },
      log: ['Welcome aboard the SS Kestrel, Rook Venn.'],
      toast: null,
      beacon: null,
      camera: { x: ship.x, y: ship.y },
      muted: false,
      won: false,
      lost: false,
      lostReason: '',
      finalScore: null,
      thrusting: false,
      scooping: false,
      overheating: false,
      inStorm: false,
      inNebula: false,
      tooFastHint: false,
      time: 0,
      best: best,
      _dockCooldown: 0,
      _autoDock: false
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function updateCamera(game, dt) {
    var world = game.world;
    var ship = game.ship;
    var tx = world.width <= 1280 ? world.width * 0.5 : clamp(ship.x, 640, world.width - 640);
    var ty = world.height <= 720 ? world.height * 0.5 : clamp(ship.y, 360, world.height - 360);

    var dx = tx - game.camera.x;
    var dy = ty - game.camera.y;
    if (Math.hypot(dx, dy) > 800) {
      game.camera.x = tx;
      game.camera.y = ty;
    } else {
      var alpha = Math.min(1, 5 * dt);
      game.camera.x += dx * alpha;
      game.camera.y += dy * alpha;
    }
  }

  function stepSimulation(game, dt) {
    game.time += dt;
    game.elapsed += dt;
    Veil.updateSystem(game.world, dt);

    var input = game.testMode ? Veil.Shots.autopilot(game, dt) : Veil.Input.read();
    var dockHeld = game.testMode ? !!game._autoDock : !!Veil.Input.keys['KeyE'];

    Veil.updateShip(game, input, dt);
    Veil.updateScan(game, dt);
    Veil.updateDock(game, dt, dockHeld);
    Veil.applyHazards(game, dt);
    updateCamera(game, dt);

    if (game.toast) {
      game.toast.t -= dt;
      if (game.toast.t <= 0) {
        game.toast = null;
      }
    }
  }

  function hasNaN(ship) {
    return !(
      Number.isFinite(ship.x) &&
      Number.isFinite(ship.y) &&
      Number.isFinite(ship.vx) &&
      Number.isFinite(ship.vy) &&
      Number.isFinite(ship.fuel) &&
      Number.isFinite(ship.hull)
    );
  }

  function pointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function start() {
    var canvas = document.getElementById('game');
    var ctx = canvas.getContext('2d');
    window.addEventListener('error', function (ev) {
      var el = document.getElementById('test-result');
      var msg = 'JSERROR: ' + (ev.message || ev.error);
      if (el) el.textContent = msg;
      document.title = msg;
    });
    var params = new URLSearchParams(location.search);
    var seed = parseInt(params.get('seed') || '1', 10) || 1;
    var game = newGame(seed);
    var rafId = 0;

    function startGame() {
      if (game.screen === 'title' || game.screen === 'win' || game.screen === 'lost') {
        var muted = game.muted;
        game = newGame(seed);
        game.muted = muted;
        game.screen = 'play';
        Veil.Audio.ensure();
        Veil.Audio.click();
        Veil.addLog(game, 'Launched from Waystation Kestrel.');
      } else if (game.screen === 'pause') {
        game.screen = 'play';
      }
    }

    Veil.Input.attach(canvas, {
      onScan: function () {
        if (game.screen === 'play') Veil.tryScan(game);
      },
      onDockPress: function () {
        game._dockPressed = true;
      },
      onPause: function () {
        if (game.screen === 'play') game.screen = 'pause';
        else if (game.screen === 'pause') game.screen = 'play';
      },
      onMute: function () {
        game.muted = !game.muted;
        Veil.Audio.setMuted(game.muted);
      },
      onStart: function () {
        startGame();
      }
    });

    var shot = params.get('shot');
    if (shot === 'cover' || shot === 'start' || shot === 'play' || shot === 'finish') {
      Veil.Shots.stageShot(game, shot);
      game.frozen = true;
    }

    if (params.get('test') === '1') {
      game.screen = 'play';
      Veil.addLog(game, 'Autopilot engaged.');
      game.testMode = true;
      game.testSteps = 0;
      game.testMaxSeconds = 1750;
    }

    function finishTest(resultLabel) {
      var scoreObj = game.finalScore ? game.finalScore : Veil.computeScore(game);
      var msg =
        'AUTOPILOT seed=' + seed +
        ' result=' + resultLabel +
        ' score=' + scoreObj.total +
        ' time=' + Math.round(game.elapsed) + 's' +
        ' nan=' + hasNaN(game.ship) +
        ' fuel=' + Math.round(game.ship.fuel) +
        ' hull=' + Math.round(game.ship.hull);

      document.title = msg;
      var el = document.getElementById('test-result');
      if (el) el.textContent = msg;
      window.__testDone = true;
      if (rafId) cancelAnimationFrame(rafId);
    }

    function handleClicks() {
      var click = Veil.Input.consumeClick();
      if (!click) return;

      if (game.screen === 'title' || game.screen === 'win' || game.screen === 'lost') {
        startGame();
        return;
      }

      if (game.screen === 'play') {
        if (pointInRect(click.x, click.y, Veil.Render.scanButtonRect)) {
          Veil.tryScan(game);
          return;
        }

        var worldPt = Veil.Render.screenToWorld(click.x, click.y, game);
        var bestBody = null;
        var bestDist = Infinity;
        var bodies = game.world.planets.concat(game.world.anomalies);
        for (var i = 0; i < bodies.length; i++) {
          var b = bodies[i];
          var d = Veil.dist(worldPt.x, worldPt.y, b.x, b.y);
          if (d <= 70 && d < bestDist) {
            bestDist = d;
            bestBody = b;
          }
        }
        if (bestBody) {
          game.beacon = { x: bestBody.x, y: bestBody.y };
          Veil.Audio.click();
        } else {
          game.beacon = null;
        }
      }
    }

    var FIXED_DT = 1 / 60;
    var lastTime = performance.now();
    var accumulator = 0;

    function loop(now) {
      rafId = requestAnimationFrame(loop);

      if (game.testMode) {
        for (var s = 0; s < 600; s++) {
          stepSimulation(game, FIXED_DT);
          game.testSteps++;
          if (game.screen === 'win') {
            Veil.Render.draw(ctx, game);
            finishTest('WIN');
            return;
          }
          if (game.screen === 'lost') {
            Veil.Render.draw(ctx, game);
            finishTest('LOST');
            return;
          }
          if (game.testSteps * FIXED_DT > game.testMaxSeconds) {
            Veil.Render.draw(ctx, game);
            finishTest('TIMEOUT');
            return;
          }
        }
        Veil.Render.draw(ctx, game);
        return;
      }

      var frameDt = Math.min(0.25, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (!game.frozen) {
        accumulator += frameDt;
        var steps = 0;
        while (accumulator >= FIXED_DT && steps < 5) {
          if (game.screen === 'play') {
            stepSimulation(game, FIXED_DT);
          } else if (game.screen === 'title') {
            game.time += FIXED_DT;
            Veil.updateSystem(game.world, FIXED_DT);
            game.camera.x = game.world.star.x + Math.cos(game.time * 0.02) * 400;
            game.camera.y = game.world.star.y + Math.sin(game.time * 0.02) * 300;
          }
          accumulator -= FIXED_DT;
          steps++;
        }
        if (steps === 5) accumulator = 0;
      }

      handleClicks();
      Veil.Render.draw(ctx, game);
    }

    rafId = requestAnimationFrame(loop);
  }

  Veil.Main = {
    newGame: newGame,
    start: start
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
