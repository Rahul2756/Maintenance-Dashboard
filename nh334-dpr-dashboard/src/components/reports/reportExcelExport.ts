import * as XLSX from 'xlsx';

export interface ReportExportData {
  reportDate: string; // e.g. "19-Nov-2026" or "2026-11-19"
  projectInfo: {
    projectName: string;
    highway: string;
    corridor: string;
    contractor: string;
  };
  filterSummary: {
    activity: string;
    side: string;
    lane: string;
  };
  kpis: {
    dailyPlanned: number;
    actualAchieved: number;
    balance: number;
    completionPct: number;
    totalEntries: number;
    totalPhotos: number;
  };
  activityBreakdown: Array<{
    activityName: string;
    unit: string;
    plannedQty: number;
    actualAchievedQty: number;
    balanceQty: number;
    completionPct: number;
    status: string;
  }>;
  entries: any[];
  photosMap: Record<string, { photos: any[]; verification: any }>;
}

export function exportDailyReportToExcel(data: ReportExportData): void {
  const wb = XLSX.utils.book_new();

  // -------------------------------------------------------------
  // Sheet 1: Daily Summary
  // -------------------------------------------------------------
  const summaryRows = [
    ['NH-334 HIGHWAY WORK COMPLETION REPORT - DAILY SUMMARY'],
    ['Report Date', data.reportDate],
    ['Project', data.projectInfo.projectName],
    ['Highway', data.projectInfo.highway],
    ['Corridor', data.projectInfo.corridor],
    ['Contractor', data.projectInfo.contractor],
    ['Filter Applied - Activity', data.filterSummary.activity],
    ['Filter Applied - Side', data.filterSummary.side],
    ['Filter Applied - Lane', data.filterSummary.lane],
    [],
    ['KEY PERFORMANCE INDICATORS (DATE-WISE PLANNED VS ACTUAL)'],
    ['Metric', 'Value'],
    ['Total Work Entries', data.kpis.totalEntries],
    ['Total Photo Evidences', data.kpis.totalPhotos],
    ['Daily Planned Target (Total)', data.kpis.dailyPlanned],
    ['Actual Achieved Today (Total)', data.kpis.actualAchieved],
    ['Remaining Balance (Total)', data.kpis.balance],
    ['Daily Completion Percentage', `${data.kpis.completionPct.toFixed(1)}%`],
    [],
    ['ACTIVITY-WISE TARGET VS ACTUAL BREAKDOWN'],
    ['Activity', 'Unit', 'Planned Target', 'Actual Achieved', 'Balance', 'Completion %', 'Daily Status'],
    ...data.activityBreakdown.map((a) => [
      a.activityName,
      a.unit,
      a.plannedQty,
      a.actualAchievedQty,
      a.balanceQty,
      `${a.completionPct.toFixed(1)}%`,
      a.status,
    ]),
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Daily Summary');

  // -------------------------------------------------------------
  // Sheet 2: Work Entries
  // -------------------------------------------------------------
  const entriesHeaders = [
    'Entry ID',
    'Work Date',
    'Activity Name',
    'Unit',
    'Side',
    'Lane',
    'Planned From (m)',
    'Planned To (m)',
    'Planned Length (m)',
    'Planned Width (m)',
    'Planned Depth (m)',
    'Planned Qty',
    'Actual From (m)',
    'Actual To (m)',
    'Actual Length (m)',
    'Actual Width (m)',
    'Actual Depth (m)',
    'Actual Achieved Qty',
    'Variance Qty',
    'Status',
    'Team Lead / Submitted By',
    'Submitted At',
  ];
  const entriesRows = data.entries.map((e) => [
    e._id || e.id,
    e.workDate,
    e.activityName || e.activity,
    e.unit,
    e.side,
    e.lane,
    e.plannedFromChainageM ?? e.fromChainageM,
    e.plannedToChainageM ?? e.toChainageM,
    e.plannedLengthM ?? e.lengthM,
    e.plannedWidthM ?? e.widthM,
    e.plannedDepthM ?? e.depthM ?? '',
    e.plannedQty ?? e.calculatedQty ?? 0,
    e.actualFromChainageM ?? e.fromChainageM,
    e.actualToChainageM ?? e.toChainageM,
    e.actualLengthM ?? e.lengthM,
    e.actualWidthM ?? e.widthM,
    e.actualDepthM ?? e.depthM ?? '',
    e.actualAchievedQty ?? e.achievedToday ?? 0,
    e.varianceQty ?? 0,
    e.status,
    e.teamLeadId?.fullName || e.createdById || 'Team Lead',
    e.actualSubmittedAt || e.plannedSubmittedAt || e.createdAt,
  ]);
  const wsEntries = XLSX.utils.aoa_to_sheet([entriesHeaders, ...entriesRows]);
  XLSX.utils.book_append_sheet(wb, wsEntries, 'Work Entries');

  // -------------------------------------------------------------
  // Sheet 3: Planned vs Actual
  // -------------------------------------------------------------
  const plannedVsActualHeaders = [
    'Activity Name',
    'Unit',
    'Planned Target (Morning Plan)',
    'Actual Achieved (Evening Execution)',
    'Balance Pending',
    'Completion %',
    'Daily Status',
  ];
  const plannedVsActualRows = data.activityBreakdown.map((a) => [
    a.activityName,
    a.unit,
    a.plannedQty,
    a.actualAchievedQty,
    a.balanceQty,
    `${a.completionPct.toFixed(1)}%`,
    a.status,
  ]);
  const wsPlannedVsActual = XLSX.utils.aoa_to_sheet([plannedVsActualHeaders, ...plannedVsActualRows]);
  XLSX.utils.book_append_sheet(wb, wsPlannedVsActual, 'Planned vs Actual');

  // -------------------------------------------------------------
  // Sheet 4: Activity-wise Progress
  // -------------------------------------------------------------
  const progressHeaders = [
    'Entry ID',
    'Activity',
    'Location (Chainage)',
    'Side & Lane',
    'Length (m)',
    'Width (m)',
    'Depth (m)',
    'Formula Applied',
    'Calculated Area (sqm)',
    'Achieved Qty',
    'Unit',
  ];
  const progressRows = data.entries.map((e) => {
    const len = e.actualLengthM || e.plannedLengthM || 0;
    const w = e.actualWidthM || e.plannedWidthM || 0;
    const d = e.actualDepthM || e.plannedDepthM || 0;
    const area = len * w;
    const formula = e.unit === 'Cum' ? 'Length × Width × Depth' : 'Length × Width';
    const loc = `${e.fromChainageText || e.fromChainageM} to ${e.toChainageText || e.toChainageM}`;
    return [
      e._id || e.id,
      e.activityName,
      loc,
      `${e.side} - ${e.lane}`,
      len,
      w,
      d || 'N/A',
      formula,
      area.toFixed(2),
      e.actualAchievedQty || e.achievedToday || 0,
      e.unit,
    ];
  });
  const wsProgress = XLSX.utils.aoa_to_sheet([progressHeaders, ...progressRows]);
  XLSX.utils.book_append_sheet(wb, wsProgress, 'Activity Progress');

  // -------------------------------------------------------------
  // Sheet 5: QC Evidence
  // -------------------------------------------------------------
  const qcHeaders = [
    'Work Entry ID',
    'Activity',
    'Photo ID',
    'Evidence Category',
    'Evidence Notes',
    'Capture Timestamp',
    'GPS Latitude',
    'GPS Longitude',
    'Uploaded By',
    'File Storage Key',
  ];
  const qcRows: any[] = [];
  data.entries.forEach((e) => {
    const entryPhotos = data.photosMap[e._id || e.id]?.photos || [];
    entryPhotos.forEach((p) => {
      if (p.evidenceCategory) {
        qcRows.push([
          e._id || e.id,
          e.activityName,
          p._id,
          p.evidenceCategory,
          p.evidenceDescription || '',
          p.capturedAt || p.createdAt,
          p.gpsLocation?.latitude ?? 'N/A',
          p.gpsLocation?.longitude ?? 'N/A',
          p.uploadedById?.fullName || 'Vikram Singh',
          p.storageKey || '',
        ]);
      }
    });
  });
  if (qcRows.length === 0) {
    qcRows.push(['No QC Evidence photos uploaded for this date']);
  }
  const wsQc = XLSX.utils.aoa_to_sheet([qcHeaders, ...qcRows]);
  XLSX.utils.book_append_sheet(wb, wsQc, 'QC Evidence');

  // -------------------------------------------------------------
  // Sheet 6: Photo Details
  // -------------------------------------------------------------
  const photoHeaders = [
    'Work Entry ID',
    'Photo ID',
    'Stage / Type',
    'Original File Name',
    'MIME Type',
    'File Size (KB)',
    'Upload Status',
    'Captured At',
    'Storage URL',
  ];
  const photoRows: any[] = [];
  data.entries.forEach((e) => {
    const entryPhotos = data.photosMap[e._id || e.id]?.photos || [];
    entryPhotos.forEach((p) => {
      photoRows.push([
        e._id || e.id,
        p._id,
        p.photoType,
        p.originalFileName || '',
        p.mimeType || '',
        p.fileSizeBytes ? (p.fileSizeBytes / 1024).toFixed(1) : '',
        p.uploadStatus || 'UPLOADED',
        p.capturedAt || p.createdAt,
        p.url || '',
      ]);
    });
  });
  if (photoRows.length === 0) {
    photoRows.push(['No photos recorded for this date']);
  }
  const wsPhotos = XLSX.utils.aoa_to_sheet([photoHeaders, ...photoRows]);
  XLSX.utils.book_append_sheet(wb, wsPhotos, 'Photo Details');

  // -------------------------------------------------------------
  // Sheet 7: Approval Details
  // -------------------------------------------------------------
  const approvalHeaders = [
    'Work Entry ID',
    'Activity',
    'Prepared By',
    'Prepared Designation',
    'Submission Date/Time',
    'Checked By',
    'Checked Status',
    'Approved By',
    'Approval Status',
  ];
  const approvalRows = data.entries.map((e) => [
    e._id || e.id,
    e.activityName,
    e.teamLeadId?.fullName || 'Vikram Singh (Team Lead)',
    'Team Lead / Site Engineer',
    e.actualSubmittedAt || e.plannedSubmittedAt || e.createdAt,
    'Chief Highway Engineer',
    e.lastEditedById ? 'Reviewed & Updated' : 'Pending Verification',
    'Project Director / GM (Technical) - NHAI',
    'Pending Executive Approval',
  ]);
  const wsApproval = XLSX.utils.aoa_to_sheet([approvalHeaders, ...approvalRows]);
  XLSX.utils.book_append_sheet(wb, wsApproval, 'Approval Details');

  // Save the workbook
  const safeDateStr = String(data.reportDate).replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `NH334_Daily_Report_${safeDateStr}.xlsx`);
}
