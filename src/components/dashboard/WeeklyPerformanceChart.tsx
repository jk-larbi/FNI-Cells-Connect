import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';

interface ChartDataPoint {
  week: string;
  attendance: number;
  visitors: number;
  soulsWon: number;
}

interface WeeklyPerformanceChartProps {
  data: ChartDataPoint[];
  title?: string;
}

export const WeeklyPerformanceChart: React.FC<WeeklyPerformanceChartProps> = ({
  data,
  title = 'Weekly Attendance & Visitors Trend',
}) => {
  const hasData = data.some(d => d.attendance > 0 || d.visitors > 0);

  return (
    <div className="fni-data-chart fni-weekly-chart w-full h-72 flex flex-col justify-between">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          {title}
        </h4>
        <div className="fni-chart-legend flex items-center gap-3 text-xs">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="w-3 h-3 rounded-xs bg-[#0B1B3D]" /> Attendance
          </span>
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="w-3 h-3 rounded-xs bg-[#C59B27]" /> Visitors
          </span>
        </div>
      </div>

      {!hasData ? (
        <div className="flex-1 flex flex-col items-center justify-center fni-chart-empty border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 p-6 text-center">
          <span className="fni-chart-empty-title text-xs font-bold text-navy-950">Awaiting Weekly Returns</span>
          <p className="fni-chart-empty-copy text-[11px] text-slate-400 mt-1">
            Real turnout curves will plot here dynamically as reports are submitted.
          </p>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height="85%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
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
                boxShadow: 'var(--fni-chart-tooltip-shadow)',
              }}
              cursor={{ fill: 'var(--fni-chart-cursor)' }}
            />
            <Bar dataKey="attendance" name="Attendance" fill="var(--fni-chart-blue)" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive animationDuration={900} animationEasing="ease-out" />
            <Bar dataKey="visitors" name="Visitors" fill="var(--fni-chart-gold)" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive animationDuration={900} animationEasing="ease-out" />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
};
