window.Veil = window.Veil || {};

(function (Veil) {
  'use strict';

  Veil.dist = function (ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  };

  Veil.shipSpeed = function (ship) {
    return Math.hypot(ship.vx, ship.vy);
  };

  Veil.newShip = function (world) {
    const cfg = Veil.Config.ship;
    return {
      x: world.waystation.x + 90,
      y: world.waystation.y + 40,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      fuel: cfg.maxFuel,
      hull: cfg.maxHull,
      immune: 0
    };
  };

  Veil.updateShip = function (game, input, dt) {
    const cfg = Veil.Config;
    const ship = game.ship;
    const world = game.world;

    const turnDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    ship.angle += turnDir * cfg.ship.turn * dt;

    if (input.thrust && ship.fuel > 0) {
      ship.vx += Math.cos(ship.angle) * cfg.ship.thrust * dt;
      ship.vy += Math.sin(ship.angle) * cfg.ship.thrust * dt;
      ship.fuel = Math.max(0, ship.fuel - cfg.ship.thrustBurn * dt);
      game.thrusting = true;
    } else {
      game.thrusting = false;
    }

    const dragFactor = Math.exp(-cfg.ship.drag * dt);
    ship.vx *= dragFactor;
    ship.vy *= dragFactor;

    if (input.brake) {
      const speed = Veil.shipSpeed(ship);
      if (speed > 0) {
        const decel = cfg.ship.brake * dt;
        if (decel >= speed) {
          ship.vx = 0;
          ship.vy = 0;
        } else {
          const scale = (speed - decel) / speed;
          ship.vx *= scale;
          ship.vy *= scale;
        }
      }
    }

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    if (ship.x < 20) {
      ship.x = 20;
      ship.vx *= -0.4;
    } else if (ship.x > world.width - 20) {
      ship.x = world.width - 20;
      ship.vx *= -0.4;
    }

    if (ship.y < 20) {
      ship.y = 20;
      ship.vy *= -0.4;
    } else if (ship.y > world.height - 20) {
      ship.y = world.height - 20;
      ship.vy *= -0.4;
    }

    const starDist = Veil.dist(ship.x, ship.y, world.star.x, world.star.y);
    if (starDist >= cfg.world.starHaloInner && starDist <= cfg.world.starHaloOuter) {
      ship.fuel = Math.min(cfg.ship.maxFuel, ship.fuel + cfg.world.scoopRate * dt);
      game.scooping = true;
    } else {
      game.scooping = false;
    }

    if (starDist < cfg.world.heatInner) {
      ship.hull -= cfg.world.heatDps * dt;
      game.overheating = true;
    } else {
      game.overheating = false;
    }

    ship.fuel = Math.max(0, Math.min(cfg.ship.maxFuel, ship.fuel));
    ship.hull = Math.max(0, Math.min(cfg.ship.maxHull, ship.hull));
    ship.immune = Math.max(0, ship.immune - dt);

    if (ship.hull <= 0) {
      ship.hull = 0;
      if (game.screen === 'play') {
        game.screen = 'lost';
        game.lostReason = 'The Kestrel broke apart.';
      }
    }
  };
})(window.Veil);
