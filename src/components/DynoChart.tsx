import { ComputedCarStats } from '../types/game';

interface DynoChartProps {
  stats: ComputedCarStats;
  activeRpmRatio: number | null;
}

export function DynoChart({ stats, activeRpmRatio }: DynoChartProps) {
  const width = 460;
  const height = 148;
  const padL = 36;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const curve = stats.dynoCurve;
  if (curve.length === 0) return null;

  const maxHp = Math.max(
    120,
    Math.ceil(Math.max(...curve.map((c) => Math.max(c.hp, c.baseHp))) / 50) * 50
  );
  const maxTorque = Math.max(
    20,
    Math.ceil(Math.max(...curve.map((c) => Math.max(c.torque, c.baseTorque))) / 10) * 10
  );

  const toX = (i: number) => padL + (i / (curve.length - 1)) * innerW;
  const toYHp = (v: number) => padT + innerH - (v / maxHp) * innerH;
  const toYTq = (v: number) => padT + innerH - (v / maxTorque) * innerH;

  const hpPath = curve.map((c, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toYHp(c.hp).toFixed(1)}`).join(' ');
  const baseHpPath = curve.map((c, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toYHp(c.baseHp).toFixed(1)}`).join(' ');
  const tqPath = curve.map((c, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toYTq(c.torque).toFixed(1)}`).join(' ');

  const needleX =
    activeRpmRatio !== null ? padL + Math.max(0, Math.min(1, activeRpmRatio)) * innerW : null;

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[142px] block"
        role="img"
        aria-label="Gráfico de potência e torque do dinamômetro"
      >
        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + innerH * t;
          const labelVal = Math.round(maxHp * (1 - t));
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y + 3}
                fill="rgba(238,240,243,0.48)"
                fontSize="9"
                textAnchor="end"
                fontFamily="JetBrains Mono, monospace"
              >
                {labelVal}
              </text>
            </g>
          );
        })}

        {/* RPM X-axis labels */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const idx = Math.round(t * (curve.length - 1));
          const rpmK = (curve[idx].rpm / 1000).toFixed(1);
          return (
            <text
              key={t}
              x={padL + t * innerW}
              y={height - 8}
              fill="rgba(238,240,243,0.48)"
              fontSize="9"
              textAnchor="middle"
              fontFamily="JetBrains Mono, monospace"
            >
              {rpmK}k
            </text>
          );
        })}

        {/* Base stock HP dashed line */}
        <path
          d={baseHpPath}
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {/* Torque curve */}
        <path
          d={tqPath}
          fill="none"
          stroke="#5ba4cf"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Tuned HP curve */}
        <path
          d={hpPath}
          fill="none"
          stroke="#e59a2b"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Live sweep needle during dyno run */}
        {needleX !== null && (
          <g>
            <line
              x1={needleX}
              y1={padT}
              x2={needleX}
              y2={padT + innerH}
              stroke="#ef4444"
              strokeWidth="2"
            />
            <circle cx={needleX} cy={padT + 4} r="3.5" fill="#ef4444" />
          </g>
        )}
      </svg>

      <div className="flex items-center gap-4 text-[11px] text-[#a6adb8] px-1 pt-0.5">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-[2px] bg-[#e59a2b] inline-block" />
          Potência (CV)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-[2px] bg-[#5ba4cf] inline-block" />
          Torque (kgfm)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-[2px] border-t border-dashed border-white/40 inline-block" />
          Original
        </span>
      </div>
    </div>
  );
}
