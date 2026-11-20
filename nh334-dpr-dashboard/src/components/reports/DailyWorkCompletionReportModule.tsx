import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ReportPreviewCanvas } from './ReportPreviewCanvas';
import { exportDailyReportToExcel } from './reportExcelExport';
import { triggerReportPrint, downloadReportAsPdf } from './reportPdfExport';
import {
  FileText,
  Calendar,
  Layers,
  Compass,
  Eye,
  FileSpreadsheet,
  Printer,
  FileDown,
  CheckCircle2,
  Scale,
  TrendingUp,
  ClipboardList,
  Camera,
  ChevronDown,
  Filter,
  AlertCircle,
  Loader2,
  Check,
} from 'lucide-react';

// Format YYYY-MM-DD or DD.MM.YYYY into "14-Nov-2026"
export function formatReportDateString(dateStr: string): string {
  if (!dateStr) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  
  if (dateStr.includes('-')) {
    // ISO format YYYY-MM-DD
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const year = parts[0];
      const monthIdx = parseInt(parts[1], 10) - 1;
      const day = parts[2].padStart(2, '0');
      if (monthIdx >= 0 && monthIdx < 12) {
        return `${day}-${months[monthIdx]}-${year}`;
      }
    }
  } else if (dateStr.includes('.')) {
    // DMY format DD.MM.YYYY
    const parts = dateStr.split('.');
    if (parts.length === 3) {
      const day = parts[0].padStart(2, '0');
      const monthIdx = parseInt(parts[1], 10) - 1;
      const year = parts[2];
      if (monthIdx >= 0 && monthIdx < 12) {
        return `${day}-${months[monthIdx]}-${year}`;
      }
    }
  }
  return dateStr;
}

export const DailyWorkCompletionReportModule: React.FC = () => {
  const { apiFetch } = useAuth();
  const { isLight } = useTheme();

  // Available dates loaded from backend
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(''); // ISO format e.g. "2026-11-19"
  const [isDatePickerOpen, setIsDatePickerOpen] = useState<boolean>(false);

  // Filters
  const [activityFilter, setActivityFilter] = useState<string>('ALL');
  const [sideFilter, setSideFilter] = useState<string>('ALL');
  const [laneFilter, setLaneFilter] = useState<string>('ALL');

  // Live entries & photos
  const [entries, setEntries] = useState<any[]>([]);
  const [photosMap, setPhotosMap] = useState<Record<string, { photos: any[]; verification: any }>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Selected entry for the 2-page report canvas preview
  const [selectedEntryIndex, setSelectedEntryIndex] = useState<number>(0);
  const [isPreviewVisible, setIsPreviewVisible] = useState<boolean>(true);

  // Fetch available dates on mount
  useEffect(() => {
    let isCancelled = false;
    apiFetch('/api/work-entries/dates')
      .then((res) => {
        if (!isCancelled && res?.data && Array.isArray(res.data) && res.data.length > 0) {
          setAvailableDates(res.data);
          // Default to the latest date
          setSelectedDate(res.data[0]);
        } else if (!isCancelled) {
          // Fallback date
          setSelectedDate('2026-11-19');
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.warn('[ReportsModule] Could not load available dates:', err);
          setSelectedDate('2026-11-19');
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [apiFetch]);

  // Fetch entries and photos for selected date
  const loadDateData = useCallback(async () => {
    if (!selectedDate) return;
    setIsLoading(true);
    setError(null);

    try {
      const res = await apiFetch(`/api/work-entries?workDate=${selectedDate}&limit=100`);
      const fetchedEntries = Array.isArray(res?.data) ? res.data : [];
      setEntries(fetchedEntries);
      setSelectedEntryIndex(0);

      // Fetch photos for each entry
      const pPromises = fetchedEntries.map(async (e: any) => {
        try {
          const pRes = await apiFetch(`/api/work-entries/${e._id || e.id}/photos`);
          return {
            entryId: e._id || e.id,
            photos: pRes?.data?.photos || [],
            verification: pRes?.data?.verificationStatus || null,
          };
        } catch {
          return { entryId: e._id || e.id, photos: [], verification: null };
        }
      });

      const pResults = await Promise.all(pPromises);
      const pMap: Record<string, any> = {};
      pResults.forEach((r) => {
        pMap[r.entryId] = { photos: r.photos, verification: r.verification };
      });
      setPhotosMap(pMap);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch work records for the selected date.');
    } finally {
      setIsLoading(false);
    }
  }, [apiFetch, selectedDate]);

  useEffect(() => {
    loadDateData();
  }, [loadDateData]);

  // Filter entries based on active filters
  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (e.isDeleted) return false;
      if (activityFilter !== 'ALL') {
        const actName = String(e.activityName || e.activity || '').toLowerCase();
        if (!actName.includes(activityFilter.toLowerCase())) return false;
      }
      if (sideFilter !== 'ALL' && e.side !== sideFilter) {
        return false;
      }
      if (laneFilter !== 'ALL') {
        if (laneFilter === 'F/L' && e.lane !== 'F/L') return false;
        if (laneFilter === 'S/L' && e.lane !== 'S/L') return false;
        if (laneFilter === 'BOTH' && e.lane !== 'F/L & S/L') return false;
      }
      return true;
    });
  }, [entries, activityFilter, sideFilter, laneFilter]);

  // Activity-wise Progress Breakdown (Strict unit isolation)
  const activityBreakdown = useMemo(() => {
    const map: Record<string, {
      activityName: string;
      unit: string;
      plannedQty: number;
      actualAchievedQty: number;
      balanceQty: number;
      completionPct: number;
      status: string;
    }> = {};

    filteredEntries.forEach((e) => {
      const act = e.activityName || e.activity || 'Unknown';
      const u = e.unit || 'Sqm';
      const key = `${act}_${u}`;

      if (!map[key]) {
        map[key] = {
          activityName: act,
          unit: u,
          plannedQty: 0,
          actualAchievedQty: 0,
          balanceQty: 0,
          completionPct: 0,
          status: 'Planned',
        };
      }

      const pQty = e.plannedQty ?? e.calculatedQty ?? 0;
      const aQty = e.actualAchievedQty ?? e.achievedToday ?? 0;

      map[key].plannedQty += pQty;
      map[key].actualAchievedQty += aQty;
    });

    return Object.values(map).map((item) => {
      const bal = Math.max(0, item.plannedQty - item.actualAchievedQty);
      const pct = item.plannedQty > 0 ? (item.actualAchievedQty / item.plannedQty) * 100 : 0;
      let status = 'Planned';
      if (pct >= 100 || (item.actualAchievedQty >= item.plannedQty && item.plannedQty > 0)) {
        status = 'Completed';
      } else if (item.actualAchievedQty > 0) {
        status = 'Partially Completed';
      }
      return {
        ...item,
        balanceQty: bal,
        completionPct: pct,
        status,
      };
    });
  }, [filteredEntries]);

  // Overall KPIs for the selected date & filters
  const kpis = useMemo(() => {
    let dailyPlanned = 0;
    let actualAchieved = 0;
    let totalPhotos = 0;

    filteredEntries.forEach((e) => {
      dailyPlanned += (e.plannedQty ?? e.calculatedQty ?? 0);
      actualAchieved += (e.actualAchievedQty ?? e.achievedToday ?? 0);
      const ePhotos = photosMap[e._id || e.id]?.photos || [];
      totalPhotos += ePhotos.length;
    });

    const balance = Math.max(0, dailyPlanned - actualAchieved);
    const completionPct = dailyPlanned > 0 ? (actualAchieved / dailyPlanned) * 100 : 0;

    // Primary unit representation
    const primaryUnit = filteredEntries[0]?.unit || 'Sqm';

    return {
      dailyPlanned,
      actualAchieved,
      balance,
      completionPct,
      totalEntries: filteredEntries.length,
      totalPhotos,
      primaryUnit,
    };
  }, [filteredEntries, photosMap]);

  // Current active entry for report preview
  const currentPreviewEntry = filteredEntries[selectedEntryIndex] || filteredEntries[0] || null;
  const currentEntryPhotos = currentPreviewEntry ? (photosMap[currentPreviewEntry._id || currentPreviewEntry.id]?.photos || []) : [];

  // Formatted date for header
  const formattedSelectedDate = formatReportDateString(selectedDate);

  // Handle Excel Export
  const handleExportExcel = () => {
    exportDailyReportToExcel({
      reportDate: formattedSelectedDate,
      projectInfo: {
        projectName: 'Muzaffarnagar – Haridwar Section',
        highway: 'NH-334',
        corridor: 'KM 130+560 – KM 206+220 (75.660 km)',
        contractor: 'ABC Infratech Pvt. Ltd.',
      },
      filterSummary: {
        activity: activityFilter,
        side: sideFilter,
        lane: laneFilter,
      },
      kpis,
      activityBreakdown,
      entries: filteredEntries,
      photosMap,
    });
  };

  return (
    <div className="daily-reports-module space-y-6 animate-fade-in">
      {/* =========================================================================
          TOP CONTROLS & HEADER
      ========================================================================== */}
      <div className={`p-5 rounded-2xl border ${
        isLight ? 'bg-white border-slate-200 shadow-sm' : 'bg-[#0B121E] border-white/10 shadow-xl'
      }`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Title and Module Identity */}
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h1 className={`text-xl font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                Daily Work Completion Report
              </h1>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Muzaffarnagar – Haridwar Section | NH-334
              </p>
            </div>
          </div>

          {/* Controls: Date Picker, Filters, Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Single Date Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsDatePickerOpen(!isDatePickerOpen)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-[#141E2F] border-white/15 text-white hover:border-emerald-500/50'
                }`}
              >
                <Calendar className="w-4 h-4 text-emerald-400" />
                <div className="text-left">
                  <div className="font-bold">{formattedSelectedDate || 'Select Date'}</div>
                  <div className="text-[9px] text-slate-400 font-normal leading-none">Single Day Report</div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-1" />
              </button>

              {/* Date Dropdown Popover */}
              {isDatePickerOpen && (
                <div className={`absolute top-full left-0 mt-1.5 w-60 p-2 rounded-xl border shadow-2xl z-50 ${
                  isLight ? 'bg-white border-slate-200' : 'bg-[#0E1726] border-white/15 text-white'
                }`}>
                  <div className="text-[11px] font-bold uppercase tracking-wider px-2 py-1 text-slate-400">
                    Available Report Dates
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1 mt-1">
                    {availableDates.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setSelectedDate(d);
                          setIsDatePickerOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium text-left transition-colors ${
                          selectedDate === d
                            ? 'bg-emerald-600 text-white font-bold'
                            : isLight
                            ? 'hover:bg-slate-100 text-slate-700'
                            : 'hover:bg-white/5 text-slate-300'
                        }`}
                      >
                        <span>{formatReportDateString(d)}</span>
                        {selectedDate === d && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>

                  {/* Manual Date Input Fallback */}
                  <div className="border-t border-white/10 mt-2 pt-2">
                    <label className="text-[10px] text-slate-400 block mb-1">Pick Any Date:</label>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => {
                        setSelectedDate(e.target.value);
                        setIsDatePickerOpen(false);
                      }}
                      className={`w-full text-xs p-1.5 rounded border ${
                        isLight ? 'bg-slate-50 border-slate-300' : 'bg-slate-900 border-white/20 text-white'
                      }`}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Filter: Activity */}
            <select
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              className={`text-xs font-semibold px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-800'
                  : 'bg-[#141E2F] border-white/15 text-white focus:border-emerald-500'
              }`}
            >
              <option value="ALL">All Activities</option>
              <option value="Milling">Milling</option>
              <option value="Tack Coat">Tack Coat</option>
              <option value="DBM">DBM</option>
              <option value="BC">BC</option>
              <option value="Road Marking">Road Marking</option>
              <option value="Road Studs">Road Studs</option>
              <option value="Earthen Shoulder">Earthen Shoulder</option>
            </select>

            {/* Filter: Side */}
            <select
              value={sideFilter}
              onChange={(e) => setSideFilter(e.target.value)}
              className={`text-xs font-semibold px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-800'
                  : 'bg-[#141E2F] border-white/15 text-white focus:border-emerald-500'
              }`}
            >
              <option value="ALL">All Sides</option>
              <option value="LHS">LHS (Left Hand)</option>
              <option value="RHS">RHS (Right Hand)</option>
            </select>

            {/* Filter: Lane */}
            <select
              value={laneFilter}
              onChange={(e) => setLaneFilter(e.target.value)}
              className={`text-xs font-semibold px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-800'
                  : 'bg-[#141E2F] border-white/15 text-white focus:border-emerald-500'
              }`}
            >
              <option value="ALL">All Lanes</option>
              <option value="F/L">Fast Lane (F/L)</option>
              <option value="S/L">Slow Lane (S/L)</option>
              <option value="BOTH">Both Lanes</option>
            </select>

            {/* Action 1: Preview Report */}
            <button
              type="button"
              onClick={() => setIsPreviewVisible(!isPreviewVisible)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#00A86B] hover:bg-[#00925d] text-white shadow-md shadow-emerald-900/30 transition-all cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>Preview Report</span>
            </button>

            {/* Action 2: Download PDF */}
            <button
              type="button"
              onClick={downloadReportAsPdf}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                isLight
                  ? 'bg-white border-slate-300 text-red-600 hover:bg-slate-50'
                  : 'bg-[#141E2F] border-white/15 text-red-400 hover:border-red-500/50'
              }`}
            >
              <FileDown className="w-4 h-4 text-red-500" />
              <span>Download PDF</span>
            </button>

            {/* Action 3: Download Excel */}
            <button
              type="button"
              onClick={handleExportExcel}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                isLight
                  ? 'bg-white border-slate-300 text-emerald-700 hover:bg-slate-50'
                  : 'bg-[#141E2F] border-white/15 text-emerald-400 hover:border-emerald-500/50'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
              <span>Download Excel</span>
            </button>

            {/* Action 4: Print */}
            <button
              type="button"
              onClick={triggerReportPrint}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'bg-[#141E2F] border-white/15 text-slate-300 hover:border-white/30'
              }`}
            >
              <Printer className="w-4 h-4 text-slate-400" />
              <span>Print</span>
            </button>
          </div>
        </div>
      </div>

      {/* =========================================================================
          6 PROMINENT DAILY KPI SUMMARY CARDS
      ========================================================================== */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* Card 1: Daily Planned */}
        <div className={`p-4 rounded-xl border flex items-center gap-3 transition-all ${
          isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#0B121E] border-white/10'
        }`}>
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Daily Planned
            </div>
            <div className={`text-base font-extrabold truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {kpis.dailyPlanned.toLocaleString('en-IN')} <span className="text-xs font-semibold text-emerald-500">{kpis.primaryUnit}</span>
            </div>
            <div className="text-[10px] text-slate-500 truncate">From saved entries</div>
          </div>
        </div>

        {/* Card 2: Actual Achieved */}
        <div className={`p-4 rounded-xl border flex items-center gap-3 transition-all ${
          isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#0B121E] border-white/10'
        }`}>
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Actual Achieved
            </div>
            <div className={`text-base font-extrabold truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {kpis.actualAchieved.toLocaleString('en-IN')} <span className="text-xs font-semibold text-emerald-500">{kpis.primaryUnit}</span>
            </div>
            <div className="text-[10px] text-slate-500 truncate">From saved entries</div>
          </div>
        </div>

        {/* Card 3: Balance */}
        <div className={`p-4 rounded-xl border flex items-center gap-3 transition-all ${
          isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#0B121E] border-white/10'
        }`}>
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Balance
            </div>
            <div className={`text-base font-extrabold truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {kpis.balance.toLocaleString('en-IN')} <span className="text-xs font-semibold text-emerald-500">{kpis.primaryUnit}</span>
            </div>
            <div className="text-[10px] text-slate-500 truncate">From saved entries</div>
          </div>
        </div>

        {/* Card 4: Completion % */}
        <div className={`p-4 rounded-xl border flex items-center gap-3 transition-all ${
          isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#0B121E] border-white/10'
        }`}>
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Completion %
            </div>
            <div className={`text-base font-extrabold truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {kpis.completionPct.toFixed(1)}%
            </div>
            <div className="text-[10px] text-slate-500 truncate">From saved entries</div>
          </div>
        </div>

        {/* Card 5: Work Entries */}
        <div className={`p-4 rounded-xl border flex items-center gap-3 transition-all ${
          isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#0B121E] border-white/10'
        }`}>
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Work Entries
            </div>
            <div className={`text-base font-extrabold truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {kpis.totalEntries} <span className="text-xs font-normal text-slate-400">Entries</span>
            </div>
            <div className="text-[10px] text-slate-500 truncate">From saved entries</div>
          </div>
        </div>

        {/* Card 6: Photo Evidence */}
        <div className={`p-4 rounded-xl border flex items-center gap-3 transition-all ${
          isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#0B121E] border-white/10'
        }`}>
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <Camera className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Photo Evidence
            </div>
            <div className={`text-base font-extrabold truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {kpis.totalPhotos} <span className="text-xs font-normal text-slate-400">Photos</span>
            </div>
            <div className="text-[10px] text-slate-500 truncate">From saved entries</div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          ACTIVITY-WISE PROGRESS TABLE (ZERO UNIT CONTAMINATION)
      ========================================================================== */}
      {activityBreakdown.length > 0 && (
        <div className={`p-5 rounded-2xl border ${
          isLight ? 'bg-white border-slate-200 shadow-sm' : 'bg-[#0B121E] border-white/10'
        }`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              <h2 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                Activity-Wise Planned vs Actual Progress
              </h2>
            </div>
            <span className="text-xs text-slate-400">{filteredEntries.length} records on {formattedSelectedDate}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className={`border-b ${isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-[#141E2F] border-white/10 text-slate-300'}`}>
                  <th className="p-3 font-bold">Activity</th>
                  <th className="p-3 font-bold">Unit</th>
                  <th className="p-3 font-bold text-right">Daily Planned</th>
                  <th className="p-3 font-bold text-right">Actual Achieved</th>
                  <th className="p-3 font-bold text-right">Balance</th>
                  <th className="p-3 font-bold text-center">Completion %</th>
                  <th className="p-3 font-bold text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activityBreakdown.map((row) => (
                  <tr key={`${row.activityName}_${row.unit}`} className={`hover:bg-emerald-500/5 transition-colors ${
                    isLight ? 'text-slate-800' : 'text-slate-200'
                  }`}>
                    <td className="p-3 font-extrabold text-emerald-400">{row.activityName}</td>
                    <td className="p-3 font-semibold text-slate-400">{row.unit}</td>
                    <td className="p-3 text-right font-bold">{row.plannedQty.toLocaleString('en-IN')}</td>
                    <td className="p-3 text-right font-bold text-emerald-500">{row.actualAchievedQty.toLocaleString('en-IN')}</td>
                    <td className="p-3 text-right font-semibold text-amber-500">{row.balanceQty.toLocaleString('en-IN')}</td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-16 h-2 bg-slate-700 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full"
                            style={{ width: `${Math.min(100, row.completionPct)}%` }}
                          />
                        </div>
                        <span className="font-bold text-[11px]">{row.completionPct.toFixed(1)}%</span>
                      </div>
                    </td>
                    <td className="p-3 text-center">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        row.status === 'Completed'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : row.status === 'Partially Completed'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-slate-500/20 text-slate-400 border border-slate-500/30'
                      }`}>
                        {row.status === 'Completed' && <CheckCircle2 className="w-3 h-3" />}
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =========================================================================
          MULTI-ENTRY SWITCHER (When >1 work entry on that date)
      ========================================================================== */}
      {filteredEntries.length > 1 && (
        <div className={`p-4 rounded-xl border flex items-center justify-between gap-4 ${
          isLight ? 'bg-white border-slate-200' : 'bg-[#0B121E] border-white/10'
        }`}>
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-bold">Select Work Entry for 2-Page Completion Report:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {filteredEntries.map((e, idx) => (
              <button
                key={e._id || e.id || idx}
                type="button"
                onClick={() => setSelectedEntryIndex(idx)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  selectedEntryIndex === idx
                    ? 'bg-emerald-600 text-white shadow-md'
                    : isLight
                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    : 'bg-[#141E2F] text-slate-300 hover:bg-white/10'
                }`}
              >
                Entry {idx + 1}: {e.activityName || 'Activity'} ({e.side} {e.lane})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          REPORT PREVIEW CANVAS (TWO-PAGE GREEN & WHITE REPORT)
      ========================================================================== */}
      {isLoading ? (
        <div className="p-16 flex flex-col items-center justify-center text-slate-400 space-y-3 bg-[#0B121E]/50 rounded-2xl border border-white/10">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
          <p className="text-sm font-semibold">Generating Daily Work Completion Report...</p>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="p-16 text-center bg-[#0B121E]/50 rounded-2xl border border-white/10 space-y-3">
          <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
          <h3 className="text-base font-bold text-white">No Work Records Found for {formattedSelectedDate}</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Team leads have not submitted planned or actual highway maintenance entries for this date. Please select another date from the available dates dropdown above.
          </p>
        </div>
      ) : isPreviewVisible && (
        <div className="report-print-container">
          <div className="flex items-center justify-between mb-2 px-2 print:hidden">
            <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-emerald-400" />
              Interactive Report Preview (A4 Page 1 & Page 2)
            </span>
            <div className="text-[11px] text-slate-500">
              Showing Entry {selectedEntryIndex + 1} of {filteredEntries.length}
            </div>
          </div>

          <ReportPreviewCanvas
            entry={currentPreviewEntry}
            dateStr={formattedSelectedDate}
            photos={currentEntryPhotos}
            pageIndex={1}
            totalPages={2}
          />
        </div>
      )}
    </div>
  );
};
