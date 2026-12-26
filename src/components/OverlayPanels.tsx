import {
  CheckCircle2,
  ClipboardCheck,
  Flag,
  RefreshCw,
  ShoppingBag,
  Trophy,
  X,
} from 'lucide-react';
import { CAR_BLUEPRINTS as CAR_BLUEPRINTS_LIST, MECHANIC_CHALLENGES, getBlueprint } from '../data/catalog';
import {
  ComputedCarStats,
  MarketListing,
  MechanicChallenge,
  TrackMode,
} from '../types/game';
import { formatCurrency } from '../utils/physics';

interface MarketModalProps {
  listings: MarketListing[];
  cash: number;
  onBuy: (listing: MarketListing) => void;
  onRefresh: () => void;
  onClose: () => void;
}

export function MarketModal({ listings, cash, onBuy, onRefresh, onClose }: MarketModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4">
      <div className="w-full max-w-4xl max-h-[85vh] bg-[#14171c] border border-white/14 rounded-sm flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#e59a2b] mb-0.5">
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Mercado de Clássicos</span>
            </div>
            <h2 className="font-display text-3xl font-bold text-white tracking-wide">
              Achados e Projetos para Restaurar
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onRefresh}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white/8 hover:bg-white/14 text-xs text-white rounded-xs whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Atualizar Anúncios
            </button>
            <button onClick={onClose} aria-label="Fechar" className="p-1.5 text-[#9ca3af] hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto workshop-scroll grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {listings.map((item) => {
            const bp = getBlueprint(item.blueprintId);
            const canBuy = cash >= item.price;
            const profitEst = Math.round(bp.basePrice * 1.18 - item.price);
            return (
              <div
                key={item.uid}
                className="bg-[#1b1f26] border border-white/10 p-4 rounded-xs flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div>
                      <div className="text-[11px] text-[#9ca3af]">
                        {bp.origin} · {bp.year} · {bp.category}
                      </div>
                      <h3 className="font-display text-xl font-bold text-white">
                        {bp.brand} {bp.model}
                      </h3>
                    </div>
                    <span
                      className="w-5 h-5 rounded-xs border border-white/30 shrink-0 mt-1"
                      style={{ backgroundColor: item.paintColor }}
                    />
                  </div>
                  <p className="text-xs text-[#a6adb8] leading-relaxed mt-1">{item.note}</p>

                  <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-white/8 text-[11px] font-mono tabular-nums">
                    <div>
                      <div className="text-[#8d95a3] font-sans">Condição</div>
                      <div className={item.conditionAvg < 50 ? 'text-[#ef4444]' : 'text-[#e59a2b]'}>
                        {item.conditionAvg}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[#8d95a3] font-sans">Lucro Est.</div>
                      <div className="text-[#22c55e]">+{formatCurrency(Math.max(0, profitEst))}</div>
                    </div>
                    <div>
                      <div className="text-[#8d95a3] font-sans">Motor</div>
                      <div className="text-white">{bp.displacement}</div>
                    </div>
                    <div>
                      <div className="text-[#8d95a3] font-sans">Hodômetro</div>
                      <div className="text-white">{Math.round(item.mileageKm / 1000)}k km</div>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => onBuy(item)}
                  disabled={!canBuy}
                  className="w-full py-2.5 bg-[#e59a2b] hover:bg-[#f0a73b] disabled:bg-white/10 disabled:text-[#6b7280] text-[#0e1014] font-semibold text-xs rounded-xs font-mono tabular-nums transition-colors"
                >
                  Comprar · {formatCurrency(item.price)}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface ChallengesModalProps {
  completedIds: string[];
  activeChallengeId: string | null;
  onStartChallenge: (ch: MechanicChallenge) => void;
  onClose: () => void;
}

export function ChallengesModal({
  completedIds,
  activeChallengeId,
  onStartChallenge,
  onClose,
}: ChallengesModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4">
      <div className="w-full max-w-4xl max-h-[85vh] bg-[#14171c] border border-white/14 rounded-sm flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#e59a2b] mb-0.5">
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Desafios de Mecânica</span>
            </div>
            <h2 className="font-display text-3xl font-bold text-white tracking-wide">
              Ordens de Serviço Especiais
            </h2>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="p-1.5 text-[#9ca3af] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto workshop-scroll grid grid-cols-1 md:grid-cols-2 gap-4">
          {MECHANIC_CHALLENGES.map((ch) => {
            const bp = getBlueprint(ch.blueprintId);
            const done = completedIds.includes(ch.id);
            const active = activeChallengeId === ch.id;
            return (
              <div
                key={ch.id}
                className={`p-5 rounded-xs border flex flex-col justify-between gap-4 ${
                  active
                    ? 'bg-[#211b12] border-[#e59a2b]'
                    : 'bg-[#1b1f26] border-white/10'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-[#a6adb8]">
                      Cliente: {ch.client} · {ch.difficulty}
                    </span>
                    {done && (
                      <span className="flex items-center gap-1 text-[#22c55e]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Concluído
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">{ch.title}</h3>
                  <div className="text-xs text-[#e59a2b] mb-2">
                    {bp.brand} {bp.model} ({bp.year})
                  </div>
                  <p className="text-xs text-[#b5bcc7] leading-relaxed mb-3">{ch.symptom}</p>

                  <div className="space-y-1 text-xs text-[#d4d8df] border-t border-white/8 pt-3">
                    {ch.goals.map((g, idx) => (
                      <div key={idx}>· {g.label}</div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/8">
                  <div className="text-xs font-mono tabular-nums">
                    <div className="text-[#8d95a3] font-sans text-[10px]">Recompensa</div>
                    <div className="text-[#22c55e] font-semibold">
                      {formatCurrency(ch.rewardCash)} · +{ch.rewardXp} XP
                    </div>
                  </div>
                  <button
                    onClick={() => onStartChallenge(ch)}
                    disabled={active}
                    className="px-4 py-2 bg-[#e59a2b] hover:bg-[#f0a73b] disabled:bg-white/12 disabled:text-[#9ca3af] text-[#0e1014] text-xs font-semibold rounded-xs whitespace-nowrap"
                  >
                    {active ? 'Em Andamento' : done ? 'Refazer Serviço' : 'Aceitar Serviço'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface TracksModalProps {
  stats: ComputedCarStats;
  bestRecords: {
    dragEt: number | null;
    circuitTime: number | null;
    driftScore: number | null;
    rallyTime: number | null;
  };
  onSelectTrack: (mode: TrackMode) => void;
  onOpenWorld?: () => void;
  onClose: () => void;
}

export function TracksModal({ stats, bestRecords, onSelectTrack, onOpenWorld, onClose }: TracksModalProps) {
  const tracks: Array<{
    mode: TrackMode;
    title: string;
    subtitle: string;
    desc: string;
    ratingLabel: string;
    ratingVal: string;
    record: string;
  }> = [
    {
      mode: 'drag',
      title: 'Arrancada 402m',
      subtitle: '1/4 de Milha · Largada Lado a Lado',
      desc: 'Dispute contra um rival clássico com semáforo Christmas Tree e trocas manuais de marcha.',
      ratingLabel: 'Estimativa 402m',
      ratingVal: `${stats.quarterMileEt}s`,
      record: bestRecords.dragEt ? `${bestRecords.dragEt.toFixed(2)}s` : '—',
    },
    {
      mode: 'circuit',
      title: 'Circuito Volta Rápida',
      subtitle: 'Asfalto · 8 Portões de Setor',
      desc: 'Teste aerodinâmica, freios e estabilidade em curvas buscando a medalha de ouro.',
      ratingLabel: 'Aderência',
      ratingVal: `${stats.handling}/99`,
      record: bestRecords.circuitTime ? `${bestRecords.circuitTime.toFixed(2)}s` : '—',
    },
    {
      mode: 'drift',
      title: 'Arena de Drift',
      subtitle: '40 segundos · Fumaça e Combo',
      desc: 'Destrave a traseira e acumule pontos com ângulo lateral. Cambagem e potência fazem toda a diferença.',
      ratingLabel: 'Nota Drift',
      ratingVal: `${stats.driftRating}/99`,
      record: bestRecords.driftScore ? `${bestRecords.driftScore.toLocaleString('pt-BR')} pts` : '—',
    },
    {
      mode: 'rally',
      title: 'Rali de Terra',
      subtitle: 'Pista de Cascalho · Poeira e Saltos',
      desc: 'Estrada irregular que premia suspensão elevada e pneus de rali reforçados.',
      ratingLabel: 'Nota Rali',
      ratingVal: `${stats.rallyRating}/99`,
      record: bestRecords.rallyTime ? `${bestRecords.rallyTime.toFixed(2)}s` : '—',
    },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4">
      <div className="w-full max-w-4xl max-h-[85vh] bg-[#14171c] border border-white/14 rounded-sm flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#e59a2b] mb-0.5">
              <Flag className="w-3.5 h-3.5" />
              <span>Modos de Pista 3D</span>
            </div>
            <h2 className="font-display text-3xl font-bold text-white tracking-wide">
              Escolha Seu Teste na Pista
            </h2>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="p-1.5 text-[#9ca3af] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto workshop-scroll space-y-4">
          {onOpenWorld && (
            <div className="bg-[#231d13] border border-[#e59a2b]/50 p-4 rounded-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-[11px] text-[#e59a2b] font-semibold">Direção Livre · Mapa 600m × 600m</div>
                <h3 className="font-display text-2xl font-bold text-white">
                  Mundo Aberto para Testes e Achados
                </h3>
                <p className="text-xs text-[#c7cbd2] mt-0.5">
                  Saia da oficina pela estrada livre, teste 0–100 km/h e velocidade máxima no radar, faça drift no porto, salte rampas na terra e resgate 4 carcaças abandonadas!
                </p>
              </div>
              <button
                onClick={onOpenWorld}
                disabled={!stats.drivable}
                className="px-5 py-3 bg-[#e59a2b] hover:bg-[#f0a73b] disabled:bg-white/10 disabled:text-[#6b7280] text-[#0e1014] text-xs font-bold rounded-xs whitespace-nowrap shrink-0"
              >
                {stats.drivable ? 'Sair para o Mundo Aberto' : 'Monte o motor/rodas antes'}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tracks.map((tr) => (
            <div
              key={tr.mode}
              className="bg-[#1b1f26] border border-white/10 p-5 rounded-xs flex flex-col justify-between gap-4"
            >
              <div>
                <div className="text-[11px] text-[#e59a2b] mb-1">{tr.subtitle}</div>
                <h3 className="font-display text-2xl font-bold text-white">{tr.title}</h3>
                <p className="text-xs text-[#b5bcc7] leading-relaxed mt-1.5">{tr.desc}</p>
              </div>

              <div className="space-y-3 pt-3 border-t border-white/8">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-[#9ca3af]">
                    {tr.ratingLabel}: <strong className="text-white">{tr.ratingVal}</strong>
                  </span>
                  <span className="flex items-center gap-1 text-[#a6adb8]">
                    <Trophy className="w-3.5 h-3.5 text-[#e59a2b]" />
                    {tr.record}
                  </span>
                </div>
                <button
                  onClick={() => onSelectTrack(tr.mode)}
                  disabled={!stats.drivable}
                  className="w-full py-2.5 bg-[#e59a2b] hover:bg-[#f0a73b] disabled:bg-white/10 disabled:text-[#6b7280] text-[#0e1014] text-xs font-semibold rounded-xs transition-colors"
                >
                  {stats.drivable ? 'Ir para a Pista' : 'Instale motor/câmbio/rodas antes de correr'}
                </button>
              </div>
            </div>
          ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ProjectsModalProps {
  cash: number;
  onStartProject: (blueprintId: string, price: number) => void;
  onClose: () => void;
}

export function ProjectsModal({ cash, onStartProject, onClose }: ProjectsModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4">
      <div className="w-full max-w-4xl max-h-[85vh] bg-[#14171c] border border-white/14 rounded-sm flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <div className="text-xs text-[#e59a2b] mb-0.5">Reconstruir do Zero</div>
            <h2 className="font-display text-3xl font-bold text-white tracking-wide">
              Escolha uma Carcaça para Montar Peça por Peça
            </h2>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="p-1.5 text-[#9ca3af] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-3 text-xs text-[#a6adb8]">
          O carro chega na baia apoiado em cavaletes, sem motor, capô, rodas ou para-choques. Instale cada sistema do zero e ganhe bônus em dinheiro e XP ao concluir a montagem completa!
        </div>

        <div className="p-6 overflow-y-auto workshop-scroll grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {CAR_BLUEPRINTS_LIST.map((bp) => {
            const shellPrice = Math.round((bp.basePrice * 0.22) / 50) * 50;
            const canBuy = cash >= shellPrice;
            return (
              <div
                key={bp.id}
                className="bg-[#1b1f26] border border-white/10 p-3.5 rounded-xs flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="text-[10px] text-[#9ca3af]">
                    {bp.year} · {bp.category}
                  </div>
                  <h3 className="font-display text-xl font-bold text-white leading-tight">
                    {bp.brand} {bp.model}
                  </h3>
                  <div className="text-[11px] font-mono tabular-nums text-[#a6adb8] mt-1.5">
                    Original: {formatCurrency(bp.basePrice)}
                  </div>
                  <div className="text-[11px] text-[#e59a2b] mt-0.5">
                    Carcaça crua (1/12 peças)
                  </div>
                </div>
                <button
                  onClick={() => onStartProject(bp.id, shellPrice)}
                  disabled={!canBuy}
                  className="w-full py-2 bg-[#e59a2b] hover:bg-[#f0a73b] disabled:bg-white/10 disabled:text-[#6b7280] text-[#0e1014] text-xs font-semibold rounded-xs font-mono tabular-nums"
                >
                  Iniciar · {formatCurrency(shellPrice)}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

