import { useEffect, useRef, useState } from 'react';
import { Wrench, X } from 'lucide-react';

interface TorqueMiniGameProps {
  partName: string;
  baseCost: number;
  onComplete: (result: 'perfect' | 'good' | 'miss') => void;
  onCancel: () => void;
}

export function TorqueMiniGame({ partName, baseCost, onComplete, onCancel }: TorqueMiniGameProps) {
  const [pos, setPos] = useState(0); // 0..100
  const [resolved, setResolved] = useState<'perfect' | 'good' | 'miss' | null>(null);
  const dirRef = useRef(1);
  const rafRef = useRef(0);
  const posRef = useRef(0);
  const lastRef = useRef(performance.now());

  const sweetStart = 42;
  const sweetEnd = 58;
  const goodStart = 28;
  const goodEnd = 72;

  useEffect(() => {
    if (resolved) return;
    lastRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastRef.current) / 1000);
      lastRef.current = now;
      posRef.current += dirRef.current * dt * 115;
      if (posRef.current >= 100) {
        posRef.current = 100;
        dirRef.current = -1;
      } else if (posRef.current <= 0) {
        posRef.current = 0;
        dirRef.current = 1;
      }
      setPos(posRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [resolved]);

  const handleLock = () => {
    if (resolved) return;
    cancelAnimationFrame(rafRef.current);
    const p = posRef.current;
    const res = p >= sweetStart && p <= sweetEnd ? 'perfect' : p >= goodStart && p <= goodEnd ? 'good' : 'miss';
    setResolved(res);
    window.setTimeout(() => onComplete(res), 620);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleLock();
      } else if (e.code === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md bg-[#16191f] border border-white/12 p-6 rounded-sm shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#e59a2b] mb-1">
              <Wrench className="w-3.5 h-3.5" />
              <span>Ajuste de Torque</span>
            </div>
            <h3 className="font-display text-2xl font-bold tracking-wide text-white">
              {partName}
            </h3>
            <p className="text-xs text-[#a6adb8] mt-1">
              Pare o marcador na faixa verde para torque perfeito (25% de desconto no serviço).
            </p>
          </div>
          <button
            onClick={onCancel}
            aria-label="Cancelar"
            className="p-1.5 text-[#9ca3af] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative h-9 bg-[#0e1014] border border-white/12 rounded-sm overflow-hidden my-5">
          {/* Good zone */}
          <div
            className="absolute top-0 bottom-0 bg-[#e59a2b]/28"
            style={{ left: `${goodStart}%`, width: `${goodEnd - goodStart}%` }}
          />
          {/* Perfect zone */}
          <div
            className="absolute top-0 bottom-0 bg-[#22c55e]/55 border-x border-[#22c55e]"
            style={{ left: `${sweetStart}%`, width: `${sweetEnd - sweetStart}%` }}
          />
          {/* Needle */}
          <div
            className="absolute top-0 bottom-0 w-1.5 bg-white shadow-[0_0_8px_#fff]"
            style={{ left: `calc(${pos}% - 3px)` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-[#a6adb8] mb-5 tabular-nums font-mono">
          <span>Custo base: R$ {baseCost.toLocaleString('pt-BR')}</span>
          <span>
            {resolved === 'perfect' && <strong className="text-[#22c55e]">Perfeito! -25%</strong>}
            {resolved === 'good' && <strong className="text-[#e59a2b]">Bom ajuste! -10%</strong>}
            {resolved === 'miss' && <strong className="text-[#ef4444]">Apertou fora do ponto</strong>}
            {!resolved && 'Espaço ou clique'}
          </span>
        </div>

        <button
          onClick={handleLock}
          disabled={Boolean(resolved)}
          className="w-full py-3 bg-[#e59a2b] hover:bg-[#f0a73b] text-[#0e1014] font-semibold text-sm rounded-sm transition-colors disabled:opacity-60 whitespace-nowrap"
        >
          {resolved ? 'Finalizando ajuste...' : 'Travamento de Torque'}
        </button>
      </div>
    </div>
  );
}
