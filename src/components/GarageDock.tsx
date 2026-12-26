import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Gauge,
  Paintbrush,
  Sliders,
  Warehouse,
  Wrench,
} from 'lucide-react';
import {
  ASPIRATION_OPTIONS,
  CALIPER_COLORS,
  ENGINE_SWAPS,
  LIVERIES,
  PAINT_FINISHES,
  PAINT_SWATCHES,
  PART_DEFINITIONS,
  RIM_COLORS,
  RIM_STYLES,
  getBlueprint,
} from '../data/catalog';
import {
  CarSystemCategory,
  ComputedCarStats,
  InspectionMode,
  LightingPreset,
  MechanicChallenge,
  OwnedCar,
  PartId,
  PartTier,
  TuningSettings,
  VisualConfig,
} from '../types/game';
import { evaluateGoal, formatCurrency, getInstalledCount } from '../utils/physics';
import { DynoChart } from './DynoChart';

export type GarageDockTab = 'reparo' | 'tunagem' | 'visual' | 'dino' | 'colecao';

interface GarageDockProps {
  car: OwnedCar;
  stats: ComputedCarStats;
  ownedCars: OwnedCar[];
  cash: number;
  activeTab: GarageDockTab;
  onChangeTab: (tab: GarageDockTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  inspectionMode: InspectionMode;
  onChangeInspection: (m: InspectionMode) => void;
  lightingPreset: LightingPreset;
  onChangeLighting: (l: LightingPreset) => void;
  partFilter: CarSystemCategory | 'all';
  onChangePartFilter: (f: CarSystemCategory | 'all') => void;
  activeChallenge: MechanicChallenge | null;
  dynoRpmRatio: number | null;
  onTriggerDynoRun: () => void;
  onRepairPart: (partId: PartId, useMiniGame: boolean) => void;
  onUpgradePart: (partId: PartId, tier: PartTier) => void;
  onRepairAll: () => void;
  onUpdateTuning: (patch: Partial<TuningSettings>, cost: number, label: string) => void;
  onUpdateVisual: (patch: Partial<VisualConfig>, cost: number, label: string) => void;
  onSelectCar: (uid: string) => void;
  onSellCar: (uid: string) => void;
  onDeliverChallenge: () => void;
  onAbandonChallenge: () => void;
}

const TABS: Array<{ id: GarageDockTab; label: string; icon: typeof Wrench }> = [
  { id: 'reparo', label: 'Reparo', icon: Wrench },
  { id: 'tunagem', label: 'Tunagem', icon: Sliders },
  { id: 'visual', label: 'Visual', icon: Paintbrush },
  { id: 'dino', label: 'Dinamômetro', icon: Gauge },
  { id: 'colecao', label: 'Coleção', icon: Warehouse },
];

export function GarageDock({
  car,
  stats,
  ownedCars,
  cash,
  activeTab,
  onChangeTab,
  collapsed,
  onToggleCollapse,
  inspectionMode,
  onChangeInspection,
  lightingPreset,
  onChangeLighting,
  partFilter,
  onChangePartFilter,
  activeChallenge,
  dynoRpmRatio,
  onTriggerDynoRun,
  onRepairPart,
  onUpgradePart,
  onRepairAll,
  onUpdateTuning,
  onUpdateVisual,
  onSelectCar,
  onSellCar,
  onDeliverChallenge,
  onAbandonChallenge,
}: GarageDockProps) {
  const [visualSub, setVisualSub] = useState<'pintura' | 'carroceria' | 'rodas' | 'detalhes'>('pintura');

  const filteredParts = PART_DEFINITIONS.filter(
    (p) => partFilter === 'all' || p.category === partFilter
  );

  const totalRepairAllCost = Math.round(
    PART_DEFINITIONS.reduce((acc, def) => {
      const st = car.parts[def.id];
      const cond = st?.installed === false ? 0 : (st?.condition ?? 100);
      if (cond >= 100 && st?.installed !== false) return acc;
      return acc + (st?.installed === false ? def.baseReplaceCost : ((100 - cond) / 100) * def.baseReplaceCost * 0.72);
    }, 0)
  );
  const installedCount = getInstalledCount(car);
  const isMissingAny = installedCount < PART_DEFINITIONS.length;

  const allChallengeGoalsMet = activeChallenge
    ? activeChallenge.goals.every((g) => evaluateGoal(g, car, stats))
    : false;

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 z-20 w-[min(980px,95vw)] transition-transform duration-300 ease-out ${
        collapsed ? 'translate-y-[calc(100%-36px)] bottom-3' : 'bottom-3'
      }`}
    >
      {/* Top edge bar: Inspection mode pills + Collapse toggle */}
      <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
        <div className="flex items-center gap-1 bg-[#111317]/92 border border-white/12 p-0.5 rounded-sm overflow-x-auto max-w-[75vw]">
          {(
            [
              { id: 'showroom', label: 'Showroom' },
              { id: 'engine', label: 'Motor' },
              { id: 'lift', label: 'Elevador' },
              { id: 'exploded', label: 'Explodida' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              onClick={() => onChangeInspection(m.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-xs transition-colors whitespace-nowrap shrink-0 ${
                inspectionMode === m.id
                  ? 'bg-[#e59a2b] text-[#0e1014]'
                  : 'text-[#b5bcc7] hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
          <span className="text-white/15 px-1">|</span>
          {(
            [
              { id: 'workshop', label: 'Oficina' },
              { id: 'golden', label: 'Pôr do Sol' },
              { id: 'night', label: 'Noite' },
            ] as const
          ).map((l) => (
            <button
              key={l.id}
              onClick={() => onChangeLighting(l.id)}
              className={`px-2 py-1 text-[11px] rounded-xs transition-colors whitespace-nowrap shrink-0 ${
                lightingPreset === l.id
                  ? 'bg-white/16 text-white font-medium'
                  : 'text-[#9ca3af] hover:text-white'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>

        <button
          onClick={onToggleCollapse}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#111317]/92 border border-white/12 text-[11px] font-medium text-[#d4d8df] hover:text-white rounded-sm whitespace-nowrap shrink-0"
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Controles
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Ocultar
            </>
          )}
        </button>
      </div>

      {/* Main Dock Container (solid dark translucent — no backdrop-filter over WebGL) */}
      <div className="bg-[#111317]/94 border border-white/12 rounded-sm shadow-2xl overflow-hidden">
        {/* Challenge active banner inside dock when working on a client order */}
        {activeChallenge && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[#231d13] border-b border-[#e59a2b]/30 text-xs">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-semibold text-[#e59a2b] whitespace-nowrap">
                Ordem: {activeChallenge.title}
              </span>
              {activeChallenge.goals.map((g, i) => {
                const met = evaluateGoal(g, car, stats);
                return (
                  <span
                    key={i}
                    className={`tabular-nums whitespace-nowrap ${
                      met ? 'text-[#22c55e]' : 'text-[#c7cbd2]'
                    }`}
                  >
                    {met ? '✓ ' : '· '}
                    {g.label}
                  </span>
                );
              })}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={onAbandonChallenge}
                className="px-2.5 py-1 text-[11px] text-[#9ca3af] hover:text-white whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                onClick={onDeliverChallenge}
                disabled={!allChallengeGoalsMet}
                className="px-3 py-1 bg-[#22c55e] disabled:bg-white/10 disabled:text-[#6b7280] text-[#0e1014] text-[11px] font-semibold rounded-xs whitespace-nowrap"
              >
                Entregar (+{formatCurrency(activeChallenge.rewardCash)})
              </button>
            </div>
          </div>
        )}

        {/* Primary Tab Bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-2">
          <div className="flex items-center overflow-x-auto">
            {TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => onChangeTab(t.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-[#e59a2b] text-white'
                      : 'border-transparent text-[#9ca3af] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Compact live numeric summary */}
          <div className="hidden md:flex items-center gap-3 pr-3 text-[11px] font-mono tabular-nums text-[#b5bcc7] whitespace-nowrap shrink-0">
            <span>
              <strong className="text-[#e59a2b]">{stats.hp}</strong> CV
            </span>
            <span className="text-white/20">·</span>
            <span>
              <strong className="text-white">{stats.torque}</strong> kgfm
            </span>
            <span className="text-white/20">·</span>
            <span>
              Condição <strong className="text-white">{stats.overallCondition}%</strong>
            </span>
          </div>
        </div>

        {/* Active Tab Body */}
        <div className="p-3.5 max-h-[250px] overflow-y-auto workshop-scroll">
          {/* ===== REPARO ===== */}
          {activeTab === 'reparo' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-xs">
                  {(
                    [
                      { id: 'all', label: `Todas (${stats.overallCondition}%)` },
                      { id: 'engine', label: `Motor (${stats.engineCondition}%)` },
                      { id: 'chassis', label: `Chassi (${stats.chassisCondition}%)` },
                      { id: 'body', label: `Lataria (${stats.bodyCondition}%)` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => onChangePartFilter(f.id)}
                      className={`px-2.5 py-1 text-[11px] rounded-xs transition-colors whitespace-nowrap ${
                        partFilter === f.id
                          ? 'bg-white/15 text-white font-medium'
                          : 'text-[#9ca3af] hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  {isMissingAny && (
                    <span className="text-[11px] font-mono tabular-nums text-[#e59a2b] whitespace-nowrap">
                      Montagem: {installedCount}/{PART_DEFINITIONS.length} peças
                    </span>
                  )}
                  {totalRepairAllCost > 0 && (
                    <button
                      onClick={onRepairAll}
                      disabled={cash < totalRepairAllCost}
                      className="px-3 py-1.5 bg-[#e59a2b] hover:bg-[#f0a73b] disabled:bg-white/10 disabled:text-[#6b7280] text-[#0e1014] text-xs font-semibold rounded-xs whitespace-nowrap font-mono tabular-nums"
                    >
                      {isMissingAny ? 'Montar & Reparar Tudo' : 'Reparar Tudo'} · {formatCurrency(totalRepairAllCost)}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {filteredParts.map((def) => {
                  const st = car.parts[def.id];
                  const isMissing = st?.installed === false;
                  const cond = isMissing ? 0 : (st?.condition ?? 100);
                  const repairCost = isMissing
                    ? def.baseReplaceCost
                    : Math.max(80, Math.round(((100 - cond) / 100) * def.baseReplaceCost * 0.78));
                  const condColor =
                    isMissing ? 'bg-[#6b7280]' : cond >= 80 ? 'bg-[#22c55e]' : cond >= 45 ? 'bg-[#e59a2b]' : 'bg-[#ef4444]';

                  return (
                    <div
                      key={def.id}
                      className={`p-2.5 rounded-xs border flex flex-col justify-between gap-2 ${
                        isMissing
                          ? 'bg-[#211b12] border-[#e59a2b]/45'
                          : 'bg-[#181b21] border-white/8'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white truncate">
                            {def.name}
                          </span>
                          <span className={`text-[11px] font-mono tabular-nums shrink-0 ${isMissing ? 'text-[#e59a2b]' : 'text-[#cfd4dc]'}`}>
                            {isMissing ? 'Ausente' : `${cond}%`}
                          </span>
                        </div>
                        <div className="h-1.5 bg-white/10 rounded-xs overflow-hidden mt-1.5">
                          <div
                            className={`h-full ${condColor}`}
                            style={{ width: `${cond}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-[#8d95a3] mt-1">
                          {isMissing
                            ? 'Necessário instalar na carcaça'
                            : `Nível: ${st?.tier === 'race' ? 'Corrida' : st?.tier === 'sport' ? 'Esportivo' : 'Original'}`}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {(isMissing || cond < 100) && (
                          <button
                            onClick={() => onRepairPart(def.id, true)}
                            disabled={cash < Math.round(repairCost * 0.75)}
                            className={`flex-1 py-1 text-[10px] font-medium rounded-xs whitespace-nowrap disabled:opacity-40 ${
                              isMissing
                                ? 'bg-[#e59a2b] hover:bg-[#f0a73b] text-[#0e1014] font-semibold'
                                : 'bg-white/10 hover:bg-white/16 text-white'
                            }`}
                          >
                            {isMissing ? `Instalar ${formatCurrency(repairCost)}` : `Reparar ${formatCurrency(repairCost)}`}
                          </button>
                        )}
                        {st?.tier !== 'sport' && st?.tier !== 'race' && (
                          <button
                            onClick={() => onUpgradePart(def.id, 'sport')}
                            disabled={cash < def.sportCost}
                            className="flex-1 py-1 bg-[#2266b8]/85 hover:bg-[#2266b8] disabled:opacity-40 text-[10px] font-medium text-white rounded-xs whitespace-nowrap"
                          >
                            Sport {formatCurrency(def.sportCost)}
                          </button>
                        )}
                        {st?.tier !== 'race' && (
                          <button
                            onClick={() => onUpgradePart(def.id, 'race')}
                            disabled={cash < def.raceCost}
                            className="flex-1 py-1 bg-[#e59a2b]/90 hover:bg-[#e59a2b] disabled:opacity-40 text-[10px] font-semibold text-[#0e1014] rounded-xs whitespace-nowrap"
                          >
                            Race {formatCurrency(def.raceCost)}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===== TUNAGEM ===== */}
          {activeTab === 'tunagem' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Swaps & Aspiration */}
              <div className="lg:col-span-5 space-y-3">
                <div>
                  <div className="text-[11px] font-semibold text-[#a6adb8] mb-1.5">
                    Troca de Motor (Swap)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ENGINE_SWAPS.map((sw) => {
                      const active = car.tuning.engineSwap === sw.id;
                      return (
                        <button
                          key={sw.id}
                          onClick={() => {
                            if (active) return;
                            onUpdateTuning({ engineSwap: sw.id }, sw.cost, `Swap ${sw.name}`);
                          }}
                          disabled={!active && cash < sw.cost}
                          className={`text-left px-2.5 py-2 rounded-xs border text-[11px] transition-colors ${
                            active
                              ? 'bg-[#e59a2b]/18 border-[#e59a2b] text-white'
                              : 'bg-[#181b21] border-white/8 text-[#c7cbd2] hover:border-white/25 disabled:opacity-40'
                          }`}
                        >
                          <div className="font-semibold truncate">{sw.name}</div>
                          <div className="font-mono text-[10px] text-[#9ca3af] tabular-nums">
                            {active ? 'Instalado' : sw.cost === 0 ? 'Grátis' : formatCurrency(sw.cost)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-[#a6adb8] mb-1.5">
                    Aspiração e Sobrealimentação
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ASPIRATION_OPTIONS.map((asp) => {
                      const active = car.tuning.aspiration === asp.id;
                      return (
                        <button
                          key={asp.id}
                          onClick={() => {
                            if (active) return;
                            onUpdateTuning({ aspiration: asp.id }, asp.cost, asp.name);
                          }}
                          disabled={!active && cash < asp.cost}
                          className={`text-left px-2.5 py-2 rounded-xs border text-[11px] transition-colors ${
                            active
                              ? 'bg-[#e59a2b]/18 border-[#e59a2b] text-white'
                              : 'bg-[#181b21] border-white/8 text-[#c7cbd2] hover:border-white/25 disabled:opacity-40'
                          }`}
                        >
                          <div className="font-semibold truncate">{asp.name}</div>
                          <div className="font-mono text-[10px] text-[#9ca3af] tabular-nums">
                            {active ? 'Instalado' : asp.cost === 0 ? 'Grátis' : formatCurrency(asp.cost)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Fine-tune sliders */}
              <div className="lg:col-span-7 grid grid-cols-2 gap-x-5 gap-y-3">
                {[
                  {
                    label: 'Pressão Turbo / Blower',
                    value: car.tuning.turboBoost,
                    display: `${car.tuning.turboBoost.toFixed(1)} bar`,
                    min: 0.2,
                    max: 2.0,
                    step: 0.1,
                    key: 'turboBoost' as const,
                    disabled: car.tuning.aspiration === 'na' || car.tuning.aspiration === 'itb',
                  },
                  {
                    label: 'Relação de Marchas',
                    value: car.tuning.gearRatio,
                    display: `${car.tuning.gearRatio.toFixed(2)} (${car.tuning.gearRatio < 0.92 ? 'Curta' : car.tuning.gearRatio > 1.08 ? 'Longa' : 'Mista'})`,
                    min: 0.7,
                    max: 1.3,
                    step: 0.05,
                    key: 'gearRatio' as const,
                  },
                  {
                    label: 'Altura da Suspensão',
                    value: car.tuning.suspensionHeight,
                    display: `${car.tuning.suspensionHeight > 0 ? '+' : ''}${car.tuning.suspensionHeight} mm`,
                    min: -60,
                    max: 40,
                    step: 5,
                    key: 'suspensionHeight' as const,
                  },
                  {
                    label: 'Cambagem das Rodas',
                    value: car.tuning.camber,
                    display: `${car.tuning.camber.toFixed(1)}°`,
                    min: -10,
                    max: 0,
                    step: 0.5,
                    key: 'camber' as const,
                  },
                  {
                    label: 'Rigidez das Molas',
                    value: car.tuning.springStiffness,
                    display: `${car.tuning.springStiffness}/10`,
                    min: 1,
                    max: 10,
                    step: 1,
                    key: 'springStiffness' as const,
                  },
                  {
                    label: 'Mapa da ECU (Ponto)',
                    value: car.tuning.ecuMap,
                    display: `${car.tuning.ecuMap}%`,
                    min: 0,
                    max: 100,
                    step: 5,
                    key: 'ecuMap' as const,
                  },
                  {
                    label: 'Balanço de Freio (Diant.)',
                    value: car.tuning.brakeBias,
                    display: `${car.tuning.brakeBias}%`,
                    min: 35,
                    max: 75,
                    step: 5,
                    key: 'brakeBias' as const,
                  },
                  {
                    label: 'Pressão dos Pneus',
                    value: car.tuning.tirePressure,
                    display: `${car.tuning.tirePressure} psi`,
                    min: 18,
                    max: 40,
                    step: 1,
                    key: 'tirePressure' as const,
                  },
                ].map((sl) => (
                  <div key={sl.key} className={sl.disabled ? 'opacity-40' : ''}>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-[#c7cbd2]">{sl.label}</span>
                      <span className="font-mono tabular-nums text-[#e59a2b]">{sl.display}</span>
                    </div>
                    <input
                      type="range"
                      className="workshop-slider"
                      min={sl.min}
                      max={sl.max}
                      step={sl.step}
                      value={sl.value}
                      disabled={sl.disabled}
                      onChange={(e) =>
                        onUpdateTuning({ [sl.key]: parseFloat(e.target.value) }, 0, sl.label)
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===== VISUAL ===== */}
          {activeTab === 'visual' && (
            <div className="space-y-3">
              <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-xs w-fit">
                {(
                  [
                    { id: 'pintura', label: 'Pintura e Faixas' },
                    { id: 'carroceria', label: 'Body Kit e Aero' },
                    { id: 'rodas', label: 'Rodas e Freios' },
                    { id: 'detalhes', label: 'Faróis, Vidro e Placa' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setVisualSub(s.id)}
                    className={`px-3 py-1 text-[11px] rounded-xs transition-colors whitespace-nowrap ${
                      visualSub === s.id
                        ? 'bg-white/15 text-white font-medium'
                        : 'text-[#9ca3af] hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {visualSub === 'pintura' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <div className="text-[11px] text-[#a6adb8] mb-1.5">Cor Principal</div>
                    <div className="flex flex-wrap gap-1.5">
                      {PAINT_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          title={sw.name}
                          onClick={() => onUpdateVisual({ paintColor: sw.hex }, 0, `Pintura ${sw.name}`)}
                          className={`w-6 h-6 rounded-xs border transition-transform hover:scale-110 ${
                            car.visual.paintColor.toLowerCase() === sw.hex.toLowerCase()
                              ? 'border-white scale-110'
                              : 'border-white/20'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Cor personalizada"
                        value={car.visual.paintColor}
                        onChange={(e) => onUpdateVisual({ paintColor: e.target.value }, 0, 'Cor personalizada')}
                        className="w-6 h-6 bg-transparent border border-white/25 rounded-xs cursor-pointer"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] text-[#a6adb8] mb-1.5">Acabamento da Tinta</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {PAINT_FINISHES.map((f) => {
                        const active = car.visual.paintFinish === f.id;
                        return (
                          <button
                            key={f.id}
                            onClick={() =>
                              !active && onUpdateVisual({ paintFinish: f.id }, f.cost, f.name)
                            }
                            disabled={!active && cash < f.cost}
                            className={`px-2 py-1.5 text-[10px] rounded-xs border text-left ${
                              active
                                ? 'bg-[#e59a2b]/20 border-[#e59a2b] text-white'
                                : 'bg-[#181b21] border-white/8 text-[#c7cbd2] hover:border-white/25 disabled:opacity-40'
                            }`}
                          >
                            <div className="truncate font-medium">{f.name}</div>
                            <div className="text-[9px] text-[#9ca3af] font-mono">
                              {active ? 'Ativo' : formatCurrency(f.cost)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] text-[#a6adb8] mb-1.5">Adesivos e Faixas</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {LIVERIES.map((liv) => {
                        const active = car.visual.livery === liv.id;
                        return (
                          <button
                            key={liv.id}
                            onClick={() =>
                              !active && onUpdateVisual({ livery: liv.id }, liv.cost, liv.name)
                            }
                            disabled={!active && cash < liv.cost}
                            className={`px-2 py-1.5 text-[10px] rounded-xs border text-left ${
                              active
                                ? 'bg-[#e59a2b]/20 border-[#e59a2b] text-white'
                                : 'bg-[#181b21] border-white/8 text-[#c7cbd2] hover:border-white/25 disabled:opacity-40'
                            }`}
                          >
                            <div className="truncate font-medium">{liv.name}</div>
                            <div className="text-[9px] text-[#9ca3af] font-mono">
                              {active ? 'Ativo' : liv.cost === 0 ? 'Grátis' : formatCurrency(liv.cost)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {visualSub === 'carroceria' && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px]">
                  <div>
                    <div className="text-[#a6adb8] mb-1.5">Para-choque Dianteiro</div>
                    <div className="space-y-1">
                      {(
                        [
                          { id: 'stock', label: 'Original Cromado', cost: 0 },
                          { id: 'sport_splitter', label: 'Esportivo c/ Splitter', cost: 1200 },
                          { id: 'race_delete', label: 'Sem Para-choque (Race)', cost: 400 },
                        ] as const
                      ).map((b) => (
                        <button
                          key={b.id}
                          onClick={() =>
                            car.visual.bumperFront !== b.id &&
                            onUpdateVisual({ bumperFront: b.id }, b.cost, b.label)
                          }
                          className={`w-full text-left px-2.5 py-1.5 rounded-xs border ${
                            car.visual.bumperFront === b.id
                              ? 'bg-[#e59a2b]/20 border-[#e59a2b] text-white'
                              : 'bg-[#181b21] border-white/8 text-[#c7cbd2]'
                          }`}
                        >
                          {b.label} {b.cost > 0 && car.visual.bumperFront !== b.id ? `· ${formatCurrency(b.cost)}` : ''}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[#a6adb8] mb-1.5">Aerofólio Traseiro</div>
                    <div className="space-y-1">
                      {(
                        [
                          { id: 'none', label: 'Nenhum', cost: 0 },
                          { id: 'ducktail', label: 'Rabo-de-Pato', cost: 900 },
                          { id: 'gt_low', label: 'Asa GT Baixa', cost: 1350 },
                          { id: 'gt_high', label: 'Asa GT Alta', cost: 1850 },
                        ] as const
                      ).map((sp) => (
                        <button
                          key={sp.id}
                          onClick={() =>
                            car.visual.spoiler !== sp.id &&
                            onUpdateVisual({ spoiler: sp.id }, sp.cost, sp.label)
                          }
                          className={`w-full text-left px-2.5 py-1.5 rounded-xs border ${
                            car.visual.spoiler === sp.id
                              ? 'bg-[#e59a2b]/20 border-[#e59a2b] text-white'
                              : 'bg-[#181b21] border-white/8 text-[#c7cbd2]'
                          }`}
                        >
                          {sp.label} {sp.cost > 0 && car.visual.spoiler !== sp.id ? `· ${formatCurrency(sp.cost)}` : ''}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[#a6adb8] mb-1.5">Capô e Alargamento</div>
                    <div className="space-y-1">
                      {(
                        [
                          { id: 'stock', label: 'Capô Original', cost: 0 },
                          { id: 'scoop', label: 'Tomada de Ar Scoop', cost: 1100 },
                          { id: 'blower_cut', label: 'Recorte Blower V8', cost: 1600 },
                        ] as const
                      ).map((hd) => (
                        <button
                          key={hd.id}
                          onClick={() =>
                            car.visual.hoodStyle !== hd.id &&
                            onUpdateVisual({ hoodStyle: hd.id }, hd.cost, hd.label)
                          }
                          className={`w-full text-left px-2.5 py-1.5 rounded-xs border ${
                            car.visual.hoodStyle === hd.id
                              ? 'bg-[#e59a2b]/20 border-[#e59a2b] text-white'
                              : 'bg-[#181b21] border-white/8 text-[#c7cbd2]'
                          }`}
                        >
                          {hd.label}
                        </button>
                      ))}
                      <button
                        onClick={() =>
                          onUpdateVisual(
                            { widebody: !car.visual.widebody },
                            car.visual.widebody ? 0 : 2800,
                            'Kit Widebody'
                          )
                        }
                        className={`w-full text-left px-2.5 py-1.5 rounded-xs border ${
                          car.visual.widebody
                            ? 'bg-[#e59a2b]/20 border-[#e59a2b] text-white'
                            : 'bg-[#181b21] border-white/8 text-[#c7cbd2]'
                        }`}
                      >
                        Widebody Alargado {car.visual.widebody ? '(Ativo)' : `· ${formatCurrency(2800)}`}
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-[#a6adb8] mb-1.5">Escapamento</div>
                    <div className="space-y-1">
                      {(
                        [
                          { id: 'single', label: 'Simples Traseiro', cost: 0 },
                          { id: 'dual_chrome', label: 'Duplo Cromado', cost: 850 },
                          { id: 'side_pipe', label: 'Saída Lateral', cost: 1450 },
                        ] as const
                      ).map((ex) => (
                        <button
                          key={ex.id}
                          onClick={() =>
                            car.visual.exhaustStyle !== ex.id &&
                            onUpdateVisual({ exhaustStyle: ex.id }, ex.cost, ex.label)
                          }
                          className={`w-full text-left px-2.5 py-1.5 rounded-xs border ${
                            car.visual.exhaustStyle === ex.id
                              ? 'bg-[#e59a2b]/20 border-[#e59a2b] text-white'
                              : 'bg-[#181b21] border-white/8 text-[#c7cbd2]'
                          }`}
                        >
                          {ex.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {visualSub === 'rodas' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[11px]">
                  <div>
                    <div className="text-[#a6adb8] mb-1.5">Modelo da Roda</div>
                    <div className="space-y-1">
                      {RIM_STYLES.map((rm) => {
                        const active = car.visual.rimStyle === rm.id;
                        return (
                          <button
                            key={rm.id}
                            onClick={() =>
                              !active && onUpdateVisual({ rimStyle: rm.id }, rm.cost, rm.name)
                            }
                            className={`w-full text-left px-2.5 py-1.5 rounded-xs border flex items-center justify-between ${
                              active
                                ? 'bg-[#e59a2b]/20 border-[#e59a2b] text-white'
                                : 'bg-[#181b21] border-white/8 text-[#c7cbd2]'
                            }`}
                          >
                            <span>{rm.name}</span>
                            <span className="font-mono text-[10px] text-[#9ca3af]">
                              {active ? 'Ativo' : rm.cost === 0 ? 'Grátis' : formatCurrency(rm.cost)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-[#a6adb8] mb-1.5">Cor das Rodas</div>
                    <div className="flex flex-wrap gap-2">
                      {RIM_COLORS.map((rc) => (
                        <button
                          key={rc.hex}
                          onClick={() => onUpdateVisual({ rimColor: rc.hex }, 0, `Rodas ${rc.name}`)}
                          className={`px-2.5 py-1.5 rounded-xs border flex items-center gap-1.5 ${
                            car.visual.rimColor.toLowerCase() === rc.hex.toLowerCase()
                              ? 'border-[#e59a2b] bg-[#e59a2b]/15 text-white'
                              : 'border-white/10 bg-[#181b21] text-[#c7cbd2]'
                          }`}
                        >
                          <span className="w-3 h-3 rounded-xs border border-white/30" style={{ backgroundColor: rc.hex }} />
                          {rc.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[#a6adb8] mb-1.5">Pinças de Freio</div>
                    <div className="flex flex-wrap gap-2">
                      {CALIPER_COLORS.map((cc) => (
                        <button
                          key={cc.hex}
                          onClick={() => onUpdateVisual({ caliperColor: cc.hex }, 0, `Pinças ${cc.name}`)}
                          className={`px-2.5 py-1.5 rounded-xs border flex items-center gap-1.5 ${
                            car.visual.caliperColor.toLowerCase() === cc.hex.toLowerCase()
                              ? 'border-[#e59a2b] bg-[#e59a2b]/15 text-white'
                              : 'border-white/10 bg-[#181b21] text-[#c7cbd2]'
                          }`}
                        >
                          <span className="w-3 h-3 rounded-xs" style={{ backgroundColor: cc.hex }} />
                          {cc.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {visualSub === 'detalhes' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[11px]">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[#a6adb8]">Película dos Vidros</span>
                      <span className="font-mono text-[#e59a2b]">
                        {Math.round(car.visual.windowTint * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="workshop-slider"
                      min={0}
                      max={0.85}
                      step={0.05}
                      value={car.visual.windowTint}
                      onChange={(e) =>
                        onUpdateVisual({ windowTint: parseFloat(e.target.value) }, 0, 'Insulfilm')
                      }
                    />
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        onClick={() =>
                          onUpdateVisual({ headlightsOn: !car.visual.headlightsOn }, 0, 'Faróis')
                        }
                        className={`px-3 py-1.5 rounded-xs border ${
                          car.visual.headlightsOn
                            ? 'bg-[#e59a2b]/20 border-[#e59a2b] text-white'
                            : 'bg-[#181b21] border-white/12 text-[#9ca3af]'
                        }`}
                      >
                        Faróis: {car.visual.headlightsOn ? 'Ligados' : 'Desligados'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-[#a6adb8] mb-1.5">Temperatura dos Faróis</div>
                    <div className="space-y-1">
                      {(
                        [
                          { id: 'warm', label: 'Amarelo Francês Vintage' },
                          { id: 'white', label: 'Branco Halógeno' },
                          { id: 'xenon', label: 'Azul Xenônio' },
                        ] as const
                      ).map((hl) => (
                        <button
                          key={hl.id}
                          onClick={() => onUpdateVisual({ headlightTint: hl.id }, 0, hl.label)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-xs border ${
                            car.visual.headlightTint === hl.id
                              ? 'bg-[#e59a2b]/20 border-[#e59a2b] text-white'
                              : 'bg-[#181b21] border-white/8 text-[#c7cbd2]'
                          }`}
                        >
                          {hl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[#a6adb8] mb-1.5">Placa Preta de Colecionador</div>
                    <input
                      type="text"
                      maxLength={8}
                      value={car.visual.licensePlate}
                      onChange={(e) =>
                        onUpdateVisual(
                          { licensePlate: e.target.value.toUpperCase() },
                          0,
                          'Placa atualizada'
                        )
                      }
                      className="w-full px-3 py-2 bg-[#0e1014] border border-white/16 rounded-xs font-mono text-sm text-white uppercase tracking-widest focus:outline-none focus:border-[#e59a2b]"
                    />
                    <div className="text-[#a6adb8] mt-2 mb-1">Número de Pista (Adesivo)</div>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={car.visual.raceNumber}
                      onChange={(e) =>
                        onUpdateVisual(
                          { raceNumber: Math.max(0, Math.min(99, Number(e.target.value) || 0)) },
                          0,
                          'Número'
                        )
                      }
                      className="w-24 px-3 py-1.5 bg-[#0e1014] border border-white/16 rounded-xs font-mono text-sm text-white focus:outline-none focus:border-[#e59a2b]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===== DINAMÔMETRO ===== */}
          {activeTab === 'dino' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-7">
                <DynoChart stats={stats} activeRpmRatio={dynoRpmRatio} />
              </div>
              <div className="md:col-span-5 space-y-2.5">
                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                  <div className="bg-[#181b21] border border-white/8 p-2 rounded-xs">
                    <div className="text-[10px] font-sans text-[#9ca3af]">Potência Máx.</div>
                    <div className="text-lg font-bold text-[#e59a2b]">{stats.hp} CV</div>
                  </div>
                  <div className="bg-[#181b21] border border-white/8 p-2 rounded-xs">
                    <div className="text-[10px] font-sans text-[#9ca3af]">Torque Máx.</div>
                    <div className="text-lg font-bold text-[#5ba4cf]">{stats.torque} kgfm</div>
                  </div>
                  <div className="bg-[#181b21] border border-white/8 p-2 rounded-xs">
                    <div className="text-[10px] font-sans text-[#9ca3af]">0–100 km/h</div>
                    <div className="text-sm font-semibold text-white">{stats.zeroToHundred}s</div>
                  </div>
                  <div className="bg-[#181b21] border border-white/8 p-2 rounded-xs">
                    <div className="text-[10px] font-sans text-[#9ca3af]">402m (1/4 mi)</div>
                    <div className="text-sm font-semibold text-white">{stats.quarterMileEt}s</div>
                  </div>
                  <div className="bg-[#181b21] border border-white/8 p-2 rounded-xs">
                    <div className="text-[10px] font-sans text-[#9ca3af]">Vel. Final</div>
                    <div className="text-sm font-semibold text-white">{stats.topSpeed} km/h</div>
                  </div>
                  <div className="bg-[#181b21] border border-white/8 p-2 rounded-xs">
                    <div className="text-[10px] font-sans text-[#9ca3af]">Peso / Relação</div>
                    <div className="text-sm font-semibold text-white">
                      {stats.weight} kg
                    </div>
                  </div>
                </div>
                <button
                  onClick={onTriggerDynoRun}
                  className="w-full py-2.5 bg-[#e59a2b] hover:bg-[#f0a73b] text-[#0e1014] font-semibold text-xs rounded-xs transition-colors whitespace-nowrap"
                >
                  Acelerar no Dinamômetro
                </button>
              </div>
            </div>
          )}

          {/* ===== COLEÇÃO ===== */}
          {activeTab === 'colecao' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {ownedCars.map((oc) => {
                const bp = getBlueprint(oc.blueprintId);
                const isSelected = oc.uid === car.uid;
                const avgC = Math.round(
                  PART_DEFINITIONS.reduce((s, d) => s + (oc.parts[d.id]?.condition ?? 50), 0) /
                    PART_DEFINITIONS.length
                );
                return (
                  <div
                    key={oc.uid}
                    className={`p-3 rounded-xs border flex flex-col justify-between gap-2 ${
                      isSelected
                        ? 'bg-[#e59a2b]/12 border-[#e59a2b]'
                        : 'bg-[#181b21] border-white/10'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">
                          {bp.brand} {bp.model}
                        </span>
                        <span
                          className="w-3.5 h-3.5 rounded-xs border border-white/25 shrink-0"
                          style={{ backgroundColor: oc.visual.paintColor }}
                        />
                      </div>
                      <div className="text-[11px] text-[#9ca3af] font-mono tabular-nums mt-0.5">
                        {bp.year} · Condição {avgC}% · {oc.isChallengeCar ? 'Cliente' : 'Próprio'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onSelectCar(oc.uid)}
                        disabled={isSelected}
                        className="flex-1 py-1.5 bg-white/10 hover:bg-white/16 disabled:bg-[#e59a2b] disabled:text-[#0e1014] text-white text-[11px] font-medium rounded-xs whitespace-nowrap"
                      >
                        {isSelected ? 'Na Baia' : 'Selecionar'}
                      </button>
                      {!oc.isChallengeCar && ownedCars.filter((c) => !c.isChallengeCar).length > 1 && (
                        <button
                          onClick={() => onSellCar(oc.uid)}
                          className="px-2.5 py-1.5 bg-[#9e2320]/70 hover:bg-[#b92d25] text-white text-[11px] rounded-xs whitespace-nowrap font-mono tabular-nums"
                        >
                          Vender {formatCurrency(isSelected ? stats.marketValue : bp.basePrice * 0.7)}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
