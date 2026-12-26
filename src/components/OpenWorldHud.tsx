import {
  ArrowLeft,
  Camera,
  Fuel,
  RotateCcw,
  Sun,
  Sunrise,
  Moon,
  Wrench,
} from 'lucide-react';
import { BARN_FIND_SPOTS } from '../data/catalog';
import {
  OpenWorldTelemetry,
  WorldTimeOfDay,
} from '../three/openWorldScene';
import { formatCurrency } from '../utils/physics';

interface OpenWorldHudProps {
  telemetry: OpenWorldTelemetry | null;
  discoveredBarnFinds: string[];
  onChangeTime: (t: WorldTimeOfDay) => void;
  onCycleCamera: () => void;
  onReset: () => void;
  onInteract: () => void;
  onExitToGarage: () => void;
  onTouchInput: (
    key: 'throttle' | 'brake' | 'left' | 'right' | 'handbrake',
    active: boolean
  ) => void;
}

export function OpenWorldHud({
  telemetry,
  discoveredBarnFinds,
  onChangeTime,
  onCycleCamera,
  onReset,
  onInteract,
  onExitToGarage,
  onTouchInput,
}: OpenWorldHudProps) {
  const rpmPct = telemetry ? Math.min(100, (telemetry.rpm / telemetry.redline) * 100) : 0;

  // Map [-300..300] world coords to [8..120] minimap SVG space
  const mapSize = 128;
  const toMap = (v: number) => ((v + 300) / 600) * (mapSize - 16) + 8;

  const camLabels = { chase: 'Longe', close: 'Perto', hood: 'Capô' };

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4">
      {/* Top Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Left: Exit + Zone + Session Test Telemetry */}
        <div className="flex flex-col gap-2">
          <div className="pointer-events-auto flex items-center gap-3 bg-[#111317]/92 border border-white/12 px-3.5 py-2 rounded-sm">
            <button
              onClick={onExitToGarage}
              className="flex items-center gap-1.5 text-xs text-[#e59a2b] hover:text-white font-semibold whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Oficina
            </button>
            <span className="text-white/20">|</span>
            <span className="font-display text-lg font-bold tracking-wide text-white whitespace-nowrap">
              {telemetry?.zoneName ?? 'Mundo Aberto'}
            </span>
          </div>

          {telemetry && (
            <div className="bg-[#111317]/88 border border-white/10 px-3.5 py-2 rounded-sm flex items-center gap-4 text-[11px] font-mono tabular-nums">
              <div>
                <div className="text-[9px] text-[#9ca3af] font-sans">0–100 km/h</div>
                <div className={telemetry.zeroToHundredActive ? 'text-[#e59a2b] font-semibold' : 'text-white'}>
                  {telemetry.zeroToHundredSec !== null ? `${telemetry.zeroToHundredSec.toFixed(2)}s` : '—'}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-[#9ca3af] font-sans">Máx.</div>
                <div className="text-white">{telemetry.topSpeedKmh} km/h</div>
              </div>
              <div>
                <div className="text-[9px] text-[#9ca3af] font-sans">Rodado</div>
                <div className="text-white">{telemetry.distanceKm.toFixed(2)} km</div>
              </div>
              <div className="flex items-center gap-1">
                <Fuel className="w-3 h-3 text-[#22c55e]" />
                <span className={telemetry.fuelPct < 20 ? 'text-[#ef4444]' : 'text-white'}>
                  {telemetry.fuelPct}%
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right: Time of day + Camera + Reset + Minimap */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1 bg-[#111317]/92 border border-white/12 p-0.5 rounded-sm">
            {(
              [
                { id: 'day', label: 'Dia', Icon: Sun },
                { id: 'sunset', label: 'Tarde', Icon: Sunrise },
                { id: 'night', label: 'Noite', Icon: Moon },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => onChangeTime(id)}
                className={`flex items-center gap-1 px-2 py-1 text-[11px] rounded-xs whitespace-nowrap ${
                  telemetry?.timeOfDay === id
                    ? 'bg-[#e59a2b] text-[#0e1014] font-semibold'
                    : 'text-[#b5bcc7] hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
            <span className="text-white/15 px-0.5">|</span>
            <button
              onClick={onCycleCamera}
              className="flex items-center gap-1 px-2 py-1 text-[11px] text-[#b5bcc7] hover:text-white whitespace-nowrap"
              title="Trocar câmera (C)"
            >
              <Camera className="w-3 h-3" />
              {telemetry ? camLabels[telemetry.cameraMode] : 'Câmera'}
            </button>
            <button
              onClick={onReset}
              className="p-1.5 text-[#b5bcc7] hover:text-white"
              title="Resetar na Oficina (R)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Real-time SVG Minimap */}
          {telemetry && (
            <div className="bg-[#111317]/92 border border-white/12 p-1.5 rounded-sm">
              <svg width={mapSize} height={mapSize} viewBox={`0 0 ${mapSize} ${mapSize}`} className="block bg-[#191d24] rounded-xs">
                {/* Main Cross Roads */}
                <line x1={toMap(0)} y1={toMap(-280)} x2={toMap(0)} y2={toMap(280)} stroke="#49505e" strokeWidth="4" />
                <line x1={toMap(-290)} y1={toMap(0)} x2={toMap(290)} y2={toMap(0)} stroke="#49505e" strokeWidth="4" />
                {/* Rally dirt loop west */}
                <rect x={toMap(-240)} y={toMap(-210)} width={toMap(-80) - toMap(-240)} height={toMap(10) - toMap(-210)} fill="none" stroke="#85603e" strokeWidth="3" />
                {/* Drift port circle south */}
                <circle cx={toMap(0)} cy={toMap(165)} r="13" fill="rgba(229,154,43,0.18)" stroke="#e59a2b" strokeWidth="1" />
                {/* Gas station */}
                <circle cx={toMap(36)} cy={toMap(-42)} r="3.2" fill="#22c55e" />
                {/* Home Garage */}
                <rect x={toMap(0) - 4} y={toMap(-12) - 4} width="8" height="8" fill="#e59a2b" />

                {/* Undiscovered Barn Finds */}
                {BARN_FIND_SPOTS.filter((b) => !discoveredBarnFinds.includes(b.id)).map((b) => (
                  <polygon
                    key={b.id}
                    points={`${toMap(b.x)},${toMap(b.z) - 4.5} ${toMap(b.x) + 4.5},${toMap(b.z)} ${toMap(b.x)},${toMap(b.z) + 4.5} ${toMap(b.x) - 4.5},${toMap(b.z)}`}
                    fill="#f59e0b"
                    stroke="#0e1014"
                    strokeWidth="0.8"
                  />
                ))}

                {/* Player Arrow */}
                <g
                  transform={`translate(${toMap(telemetry.x)}, ${toMap(telemetry.z)}) rotate(${(-telemetry.heading * 180) / Math.PI + 180})`}
                >
                  <polygon points="0,-6 4,5 0,2.5 -4,5" fill="#ffffff" stroke="#0e1014" strokeWidth="0.8" />
                </g>
              </svg>
              <div className="flex items-center justify-between text-[9px] text-[#9ca3af] mt-1 px-0.5 font-sans">
                <span>Oficina</span>
                <span>Sucatas: {BARN_FIND_SPOTS.length - discoveredBarnFinds.length}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center Flash Messages / Interaction Prompts */}
      <div className="self-center flex flex-col items-center gap-2">
        {telemetry?.radarFlash && (
          <div className="px-4 py-2 bg-[#e59a2b] text-[#0e1014] font-display text-2xl font-bold tracking-wide rounded-xs shadow-lg">
            {telemetry.radarFlash}
          </div>
        )}

        {telemetry?.nearBarnFind && (
          <button
            onClick={onInteract}
            className="pointer-events-auto flex items-center gap-2.5 px-5 py-3 bg-[#16191f]/95 border border-[#e59a2b] text-white rounded-sm shadow-2xl hover:bg-[#231d13] transition-colors"
          >
            <Wrench className="w-4 h-4 text-[#e59a2b]" />
            <div className="text-left">
              <div className="text-xs font-semibold text-[#e59a2b]">
                Achado: {telemetry.nearBarnFind.name}
              </div>
              <div className="text-[11px] text-[#d4d8df]">
                [E] Resgatar carcaça de {telemetry.nearBarnFind.carTitle} ({formatCurrency(telemetry.nearBarnFind.towFee)})
              </div>
            </div>
          </button>
        )}

        {!telemetry?.nearBarnFind && telemetry?.nearGarage && (
          <button
            onClick={onInteract}
            className="pointer-events-auto px-5 py-2.5 bg-[#e59a2b] hover:bg-[#f0a73b] text-[#0e1014] font-semibold text-xs rounded-sm shadow-lg"
          >
            [E] Entrar na Oficina e Salvar Teste
          </button>
        )}

        {!telemetry?.nearBarnFind && !telemetry?.nearGarage && telemetry?.nearGasStation && (
          <button
            onClick={onInteract}
            className="pointer-events-auto px-5 py-2.5 bg-[#22c55e] hover:bg-[#31d16d] text-[#0e1014] font-semibold text-xs rounded-sm shadow-lg"
          >
            [E] Abastecer Tanque (Grátis)
          </button>
        )}
      </div>

      {/* Bottom Row: Controls + Speedometer Cluster */}
      <div className="flex items-end justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onPointerDown={() => onTouchInput('left', true)}
            onPointerUp={() => onTouchInput('left', false)}
            onPointerLeave={() => onTouchInput('left', false)}
            className="w-12 h-12 bg-[#111317]/90 border border-white/16 text-white font-semibold rounded-sm active:bg-[#e59a2b] active:text-[#0e1014]"
          >
            ←
          </button>
          <button
            onPointerDown={() => onTouchInput('right', true)}
            onPointerUp={() => onTouchInput('right', false)}
            onPointerLeave={() => onTouchInput('right', false)}
            className="w-12 h-12 bg-[#111317]/90 border border-white/16 text-white font-semibold rounded-sm active:bg-[#e59a2b] active:text-[#0e1014]"
          >
            →
          </button>
          <button
            onPointerDown={() => onTouchInput('handbrake', true)}
            onPointerUp={() => onTouchInput('handbrake', false)}
            onPointerLeave={() => onTouchInput('handbrake', false)}
            className="px-3.5 h-12 bg-[#111317]/90 border border-white/16 text-[11px] font-medium text-white rounded-sm active:bg-[#e59a2b] active:text-[#0e1014] whitespace-nowrap"
          >
            Freio Mão
          </button>
          <span className="hidden md:inline text-[11px] text-white/75 bg-[#111317]/80 px-2.5 py-1.5 border border-white/10 rounded-sm whitespace-nowrap">
            WASD dirigir · Espaço drift · C câmera · E interagir
          </span>
        </div>

        <div className="flex items-end gap-3">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              onPointerDown={() => onTouchInput('brake', true)}
              onPointerUp={() => onTouchInput('brake', false)}
              onPointerLeave={() => onTouchInput('brake', false)}
              className="px-4 py-3 bg-[#111317]/90 border border-white/16 text-xs font-semibold text-white rounded-sm active:bg-[#ef4444]"
            >
              Freio
            </button>
            <button
              onPointerDown={() => onTouchInput('throttle', true)}
              onPointerUp={() => onTouchInput('throttle', false)}
              onPointerLeave={() => onTouchInput('throttle', false)}
              className="px-5 py-3 bg-[#e59a2b] text-xs font-bold text-[#0e1014] rounded-sm active:bg-[#f0a73b]"
            >
              Acelerar
            </button>
          </div>

          {telemetry && (
            <div className="bg-[#111317]/92 border border-white/12 px-4 py-3 rounded-sm w-48">
              <div className="flex items-baseline justify-between mb-1.5">
                <div className="font-mono tabular-nums">
                  <span className="text-3xl font-bold text-white">{telemetry.speedKmh}</span>
                  <span className="text-[11px] text-[#9ca3af] ml-1">km/h</span>
                </div>
                <div className="font-display text-2xl font-bold text-[#e59a2b] tabular-nums">
                  {telemetry.gear}ª
                </div>
              </div>
              <div className="h-2 bg-white/10 rounded-xs overflow-hidden mb-1">
                <div
                  className={`h-full transition-[width] duration-75 ${rpmPct > 86 ? 'bg-[#ef4444]' : 'bg-[#e59a2b]'}`}
                  style={{ width: `${rpmPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#a6adb8]">
                <span>{telemetry.rpm} rpm</span>
                {telemetry.driftScore > 50 && (
                  <span className="text-[#e59a2b]">Drift {telemetry.driftScore}</span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
