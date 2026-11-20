import React from 'react';

interface ReportChainageDiagramProps {
  fromText: string;
  toText: string;
  lengthM: number;
  className?: string;
}

export const ReportChainageDiagram: React.FC<ReportChainageDiagramProps> = ({
  fromText,
  toText,
  lengthM,
  className = '',
}) => {
  return (
    <div className={`w-full py-2 px-3 bg-white rounded-lg border border-emerald-100 ${className}`}>
      <div className="flex items-center justify-between gap-4">
        {/* Start Pin Box */}
        <div className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-300 rounded-md shadow-xs">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-600 ring-2 ring-emerald-200" />
          <div className="text-left">
            <div className="text-[10px] uppercase font-bold text-emerald-800 tracking-wider">Start Chainage</div>
            <div className="text-xs font-black text-slate-800">{fromText.startsWith('Ch.') ? fromText : `Ch. ${fromText}`}</div>
          </div>
        </div>

        {/* Highway Corridor Line Visualizer */}
        <div className="flex-1 relative flex items-center justify-center my-1">
          {/* Outer asphalt track bar */}
          <div className="w-full h-3 bg-slate-200 rounded-full relative overflow-hidden flex items-center shadow-inner">
            {/* Green progress/work fill */}
            <div className="w-full h-full bg-emerald-500 rounded-full flex items-center justify-around px-2">
              {/* White lane dash marks */}
              <div className="w-4 h-0.5 bg-white/70 rounded" />
              <div className="w-4 h-0.5 bg-white/70 rounded" />
              <div className="w-4 h-0.5 bg-white/70 rounded" />
              <div className="w-4 h-0.5 bg-white/70 rounded" />
              <div className="w-4 h-0.5 bg-white/70 rounded" />
            </div>
          </div>

          {/* Center Pill: Length in Metres */}
          <div className="absolute top-1/2 -translate-y-1/2 px-3 py-0.5 bg-white border-2 border-emerald-600 rounded-full shadow-sm flex items-center gap-1 z-10">
            <span className="text-[11px] font-extrabold text-emerald-800 whitespace-nowrap">
              Length: {lengthM.toLocaleString('en-IN')} m
            </span>
          </div>
        </div>

        {/* End Pin Box */}
        <div className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-300 rounded-md shadow-xs">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-600 ring-2 ring-emerald-200" />
          <div className="text-right">
            <div className="text-[10px] uppercase font-bold text-emerald-800 tracking-wider">End Chainage</div>
            <div className="text-xs font-black text-slate-800">{toText.startsWith('Ch.') ? toText : `Ch. ${toText}`}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
