import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';

interface ChartDataPoint {
  week: string;
  soulsWon: number;
}

interface SoulsWonChartProps {
  data: ChartDataPoint[];
  title?: string;
}

export const SoulsWonChart: React.FC<SoulsWonChartProps> = ({
  data,
  title = 'Souls Won Across Cycles',
}) => {
  const hasData = data.some(d => d.soulsWon > 0);
  const gradientId = `soulsGradient-${React.useId().replace(/:/g, '')}`;

  return (
    <div className="fni-data-chart fni-souls-chart w-full h-72 flex flex-col justify-between">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          {title}
        </h4>
        <div className="fni-chart-legend flex items-center gap-2 text-xs">
          <span className="fni-chart-legend-dot fni-chart-gold" /> Conversions Recorded
        </div>
      </div>

      {!hasData ? (
        <div className="flex-1 flex flex-col items-center justify-center fni-chart-empty border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 p-6 text-center">
          <span className="fni-chart-empty-title text-xs font-bold text-navy-950">Awaiting Evangelism Returns</span>
          <p className="fni-chart-empty-copy text-[11px] text-slate-400 mt-1">
            Real salvation harvest curves will plot dynamically as cell leaders submit soul counts.
          </p>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height="85%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--fni-chart-gold)" stopOpacity={0.4} />
                <stop offset="95%" stopColor="var(--fni-chart-gold)" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--fni-chart-grid)" />
            <XAxis
              dataKey="week"
              tick={{ fill: 'var(--fni-chart-axis)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--fni-chart-axis-line)' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: 'var(--fni-chart-axis)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--fni-chart-tooltip-bg)',
                borderRadius: '8px',
                border: '1px solid var(--fni-chart-tooltip-border)',
                color: 'var(--fni-chart-tooltip-text)',
                fontSize: '12px',
              }}
            />
            <Area
              type="monotone"
              dataKey="soulsWon"
              name="Souls Won"
              stroke="var(--fni-chart-gold)"
              strokeWidth={2.5}
              fillOpacity={1}
              fill={`url(#${gradientId})`}
              isAnimationActive
              animationDuration={1100}
              animationEasing="ease-out"
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
};
