window.Veil = window.Veil || {};

Veil.buildSystem = function (seed) {
  const cfg = Veil.Config;
  const rng = Veil.RNG.makeRng(seed);
  const starX = cfg.world.starX;
  const starY = cfg.world.starY;
  const TAU = Math.PI * 2;

  const planets = [];
  const count = cfg.planets.count;
  const orbitSpan = cfg.planets.orbitMax - cfg.planets.orbitMin;
  const orbitStep = count > 1 ? orbitSpan / (count - 1) : 0;

  for (let i = 0; i < count; i++) {
    const baseOrbit = cfg.planets.orbitMin + orbitStep * i;
    const jitter = rng.range(-orbitStep * 0.14, orbitStep * 0.14);
    const orbit = Math.max(cfg.planets.orbitMin, Math.min(cfg.planets.orbitMax, baseOrbit + jitter));
    const angle = (TAU * i) / count + rng.range(-0.32, 0.32);
    const r = rng.range(cfg.planets.sizeMin, cfg.planets.sizeMax);
    const kind = cfg.planetKinds[i % cfg.planetKinds.length];
    const unitPrice = cfg.resources.prices[kind];
    const units = rng.int(cfg.resources.unitsMin, cfg.resources.unitsMax);
    const valueMultiplier = 1 + cfg.resources.outerBonusPerOrbit * i;
    const period = rng.range(240, 600);
    const angularSpeed = TAU / period;

    planets.push({
      id: 'planet-' + i,
      name: cfg.planetNames[i % cfg.planetNames.length],
      orbitIndex: i,
      orbit,
      angle,
      angularSpeed,
      r,
      kind,
      resource: kind,
      unitPrice,
      units,
      valueMultiplier,
      scanned: false,
      surveyed: false,
      storm: i === 3 || i === 6,
      x: starX + Math.cos(angle) * orbit,
      y: starY + Math.sin(angle) * orbit
    });
  }

  const choirAngle = rng.range(0, TAU);
  const choirOrbit = 1500 + rng.range(-40, 40);
  const cometAngle = rng.range(0, TAU);
  const cometOrbit = 2200 + rng.range(-50, 50);
  const veilAngle = rng.range(0, TAU);
  const veilOrbit = 2600 + rng.range(-50, 50);

  const anomalies = [
    {
      id: cfg.anomalies[0].id,
      name: cfg.anomalies[0].name,
      kind: 'derelict',
      orbit: choirOrbit,
      angle: choirAngle,
      angularSpeed: 0,
      x: starX + Math.cos(choirAngle) * choirOrbit,
      y: starY + Math.sin(choirAngle) * choirOrbit,
      r: 60,
      scanned: false,
      relicTaken: false
    },
    {
      id: cfg.anomalies[1].id,
      name: cfg.anomalies[1].name,
      kind: cfg.anomalies[1].kind,
      orbit: cometOrbit,
      angle: cometAngle,
      angularSpeed: TAU / rng.range(380, 540),
      x: starX + Math.cos(cometAngle) * cometOrbit,
      y: starY + Math.sin(cometAngle) * cometOrbit,
      r: 40,
      scanned: false,
      relicTaken: false
    },
    {
      id: cfg.anomalies[2].id,
      name: cfg.anomalies[2].name,
      kind: cfg.anomalies[2].kind,
      orbit: veilOrbit,
      angle: veilAngle,
      angularSpeed: 0,
      x: starX + Math.cos(veilAngle) * veilOrbit,
      y: starY + Math.sin(veilAngle) * veilOrbit,
      r: 170,
      scanned: false,
      hidden: true,
      relicTaken: false
    }
  ];

  const wayAngle = rng.range(0, TAU);
  const wayOrbit = 300;
  const waystation = {
    name: 'Waystation Kestrel',
    orbit: wayOrbit,
    angle: wayAngle,
    angularSpeed: TAU / 420,
    x: starX + Math.cos(wayAngle) * wayOrbit,
    y: starY + Math.sin(wayAngle) * wayOrbit,
    r: 46
  };

  const depot1Angle = rng.range(0, TAU);
  const depot2Angle = depot1Angle + Math.PI + rng.range(-0.6, 0.6);
  const depot1Orbit = 1980 + rng.range(-35, 35);
  const depot2Orbit = 2340 + rng.range(-35, 35);
  const depots = [
    {
      id: 'depot-0',
      orbit: depot1Orbit,
      angle: depot1Angle,
      angularSpeed: TAU / 520,
      x: starX + Math.cos(depot1Angle) * depot1Orbit,
      y: starY + Math.sin(depot1Angle) * depot1Orbit,
      r: 30
    },
    {
      id: 'depot-1',
      orbit: depot2Orbit,
      angle: depot2Angle,
      angularSpeed: TAU / 580,
      x: starX + Math.cos(depot2Angle) * depot2Orbit,
      y: starY + Math.sin(depot2Angle) * depot2Orbit,
      r: 30
    }
  ];

  const belt = [];
  for (let i = 0; i < 20; i++) {
    const orbit = rng.range(1420, 1760);
    const angle = rng.range(0, TAU);
    belt.push({
      x: starX + Math.cos(angle) * orbit,
      y: starY + Math.sin(angle) * orbit,
      r: rng.range(10, 26)
    });
  }

  const stars = [];
  for (let i = 0; i < 220; i++) {
    stars.push({
      x: rng.range(0, cfg.world.width),
      y: rng.range(0, cfg.world.height),
      r: rng.range(0.5, 1.8),
      tw: rng.range(0, 6.28)
    });
  }

  return {
    seed,
    width: cfg.world.width,
    height: cfg.world.height,
    star: {
      x: starX,
      y: starY,
      r: cfg.world.starR
    },
    planets,
    anomalies,
    waystation,
    depots,
    belt,
    stars
  };
};

Veil.updateSystem = function (world, dt) {
  if (!world || !dt) return;
  const starX = world.star.x;
  const starY = world.star.y;

  for (let i = 0; i < world.planets.length; i++) {
    const p = world.planets[i];
    p.angle += p.angularSpeed * dt;
    p.x = starX + Math.cos(p.angle) * p.orbit;
    p.y = starY + Math.sin(p.angle) * p.orbit;
  }

  for (let i = 0; i < world.anomalies.length; i++) {
    const a = world.anomalies[i];
    if (a.angularSpeed) {
      a.angle += a.angularSpeed * dt;
      a.x = starX + Math.cos(a.angle) * a.orbit;
      a.y = starY + Math.sin(a.angle) * a.orbit;
    }
  }

  if (world.waystation && world.waystation.angularSpeed) {
    const w = world.waystation;
    w.angle += w.angularSpeed * dt;
    w.x = starX + Math.cos(w.angle) * w.orbit;
    w.y = starY + Math.sin(w.angle) * w.orbit;
  }

  for (let i = 0; i < world.depots.length; i++) {
    const d = world.depots[i];
    if (d.angularSpeed) {
      d.angle += d.angularSpeed * dt;
      d.x = starX + Math.cos(d.angle) * d.orbit;
      d.y = starY + Math.sin(d.angle) * d.orbit;
    }
  }
};
