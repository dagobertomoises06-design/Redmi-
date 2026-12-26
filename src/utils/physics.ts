import {
  ASPIRATION_OPTIONS,
  ENGINE_SWAPS,
  PART_DEFINITIONS,
  getBlueprint,
} from '../data/catalog';
import {
  ChallengeGoal,
  ComputedCarStats,
  MechanicChallenge,
  OwnedCar,
} from '../types/game';

export function computeCarStats(car: OwnedCar): ComputedCarStats {
  const bp = getBlueprint(car.blueprintId);
  const swap = ENGINE_SWAPS.find((e) => e.id === car.tuning.engineSwap) || ENGINE_SWAPS[0];
  const asp = ASPIRATION_OPTIONS.find((a) => a.id === car.tuning.aspiration) || ASPIRATION_OPTIONS[0];

  const baseEngineHp = swap.id === 'original' ? bp.baseHp : swap.baseHp;
  const baseEngineTorque = swap.id === 'original' ? bp.baseTorque : swap.baseTorque;
  const redline = swap.id === 'original' ? bp.redline : swap.redline;
  const peakRpm = swap.id === 'original' ? bp.peakRpm : swap.peakRpm;
  const soundType = swap.id === 'original' ? bp.soundType : swap.soundType;

  // Conditions per category
  const engineParts = PART_DEFINITIONS.filter((p) => p.category === 'engine');
  const chassisParts = PART_DEFINITIONS.filter((p) => p.category === 'chassis');
  const bodyParts = PART_DEFINITIONS.filter((p) => p.category === 'body');

  const avgCond = (defs: typeof PART_DEFINITIONS) =>
    defs.reduce((sum, d) => {
      const p = car.parts[d.id];
      if (!p || p.installed === false) return sum;
      return sum + p.condition;
    }, 0) / defs.length;

  const engineCondition = Math.round(avgCond(engineParts));
  const chassisCondition = Math.round(avgCond(chassisParts));
  const bodyCondition = Math.round(avgCond(bodyParts));
  const overallCondition = Math.round(
    engineCondition * 0.42 + chassisCondition * 0.36 + bodyCondition * 0.22
  );

  // Part tier bonuses and weight deltas
  let powerBonusPct = 0;
  let handlingBonus = 0;
  let brakeBonus = 0;
  let weightDelta = swap.weightDelta;

  for (const def of PART_DEFINITIONS) {
    const st = car.parts[def.id];
    if (!st) continue;
    if (st.tier === 'sport') {
      powerBonusPct += def.powerGainSport;
      handlingBonus += def.handlingGainSport;
      brakeBonus += def.brakeGainSport;
      weightDelta += def.weightDeltaSport;
    } else if (st.tier === 'race') {
      powerBonusPct += def.powerGainRace;
      handlingBonus += def.handlingGainRace;
      brakeBonus += def.brakeGainRace;
      weightDelta += def.weightDeltaRace;
    }
  }

  // Condition efficiency (broken parts rob real HP)
  const engHealthFactor = 0.48 + (engineCondition / 100) * 0.52;

  // Aspiration + boost + ECU tuning
  const boostBar = asp.id === 'turbo' ? car.tuning.turboBoost : asp.id === 'supercharger' ? Math.max(0.4, car.tuning.turboBoost * 0.65) : 0;
  const boostFactor =
    asp.id === 'turbo'
      ? 1 + (car.tuning.turboBoost - 0.8) * 0.28
      : asp.id === 'supercharger'
      ? 1 + (car.tuning.turboBoost - 0.8) * 0.14
      : 1;
  const ecuFactor = 0.90 + (car.tuning.ecuMap / 100) * 0.22;

  const rawHp =
    baseEngineHp *
    (1 + powerBonusPct / 100) *
    asp.hpMultiplier *
    boostFactor *
    ecuFactor *
    engHealthFactor;
  const rawTorque =
    baseEngineTorque *
    (1 + powerBonusPct / 120) *
    asp.torqueMultiplier *
    boostFactor *
    (0.92 + (car.tuning.ecuMap / 100) * 0.16) *
    engHealthFactor;

  const hp = Math.max(25, Math.round(rawHp));
  const torque = Number(Math.max(4, rawTorque).toFixed(1));
  const weight = Math.max(680, Math.round(bp.baseWeight + weightDelta + (car.visual.widebody ? 14 : 0)));

  // Handling, braking, drift, rally
  const lowerBonus = car.tuning.suspensionHeight < 0 ? Math.min(10, Math.abs(car.tuning.suspensionHeight) * 0.16) : -Math.max(0, car.tuning.suspensionHeight * 0.12);
  const aeroBonus =
    (car.visual.spoiler === 'gt_high' ? 8 : car.visual.spoiler === 'gt_low' ? 5 : car.visual.spoiler === 'ducktail' ? 3 : 0) +
    (car.visual.bumperFront === 'sport_splitter' ? 4 : car.visual.bumperFront === 'race_delete' ? 2 : 0) +
    (car.visual.widebody ? 5 : 0);
  const camberGrip = Math.abs(car.tuning.camber) <= 4 ? 4 : Math.max(-4, 4 - (Math.abs(car.tuning.camber) - 4) * 1.1);
  const tireFactor = 1 - Math.abs(car.tuning.tirePressure - 30) * 0.012;

  const handling = Math.max(
    18,
    Math.min(
      99,
      Math.round((40 + handlingBonus * 0.55 + lowerBonus + aeroBonus + camberGrip + car.tuning.springStiffness * 0.8) * (0.6 + (chassisCondition / 100) * 0.4) * tireFactor)
    )
  );

  const braking = Math.max(
    20,
    Math.min(
      99,
      Math.round((42 + brakeBonus * 0.65 + aeroBonus * 0.4) * (0.58 + (chassisCondition / 100) * 0.42))
    )
  );

  const driftRating = Math.max(
    20,
    Math.min(
      99,
      Math.round(
        30 +
          Math.min(35, (hp / weight) * 100) +
          Math.abs(car.tuning.camber) * 2.6 +
          (car.tuning.suspensionHeight < -15 ? 8 : 0) +
          (car.tuning.tirePressure > 32 ? 6 : 0)
      )
    )
  );

  const rallyRating = Math.max(
    20,
    Math.min(
      99,
      Math.round(
        35 +
          Math.max(-10, car.tuning.suspensionHeight * 0.65) +
          Math.min(25, (hp / weight) * 85) +
          (car.visual.rimStyle === 'rally_steel' ? 8 : 0) +
          (chassisCondition * 0.2)
      )
    )
  );

  // Straight-line performance metrics
  const powerToWeight = hp / (weight / 1000); // hp/ton
  const gearAccel = 1 + (1 - car.tuning.gearRatio) * 0.22;
  const gripLaunch = 0.85 + handling / 350;
  const zeroToHundred = Number(
    Math.max(2.1, Math.min(18.5, (1080 / (powerToWeight * gearAccel * gripLaunch)) + 0.6)).toFixed(2)
  );
  const quarterMileEt = Number(
    Math.max(8.4, Math.min(22.5, Math.pow(weight / Math.max(hp, 30), 0.333) * 5.825 * 0.72 / Math.pow(gearAccel * gripLaunch, 0.25) + 0.5)).toFixed(2)
  );
  const quarterMileTrap = Number(
    Math.max(92, Math.min(295, Math.pow(hp / weight, 0.333) * 234 * Math.pow(gearAccel, 0.08))).toFixed(1)
  );
  const topSpeed = Math.round(
    Math.max(118, Math.min(345, Math.pow(hp * 1.15, 0.36) * 24.5 * (0.85 + car.tuning.gearRatio * 0.18)))
  );

  // Market value calculation
  let upgradeValue = swap.cost * 0.72 + asp.cost * 0.75;
  for (const def of PART_DEFINITIONS) {
    const st = car.parts[def.id];
    if (st?.tier === 'sport') upgradeValue += def.sportCost * 0.68;
    if (st?.tier === 'race') upgradeValue += def.raceCost * 0.72;
  }
  if (car.visual.widebody) upgradeValue += 1800;
  if (car.visual.spoiler !== 'none') upgradeValue += 650;
  if (car.visual.rimStyle !== 'hubcap') upgradeValue += 700;
  if (car.visual.livery !== 'none') upgradeValue += 400;
  if (car.visual.paintFinish === 'metallic' || car.visual.paintFinish === 'pearl') upgradeValue += 550;
  if (car.visual.paintFinish === 'chrome') upgradeValue += 1200;

  const condMult = 0.42 + (overallCondition / 100) * 0.92;
  const marketValue = Math.round(((bp.basePrice * condMult) + upgradeValue) / 50) * 50;

  // Dyno curve (12 RPM points)
  const dynoCurve: ComputedCarStats['dynoCurve'] = [];
  const startRpm = 1200;
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const rpm = Math.round(startRpm + ((redline - startRpm) * i) / steps);
    const norm = (rpm - startRpm) / (redline - startRpm);
    // Torque curve rises smoothly, peaks near 60% RPM, tapers past peak
    const peakPos = (peakRpm - startRpm) / (redline - startRpm) * 0.8;
    const tCurve = Math.max(0.48, 1 - Math.pow((norm - peakPos) / 0.92, 2) * 0.68);
    // Turbo spool ramps up after 2600 RPM
    const spool =
      asp.id === 'turbo'
        ? Math.min(1, Math.max(0.62, (rpm - 1400) / 2200))
        : 1;
    const tVal = Number((torque * tCurve * spool).toFixed(1));
    const hVal = Math.round((tVal * rpm) / 7023 * (1.06));
    const baseT = Number((bp.baseTorque * Math.max(0.45, 1 - Math.pow((norm - 0.55) / 0.95, 2) * 0.62)).toFixed(1));
    const baseH = Math.round((baseT * rpm) / 7023 * 1.06);
    dynoCurve.push({
      rpm,
      hp: Math.min(hp + 6, Math.max(8, hVal)),
      torque: tVal,
      baseHp: Math.min(bp.baseHp, Math.max(6, baseH)),
      baseTorque: baseT,
    });
  }

  return {
    hp,
    baseHp: bp.baseHp,
    torque,
    baseTorque: bp.baseTorque,
    weight,
    redline,
    peakRpm,
    zeroToHundred,
    quarterMileEt,
    quarterMileTrap,
    topSpeed,
    handling,
    braking,
    driftRating,
    rallyRating,
    overallCondition,
    engineCondition,
    chassisCondition,
    bodyCondition,
    marketValue,
    soundType,
    boostBar,
    drivable: engineCondition >= 25 && chassisCondition >= 20,
    dynoCurve,
  };
}

export function evaluateGoal(goal: ChallengeGoal, car: OwnedCar, stats: ComputedCarStats): boolean {
  switch (goal.type) {
    case 'min_condition':
      return stats.overallCondition >= Number(goal.value ?? 80);
    case 'min_system_condition':
      if (goal.system === 'engine') return stats.engineCondition >= Number(goal.value ?? 80);
      if (goal.system === 'chassis') return stats.chassisCondition >= Number(goal.value ?? 80);
      return stats.bodyCondition >= Number(goal.value ?? 80);
    case 'min_hp':
      return stats.hp >= Number(goal.value ?? 100);
    case 'aspiration':
      return car.tuning.aspiration === goal.value;
    case 'engine_swap':
      return car.tuning.engineSwap === goal.value;
    case 'max_suspension':
      return car.tuning.suspensionHeight <= Number(goal.value ?? -30);
    case 'min_suspension':
      return car.tuning.suspensionHeight >= Number(goal.value ?? 20);
    case 'min_camber':
      return car.tuning.camber <= Number(goal.value ?? -5);
    case 'spoiler':
      return car.visual.spoiler !== 'none';
    case 'widebody':
      return car.visual.widebody === Boolean(goal.value);
    case 'paint_finish':
      return car.visual.paintFinish === goal.value;
    case 'part_tier':
      if (!goal.partId) return false;
      const tier = car.parts[goal.partId]?.tier;
      if (goal.tier === 'race') return tier === 'race';
      if (goal.tier === 'sport') return tier === 'sport' || tier === 'race';
      return true;
    default:
      return false;
  }
}

export function areAllGoalsMet(challenge: MechanicChallenge, car: OwnedCar, stats: ComputedCarStats): boolean {
  return challenge.goals.every((g) => evaluateGoal(g, car, stats));
}

export function formatCurrency(value: number): string {
  return `R$ ${Math.round(value).toLocaleString('pt-BR')}`;
}

const DRIVABLE_REQUIRED_PARTS = [
  'block',
  'head',
  'fuel',
  'ignition',
  'radiator',
  'transmission',
  'suspension',
  'brakes',
  'tires',
] as const;

export function getInstalledCount(car: OwnedCar): number {
  return PART_DEFINITIONS.reduce((count, def) => {
    const part = car.parts[def.id];
    return count + (part && part.installed !== false ? 1 : 0);
  }, 0);
}

export function getMissingDrivableParts(car: OwnedCar): string[] {
  return PART_DEFINITIONS.filter(
    (def) =>
      (DRIVABLE_REQUIRED_PARTS as readonly string[]).includes(def.id) &&
      (!car.parts[def.id] || car.parts[def.id].installed === false)
  ).map((def) => def.name);
}

