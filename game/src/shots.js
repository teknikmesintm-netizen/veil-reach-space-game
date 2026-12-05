(function () {
  'use strict';

  window.Veil = window.Veil || {};
  var Veil = window.Veil;

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // Velocity of an orbiting body, from its orbit/angle/angularSpeed around the star.
  function bodyVelocity(body) {
    if (!body || !body.angularSpeed || !body.orbit) return { vx: 0, vy: 0 };
    var s = Math.sin(body.angle);
    var c = Math.cos(body.angle);
    return { vx: -s * body.orbit * body.angularSpeed, vy: c * body.orbit * body.angularSpeed };
  }

  // Velocity-matching pursuit: aim at the target's predicted position and
  // command the target's velocity plus a closing term that fades to zero
  // at stopDist, so the ship ends up coasting alongside a moving body
  // (planets orbit at up to ~40 u/s — chasing their current position
  // without matching velocity trails them forever).
  function steerTo(game, tx, ty, maxSpeed, tvx, tvy, stopDist) {
    var ship = game.ship;
    tvx = tvx || 0;
    tvy = tvy || 0;
    stopDist = (stopDist === undefined) ? 70 : stopDist;

    var dx = tx - ship.x;
    var dy = ty - ship.y;
    var d = Math.hypot(dx, dy);
    var lead = Math.min(2, d / Math.max(1, maxSpeed));
    var px = tx + tvx * lead;
    var py = ty + tvy * lead;
    var pdx = px - ship.x;
    var pdy = py - ship.y;
    var pd = Math.hypot(pdx, pdy) || 0.0001;

    var approach = Math.min(maxSpeed, Math.max(0, (pd - stopDist) * 0.5));
    var dvx = tvx + (pdx / pd) * approach;
    var dvy = tvy + (pdy / pd) * approach;

    var ex = dvx - ship.vx;
    var ey = dvy - ship.vy;
    var errMag = Math.hypot(ex, ey);

    var desiredAngle = Math.atan2(ey, ex);
    var diff = normalizeAngle(desiredAngle - ship.angle);

    var left = diff < -0.05;
    var right = diff > 0.05;
    var thrust = Math.abs(diff) < 0.7 && errMag > 25;

    var speed = Veil.shipSpeed(ship);
    var closing = (ship.vx * pdx + ship.vy * pdy) / pd;
    var brake = (speed > maxSpeed + 40 && closing < 0) ||
      (pd < 300 && closing > approach + 60);

    return { thrust: thrust, left: left, right: right, brake: brake };
  }

  function nearestFromList(ship, list, predicate) {
    var best = null;
    var bestDist = Infinity;
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (predicate && !predicate(item)) continue;
      var d = Veil.dist(ship.x, ship.y, item.x, item.y);
      if (d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best ? { body: best, dist: bestDist } : null;
  }

  function nearestUnscannedPlanet(game) {
    return nearestFromList(game.ship, game.world.planets, function (p) {
      return !p.scanned;
    });
  }

  function nearestUnsurveyedPlanet(game) {
    // Prefer a world that is inside the playable rectangle right now:
    // outer orbits (up to 2680) swing outside the 5200x3600 world, and the
    // ship cannot leave it, so chasing an outside planet just pins the ship
    // to the wall and burns fuel. Fall back to the nearest overall so the
    // autopilot waits at the boundary for it to swing back in.
    var inside = nearestFromList(game.ship, game.world.planets, function (p) {
      return !p.surveyed && insideWorld(game, p);
    });
    if (inside) return inside;
    return nearestFromList(game.ship, game.world.planets, function (p) {
      return !p.surveyed;
    });
  }

  function nearestAnomalyWithRelic(game) {
    var inside = nearestFromList(game.ship, game.world.anomalies, function (a) {
      return !a.relicTaken && insideWorld(game, a);
    });
    if (inside) return inside;
    return nearestFromList(game.ship, game.world.anomalies, function (a) {
      return !a.relicTaken;
    });
  }

  function insideWorld(game, body) {
    var m = 40;
    return body.x >= m && body.x <= game.world.width - m &&
      body.y >= m && body.y <= game.world.height - m;
  }

  // Clamp an aim point into the playable rectangle (margin 150) so the ship
  // never thrusts into a wall chasing a body whose orbit has swung outside.
  function clampAim(game, x, y) {
    var m = 150;
    return {
      x: Math.max(m, Math.min(game.world.width - m, x)),
      y: Math.max(m, Math.min(game.world.height - m, y))
    };
  }

  function nearestDepot(game) {
    return nearestFromList(game.ship, game.world.depots, null);
  }

  function cargoFull(game) {
    var total = 0;
    var unitsObj = game.cargo.units;
    for (var k in unitsObj) {
      if (Object.prototype.hasOwnProperty.call(unitsObj, k)) total += unitsObj[k] || 0;
    }
    return total >= Veil.Config.planets.cargoCapacity;
  }

  function getScanRange() {
    if (Veil.Config && Veil.Config.scan && typeof Veil.Config.scan.range === 'number') {
      return Veil.Config.scan.range;
    }
    return 350;
  }

  function autopilot(game, dt) {
    var ship = game.ship;
    var world = game.world;
    var scanRange = getScanRange();

    game._autoDock = false;

    var targetX = world.waystation.x;
    var targetY = world.waystation.y;
    var maxSpeed = 220;
    var dockBody = null;
    var tvx = 0;
    var tvy = 0;
    var stopDist = 70;

    var depotHit = nearestDepot(game);
    var unsurveyedHit = nearestUnsurveyedPlanet(game);
    var relicHit = nearestAnomalyWithRelic(game);

    if (ship.fuel > 85) {
      game._refuelStar = false;
    }

    // Point the autopilot at a body and match that body's orbital velocity.
    function aimAt(body, speed) {
      var v = bodyVelocity(body);
      targetX = body.x;
      targetY = body.y;
      maxSpeed = speed;
      dockBody = body;
      tvx = v.vx;
      tvy = v.vy;
      stopDist = 70;
    }

    if (ship.fuel < 28 || game._refuelStar) {
      if (depotHit && depotHit.dist <= 1200 && !game._refuelStar) {
        aimAt(depotHit.body, 200);
      } else {
        // Scoop at the star: hover on a fixed point in the halo (205-340u),
        // stopDist 0 so the ship sits on the point, dead-centre of the band.
        game._refuelStar = true;
        var sx = world.star.x;
        var sy = world.star.y;
        var ang = Math.atan2(ship.y - sy, ship.x - sx);
        targetX = sx + Math.cos(ang) * 270;
        targetY = sy + Math.sin(ang) * 270;
        maxSpeed = 160;
        tvx = 0;
        tvy = 0;
        stopDist = 0;
      }
    } else if (cargoFull(game)) {
      // Hold full: a survey just resets to zero progress, so sell first.
      aimAt(world.waystation, 220);
    } else if (unsurveyedHit) {
      // One target at a time: fly to the nearest unsurveyed world, scan it
      // on approach, then dock and survey it. (Chasing unscanned worlds
      // first just ping-pongs the ship between planets.)
      aimAt(unsurveyedHit.body, 200);
      if (!unsurveyedHit.body.scanned && unsurveyedHit.dist <= scanRange) {
        Veil.tryScan(game);
      }
    } else if (relicHit) {
      aimAt(relicHit.body, 200);
      if (!relicHit.body.scanned && relicHit.dist <= scanRange) {
        Veil.tryScan(game);
      }
    } else {
      aimAt(world.waystation, 220);
    }

    if (ship.hull < 35 && depotHit) {
      var currentTargetDist = Veil.dist(ship.x, ship.y, targetX, targetY);
      if (depotHit.dist < currentTargetDist) {
        aimAt(depotHit.body, 200);
      }
    }

    if (dockBody) {
      var dockDist = Veil.dist(ship.x, ship.y, dockBody.x, dockBody.y);
      var dockRange = 95 + (dockBody.r || 0);
      if (dockDist <= dockRange && Veil.shipSpeed(ship) < 55) {
        game._autoDock = true;
      }
    }

    // Never aim outside the playable rectangle, even if the body is there.
    var aim = clampAim(game, targetX, targetY);
    return steerTo(game, aim.x, aim.y, maxSpeed, tvx, tvy, stopDist);
  }

  function findPlanet(world, name) {
    for (var i = 0; i < world.planets.length; i++) {
      if (world.planets[i].name === name) return world.planets[i];
    }
    return world.planets[0];
  }

  function stageShot(game, name) {
    var world = game.world;
    var ship = game.ship;
    game.time = 12.5;

    if (name === 'start') {
      game.screen = 'title';
      game.camera.x = world.star.x;
      game.camera.y = world.star.y;
      if (world.planets[0]) world.planets[0].scanned = true;
      if (world.planets[2]) world.planets[2].scanned = true;
      if (world.planets[5]) world.planets[5].scanned = true;
      return;
    }

    if (name === 'cover') {
      game.screen = 'play';
      var varkesh = findPlanet(world, 'Varkesh');
      varkesh.scanned = true;
      ship.x = varkesh.x - 260;
      ship.y = varkesh.y;
      ship.vx = 0;
      ship.vy = 0;
      ship.angle = 0;
      ship.fuel = 82;
      ship.hull = 94;
      game.camera.x = ship.x;
      game.camera.y = ship.y;
      game.scan = { active: true, t: 0.6, cooldown: 0 };
      game.toast = { text: 'Discovered: Varkesh — Ferrite fields, ' + varkesh.units + ' units.', t: 3 };
      game.log = [
        'Launched from Waystation Kestrel.',
        'Scan: Varkesh — Ferrite fields, ' + varkesh.units + ' units.',
        'Course set for the outer worlds.'
      ];
      game.clock = 1740;
      var thalen = findPlanet(world, 'Thalen');
      var ostran = findPlanet(world, 'Ostran');
      if (thalen) thalen.scanned = true;
      if (ostran) ostran.scanned = true;
      game.beacon = { x: varkesh.x, y: varkesh.y };
      return;
    }

    if (name === 'play') {
      game.screen = 'play';
      var pyrrha = findPlanet(world, 'Pyrrha');
      pyrrha.scanned = true;
      ship.x = pyrrha.x - 100;
      ship.y = pyrrha.y;
      ship.vx = 0;
      ship.vy = 0;
      ship.angle = 0;
      ship.fuel = 82;
      ship.hull = 88;
      game.camera.x = ship.x;
      game.camera.y = ship.y;
      game.survey = { target: { body: pyrrha, kind: 'planet', dist: 100 }, progress: 1.8 };

      var marked = 0;
      for (var i = 0; i < world.planets.length && marked < 3; i++) {
        if (world.planets[i] !== pyrrha) {
          world.planets[i].surveyed = true;
          world.planets[i].scanned = true;
          marked++;
        }
      }
      game.surveyedCount = 3;
      game.cargo = {
        units: { 'ferrite': 8, 'cryo-water': 4, 'xenocrystal': 2 },
        value: 180
      };
      game.credits = 120;
      game.relics = 1;
      for (var j = 0; j < world.anomalies.length; j++) {
        var a = world.anomalies[j];
        if (a.kind === 'comet' || (a.name && a.name.indexOf('Comet') !== -1)) {
          a.relicTaken = true;
          a.scanned = true;
          break;
        }
      }
      game.clock = 1420;
      game.log = [
        'Surveyed Thalen — 9 units of Cryo-water aboard.',
        'Relic shard recovered from Ashen Comet.',
        'Surveying Pyrrha… hold steady.'
      ];
      game.toast = null;
      return;
    }

    if (name === 'finish') {
      game.screen = 'win';
      game.finalScore = { credits: 480, timeBonus: 6200, hullBonus: 82, total: 6762 };
      game.best = 6762;
      var ws = world.waystation;
      ship.x = ws.x - (ws.r + 60);
      ship.y = ws.y;
      ship.vx = 0;
      ship.vy = 0;
      ship.angle = 0;
      game.camera.x = ship.x;
      game.camera.y = ship.y;
      for (var k = 0; k < world.planets.length; k++) {
        world.planets[k].surveyed = true;
        world.planets[k].scanned = true;
      }
      game.surveyedCount = world.planets.length;
      for (var m = 0; m < world.anomalies.length; m++) {
        world.anomalies[m].relicTaken = true;
        world.anomalies[m].scanned = true;
      }
      game.relics = 3;
      game.credits = 480;
      game.clock = 620;
      game.log = [
        'Mission complete — welcome home, Rook.',
        'All 8 worlds surveyed. All 3 relics recovered.'
      ];
    }
  }

  Veil.Shots = {
    autopilot: autopilot,
    stageShot: stageShot
  };
})();
