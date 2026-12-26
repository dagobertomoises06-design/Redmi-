import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { GarageDock, GarageDockTab } from './components/GarageDock';
import {
  ChallengesModal,
  MarketModal,
  ProjectsModal,
  TracksModal,
} from './components/OverlayPanels';
import { OpenWorldHud } from './components/OpenWorldHud';
import { RaceHud } from './components/RaceHud';
import { SupportModal } from './components/SupportModal';
import { TorqueMiniGame } from './components/TorqueMiniGame';
import {
  BARN_FIND_SPOTS,
  MECHANIC_CHALLENGES,
  PART_DEFINITIONS,
  createBareShellCar,
  createDefaultTuning,
  createDefaultVisual,
  createPartsMap,
  createStarterCar,
  generateMarketListings,
  getBlueprint,
} from './data/catalog';
import { GarageSceneManager } from './three/garageScene';
import { OpenWorldSceneManager, OpenWorldTelemetry } from './three/openWorldScene';
import { RaceTelemetry, TrackSceneManager } from './three/trackScene';
import {
  ActiveScreen,
  CarSystemCategory,
  GameState,
  InspectionMode,
  LightingPreset,
  MarketListing,
  MechanicChallenge,
  OwnedCar,
  PartId,
  PartTier,
  RaceResult,
  TrackMode,
  TuningSettings,
  VisualConfig,
} from './types/game';
import { audio } from './utils/audio';
import {
  areAllGoalsMet,
  computeCarStats,
  formatCurrency,
  getInstalledCount,
  getMissingDrivableParts,
} from './utils/physics';

const STORAGE_KEY = 'garagem_retro_pro_v1';

function createInitialState(): GameState {
  const starter = createStarterCar();
  return {
    cash: 18500,
    xp: 0,
    level: 1,
    ownedCars: [starter],
    activeCarUid: starter.uid,
    completedChallenges: [],
    discoveredBarnFinds: [],
    bestRecords: {
      dragEt: null,
      circuitTime: null,
      driftScore: null,
      rallyTime: null,
      openWorldTopSpeed: null,
      openWorldZeroHundred: null,
    },
    marketListings: generateMarketListings(6),
  };
}

function loadState(): GameState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed.ownedCars || parsed.ownedCars.length === 0) return createInitialState();
    return {
      ...parsed,
      discoveredBarnFinds: parsed.discoveredBarnFinds || [],
      bestRecords: {
        dragEt: parsed.bestRecords?.dragEt ?? null,
        circuitTime: parsed.bestRecords?.circuitTime ?? null,
        driftScore: parsed.bestRecords?.driftScore ?? null,
        rallyTime: parsed.bestRecords?.rallyTime ?? null,
        openWorldTopSpeed: parsed.bestRecords?.openWorldTopSpeed ?? null,
        openWorldZeroHundred: parsed.bestRecords?.openWorldZeroHundred ?? null,
      },
    };
  } catch {
    return createInitialState();
  }
}

export default function App() {
  const [game, setGame] = useState<GameState>(() => loadState());
  const [screen, setScreen] = useState<ActiveScreen>('garage');
  const [dockTab, setDockTab] = useState<GarageDockTab>('reparo');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [inspectionMode, setInspectionMode] = useState<InspectionMode>('showroom');
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('workshop');
  const [partFilter, setPartFilter] = useState<CarSystemCategory | 'all'>('all');
  const [soundOn, setSoundOn] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [showSupport, setShowSupport] = useState(false);
  const [dynoRpmRatio, setDynoRpmRatio] = useState<number | null>(null);

  // Repair mini-game state
  const [pendingRepair, setPendingRepair] = useState<{
    partId: PartId;
    name: string;
    baseCost: number;
  } | null>(null);

  // Track racing & open world state
  const [raceMode, setRaceMode] = useState<TrackMode>('drag');
  const [telemetry, setTelemetry] = useState<RaceTelemetry | null>(null);
  const [raceResult, setRaceResult] = useState<RaceResult | null>(null);
  const [owTelemetry, setOwTelemetry] = useState<OpenWorldTelemetry | null>(null);

  const garageMountRef = useRef<HTMLDivElement | null>(null);
  const garageMgrRef = useRef<GarageSceneManager | null>(null);
  const trackMountRef = useRef<HTMLDivElement | null>(null);
  const trackMgrRef = useRef<TrackSceneManager | null>(null);
  const openWorldMountRef = useRef<HTMLDivElement | null>(null);
  const openWorldMgrRef = useRef<OpenWorldSceneManager | null>(null);
  const toastTimerRef = useRef<number>(0);
  const gameRef = useRef<GameState>(game);
  gameRef.current = game;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Save game state automatically
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
    } catch {
      // ignore quota errors
    }
  }, [game]);

  const activeCar = useMemo(() => {
    return (
      game.ownedCars.find((c) => c.uid === game.activeCarUid) || game.ownedCars[0]
    );
  }, [game.ownedCars, game.activeCarUid]);

  const activeBlueprint = useMemo(
    () => getBlueprint(activeCar.blueprintId),
    [activeCar.blueprintId]
  );

  const activeStats = useMemo(() => computeCarStats(activeCar), [activeCar]);

  const activeChallenge: MechanicChallenge | null = useMemo(() => {
    if (!activeCar.challengeId) return null;
    return MECHANIC_CHALLENGES.find((c) => c.id === activeCar.challengeId) || null;
  }, [activeCar.challengeId]);

  const isRacing = screen === 'racing';
  const isOpenWorld = screen === 'openworld';
  const isGarageView = !isRacing && !isOpenWorld;

  // Mount Garage 3D scene when not racing or in open world
  useEffect(() => {
    if (!isGarageView || !garageMountRef.current) return;
    const mgr = new GarageSceneManager(garageMountRef.current, {
      onSelectZone: (zone) => {
        setDockTab('reparo');
        setDockCollapsed(false);
        setPartFilter(zone);
        if (zone === 'engine') setInspectionMode('engine');
      },
    });
    garageMgrRef.current = mgr;
    mgr.setCar(activeCar);
    mgr.applyLightingPreset(lightingPreset);
    mgr.setInspectionMode(inspectionMode);

    return () => {
      mgr.dispose();
      garageMgrRef.current = null;
    };
    // Intentionally only recreate on view toggle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGarageView]);

  // Sync car 3D model when active car changes visually/mechanically
  useEffect(() => {
    if (!isGarageView || !garageMgrRef.current) return;
    garageMgrRef.current.setCar(activeCar);
  }, [activeCar, isGarageView]);

  // Sync inspection mode
  useEffect(() => {
    if (!isGarageView || !garageMgrRef.current) return;
    garageMgrRef.current.setInspectionMode(inspectionMode);
  }, [inspectionMode, isGarageView]);

  // Sync lighting preset
  useEffect(() => {
    if (!isGarageView || !garageMgrRef.current) return;
    garageMgrRef.current.applyLightingPreset(lightingPreset);
  }, [lightingPreset, isGarageView]);

  // Mount Open World 3D scene
  useEffect(() => {
    if (!isOpenWorld || !openWorldMountRef.current) return;
    setOwTelemetry(null);
    const mgr = new OpenWorldSceneManager(
      openWorldMountRef.current,
      activeCar,
      activeStats,
      game.discoveredBarnFinds,
      {
        onTelemetry: (t) => setOwTelemetry(t),
        onEnterGarage: (distKm, topSpd, zth) => {
          setGame((prev) => ({
            ...prev,
            ownedCars: prev.ownedCars.map((c) =>
              c.uid === prev.activeCarUid
                ? { ...c, mileageKm: Math.round(c.mileageKm + distKm) }
                : c
            ),
            bestRecords: {
              ...prev.bestRecords,
              openWorldTopSpeed:
                prev.bestRecords.openWorldTopSpeed === null
                  ? topSpd
                  : Math.max(prev.bestRecords.openWorldTopSpeed, topSpd),
              openWorldZeroHundred:
                zth === null
                  ? prev.bestRecords.openWorldZeroHundred
                  : prev.bestRecords.openWorldZeroHundred === null
                  ? zth
                  : Math.min(prev.bestRecords.openWorldZeroHundred, zth),
            },
          }));
          setScreen('garage');
          showToast(
            distKm > 0.05
              ? `Teste salvo! +${distKm.toFixed(1)} km rodados · Máx ${topSpd} km/h`
              : 'De volta à oficina!'
          );
        },
        onRescueBarnFind: (spotId) => {
          const spot = BARN_FIND_SPOTS.find((b) => b.id === spotId);
          if (!spot) return;
          const current = gameRef.current;
          if (current.cash < spot.towFee) {
            showToast(`Saldo insuficiente para o guincho (${formatCurrency(spot.towFee)}).`);
            return;
          }
          if (current.discoveredBarnFinds.includes(spot.id)) return;
          const bp = getBlueprint(spot.blueprintId);
          const barnCar = createBareShellCar(spot.blueprintId, spot.color);
          mgr.markBarnFindDiscovered(spot.id);
          audio.playSuccessChime();
          showToast(
            `Achado resgatado: ${bp.brand} ${bp.model}! Enviado para a oficina.`
          );
          setGame((prev) => {
            if (prev.discoveredBarnFinds.includes(spot.id) || prev.cash < spot.towFee) {
              return prev;
            }
            const nextXp = prev.xp + 220;
            return {
              ...prev,
              cash: prev.cash - spot.towFee,
              xp: nextXp,
              level: Math.max(1, Math.floor(nextXp / 500) + 1),
              discoveredBarnFinds: [...prev.discoveredBarnFinds, spot.id],
              ownedCars: [...prev.ownedCars, barnCar],
            };
          });
        },
        onRefuel: () => {
          showToast('Tanque cheio! Pronto para acelerar.');
        },
      }
    );
    openWorldMgrRef.current = mgr;
    return () => {
      mgr.dispose();
      openWorldMgrRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpenWorld]);

  // Mount Track 3D scene when racing
  useEffect(() => {
    if (!isRacing || !trackMountRef.current) return;
    setRaceResult(null);
    setTelemetry(null);
    const mgr = new TrackSceneManager(
      trackMountRef.current,
      raceMode,
      activeCar,
      activeStats,
      {
        onTelemetry: (t) => setTelemetry(t),
        onFinish: (res) => {
          const prevBest = gameRef.current.bestRecords;
          const newBest = { ...prevBest };
          let isNewRecord = false;
          if (res.mode === 'drag') {
            const val = parseFloat(res.primaryValue);
            if (newBest.dragEt === null || val < newBest.dragEt) {
              newBest.dragEt = val;
              isNewRecord = true;
            }
          } else if (res.mode === 'circuit') {
            const val = parseFloat(res.primaryValue);
            if (newBest.circuitTime === null || val < newBest.circuitTime) {
              newBest.circuitTime = val;
              isNewRecord = true;
            }
          } else if (res.mode === 'rally') {
            const val = parseFloat(res.primaryValue);
            if (newBest.rallyTime === null || val < newBest.rallyTime) {
              newBest.rallyTime = val;
              isNewRecord = true;
            }
          } else if (res.mode === 'drift') {
            const val = parseInt(res.primaryValue.replace(/\D/g, ''), 10) || 0;
            if (newBest.driftScore === null || val > newBest.driftScore) {
              newBest.driftScore = val;
              isNewRecord = true;
            }
          }
          setRaceResult({ ...res, isNewRecord });
          setGame((prev) => {
            const nextXp = prev.xp + res.rewardXp;
            return {
              ...prev,
              cash: prev.cash + res.rewardCash,
              xp: nextXp,
              level: Math.max(1, Math.floor(nextXp / 500) + 1),
              bestRecords: newBest,
            };
          });
        },
      }
    );
    trackMgrRef.current = mgr;
    return () => {
      mgr.dispose();
      trackMgrRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRacing, raceMode]);

  // Keyboard shortcut 'H' to toggle HUD dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'h' && screen === 'garage' && !pendingRepair) {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, pendingRepair]);

  const updateActiveCar = useCallback(
    (updater: (car: OwnedCar) => OwnedCar) => {
      setGame((prev) => ({
        ...prev,
        ownedCars: prev.ownedCars.map((c) =>
          c.uid === prev.activeCarUid ? updater(c) : c
        ),
      }));
    },
    []
  );

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    audio.setEnabled(next);
  };

  // Repair / Install flow with optional torque mini-game
  const handleRepairPart = (partId: PartId, useMiniGame: boolean) => {
    const def = PART_DEFINITIONS.find((p) => p.id === partId);
    if (!def) return;
    const st = activeCar.parts[partId];
    const isMissing = st?.installed === false;
    const cond = isMissing ? 0 : (st?.condition ?? 100);
    const baseCost = isMissing
      ? def.baseReplaceCost
      : Math.max(80, Math.round(((100 - cond) / 100) * def.baseReplaceCost * 0.78));
    if (useMiniGame) {
      setPendingRepair({ partId, name: isMissing ? `Instalar ${def.name}` : def.name, baseCost });
    } else {
      executeRepair(partId, baseCost, 100, isMissing ? `${def.name} instalado` : 'Peça reparada');
    }
  };

  const executeRepair = (partId: PartId, cost: number, newCond: number, label: string) => {
    if (game.cash < cost) {
      showToast('Saldo insuficiente para este serviço.');
      return;
    }
    const wasProject = activeCar.isProjectFromScratch && !activeCar.projectCompleted;
    const nextPartsPreview = {
      ...activeCar.parts,
      [partId]: { ...activeCar.parts[partId], condition: newCond, installed: true },
    };
    const installedNow = getInstalledCount({ ...activeCar, parts: nextPartsPreview });
    const completedBonus = Boolean(wasProject && installedNow === PART_DEFINITIONS.length);
    audio.playWrenchClick();

    setGame((prev) => {
      const updatedCars = prev.ownedCars.map((c) => {
        if (c.uid !== prev.activeCarUid) return c;
        const nextParts = {
          ...c.parts,
          [partId]: { ...c.parts[partId], condition: newCond, installed: true },
        };
        const tempCar = { ...c, parts: nextParts };
        if (completedBonus) {
          return { ...tempCar, projectCompleted: true };
        }
        return tempCar;
      });
      const bonusCash = completedBonus ? 5000 : 0;
      const bonusXp = completedBonus ? 400 : 18;
      return {
        ...prev,
        cash: Math.max(0, prev.cash - cost + bonusCash),
        xp: prev.xp + bonusXp,
        level: Math.max(1, Math.floor((prev.xp + bonusXp) / 500) + 1),
        ownedCars: updatedCars,
      };
    });

    if (completedBonus) {
      audio.playSuccessChime();
      showToast('Reconstrução completa! Bônus +R$ 5.000 e +400 XP!');
    } else {
      showToast(`${label} · -${formatCurrency(cost)}`);
    }
  };

  const handleUpgradePart = (partId: PartId, tier: PartTier) => {
    const def = PART_DEFINITIONS.find((p) => p.id === partId);
    if (!def) return;
    const cost = tier === 'race' ? def.raceCost : def.sportCost;
    if (game.cash < cost) {
      showToast('Saldo insuficiente.');
      return;
    }
    audio.playImpactGun();
    setGame((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      xp: prev.xp + 35,
      level: Math.max(1, Math.floor((prev.xp + 35) / 500) + 1),
      ownedCars: prev.ownedCars.map((c) =>
        c.uid === prev.activeCarUid
          ? {
              ...c,
              parts: {
                ...c.parts,
                [partId]: { ...c.parts[partId], tier, condition: 100, installed: true },
              },
            }
          : c
      ),
    }));
    showToast(`${def.name} ${tier === 'race' ? 'Corrida' : 'Esportivo'} instalado!`);
  };

  const handleRepairAll = () => {
    const totalCost = Math.round(
      PART_DEFINITIONS.reduce((acc, def) => {
        const st = activeCar.parts[def.id];
        const isMissing = st?.installed === false;
        const cond = isMissing ? 0 : (st?.condition ?? 100);
        if (cond >= 100 && !isMissing) return acc;
        return acc + (isMissing ? def.baseReplaceCost : ((100 - cond) / 100) * def.baseReplaceCost * 0.72);
      }, 0)
    );
    if (totalCost <= 0 || game.cash < totalCost) return;
    const isProjectDone = activeCar.isProjectFromScratch && !activeCar.projectCompleted;
    audio.playSuccessChime();
    setGame((prev) => {
      const bonusCash = isProjectDone ? 5000 : 0;
      const bonusXp = isProjectDone ? 400 : 65;
      return {
        ...prev,
        cash: prev.cash - totalCost + bonusCash,
        xp: prev.xp + bonusXp,
        level: Math.max(1, Math.floor((prev.xp + bonusXp) / 500) + 1),
        ownedCars: prev.ownedCars.map((c) => {
          if (c.uid !== prev.activeCarUid) return c;
          const nextParts = { ...c.parts };
          for (const def of PART_DEFINITIONS) {
            nextParts[def.id] = { ...nextParts[def.id], condition: 100, installed: true };
          }
          return { ...c, parts: nextParts, projectCompleted: isProjectDone ? true : c.projectCompleted };
        }),
      };
    });
    showToast(
      isProjectDone
        ? `Reconstrução completa! Bônus +R$ 5.000!`
        : `Revisão completa realizada! -${formatCurrency(totalCost)}`
    );
  };

  const handleUpdateTuning = (
    patch: Partial<TuningSettings>,
    cost: number,
    label: string
  ) => {
    if (cost > 0 && game.cash < cost) {
      showToast('Saldo insuficiente.');
      return;
    }
    if (cost > 0) {
      audio.playImpactGun();
      showToast(`${label} instalado · -${formatCurrency(cost)}`);
    }
    setGame((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      ownedCars: prev.ownedCars.map((c) =>
        c.uid === prev.activeCarUid
          ? { ...c, tuning: { ...c.tuning, ...patch } }
          : c
      ),
    }));
  };

  const handleUpdateVisual = (
    patch: Partial<VisualConfig>,
    cost: number,
    label: string
  ) => {
    if (cost > 0 && game.cash < cost) {
      showToast('Saldo insuficiente.');
      return;
    }
    if (cost > 0 || patch.paintColor) {
      audio.playSprayPaint();
      showToast(cost > 0 ? `${label} · -${formatCurrency(cost)}` : label);
    }
    setGame((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      ownedCars: prev.ownedCars.map((c) =>
        c.uid === prev.activeCarUid
          ? { ...c, visual: { ...c.visual, ...patch } }
          : c
      ),
    }));
  };

  const handleTriggerDynoRun = () => {
    audio.startEngine(activeStats.soundType);
    garageMgrRef.current?.triggerRevBurst(1.0);
    const start = performance.now();
    const duration = 2400;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const ratio = t < 0.85 ? t / 0.85 : 1 - (t - 0.85) / 0.15;
      setDynoRpmRatio(ratio);
      audio.updateEngine(ratio, activeStats.soundType, activeStats.boostBar);
      if (t > 0.72 && t < 0.85) {
        garageMgrRef.current?.triggerRevBurst(0.95);
      }
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        setDynoRpmRatio(null);
        audio.stopEngine();
        audio.playShiftPop();
        showToast(`Pico no Dinamômetro: ${activeStats.hp} CV / ${activeStats.torque} kgfm`);
      }
    };
    requestAnimationFrame(step);
  };

  const handleBuyMarketCar = (listing: MarketListing) => {
    if (game.cash < listing.price) {
      showToast('Saldo insuficiente.');
      return;
    }
    const bp = getBlueprint(listing.blueprintId);
    const newCar: OwnedCar = {
      uid: `car_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      blueprintId: listing.blueprintId,
      mileageKm: listing.mileageKm,
      purchasePrice: listing.price,
      parts: listing.parts,
      tuning: createDefaultTuning(),
      visual: {
        ...createDefaultVisual(bp),
        paintColor: listing.paintColor,
        paintFinish: listing.paintFinish,
      },
    };
    audio.playSuccessChime();
    setGame((prev) => ({
      ...prev,
      cash: prev.cash - listing.price,
      ownedCars: [...prev.ownedCars, newCar],
      activeCarUid: newCar.uid,
      marketListings: prev.marketListings.filter((m) => m.uid !== listing.uid),
    }));
    setScreen('garage');
    setDockTab('reparo');
    showToast(`${bp.brand} ${bp.model} comprado e trazido para a baia!`);
  };

  const handleSellCar = (uid: string) => {
    const car = game.ownedCars.find((c) => c.uid === uid);
    if (!car || car.isChallengeCar) return;
    const personalCars = game.ownedCars.filter((c) => !c.isChallengeCar);
    if (personalCars.length <= 1) {
      showToast('Mantenha pelo menos um clássico na sua coleção.');
      return;
    }
    const st = computeCarStats(car);
    const bp = getBlueprint(car.blueprintId);
    audio.playSuccessChime();
    setGame((prev) => {
      const remaining = prev.ownedCars.filter((c) => c.uid !== uid);
      return {
        ...prev,
        cash: prev.cash + st.marketValue,
        ownedCars: remaining,
        activeCarUid: prev.activeCarUid === uid ? remaining[0].uid : prev.activeCarUid,
      };
    });
    showToast(`${bp.brand} ${bp.model} vendido por ${formatCurrency(st.marketValue)}!`);
  };

  const handleStartChallenge = (ch: MechanicChallenge) => {
    const bp = getBlueprint(ch.blueprintId);
    const parts = createPartsMap(62, 82);
    Object.entries(ch.initialPartOverrides).forEach(([k, val]) => {
      if (typeof val === 'number') {
        parts[k as PartId] = { id: k as PartId, condition: val, tier: 'stock', diagnosed: true };
      }
    });
    const existing = game.ownedCars.find((c) => c.challengeId === ch.id);
    if (existing) {
      setGame((prev) => ({ ...prev, activeCarUid: existing.uid }));
      setScreen('garage');
      setDockTab('reparo');
      setDockCollapsed(false);
      return;
    }
    const chCar: OwnedCar = {
      uid: `ch_${ch.id}_${Date.now()}`,
      blueprintId: ch.blueprintId,
      mileageKm: 96400,
      purchasePrice: 0,
      parts,
      tuning: createDefaultTuning(),
      visual: {
        ...createDefaultVisual(bp),
        paintColor: ch.initialPaint || bp.defaultColor,
        paintFinish: ch.initialFinish || 'solid',
      },
      isChallengeCar: true,
      challengeId: ch.id,
    };
    setGame((prev) => ({
      ...prev,
      ownedCars: [...prev.ownedCars, chCar],
      activeCarUid: chCar.uid,
    }));
    setScreen('garage');
    setDockTab('reparo');
    setDockCollapsed(false);
    showToast(`Ordem de serviço aceita: ${ch.title}`);
  };

  const handleDeliverChallenge = () => {
    if (!activeChallenge) return;
    if (!areAllGoalsMet(activeChallenge, activeCar, activeStats)) return;
    audio.playSuccessChime();
    setGame((prev) => {
      const remaining = prev.ownedCars.filter((c) => c.uid !== activeCar.uid);
      const nextCars = remaining.length > 0 ? remaining : [createStarterCar()];
      const nextXp = prev.xp + activeChallenge.rewardXp;
      const doneList = prev.completedChallenges.includes(activeChallenge.id)
        ? prev.completedChallenges
        : [...prev.completedChallenges, activeChallenge.id];
      return {
        ...prev,
        cash: prev.cash + activeChallenge.rewardCash,
        xp: nextXp,
        level: Math.max(1, Math.floor(nextXp / 500) + 1),
        ownedCars: nextCars,
        activeCarUid: nextCars[0].uid,
        completedChallenges: doneList,
      };
    });
    showToast(
      `Serviço entregue! +${formatCurrency(activeChallenge.rewardCash)} e +${activeChallenge.rewardXp} XP`
    );
  };

  const handleAbandonChallenge = () => {
    if (!activeChallenge) return;
    setGame((prev) => {
      const remaining = prev.ownedCars.filter((c) => c.uid !== activeCar.uid);
      const nextCars = remaining.length > 0 ? remaining : [createStarterCar()];
      return {
        ...prev,
        ownedCars: nextCars,
        activeCarUid: nextCars[0].uid,
      };
    });
    showToast('Ordem de serviço cancelada.');
  };

  const handleStartRace = (mode: TrackMode) => {
    const missing = getMissingDrivableParts(activeCar);
    if (missing.length > 0) {
      showToast(`Peças ausentes: ${missing.slice(0, 3).join(', ')}.`);
      return;
    }
    if (!activeStats.drivable) {
      showToast('Repare o motor e chassi antes de entrar na pista.');
      return;
    }
    setRaceMode(mode);
    setScreen('racing');
  };

  const handleOpenWorld = () => {
    const missing = getMissingDrivableParts(activeCar);
    if (missing.length > 0) {
      showToast(`Para testar na rua, instale: ${missing.slice(0, 3).join(', ')}.`);
      setScreen('garage');
      setDockTab('reparo');
      setDockCollapsed(false);
      return;
    }
    if (!activeStats.drivable) {
      showToast('Repare motor e chassi para sair com o carro.');
      return;
    }
    setScreen('openworld');
  };

  const handleStartScratchProject = (blueprintId: string, price: number) => {
    if (game.cash < price) {
      showToast('Saldo insuficiente para comprar a carcaça.');
      return;
    }
    const bp = getBlueprint(blueprintId);
    const shell = createBareShellCar(blueprintId);
    audio.playImpactGun();
    setGame((prev) => ({
      ...prev,
      cash: prev.cash - price,
      ownedCars: [...prev.ownedCars, shell],
      activeCarUid: shell.uid,
    }));
    setScreen('garage');
    setDockTab('reparo');
    setDockCollapsed(false);
    setInspectionMode('showroom');
    showToast(`Projeto iniciado: ${bp.brand} ${bp.model} na carcaça! Monte peça por peça.`);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e1014] text-[#eef0f3]">
      {/* Dedicated Full-Viewport WebGL Mount */}
      {isGarageView && <div ref={garageMountRef} className="w-full h-full" />}
      {isRacing && <div ref={trackMountRef} className="w-full h-full" />}
      {isOpenWorld && <div ref={openWorldMountRef} className="w-full h-full" />}

      {/* Garage Mode Chrome */}
      {isGarageView && (
        <>
          {/* Clean 3-Zone Top Bar */}
          <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-8 px-5 h-12 bg-[#0e1014]/90 border-b border-white/10">
            <button
              onClick={() => setScreen('garage')}
              className="font-display text-xl font-bold tracking-wide text-white whitespace-nowrap shrink-0"
            >
              Garagem Retrô Pro
            </button>

            <nav className="flex items-center gap-5 text-xs font-medium text-[#b5bcc7] overflow-x-auto">
              {(
                [
                  { id: 'garage', label: 'Oficina' },
                  { id: 'projects', label: 'Projetos' },
                  { id: 'market', label: 'Mercado' },
                  { id: 'challenges', label: 'Desafios' },
                  { id: 'tracks', label: 'Pistas' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => setScreen(item.id)}
                  className={`py-1 border-b transition-colors whitespace-nowrap shrink-0 ${
                    screen === item.id
                      ? 'text-white border-[#e59a2b]'
                      : 'border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                onClick={() => setShowSupport(true)}
                className="py-1 border-b border-transparent text-[#e59a2b] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Apoiar
              </button>
            </nav>

            <button
              onClick={handleOpenWorld}
              className="px-4 py-1.5 bg-[#e59a2b] hover:bg-[#f0a73b] text-[#0e1014] text-xs font-semibold rounded-xs transition-colors whitespace-nowrap shrink-0"
            >
              Mundo Aberto
            </button>
          </header>

          {/* Quiet Floating Car Title & Balance (Top-Left below header) */}
          <div className="pointer-events-none fixed top-15 left-5 z-10 flex flex-col gap-0.5">
            <div className="text-[11px] text-[#a6adb8] font-medium">
              {activeBlueprint.brand} · {activeBlueprint.year} · {activeBlueprint.displacement}
            </div>
            <div className="font-display text-3xl font-bold text-white tracking-wide leading-none drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
              {activeBlueprint.model}
            </div>
            <div className="pointer-events-auto flex items-center gap-3 mt-1.5 text-xs font-mono tabular-nums text-[#d4d8df]">
              <span className="text-[#e59a2b] font-semibold">
                {formatCurrency(game.cash)}
              </span>
              <span className="text-white/25">·</span>
              <span>Nível {game.level}</span>
              <span className="text-white/25">·</span>
              <span>Valor {formatCurrency(activeStats.marketValue)}</span>
              <button
                onClick={handleToggleSound}
                aria-label={soundOn ? 'Silenciar áudio' : 'Ativar áudio'}
                className="p-1 text-[#b5bcc7] hover:text-white transition-colors"
              >
                {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Subtle Camera Preset Strip (Top-Right below header) */}
          <div className="fixed top-15 right-5 z-10 hidden sm:flex items-center gap-1 bg-[#111317]/88 border border-white/10 p-0.5 rounded-xs">
            {(
              [
                { id: 'front34', label: '3/4' },
                { id: 'rear34', label: 'Traseira' },
                { id: 'side', label: 'Lateral' },
                { id: 'top', label: 'Topo' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                onClick={() => garageMgrRef.current?.setCameraPreset(cam.id)}
                className="px-2.5 py-1 text-[11px] text-[#b5bcc7] hover:text-white hover:bg-white/10 rounded-xs transition-colors whitespace-nowrap"
              >
                {cam.label}
              </button>
            ))}
          </div>

          {/* Unified Collapsible Bottom Control Dock */}
          <GarageDock
            car={activeCar}
            stats={activeStats}
            ownedCars={game.ownedCars}
            cash={game.cash}
            activeTab={dockTab}
            onChangeTab={setDockTab}
            collapsed={dockCollapsed}
            onToggleCollapse={() => setDockCollapsed((c) => !c)}
            inspectionMode={inspectionMode}
            onChangeInspection={setInspectionMode}
            lightingPreset={lightingPreset}
            onChangeLighting={setLightingPreset}
            partFilter={partFilter}
            onChangePartFilter={setPartFilter}
            activeChallenge={activeChallenge}
            dynoRpmRatio={dynoRpmRatio}
            onTriggerDynoRun={handleTriggerDynoRun}
            onRepairPart={handleRepairPart}
            onUpgradePart={handleUpgradePart}
            onRepairAll={handleRepairAll}
            onUpdateTuning={handleUpdateTuning}
            onUpdateVisual={handleUpdateVisual}
            onSelectCar={(uid) => {
              setGame((prev) => ({ ...prev, activeCarUid: uid }));
              setDockTab('reparo');
            }}
            onSellCar={handleSellCar}
            onDeliverChallenge={handleDeliverChallenge}
            onAbandonChallenge={handleAbandonChallenge}
          />
        </>
      )}

      {/* Overlay Modals */}
      {screen === 'market' && (
        <MarketModal
          listings={game.marketListings}
          cash={game.cash}
          onBuy={handleBuyMarketCar}
          onRefresh={() =>
            setGame((prev) => ({ ...prev, marketListings: generateMarketListings(6) }))
          }
          onClose={() => setScreen('garage')}
        />
      )}

      {screen === 'challenges' && (
        <ChallengesModal
          completedIds={game.completedChallenges}
          activeChallengeId={activeCar.challengeId ?? null}
          onStartChallenge={handleStartChallenge}
          onClose={() => setScreen('garage')}
        />
      )}

      {screen === 'projects' && (
        <ProjectsModal
          cash={game.cash}
          onStartProject={handleStartScratchProject}
          onClose={() => setScreen('garage')}
        />
      )}

      {screen === 'tracks' && (
        <TracksModal
          stats={activeStats}
          bestRecords={game.bestRecords}
          onSelectTrack={handleStartRace}
          onOpenWorld={handleOpenWorld}
          onClose={() => setScreen('garage')}
        />
      )}

      {showSupport && (
        <SupportModal
          onClose={() => setShowSupport(false)}
          onNotify={showToast}
        />
      )}

      {/* Torque Wrench Mini-Game */}
      {pendingRepair && (
        <TorqueMiniGame
          partName={pendingRepair.name}
          baseCost={pendingRepair.baseCost}
          onCancel={() => setPendingRepair(null)}
          onComplete={(res) => {
            const mult = res === 'perfect' ? 0.75 : res === 'good' ? 0.9 : 1.0;
            const cost = Math.round(pendingRepair.baseCost * mult);
            const label =
              res === 'perfect'
                ? `${pendingRepair.name} — torque perfeito!`
                : res === 'good'
                ? `${pendingRepair.name} reparado com desconto`
                : `${pendingRepair.name} reparado`;
            executeRepair(pendingRepair.partId, cost, 100, label);
            setPendingRepair(null);
          }}
        />
      )}

      {/* Active 3D Race HUD */}
      {isRacing && (
        <RaceHud
          mode={raceMode}
          telemetry={telemetry}
          result={raceResult}
          onShiftUp={() => trackMgrRef.current?.shiftUp()}
          onTouchInput={(k, active) => trackMgrRef.current?.setTouchInput(k, active)}
          onRestart={() => {
            setRaceResult(null);
            trackMgrRef.current?.restart();
          }}
          onExit={() => {
            setRaceResult(null);
            setScreen('garage');
          }}
        />
      )}

      {/* Active 3D Open World HUD */}
      {isOpenWorld && (
        <OpenWorldHud
          telemetry={owTelemetry}
          discoveredBarnFinds={game.discoveredBarnFinds}
          onChangeTime={(t) => openWorldMgrRef.current?.applyTimeOfDay(t)}
          onCycleCamera={() => openWorldMgrRef.current?.cycleCamera()}
          onReset={() => openWorldMgrRef.current?.resetToGarage()}
          onInteract={() => openWorldMgrRef.current?.triggerInteract()}
          onExitToGarage={() => {
            const dist = owTelemetry?.distanceKm ?? 0;
            const topSpd = owTelemetry?.topSpeedKmh ?? 0;
            const zth = owTelemetry?.zeroToHundredSec ?? null;
            setGame((prev) => ({
              ...prev,
              ownedCars: prev.ownedCars.map((c) =>
                c.uid === prev.activeCarUid
                  ? { ...c, mileageKm: Math.round(c.mileageKm + dist) }
                  : c
              ),
              bestRecords: {
                ...prev.bestRecords,
                openWorldTopSpeed:
                  prev.bestRecords.openWorldTopSpeed === null
                    ? topSpd
                    : Math.max(prev.bestRecords.openWorldTopSpeed, topSpd),
                openWorldZeroHundred:
                  zth === null
                    ? prev.bestRecords.openWorldZeroHundred
                    : prev.bestRecords.openWorldZeroHundred === null
                    ? zth
                    : Math.min(prev.bestRecords.openWorldZeroHundred, zth),
              },
            }));
            setScreen('garage');
            showToast(
              dist > 0.05
                ? `Teste salvo! +${dist.toFixed(1)} km rodados · Máx ${topSpd} km/h`
                : 'De volta à oficina!'
            );
          }}
          onTouchInput={(k, active) => openWorldMgrRef.current?.setTouchInput(k, active)}
        />
      )}

      {/* Subtle Toast Banner */}
      {toast && (
        <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-[#16191f]/95 border border-[#e59a2b]/50 text-xs font-medium text-white rounded-xs shadow-lg whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}
