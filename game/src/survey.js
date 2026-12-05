window.Veil = window.Veil || {};

(function (Veil) {
  'use strict';

  Veil.addLog = function (game, text) {
    game.log.push(text);
    if (game.log.length > 4) {
      game.log = game.log.slice(-4);
    }
  };

  Veil.setToast = function (game, text, seconds) {
    game.toast = { text: text, t: seconds || 3 };
  };

  Veil.tryScan = function (game) {
    if (game.screen !== 'play') return false;
    if (game.scan.cooldown > 0 || game.scan.active) return false;
    game.scan.active = true;
    game.scan.t = 0;
    if (Veil.Audio && Veil.Audio.scan) {
      Veil.Audio.scan();
    }
    return true;
  };

  Veil.updateScan = function (game, dt) {
    const cfg = Veil.Config.scan;
    const scan = game.scan;
    const ship = game.ship;

    if (scan.cooldown > 0 && !scan.active) {
      scan.cooldown = Math.max(0, scan.cooldown - dt);
    }

    if (!scan.active) return;

    scan.t += dt;
    if (scan.t < cfg.expandSeconds) return;

    scan.active = false;
    scan.cooldown = cfg.cooldownSeconds;

    let nearestName = null;
    let nearestDist = Infinity;

    const planets = game.world.planets;
    for (let i = 0; i < planets.length; i++) {
      const p = planets[i];
      if (p.scanned) continue;
      const d = Veil.dist(ship.x, ship.y, p.x, p.y);
      if (d <= cfg.range) {
        p.scanned = true;
        const resName = p.resource.charAt(0).toUpperCase() + p.resource.slice(1);
        Veil.addLog(game, 'Scan: ' + p.name + ' \u2014 ' + resName + ' fields, ' + p.units + ' units.');
        if (d < nearestDist) {
          nearestDist = d;
          nearestName = p.name;
        }
      }
    }

    const anomalies = game.world.anomalies;
    for (let i = 0; i < anomalies.length; i++) {
      const a = anomalies[i];
      if (a.scanned) continue;
      const d = Veil.dist(ship.x, ship.y, a.x, a.y);
      if (d <= cfg.range) {
        a.scanned = true;
        let hint = '';
        if (a.kind === 'derelict') {
          hint = 'A silent derelict station.';
        } else if (a.kind === 'comet') {
          hint = 'A comet with a warm heart.';
        } else if (a.kind === 'nebula') {
          hint = 'A pale nebula. Radiation inside.';
        }
        Veil.addLog(game, 'Scan: ' + a.name + ' \u2014 ' + hint);
        if (d < nearestDist) {
          nearestDist = d;
          nearestName = a.name;
        }
      }
    }

    if (nearestName !== null) {
      Veil.setToast(game, 'Discovered: ' + nearestName);
    } else {
      Veil.addLog(game, 'Scan: nothing new in range.');
    }

    if (Veil.Audio && Veil.Audio.scan) {
      Veil.Audio.scan();
    }
  };

  Veil.nearestDockTarget = function (game) {
    const bonus = Veil.Config.planets.dockRangeBonus;
    const ship = game.ship;
    const world = game.world;
    let best = null;
    let bestDist = Infinity;

    for (let i = 0; i < world.planets.length; i++) {
      const p = world.planets[i];
      if (p.surveyed) continue;
      const d = Veil.dist(ship.x, ship.y, p.x, p.y);
      if (d <= bonus + p.r && d < bestDist) {
        bestDist = d;
        best = { body: p, kind: 'planet', dist: d };
      }
    }

    for (let i = 0; i < world.anomalies.length; i++) {
      const a = world.anomalies[i];
      if (a.relicTaken) continue;
      const d = Veil.dist(ship.x, ship.y, a.x, a.y);
      if (d <= bonus + a.r && d < bestDist) {
        bestDist = d;
        best = { body: a, kind: 'anomaly', dist: d };
      }
    }

    const ws = world.waystation;
    if (ws) {
      const d = Veil.dist(ship.x, ship.y, ws.x, ws.y);
      if (d <= bonus + ws.r && d < bestDist) {
        bestDist = d;
        best = { body: ws, kind: 'waystation', dist: d };
      }
    }

    for (let i = 0; i < world.depots.length; i++) {
      const dep = world.depots[i];
      const d = Veil.dist(ship.x, ship.y, dep.x, dep.y);
      if (d <= bonus + dep.r && d < bestDist) {
        bestDist = d;
        best = { body: dep, kind: 'depot', dist: d };
      }
    }

    return best;
  };

  Veil.computeScore = function (game) {
    const cfg = Veil.Config.mission;
    const timeBonus = Math.max(0, Math.floor(game.clock)) * cfg.scoreTimeBonusPerSecond;
    const hullBonus = Math.floor(game.ship.hull) * cfg.scoreHullBonusPerPoint;
    const total = game.credits + timeBonus + hullBonus;
    return {
      credits: game.credits,
      timeBonus: timeBonus,
      hullBonus: hullBonus,
      total: total
    };
  };

  Veil.updateDock = function (game, dt, dockHeld) {
    const cfg = Veil.Config;
    game._dockCooldown = Math.max(0, (game._dockCooldown || 0) - dt);

    const target = Veil.nearestDockTarget(game);
    if (!target || game.screen !== 'play') {
      game.survey.target = null;
      game.survey.progress = 0;
      game.tooFastHint = false;
      return;
    }

    game.survey.target = target;

    if (target.kind === 'planet' || target.kind === 'anomaly') {
      const tooFast = Veil.shipSpeed(game.ship) >= cfg.planets.dockMaxSpeed;
      if (dockHeld && !tooFast) {
        game.tooFastHint = false;
        game.survey.progress += dt;
        if (game.survey.progress >= cfg.planets.surveySeconds) {
          if (target.kind === 'planet') {
            const p = target.body;
            let totalCargo = 0;
            const unitsObj = game.cargo.units;
            for (const key in unitsObj) {
              if (Object.prototype.hasOwnProperty.call(unitsObj, key)) {
                totalCargo += unitsObj[key] || 0;
              }
            }
            const space = cfg.planets.cargoCapacity - totalCargo;
            if (space <= 0) {
              Veil.addLog(game, 'Cargo hold full \u2014 sell at Waystation Kestrel.');
              game.survey.progress = 0;
              return;
            }
            const taken = Math.min(p.units, space);
            p.surveyed = true;
            game.surveyedCount += 1;
            unitsObj[p.resource] = (unitsObj[p.resource] || 0) + taken;
            game.cargo.value += taken * p.unitPrice * p.valueMultiplier;
            const resCap = p.resource.charAt(0).toUpperCase() + p.resource.slice(1);
            Veil.addLog(game, 'Surveyed ' + p.name + ' \u2014 ' + taken + ' units of ' + resCap + ' aboard.');
            Veil.setToast(game, 'Survey complete: ' + p.name);
            if (Veil.Audio && Veil.Audio.surveyDone) {
              Veil.Audio.surveyDone();
            }
          } else {
            const a = target.body;
            a.relicTaken = true;
            game.relics += 1;
            Veil.addLog(game, 'Relic shard recovered from ' + a.name + '.');
            Veil.setToast(game, 'Relic shard recovered!');
            if (Veil.Audio && Veil.Audio.surveyDone) {
              Veil.Audio.surveyDone();
            }
          }
          game.survey.progress = 0;
          game.survey.target = null;
        }
      } else {
        game.survey.progress = Math.max(0, game.survey.progress - dt * 2);
        game.tooFastHint = !!(dockHeld && tooFast);
      }
    } else {
      game.survey.progress = 0;
      game.tooFastHint = false;
      if (dockHeld && game._dockCooldown <= 0) {
        if (target.kind === 'waystation') {
          if (game.cargo.value > 0) {
            const sold = Math.round(game.cargo.value);
            game.credits += sold;
            Veil.addLog(game, 'Sold cargo for ' + sold + ' credits at Waystation Kestrel.');
            game.cargo.units = { ferrite: 0, 'cryo-water': 0, xenocrystal: 0 };
            game.cargo.value = 0;
          }
          game.ship.fuel = cfg.ship.maxFuel;
          game.ship.hull = cfg.ship.maxHull;
          if (game.surveyedCount === 8 && game.relics === 3) {
            game.screen = 'win';
            game.finalScore = Veil.computeScore(game);
            try {
              const prev = Number(localStorage.getItem('veil-reach.best') || 0);
              localStorage.setItem('veil-reach.best', String(Math.max(prev, game.finalScore.total)));
            } catch (e) {}
            Veil.addLog(game, 'Mission complete \u2014 welcome home, Rook.');
          } else {
            Veil.addLog(game, 'Waystation: refuelled, repaired, cargo sold. Survey 8 worlds and recover 3 relics to finish.');
          }
          if (Veil.Audio && Veil.Audio.dock) {
            Veil.Audio.dock();
          }
        } else if (target.kind === 'depot') {
          game.ship.fuel = cfg.ship.maxFuel;
          game.ship.hull = cfg.ship.maxHull;
          Veil.addLog(game, 'Depot: tanks full, hull patched.');
          if (Veil.Audio && Veil.Audio.dock) {
            Veil.Audio.dock();
          }
        }
        game._dockCooldown = 0.5;
      }
    }
  };

  Veil.applyHazards = function (game, dt) {
    if (game.screen !== 'play') return;

    const cfg = Veil.Config;
    const ship = game.ship;
    const world = game.world;

    game.clock -= dt;
    if (game.clock <= 0) {
      game.clock = 0;
      game.screen = 'lost';
      game.lostReason = 'The mission clock ran out.';
      return;
    }

    for (let i = 0; i < world.belt.length; i++) {
      const rock = world.belt[i];
      if (Veil.dist(ship.x, ship.y, rock.x, rock.y) < rock.r + cfg.ship.shipRadius && ship.immune <= 0) {
        ship.hull -= cfg.hazards.asteroidHitDamage;
        ship.immune = cfg.hazards.asteroidImmunitySeconds;
        Veil.addLog(game, 'Hull hit \u2014 asteroid! (-7)');
        if (Veil.Audio && Veil.Audio.alarm) {
          Veil.Audio.alarm();
        }
        break;
      }
    }

    game.inStorm = false;
    for (let i = 0; i < world.planets.length; i++) {
      const p = world.planets[i];
      if (p.storm === true && Veil.dist(ship.x, ship.y, p.x, p.y) < cfg.hazards.stormRadius) {
        ship.hull -= cfg.hazards.stormDps * dt;
        game.inStorm = true;
      }
    }

    game.inNebula = false;
    for (let i = 0; i < world.anomalies.length; i++) {
      const a = world.anomalies[i];
      if (a.kind === 'nebula' && Veil.dist(ship.x, ship.y, a.x, a.y) < a.r) {
        ship.hull -= cfg.hazards.nebulaDps * dt;
        game.inNebula = true;
      }
    }

    if (ship.hull <= 0) {
      ship.hull = 0;
      game.screen = 'lost';
      game.lostReason = 'The Kestrel broke apart.';
    }
  };
})(window.Veil);
