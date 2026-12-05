window.Veil = window.Veil || {};

Veil.Config = {
  world: {
    width: 5200,
    height: 3600,
    starX: 2600,
    starY: 1800,
    starR: 150,
    starHaloInner: 205,
    starHaloOuter: 340,
    scoopRate: 10,
    heatInner: 180,
    heatDps: 4
  },
  ship: {
    thrust: 270,
    turn: 3.4,
    drag: 0.10,
    brake: 320,
    maxFuel: 100,
    thrustBurn: 6,
    maxHull: 100,
    shipRadius: 14
  },
  planets: {
    count: 8,
    sizeMin: 34,
    sizeMax: 64,
    orbitMin: 580,
    orbitMax: 2680,
    dockRangeBonus: 95,
    dockMaxSpeed: 60,
    surveySeconds: 3,
    cargoCapacity: 40
  },
  resources: {
    prices: {
      ferrite: 12,
      'cryo-water': 8,
      xenocrystal: 25
    },
    outerBonusPerOrbit: 0.22,
    unitsMin: 8,
    unitsMax: 16
  },
  scan: {
    range: 720,
    expandSeconds: 1.2,
    cooldownSeconds: 4
  },
  hazards: {
    asteroidHitDamage: 7,
    asteroidImmunitySeconds: 1.2,
    stormRadius: 220,
    stormDps: 2,
    nebulaDps: 3
  },
  mission: {
    clockSeconds: 1800,
    scoreTimeBonusPerSecond: 10,
    scoreHullBonusPerPoint: 1
  },
  camera: {
    viewW: 1280,
    viewH: 720
  },
  planetNames: [
    'Varkesh',
    'Thalen',
    'Ostran',
    'Keldis',
    'Pyrrha',
    'Nyxara',
    'Sable',
    'Ioreth'
  ],
  planetKinds: [
    'ferrite',
    'cryo-water',
    'xenocrystal',
    'ferrite',
    'xenocrystal',
    'cryo-water',
    'ferrite',
    'xenocrystal'
  ],
  anomalies: [
    { id: 'hollow-choir', name: 'Hollow Choir', kind: 'derelict station' },
    { id: 'ashen-comet', name: 'Ashen Comet', kind: 'comet' },
    { id: 'pale-veil', name: 'The Pale Veil', kind: 'nebula' }
  ]
};
