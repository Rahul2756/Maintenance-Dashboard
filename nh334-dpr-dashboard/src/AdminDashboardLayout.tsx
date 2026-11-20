import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ActualDPRRow,
  PlannedRecord,
  DPRMetadata,
  QCTestLogItem,
  KPIAggregates,
  DailyProgressComparison,
  ProjectBaseline,
  ScheduleMilestones,
  SectionQuantityScope,
  ConsolidatedQuantityScope,
  CumulativeAchievedQuantities
} from './types/dpr';
import {
  loadDashboardData,
  computeBOQProgressMetrics,
  dmyToIso,
  DEFAULT_PROJECT_BASELINE,
  DEFAULT_SCHEDULE_MILESTONES,
  DEFAULT_SECTION_SCOPES,
  DEFAULT_CONSOLIDATED_SCOPE,
  DEFAULT_CUMULATIVE_ACHIEVED,
  getPhasedTargetForDate,
  getPhasedMillingTargetForDate,
  StretchWiseTemplateRow,
  loadWorkProgramDailyPlanned,
  type DailyPlannedTargetsByActivity
} from './utils/excelParser';
import { DEFAULT_DAILY_PLANNED_TARGETS } from './utils/dailyPlannedTargetsData';
import {
  StateFilter,
  STATE_BOUNDARIES,
  filterAndSplitRowsByState,
  filterAndSplitPlannedRecordsByState,
  filterBaselineByState,
  filterDailyPlannedTargetsByState
} from './utils/stateFilterUtils';
import {
  FilterProvider,
  useFilters,
  rowMatchesGlobalFilter
} from './context/FilterContext';
import { HeaderFilterBar } from './components/dashboard/HeaderFilterBar';
import { TopHeader } from './components/layout/TopHeader';
import { KPICards } from './components/dashboard/KPICards';
import { LinearKPICards } from './components/dashboard/LinearKPICards';
import { StretchWiseSummaryModule } from './components/dashboard/StretchWiseSummaryModule';
import { PlannedVsActualChart } from './components/dashboard/PlannedVsActualChart';
import { SCurveForecastChart } from './components/dashboard/SCurveForecastChart';
import { SCurveActualChart } from './components/dashboard/SCurveActualChart';
import { ActivityCompletionBalance } from './components/dashboard/ActivityCompletionBalance';
import { LHSRHSProgressComparison } from './components/dashboard/LHSRHSProgressComparison';
import { LinearChainageStrip } from './components/dashboard/LinearChainageStrip';
import { Highway3DDigitalTwin } from './components/dashboard/Highway3DDigitalTwin';
import { GeographicalGISModule } from './components/gis/GeographicalGISModule';
import { StripChartDataset } from './types/stripChart';
import { fetchOrLoadStripChartDataset } from './utils/stripChartExcelParser';
import { DPRDataTable } from './components/dashboard/DPRDataTable';
import { DailyQuickInsight } from './components/dashboard/DailyQuickInsight';
import { ProjectOverviewModule } from './components/dashboard/ProjectOverviewModule';
import { FileUploadModal } from './components/ui/FileUploadModal';
import { QCRegisterModal } from './components/dashboard/QCRegisterModal';
import { ExecutiveSummaryModal } from './components/dashboard/ExecutiveSummaryModal';
import {
  loadAllStoredData,
  UploadMetadata,
  StoredPlannedData,
  StoredActualData
} from './utils/storage';
import { Loader2, CheckCircle2, Layers, BarChart3, Compass, FileSpreadsheet, Calendar, Sparkles } from 'lucide-react';
import { ModuleSeparator } from './components/dashboard/ModuleSeparator';
import { DailyWorkEntryModal } from './components/field/DailyWorkEntryModal';
import { FieldWorkEntriesModule } from './components/field/FieldWorkEntriesModule';
import { DailyWorkCompletionReportModule } from './components/reports/DailyWorkCompletionReportModule';
import { useAuth } from './context/AuthContext';
import { AdminPhotoViewerModal } from './components/dashboard/AdminPhotoViewerModal';
import { DailyTargetVsActualEvidence } from './components/dashboard/DailyTargetVsActualEvidence';
import {
  transformWorkEntryToActualDPRRow,
  reconcileUnifiedActualRows,
  BackendWorkEntry
} from './services/teamLeadAdapter';

// Control visibility of the S-Curve completion forecast visual (Set to true to show again)
const SHOW_FORECAST_VISUAL = true;

export function AdminDashboardLayout() {
  const {
    filters,
    setDateRange,
    setFullDateBounds,
    activeModule,
    setActiveModule,
    setSelectedSingleDate,
    setSelectedActivities,
    selectAllActivities,
    toggleActivity
  } = useFilters();

  const { apiFetch } = useAuth();

  // Excel DPR execution rows
  const [excelActualRows, setExcelActualRows] = useState<ActualDPRRow[]>([]);
  // Live Team Lead field submissions
  const [teamLeadRows, setTeamLeadRows] = useState<ActualDPRRow[]>([]);

  // Reconciled unified actual rows combining Excel DPR baseline actuals and live Team Lead submissions
  const actualRows = useMemo(() => {
    return reconcileUnifiedActualRows(excelActualRows, teamLeadRows);
  }, [excelActualRows, teamLeadRows]);

  // Admin Photo Proof Viewer Modal State
  const [photoViewerRow, setPhotoViewerRow] = useState<ActualDPRRow | null>(null);
  const [isPhotoViewerOpen, setIsPhotoViewerOpen] = useState<boolean>(false);

  const handleOpenPhotoViewer = useCallback((row: ActualDPRRow) => {
    setPhotoViewerRow(row);
    setIsPhotoViewerOpen(true);
  }, []);

  const handleClosePhotoViewer = useCallback(() => {
    setIsPhotoViewerOpen(false);
    setPhotoViewerRow(null);
  }, []);

  // Fetch live Team Lead submissions from MongoDB API
  const fetchLiveTeamLeadEntries = useCallback(async () => {
    try {
      const res = await apiFetch('/api/work-entries?limit=500');
      if (res && res.data && Array.isArray(res.data)) {
        const entries: BackendWorkEntry[] = res.data;
        const photoMap: Record<string, { count: number; isVerified: boolean }> = {};

        await Promise.all(
          entries.map(async (entry) => {
            try {
              const pRes = await apiFetch('/api/work-entries/' + entry._id + '/photos');
              if (pRes && pRes.data) {
                const uploadedPhotos = (pRes.data.photos || []).filter(
                  (p: any) => p.uploadStatus === 'UPLOADED'
                );
                const isVer = pRes.data.verificationStatus?.isVerified || false;
                photoMap[entry._id] = { count: uploadedPhotos.length, isVerified: isVer };
              }
            } catch {
              photoMap[entry._id] = { count: 0, isVerified: false };
            }
          })
        );

        const transformed = entries.map((e) =>
          transformWorkEntryToActualDPRRow(e, photoMap[e._id])
        );
        setTeamLeadRows(transformed);
      }
    } catch (err) {
      console.warn('[AdminDashboardLayout] Backend work entries fetch skipped or offline:', err);
    }
  }, [apiFetch]);
  const [plannedRecords, setPlannedRecords] = useState<PlannedRecord[]>([]);
  const [baseline, setBaseline] = useState<ProjectBaseline>(DEFAULT_PROJECT_BASELINE);
  const [metadata, setMetadata] = useState<DPRMetadata>({
    projectName: 'Muzaffarnagar - Haridwar Section, NH-334 (KM 130+560 TO KM 206+220)',
    contractor: 'M/s Atcons India Limited',
    concessionaire: 'NHIT Southern Projects private limited',
    pm: 'National Highways InvIT Project Managers Pvt. Ltd.',
    pmc: 'Cube Highways Technologies Pvt Ltd',
    independentEngineer: 'Chaitanya Projects Consultancy Limited in Association with Mahamarg Infra Consultants Pvt. Ltd',
    dprNo: 20,
    reportDate: '01.11.2026',
    weather: 'Clear',
    shift: 'Day & Night / 24 hrs',
    workStartDate: '13.10.2026 (Planned)',
    targetCompletionDate: '20.11.2026'
  });
  const [milestones, setMilestones] = useState<ScheduleMilestones>(DEFAULT_SCHEDULE_MILESTONES);
  const [sectionScopes, setSectionScopes] = useState<SectionQuantityScope[]>(DEFAULT_SECTION_SCOPES);
  const [consolidatedScope, setConsolidatedScope] = useState<ConsolidatedQuantityScope>(DEFAULT_CONSOLIDATED_SCOPE);
  const [cumulativeAchieved, setCumulativeAchieved] = useState<CumulativeAchievedQuantities>(DEFAULT_CUMULATIVE_ACHIEVED);
  const [qcLogs, setQcLogs] = useState<QCTestLogItem[]>([]);
  const [dataSource, setDataSource] = useState<'live_excel' | 'fallback' | 'indexeddb'>('live_excel');
  const [dailyPlannedTargets, setDailyPlannedTargets] = useState<Record<string, DailyPlannedTargetsByActivity>>(DEFAULT_DAILY_PLANNED_TARGETS);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [uploadMeta, setUploadMeta] = useState<UploadMetadata | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Set official page title
  useEffect(() => {
    document.title = 'Muzaffarnagar - Haridwar Section, NH-334 (KM 130+560 TO KM 206+220)';
  }, []);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Field Portal Integration States (Phase 8)
  const [currentView, setCurrentView] = useState<'dashboard' | 'field_submissions' | 'reports'>('dashboard');
  const [isWorkEntryModalOpen, setIsWorkEntryModalOpen] = useState<boolean>(false);
  const [selectedEntryIdForPhotos, setSelectedEntryIdForPhotos] = useState<string | null>(null);
  const [refreshFieldTrigger, setRefreshFieldTrigger] = useState<number>(0);

  // Selected row for cross-component highlighting
  const [selectedRow, setSelectedRow] = useState<ActualDPRRow | null>(null);
  const [selectedDailyWorkRecord, setSelectedDailyWorkRecord] = useState<ActualDPRRow | null>(null);

  // Direct GIS Navigation from Daily Quick Insight Timeline
  const handleNavigateFromTimelineToGIS = (row: ActualDPRRow) => {
    setSelectedDailyWorkRecord(row);
    setSelectedRow(row);
    const m = row.rawFromChainage || Math.round((row.fromChainage || 0) * 1000);
    setMapSelectedChainage(m);

    // Switch to Spatial module if not currently visible
    if (activeModule !== 'spatial' && activeModule !== 'all') {
      setActiveModule('spatial');
    }

    // Smooth scroll to GIS Map
    setTimeout(() => {
      const el = document.getElementById('module-spatial');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  };

  const handleBackToTimeline = () => {
    if (activeModule !== 'overview' && activeModule !== 'all') {
      setActiveModule('overview');
    }

    // Smooth scroll back to Daily Quick Insight Timeline
    setTimeout(() => {
      const el = document.getElementById('daily-quick-insight') || document.getElementById('module-overview');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  };

  // Two-way synchronization state between Strip Chart and GIS Map
  const [mapSelectedChainage, setMapSelectedChainage] = useState<number | null>(null);
  const [stripTargetChainage, setStripTargetChainage] = useState<number | null>(null);
  const [sharedStripDataset, setSharedStripDataset] = useState<StripChartDataset | null>(null);

  // Modals state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isQCOpen, setIsQCOpen] = useState(false);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);

  // Hydrate dashboard dynamically from final_sheet.xlsx (Single Source of Truth)
  const hydrateDashboard = async () => {
    setIsLoading(true);
    try {
      const defaultData = await loadDashboardData();
      setExcelActualRows(defaultData.actual);
      setPlannedRecords(defaultData.planned);
      setBaseline(defaultData.baseline);
      setSectionScopes(defaultData.sectionScopes);
      setConsolidatedScope(defaultData.consolidatedScope);
      setMetadata(defaultData.metadata);
      setQcLogs(defaultData.qcLogs);
      setMilestones(defaultData.milestones);
      setCumulativeAchieved(defaultData.cumulativeAchieved);
      setDataSource(defaultData.source);

      try {
        const wpTargets = await loadWorkProgramDailyPlanned();
        if (wpTargets && Object.keys(wpTargets).length > 0) {
          setDailyPlannedTargets(wpTargets);
        }
      } catch (wpErr) {
        console.warn('Could not load dynamic work program planned targets:', wpErr);
      }

      try {
        const stripData = await fetchOrLoadStripChartDataset();
        if (stripData) {
          setSharedStripDataset(stripData);
        }
      } catch (sErr) {
        console.warn('Could not load strip chart dataset in App:', sErr);
      }
    } catch (e) {
      console.error('Failed to load final_sheet.xlsx, checking stored data:', e);
      try {
        const { plannedData, actualData } = await loadAllStoredData();
        if (plannedData && actualData) {
          setPlannedRecords(plannedData.plannedRecords);
          setBaseline(plannedData.baseline);
          setExcelActualRows(actualData.actualRows);
          setMetadata(actualData.metadata);
          setQcLogs(actualData.qcLogs);
          setDataSource('indexeddb');
          return;
        }
      } catch { }
      const fallbackData = await loadDashboardData();
      setExcelActualRows(fallbackData.actual);
      setPlannedRecords(fallbackData.planned);
      setBaseline(fallbackData.baseline);
      setMetadata(fallbackData.metadata);
      setQcLogs(fallbackData.qcLogs);
      setDataSource('fallback');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePlannedUpdate = (data: StoredPlannedData) => {
    setPlannedRecords(data.plannedRecords);
    setBaseline(data.baseline);
    if (data.sectionScopes) setSectionScopes(data.sectionScopes);
    if (data.consolidatedScope) setConsolidatedScope(data.consolidatedScope);
    setDataSource('indexeddb');
    setUploadMeta(prev => ({
      ...prev,
      plannedFileName: data.filename || 'Revised Work program-R-1_05-11-2026.xlsx',
      plannedTimestamp: data.updatedAt,
      plannedRowCount: data.plannedRecords?.length
    }));
    showToast('Revised Work Program R1 baseline updated & persisted successfully', 'success');
  };

  const handleActualUpdate = (data: StoredActualData) => {
    setExcelActualRows(data.actualRows);
    setMetadata(data.metadata);
    setQcLogs(data.qcLogs);
    if (data.milestones) setMilestones(data.milestones);
    if (data.cumulativeAchieved) setCumulativeAchieved(data.cumulativeAchieved);
    setDataSource('indexeddb');
    setUploadMeta(prev => ({
      ...prev,
      actualFileName: data.filename || 'Major_Maintenance_DPR.xlsx',
      actualTimestamp: data.updatedAt,
      actualRowCount: data.actualRows?.length,
      reportDate: data.metadata?.reportDate
    }));
    showToast('Actual DPR execution updated & persisted successfully', 'success');
  };

  useEffect(() => {
    hydrateDashboard();
    fetchLiveTeamLeadEntries();
  }, [fetchLiveTeamLeadEntries]);

  useEffect(() => {
    fetchLiveTeamLeadEntries();
  }, [refreshFieldTrigger, fetchLiveTeamLeadEntries]);

  const handleReload = async () => {
    setIsLoading(true);
    try {
      const data = await loadDashboardData();
      setExcelActualRows(data.actual);
      fetchLiveTeamLeadEntries();
      setPlannedRecords(data.planned);
      setBaseline(data.baseline);
      setSectionScopes(data.sectionScopes);
      setConsolidatedScope(data.consolidatedScope);
      setMetadata(data.metadata);
      setQcLogs(data.qcLogs);
      setMilestones(data.milestones);
      setCumulativeAchieved(data.cumulativeAchieved);
      setDataSource(data.source);

      try {
        const wpTargets = await loadWorkProgramDailyPlanned();
        if (wpTargets && Object.keys(wpTargets).length > 0) {
          setDailyPlannedTargets(wpTargets);
        }
      } catch (wpErr) {
        console.warn('Could not reload work program targets:', wpErr);
      }

      showToast('Live Excel data synchronized', 'success');
    } catch (err) {
      console.error('Reload failed:', err);
      showToast('Failed to reload live Excel files', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Sorted unique dates present in actual DPR
  const availableDates = useMemo(() => {
    const dateSet = new Set<string>();
    actualRows.forEach(r => {
      if (r.date) dateSet.add(r.date);
    });
    return Array.from(dateSet).sort((a, b) => {
      const [ad, am, ay] = a.split('.').map(Number);
      const [bd, bm, by] = b.split('.').map(Number);
      return new Date(ay, am - 1, ad).getTime() - new Date(by, bm - 1, bd).getTime();
    });
  }, [actualRows]);

  // Initialize From Date -> To Date range cleanly to earliest..latest from Excel DPR data,
  // and revalidate/clamp if availableDates changes after an Excel upload.
  const hasInitializedDateRef = useRef(false);
  useEffect(() => {
    if (availableDates.length === 0) return;
    const earliest = availableDates[0];
    const latest = availableDates[availableDates.length - 1];
    setFullDateBounds({ start: earliest, end: latest });
    const earliestIso = dmyToIso(earliest);
    const latestIso = dmyToIso(latest);

    if (!hasInitializedDateRef.current) {
      hasInitializedDateRef.current = true;
      setDateRange({ start: earliest, end: latest });
      return;
    }

    const curStartIso = dmyToIso(filters.dateRange.start);
    const curEndIso = dmyToIso(filters.dateRange.end);
    const startInvalid = !curStartIso || curStartIso < earliestIso || curStartIso > latestIso;
    const endInvalid = !curEndIso || curEndIso < earliestIso || curEndIso > latestIso;

    if (filters.selectedSingleDate && !availableDates.includes(filters.selectedSingleDate)) {
      setSelectedSingleDate(null);
      setDateRange({ start: earliest, end: latest });
    } else if (curEndIso < latestIso && (!filters.selectedSingleDate || filters.selectedSingleDate === 'ALL')) {
      setDateRange({ start: filters.dateRange.start || earliest, end: latest });
    } else if (startInvalid || endInvalid || curEndIso < curStartIso) {
      const clampedStart = startInvalid ? earliest : filters.dateRange.start;
      const clampedEnd = endInvalid ? latest : filters.dateRange.end;
      const finalEnd = dmyToIso(clampedEnd) < dmyToIso(clampedStart) ? clampedStart : clampedEnd;
      setDateRange({ start: clampedStart, end: finalEnd });
    }
  }, [availableDates, filters.dateRange.end, filters.dateRange.start, filters.selectedSingleDate, setDateRange, setFullDateBounds, setSelectedSingleDate]);

  // Active State selection
  const selectedState: StateFilter = filters.state || 'All';

  // State-filtered and split datasets adhering to authoritative chainage boundaries:
  // - Uttar Pradesh: Ch. 130+560 to 151+360 (20.80 km)
  // - Uttarakhand (intersected with active project corridor): Ch. 151+360 to 206+220 (54.86 km)
  // - All States: Ch. 130+560 to 206+220 (75.66 km)
  // Cross-boundary records at Ch. 151+360 are split proportionally to prevent double-counting.
  const stateFilteredActualRows = useMemo(() => {
    return filterAndSplitRowsByState(actualRows, selectedState);
  }, [actualRows, selectedState]);

  const stateFilteredPlannedRecords = useMemo(() => {
    return filterAndSplitPlannedRecordsByState(plannedRecords, selectedState);
  }, [plannedRecords, selectedState]);

  const stateFilteredBaseline = useMemo(() => {
    return filterBaselineByState(baseline, selectedState);
  }, [baseline, selectedState]);

  const stateFilteredDailyPlannedTargets = useMemo(() => {
    return filterDailyPlannedTargetsByState(dailyPlannedTargets, selectedState);
  }, [dailyPlannedTargets, selectedState]);

  // Filtered actual DPR rows based on global filter controls
  const filteredRows = useMemo(() => {
    return stateFilteredActualRows.filter(r => rowMatchesGlobalFilter(r, filters));
  }, [stateFilteredActualRows, filters]);

  // Authoritative active From -> To Date range & To-Date (As-of) endpoint
  const earliestAvailable = availableDates[0] || '14.10.2026';
  const latestAvailable = availableDates[availableDates.length - 1] || '01.11.2026';
  const fromDate = filters.selectedSingleDate || filters.dateRange.start || earliestAvailable;
  const toDate = filters.selectedSingleDate || filters.dateRange.end || latestAvailable;
  const selectedDate = toDate;
  const fromIso = dmyToIso(fromDate);
  const selectedIso = dmyToIso(selectedDate);
  const activeDateRange = useMemo(
    () => ({ start: fromDate, end: toDate }),
    [fromDate, toDate]
  );

  // Dynamic cumulative achieved quantities computed as of selectedDate
  const dynamicCumulativeAchieved: CumulativeAchievedQuantities = useMemo(() => {
    if (stateFilteredActualRows.length > 0) {
      const selIso = dmyToIso(selectedDate);
      const m = stateFilteredActualRows
        .filter(r => r.activity === 'Milling' && (r.isoDate || dmyToIso(r.date)) <= selIso)
        .reduce((sum, r) => sum + r.achievedToday, 0);
      const t = stateFilteredActualRows
        .filter(r => r.activity === 'Tackcoat' && (r.isoDate || dmyToIso(r.date)) <= selIso)
        .reduce((sum, r) => sum + r.achievedToday, 0);
      const d = stateFilteredActualRows
        .filter(r => r.activity === 'DBM' && (r.isoDate || dmyToIso(r.date)) <= selIso)
        .reduce((sum, r) => sum + r.achievedToday, 0);
      const b = stateFilteredActualRows
        .filter(r => r.activity === 'BC' && (r.isoDate || dmyToIso(r.date)) <= selIso)
        .reduce((sum, r) => sum + r.achievedToday, 0);
      return {
        millingSqm: Number(m.toFixed(1)),
        tackCoatSqm: Number(t.toFixed(1)),
        dbmCum: Number(d.toFixed(1)),
        bcCum: Number(b.toFixed(1))
      };
    }
    // When filtered to a state with zero logged actuals yet (e.g. UP upcoming phase), report 0
    if (selectedState !== 'All') {
      return { millingSqm: 0, tackCoatSqm: 0, dbmCum: 0, bcCum: 0 };
    }
    return cumulativeAchieved;
  }, [stateFilteredActualRows, selectedDate, cumulativeAchieved, selectedState]);

  // Authoritative BOQ and Linear progress metrics computed dynamically from final_sheet.xlsx
  // Cumulative reflects up to To Date; Daily/Period output reflects [From Date .. To Date] inclusive.
  const boqMetrics = useMemo(() => {
    return computeBOQProgressMetrics(stateFilteredActualRows, stateFilteredBaseline, selectedDate, filters.side, 'All', fromDate);
  }, [stateFilteredActualRows, stateFilteredBaseline, selectedDate, filters.side, fromDate]);

  // Cumulative rows up to and including selectedDate (matching side filter)
  const cumulativeRows = useMemo(() => {
    return stateFilteredActualRows.filter(r => {
      const rIso = r.isoDate || dmyToIso(r.date);
      const matchesDate = rIso !== '' && selectedIso !== '' && rIso <= selectedIso;
      const matchesSide = filters.side === 'Both' || r.side === filters.side || r.side === 'BHS';
      return matchesDate && matchesSide;
    });
  }, [stateFilteredActualRows, selectedIso, filters.side]);

  // Filtered rows matching date, activity, and chainage but retaining both LHS & RHS for side-wise comparison
  const filteredRowsBothSides = useMemo(() => {
    return stateFilteredActualRows.filter(r => rowMatchesGlobalFilter(r, { ...filters, side: 'Both' }));
  }, [stateFilteredActualRows, filters]);

  // Total anomalies in dataset
  const totalAnomaliesCount = useMemo(() => {
    return stateFilteredActualRows.filter(r => r.isAnomaly).length;
  }, [stateFilteredActualRows]);

  // Aggregate KPIs reactively against authoritative final_sheet.xlsx data
  const kpis: KPIAggregates = useMemo(() => {
    const isMillingSelected = filters.selectedActivities.includes('Milling');
    const isTackSelected = filters.selectedActivities.includes('Tackcoat');
    const isDbmSelected = filters.selectedActivities.includes('DBM');
    const isBcSelected = filters.selectedActivities.includes('BC');

    // Daily sparklines (cumulative progression over available dates)
    const millingSparkline: number[] = [];
    const tackcoatSparkline: number[] = [];
    const dbmSparkline: number[] = [];
    const bcSparkline: number[] = [];

    let cumMilling = 0;
    let cumTack = 0;
    let cumDbm = 0;
    let cumBc = 0;

    availableDates.forEach(date => {
      const dayRows = stateFilteredActualRows.filter(r => r.date === date && (filters.side === 'Both' || r.side === filters.side || r.side === 'BHS'));
      dayRows.forEach(r => {
        if (r.activity === 'Milling') cumMilling += r.achievedToday;
        if (r.activity === 'Tackcoat') cumTack += r.achievedToday;
        if (r.activity === 'DBM') cumDbm += r.achievedToday;
        if (r.activity === 'BC') cumBc += r.achievedToday;
      });
      millingSparkline.push(cumMilling);
      tackcoatSparkline.push(cumTack);
      dbmSparkline.push(cumDbm);
      bcSparkline.push(cumBc);
    });

    // Anomalies count
    const excessDepth = filteredRows.filter(r => r.anomalyCategory === 'milling_excess_depth').length;
    const offset = filteredRows.filter(r => r.anomalyCategory === 'offset').length;
    const excessQty = filteredRows.filter(r => r.anomalyCategory === 'excess_qty').length;
    const totalAnom = filteredRows.filter(r => r.isAnomaly).length;

    // Overall Adherence Score weighted strictly across currently selected activities
    let weightedSum = 0;
    let totalWeight = 0;
    if (isMillingSelected) {
      weightedSum += boqMetrics.milling.progressPercent * 0.35;
      totalWeight += 0.35;
    }
    if (isTackSelected) {
      weightedSum += boqMetrics.tackcoat.progressPercent * 0.20;
      totalWeight += 0.20;
    }
    if (isDbmSelected) {
      weightedSum += boqMetrics.dbm.progressPercent * 0.25;
      totalWeight += 0.25;
    }
    if (isBcSelected) {
      weightedSum += boqMetrics.bc.progressPercent * 0.20;
      totalWeight += 0.20;
    }
    const overallAdherence = totalWeight > 0 ? Math.min(100, weightedSum / totalWeight) : 100;

    return {
      // 1. Milling
      millingAchieved: boqMetrics.milling.cumulativeAchieved,
      millingAchievedToday: boqMetrics.milling.achievedToday,
      millingCumulative: boqMetrics.milling.cumulativeAchieved,
      millingBalance: boqMetrics.milling.balanceQuantity,
      millingTarget: boqMetrics.milling.targetQuantity,
      millingVariance: boqMetrics.milling.cumulativeAchieved - boqMetrics.milling.targetQuantity,
      millingPercent: boqMetrics.milling.progressPercent,
      millingSparkline,
      millingCardMetric: boqMetrics.milling,

      // 2. Tackcoat
      tackcoatAchieved: boqMetrics.tackcoat.cumulativeAchieved,
      tackcoatAchievedToday: boqMetrics.tackcoat.achievedToday,
      tackcoatCumulative: boqMetrics.tackcoat.cumulativeAchieved,
      tackcoatBalance: boqMetrics.tackcoat.balanceQuantity,
      tackcoatTarget: boqMetrics.tackcoat.targetQuantity,
      tackcoatVariance: boqMetrics.tackcoat.cumulativeAchieved - boqMetrics.tackcoat.targetQuantity,
      tackcoatPercent: boqMetrics.tackcoat.progressPercent,
      tackcoatSparkline,
      tackcoatCardMetric: boqMetrics.tackcoat,

      // 3. DBM (Strictly in Cum)
      dbmAchieved: boqMetrics.dbm.cumulativeAchieved,
      dbmAchievedCum: boqMetrics.dbm.cumulativeAchieved,
      dbmAchievedTodayCum: boqMetrics.dbm.achievedToday,
      dbmCumulativeCum: boqMetrics.dbm.cumulativeAchieved,
      dbmBalanceCum: boqMetrics.dbm.balanceQuantity,
      dbmTarget: boqMetrics.dbm.targetQuantity,
      dbmTargetCum: boqMetrics.dbm.targetQuantity,
      dbmVariance: boqMetrics.dbm.cumulativeAchieved - boqMetrics.dbm.targetQuantity,
      dbmPercent: boqMetrics.dbm.progressPercent,
      dbmSparkline,
      dbmCardMetric: boqMetrics.dbm,

      // 4. BC (Strictly in Cum)
      bcAchieved: boqMetrics.bc.cumulativeAchieved,
      bcAchievedCum: boqMetrics.bc.cumulativeAchieved,
      bcAchievedTodayCum: boqMetrics.bc.achievedToday,
      bcCumulativeCum: boqMetrics.bc.cumulativeAchieved,
      bcBalanceCum: boqMetrics.bc.balanceQuantity,
      bcTarget: boqMetrics.bc.targetQuantity,
      bcTargetCum: boqMetrics.bc.targetQuantity,
      bcVariance: boqMetrics.bc.cumulativeAchieved - boqMetrics.bc.targetQuantity,
      bcPercent: boqMetrics.bc.progressPercent,
      bcSparkline,
      bcCardMetric: boqMetrics.bc,

      // Linear distance aggregates
      linearMetrics: boqMetrics.linearMetrics,

      overallAdherence,
      totalAnomaliesCount: totalAnom,
      excessQtyCount: excessQty,
      excessDepthCount: excessDepth,
      offsetCount: offset
    };
  }, [boqMetrics, stateFilteredActualRows, availableDates, filters.selectedActivities, filters.side, filteredRows]);

  // Grouped daily progress comparisons for Bar/Line visual (strictly within selected From..To range)
  const dailyComparisons: DailyProgressComparison[] = useMemo(() => {
    const rangedDates = availableDates.filter(date => {
      const iso = dmyToIso(date);
      if (!fromIso || !selectedIso) return true;
      const minIso = fromIso <= selectedIso ? fromIso : selectedIso;
      const maxIso = fromIso <= selectedIso ? selectedIso : fromIso;
      return iso >= minIso && iso <= maxIso;
    });
    return rangedDates.map(date => {
      const dayRows = stateFilteredActualRows.filter(r => r.date === date);
      let millingAchieved = 0;
      let tackcoatAchieved = 0;
      let dbmAchievedCum = 0;
      let bcAchievedCum = 0;

      dayRows.forEach(r => {
        if (r.activity === 'Milling') {
          millingAchieved += r.achievedToday;
        } else if (r.activity === 'Tackcoat') {
          tackcoatAchieved += r.achievedToday;
        } else if (r.activity === 'DBM') {
          dbmAchievedCum += r.achievedToday;
        } else if (r.activity === 'BC') {
          bcAchievedCum += r.achievedToday;
        }
      });

      const liveTeamLeadRows = dayRows.filter((r) => r.source === 'team_lead');
      let millingPlanned = 0;
      let tackcoatPlanned = 0;
      let dbmPlanned = 0;
      let bcPlanned = 0;

      if (liveTeamLeadRows.length > 0) {
        millingPlanned = Number(
          liveTeamLeadRows
            .filter((r) => r.activity === 'Milling')
            .reduce((sum, r) => sum + (r.plannedToday || 0), 0)
            .toFixed(1)
        );
        tackcoatPlanned = Number(
          liveTeamLeadRows
            .filter((r) => r.activity === 'Tackcoat')
            .reduce((sum, r) => sum + (r.plannedToday || 0), 0)
            .toFixed(1)
        );
        dbmPlanned = Number(
          liveTeamLeadRows
            .filter((r) => r.activity === 'DBM')
            .reduce((sum, r) => sum + (r.plannedToday || 0), 0)
            .toFixed(2)
        );
        bcPlanned = Number(
          liveTeamLeadRows
            .filter((r) => r.activity === 'BC')
            .reduce((sum, r) => sum + (r.plannedToday || 0), 0)
            .toFixed(2)
        );
      } else {
        const dayPlanned = stateFilteredDailyPlannedTargets[date] || { Milling: 0, Tackcoat: 0, DBM: 0, BC: 0 };
        millingPlanned = Number((dayPlanned.Milling || 0).toFixed(1));
        tackcoatPlanned = Number((dayPlanned.Tackcoat || 0).toFixed(1));
        dbmPlanned = Number((dayPlanned.DBM || 0).toFixed(2));
        bcPlanned = Number((dayPlanned.BC || 0).toFixed(2));
      }

      const actualDbmMT = Number((dbmAchievedCum * 2.38).toFixed(2));
      const actualDbmCum = Number(dbmAchievedCum.toFixed(2));
      const rate = dbmPlanned > 0 ? Math.min(150, Math.round((actualDbmCum / dbmPlanned) * 100)) : 100;

      const [d, m] = date.split('.');
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const monthName = months[Number(m) - 1] || 'Oct';
      const displayDate = `${d} ${monthName}`;

      return {
        date,
        displayDate,
        millingPlanned,
        millingAchieved: Math.round(millingAchieved),
        tackcoatPlanned,
        tackcoatAchieved: Math.round(tackcoatAchieved),
        dbmPlanned,
        dbmAchieved: actualDbmCum,
        bcPlanned,
        bcAchieved: Number(bcAchievedCum.toFixed(2)),
        totalPlannedWeighted: Number((dbmPlanned * 2.38).toFixed(2)),
        totalAchievedWeighted: actualDbmMT,
        adherenceRate: rate
      };
    });
  }, [availableDates, fromIso, selectedIso, stateFilteredActualRows, stateFilteredDailyPlannedTargets]);

  // Export full report action
  const handleExportFullReport = () => {
    const reportData = {
      project: metadata.projectName,
      contractor: metadata.contractor,
      pmc: metadata.pmc,
      dprNo: metadata.dprNo,
      reportDate: metadata.reportDate,
      selectedState,
      stateScope: STATE_BOUNDARIES[selectedState],
      kpis: {
        millingAchieved: kpis.millingAchieved,
        tackcoatAchieved: kpis.tackcoatAchieved,
        dbmAchieved: kpis.dbmAchieved,
        bcAchieved: kpis.bcAchieved,
        overallAdherence: kpis.overallAdherence,
        anomaliesCount: kpis.totalAnomaliesCount
      },
      filteredRowsCount: filteredRows.length
    };

    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NH334_DPR_Executive_Summary_${metadata.reportDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Full-screen loading spinner during initial hydration
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0B0C0E] flex flex-col items-center justify-center p-4">
        <div className="relative flex flex-col items-center gap-4 p-8 rounded-2xl bg-[#16181D]/90 border border-white/10 shadow-2xl backdrop-blur-xl max-w-sm w-full text-center">
          <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center shadow-lg shadow-cyan-950/50">
            <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">NH-334 DPR Executive Dashboard</h2>
            <p className="text-sm text-cyan-400 font-mono mt-1 flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
              Hydrating Dashboard...
            </p>
            <p className="text-xs text-slate-500 mt-2 font-mono">
              Checking IndexedDB cache & corridor models
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-slate-100 flex flex-col font-sans selection:bg-cyan-500/20 selection:text-cyan-300">
      {/* 1. Global Persistent 3-Tier Top Command Header & Unified Filter Sync */}
      <TopHeader
        metadata={metadata}
        dataSource={dataSource}
        availableDates={availableDates}
        anomaliesCount={totalAnomaliesCount}
        onReload={handleReload}
        onOpenUpload={() => setIsUploadOpen(true)}
        onExport={handleExportFullReport}
        isLoading={isLoading}
        currentView={currentView}
        onViewChange={(v) => setCurrentView(v)}
        onOpenNewEntry={() => {
          setSelectedEntryIdForPhotos(null);
          setIsWorkEntryModalOpen(true);
        }}
      />

      {/* 1.5 Dedicated Module Separator & Engineering Status Rail (Single Authoritative Header) */}
      {currentView === 'dashboard' && (
        <ModuleSeparator
          filteredRowsCount={filteredRows.length}
          overallAdherence={kpis.overallAdherence}
        />
      )}

      {/* Main Content Workspace: Displays ONLY the Selected Module */}
      <main className="flex-1 px-4 lg:px-6 py-6 max-w-[1780px] w-full mx-auto space-y-6">
        {currentView === 'field_submissions' ? (
          <FieldWorkEntriesModule
            onOpenNewEntry={() => {
              setSelectedEntryIdForPhotos(null);
              setIsWorkEntryModalOpen(true);
            }}
            onOpenEntryPhotos={(entryId) => {
              setSelectedEntryIdForPhotos(entryId);
              setIsWorkEntryModalOpen(true);
            }}
            refreshTrigger={refreshFieldTrigger}
          />
        ) : currentView === 'reports' ? (
          <DailyWorkCompletionReportModule />
        ) : (
          <>

        {/* =========================================================================
            MODULE 1: PROJECT OVERVIEW (Only displayed when activeModule === 'overview')
        ========================================================================== */}
        {(activeModule === 'overview' || activeModule === 'all') && (
          <section
            id="module-overview"
            aria-label="Module 1: Project Overview"
            className="space-y-5 animate-fade-in"
          >
            {/* Project Overview & Schedule Milestone Module */}
            <ProjectOverviewModule
              milestones={milestones ? { ...milestones, reportDate: selectedDate || milestones.reportDate } : undefined}
              sectionScopes={sectionScopes}
              consolidatedScope={consolidatedScope}
              cumulativeAchieved={dynamicCumulativeAchieved}
              baseline={stateFilteredBaseline}
            />

            {/* Daily Quick Insight Timeline & Day Scrubber */}
            <DailyQuickInsight
              actualRows={stateFilteredActualRows}
              baseline={stateFilteredBaseline}
              availableDates={availableDates}
              onSelectRow={row => setSelectedRow(row)}
              onNavigateToLocation={handleNavigateFromTimelineToGIS}
              onViewPhotos={handleOpenPhotoViewer}
            />

            {/* Date-wise Daily Planned Target vs. Actual Submissions & Evidence Viewer */}
            <DailyTargetVsActualEvidence
              selectedDate={selectedDate || availableDates[availableDates.length - 1] || '18.11.2026'}
              onDateChange={(d) => setSelectedSingleDate(d)}
              availableDates={availableDates}
              dailyPlannedTargets={stateFilteredDailyPlannedTargets}
              onNavigateToLocation={handleNavigateFromTimelineToGIS}
            />
          </section>
        )}

        {/* =========================================================================
            MODULE 2: DAILY ANALYTICS (Only displayed when activeModule === 'analytics')
        ========================================================================== */}
        {(activeModule === 'analytics' || activeModule === 'all') && (
          <section
            id="module-analytics"
            aria-label="Module 2: Daily Analytics"
            className="space-y-5 animate-fade-in"
          >
            {/* Row 1: Physical Linear Progress & Chainage Length KPI Cards */}
            <LinearKPICards
              actualRows={stateFilteredActualRows}
              baseline={stateFilteredBaseline}
              dailyPlannedTargets={stateFilteredDailyPlannedTargets}
              milestones={milestones}
              selectedActivities={filters.selectedActivities}
              side={filters.side}
              selectedDate={selectedDate}
              dateRange={activeDateRange}
              availableDates={availableDates}
              boqMetrics={boqMetrics}
              onDateChange={(d) => setSelectedSingleDate(d)}
              onActivitySelect={(act) => {
                if (act === 'All') {
                  selectAllActivities();
                } else {
                  toggleActivity(act, true);
                }
              }}
            />

            {/* Row 2: Volumetric KPI Summary Cards (BoQ Quantities & Material Volumes) */}
            <KPICards kpis={kpis} selectedActivities={filters.selectedActivities} />

            {/* Row 3: Daily Execution Visuals (Daily Planned vs Actual MT & Cumulative Execution S-Curve To-Date) */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <div className="min-h-[380px]">
                <PlannedVsActualChart
                  data={dailyComparisons}
                  selectedActivities={filters.selectedActivities}
                />
              </div>
              <div className="min-h-[380px]">
                <SCurveActualChart
                  actualRows={stateFilteredActualRows}
                  dailyPlannedTargets={stateFilteredDailyPlannedTargets}
                  milestones={milestones}
                  baseline={stateFilteredBaseline}
                  cumulativeAchieved={dynamicCumulativeAchieved}
                  dailyComparisons={dailyComparisons}
                  availableDates={availableDates}
                  dateRange={activeDateRange}
                />
              </div>
            </div>

            {/* Row 4: Executive Scope & Carriageway Comparison Visuals */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <div className="min-h-[380px]">
                <ActivityCompletionBalance
                  actualRows={cumulativeRows}
                  baseline={stateFilteredBaseline}
                  selectedActivities={filters.selectedActivities}
                  side={filters.side}
                />
              </div>
              <div className="min-h-[380px]">
                <LHSRHSProgressComparison
                  actualRows={cumulativeRows}
                  baseline={stateFilteredBaseline}
                  selectedActivities={filters.selectedActivities}
                  globalSide={filters.side}
                />
              </div>
            </div>

            {/* Row 5: Long-Term Contractual Baseline S-Curve & Trendline Pace Forecast */}
            {SHOW_FORECAST_VISUAL && (
              <div className="w-full min-h-[420px]">
                <SCurveForecastChart
                  actualRows={cumulativeRows}
                  dailyPlannedTargets={stateFilteredDailyPlannedTargets}
                  milestones={milestones ? { ...milestones, reportDate: selectedDate || milestones.reportDate } : undefined}
                  baseline={stateFilteredBaseline}
                  cumulativeAchieved={dynamicCumulativeAchieved}
                  availableDates={availableDates}
                  selectedDate={selectedDate}
                  side={filters.side}
                />
              </div>
            )}
          </section>
        )}

        {/* =========================================================================
            MODULE 3: SPATIAL & STRIP MAP (Only displayed when activeModule === 'spatial')
        ========================================================================== */}
        {(activeModule === 'spatial' || activeModule === 'all') && (
          <section
            id="module-spatial"
            aria-label="Module 3: Spatial & Strip Map"
            className="space-y-6 animate-fade-in"
          >
            {/* 1. Master Linear Highway Progression Strip Chart (Strictly ON TOP) */}
            <LinearChainageStrip
              rows={filteredRows}
              minChainage={STATE_BOUNDARIES[selectedState].minKm}
              maxChainage={STATE_BOUNDARIES[selectedState].maxKm}
              baseline={stateFilteredBaseline}
              selectedActivities={filters.selectedActivities}
              onSelectRow={row => setSelectedRow(row)}
              plannedRecords={stateFilteredPlannedRecords}
              reportDate={filters.selectedSingleDate || filters.dateRange.end || metadata.reportDate || '01.11.2026'}
              onSelectChainage={chM => setMapSelectedChainage(chM)}
              targetChainageM={stripTargetChainage}
              onStripDatasetLoaded={ds => setSharedStripDataset(ds)}
            />

            {/* 2. NH-334 Geographical GIS & Highway Digital Twin (Directly BELOW on same page) */}
            <GeographicalGISModule
              actualRows={filteredRows}
              plannedRecords={stateFilteredPlannedRecords}
              stripDataset={sharedStripDataset}
              selectedChainageM={mapSelectedChainage}
              onSelectChainage={chM => {
                setMapSelectedChainage(chM);
                setStripTargetChainage(chM);
              }}
              onHighlightStripChart={chM => {
                setStripTargetChainage(chM);
              }}
              availableDates={availableDates}
              qcLogs={qcLogs}
              selectedRow={selectedRow}
              onSelectRow={row => setSelectedRow(row)}
              selectedWorkRecord={selectedDailyWorkRecord}
              onClearSelectedWorkRecord={() => setSelectedDailyWorkRecord(null)}
              onBackToTimeline={handleBackToTimeline}
            />
          </section>
        )}

        {/* =========================================================================
            MODULE 4: CHAINAGE LOGS & DPR (Only displayed when activeModule === 'logs')
        ========================================================================== */}
        {(activeModule === 'logs' || activeModule === 'all') && (
          <section
            id="module-logs"
            aria-label="Module 4: Chainage Logs & DPR"
            className="space-y-5 animate-fade-in"
          >
            {/* Searchable DPR Chainage Data Grid with Anomaly Alerts & CSV Export */}
            <DPRDataTable
              rows={filteredRows}
              dateRange={activeDateRange}
              selectedRowId={selectedRow?.id}
              onSelectRow={row => setSelectedRow(row)}
            />
          </section>
        )}
        </>
        )}
      </main>

      {/* Executive Footer */}
      <footer className="px-6 py-4 border-t border-white/[0.06] bg-[#0B0C0E] text-xs text-slate-500 flex flex-wrap items-center justify-between gap-3 mt-8">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-400">Muzaffarnagar - Haridwar Section, NH-334 (KM 130+560 TO KM 206+220)</span>
          <span>•</span>
          <span>Chainage Ch. 130+560 to Km 206+220 BHS</span>
          <span>•</span>
          <span className="text-cyan-400 font-mono">DPR #{metadata.dprNo} ({metadata.reportDate})</span>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-mono">
          <span>PMC: {metadata.pmc}</span>
          <span>•</span>
          <span>Concessionaire: {metadata.concessionaire}</span>
          <span>•</span>
          <span className="text-emerald-400">System Status: Operational</span>
        </div>
      </footer>

      {/* Dual Excel Uploader Modal */}
      <FileUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onDone={() => {
          showToast('Dashboard synchronized with latest uploaded workbooks', 'success');
        }}
        uploadMeta={uploadMeta}
        onPlannedUpdate={handlePlannedUpdate}
        onActualUpdate={handleActualUpdate}
      />

      {/* Admin Photo Proof Viewer Modal */}
      <AdminPhotoViewerModal
        isOpen={isPhotoViewerOpen}
        onClose={handleClosePhotoViewer}
        row={photoViewerRow}
      />

      {/* Quality Control Modal */}
      <QCRegisterModal
        isOpen={isQCOpen}
        onClose={() => setIsQCOpen(false)}
        logs={qcLogs}
      />

      {/* Executive Summary Modal */}
      <ExecutiveSummaryModal
        isOpen={isSummaryOpen}
        onClose={() => setIsSummaryOpen(false)}
        metadata={metadata}
        kpis={kpis}
      />

      {/* Field Portal Modals (Phase 8) */}
            <DailyWorkEntryModal
        isOpen={isWorkEntryModalOpen}
        onClose={() => {
          setIsWorkEntryModalOpen(false);
          setSelectedEntryIdForPhotos(null);
        }}
        existingEntryId={selectedEntryIdForPhotos}
        onEntryCreatedOrUpdated={() => setRefreshFieldTrigger((t) => t + 1)}
      />

      {/* Floating Action Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#16181D] border border-cyan-500/40 text-cyan-300 shadow-2xl shadow-black/80 font-mono text-xs animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default AdminDashboardLayout;
