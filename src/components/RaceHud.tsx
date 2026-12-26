import { ArrowLeft, RotateCcw, Trophy } from 'lucide-react';
import { RaceTelemetry } from '../three/trackScene';
import { RaceResult, TrackMode } from '../types/game';
import { formatCurrency } from '../utils/physics';

interface RaceHudProps {
  mode: TrackMode;
  telemetry: RaceTelemetry | null;
  result: RaceResult | null;
  onShiftUp: () => void;
  onTouchInput: (key: 'throttle' | 'brake' | 'left' | 'right', active: boolean) => void;
  onRestart: () => void;
  onExit: () => void;
}

const MODE_LABELS: Record<TrackMode, string> = {
  drag: 'Arrancada 402m',
  circuit: 'Circuito Volta Rápida',
  drift: 'Arena de Drift',
  rally: 'Rali de Terra',
};

export function RaceHud({
  mode,
  telemetry,
  result,
  onShiftUp,
  onTouchInput,
  onRestart,
  onExit,
}: RaceHudProps) {
  const rpmPct = telemetry ? Math.min(100, (telemetry.rpm / telemetry.redline) * 100) : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-3 bg-[#111317]/90 border border-white/12 px-4 py-2 rounded-sm">
          <button
            onClick={onExit}
            className="flex items-center gap-1.5 text-xs text-[#c7cbd2] hover:text-white whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Garagem
          </button>
          <span className="text-white/20">|</span>
          <span className="font-display text-lg font-bold tracking-wide text-white whitespace-nowrap">
            {MODE_LABELS[mode]}
          </span>
        </div>

        {telemetry && (
          <div className="bg-[#111317]/90 border border-white/12 px-4 py-2 rounded-sm flex items-center gap-5 font-mono tabular-nums text-xs">
            {mode === 'drift' ? (
              <>
                <div>
                  <div className="text-[10px] text-[#9ca3af]">Pontos</div>
                  <div className="text-base font-semibold text-[#e59a2b]">
                    {telemetry.score.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#9ca3af]">Combo</div>
                  <div className="text-base font-semibold text-white">{telemetry.driftCombo}x</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#9ca3af]">Tempo</div>
                  <div className="text-base font-semibold text-white">
                    {telemetry.timeRemainingSec.toFixed(1)}s
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="text-[10px] text-[#9ca3af]">Tempo</div>
                  <div className="text-base font-semibold text-white">
                    {telemetry.elapsedSec.toFixed(2)}s
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#9ca3af]">Progresso</div>
                  <div className="text-base font-semibold text-[#e59a2b]">
                    {telemetry.progressPct}%
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Countdown center */}
      {telemetry?.phase === 'countdown' && (
        <div className="self-center font-display text-8xl font-bold text-[#e59a2b] drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)] tabular-nums">
          {telemetry.countdownText}
        </div>
      )}

      {/* Drag progress track bar */}
      {mode === 'drag' && telemetry && telemetry.phase === 'racing' && (
        <div className="self-center w-full max-w-md bg-[#111317]/88 border border-white/12 px-4 py-2.5 rounded-sm">
          <div className="space-y-1.5 text-[10px] font-mono">
            <div className="flex items-center gap-2">
              <span className="w-10 text-[#e59a2b]">Você</span>
              <div className="flex-1 h-2 bg-white/10 rounded-xs overflow-hidden">
                <div
                  className="h-full bg-[#e59a2b]"
                  style={{ width: `${telemetry.progressPct}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-10 text-[#9ca3af]">Rival</span>
              <div className="flex-1 h-2 bg-white/10 rounded-xs overflow-hidden">
                <div
                  className="h-full bg-[#5ba4cf]"
                  style={{ width: `${telemetry.rivalProgressPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Speedometer / Controls */}
      <div className="flex items-end justify-between gap-4">
        {/* Controls hint / touch steer buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          {mode !== 'drag' ? (
            <>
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
              <span className="hidden sm:inline text-[11px] text-white/75 bg-[#111317]/80 px-2.5 py-1.5 border border-white/10 rounded-sm">
                WASD ou Setas para pilotar
              </span>
            </>
          ) : (
            <button
              onClick={onShiftUp}
              className={`pointer-events-auto px-5 py-3 font-display text-lg font-bold tracking-wide rounded-sm border transition-colors whitespace-nowrap ${
                telemetry?.shiftHint
                  ? 'bg-[#22c55e] border-[#22c55e] text-[#0e1014]'
                  : 'bg-[#111317]/90 border-white/16 text-white hover:border-[#e59a2b]'
              }`}
            >
              Trocar Marcha (Espaço)
            </button>
          )}
        </div>

        {/* Cluster */}
        {telemetry && (
          <div className="flex items-end gap-3">
            {mode !== 'drag' && (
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
            )}

            <div className="bg-[#111317]/92 border border-white/12 px-4 py-3 rounded-sm w-52">
              <div className="flex items-baseline justify-between mb-1.5">
                <div className="font-mono tabular-nums">
                  <span className="text-3xl font-bold text-white">{telemetry.speedKmh}</span>
                  <span className="text-[11px] text-[#9ca3af] ml-1">km/h</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-[#9ca3af] mr-1">M</span>
                  <span className="font-display text-2xl font-bold text-[#e59a2b] tabular-nums">
                    {telemetry.gear}
                  </span>
                </div>
              </div>
              <div className="h-2 bg-white/10 rounded-xs overflow-hidden mb-1">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    rpmPct > 86 ? 'bg-[#ef4444]' : 'bg-[#e59a2b]'
                  }`}
                  style={{ width: `${rpmPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#a6adb8]">
                <span>{telemetry.rpm} rpm</span>
                {telemetry.boostBar > 0.05 && (
                  <span className="text-[#5ba4cf]">+{telemetry.boostBar.toFixed(1)} bar</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Finish Podium Modal */}
      {result && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-[#16191f] border border-white/15 p-6 rounded-sm shadow-2xl">
            <div className="flex items-center gap-2 text-xs text-[#e59a2b] mb-2">
              <Trophy className="w-4 h-4" />
              <span>{result.won ? 'Corrida Concluída · Vitória' : 'Fim de Prova'}</span>
              {result.isNewRecord && <span>· Novo Recorde</span>}
            </div>
            <h2 className="font-display text-4xl font-bold text-white tracking-wide mb-1">
              Medalha {result.medal}
            </h2>
            <p className="text-xs text-[#a6adb8] mb-5">{MODE_LABELS[result.mode]}</p>

            <div className="grid grid-cols-2 gap-3 mb-5">
              <div className="bg-[#0e1014] border border-white/10 p-3 rounded-sm">
                <div className="text-[11px] text-[#9ca3af]">{result.primaryLabel}</div>
                <div className="font-mono text-xl font-semibold text-white tabular-nums mt-0.5">
                  {result.primaryValue}
                </div>
              </div>
              <div className="bg-[#0e1014] border border-white/10 p-3 rounded-sm">
                <div className="text-[11px] text-[#9ca3af]">{result.secondaryLabel}</div>
                <div className="font-mono text-xl font-semibold text-white tabular-nums mt-0.5">
                  {result.secondaryValue}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm border-y border-white/10 py-3 mb-5 font-mono tabular-nums">
              <span className="text-[#a6adb8]">Premiação</span>
              <span className="text-[#22c55e] font-semibold">
                +{formatCurrency(result.rewardCash)} · +{result.rewardXp} XP
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={onRestart}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-white/10 hover:bg-white/16 text-white text-sm font-medium rounded-sm transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Correr de Novo
              </button>
              <button
                onClick={onExit}
                className="flex-1 py-2.5 bg-[#e59a2b] hover:bg-[#f0a73b] text-[#0e1014] text-sm font-semibold rounded-sm transition-colors whitespace-nowrap"
              >
                Voltar à Garagem
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
