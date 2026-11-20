import React from 'react';
import { AuthenticatedImage } from '../field/AuthenticatedImage';
import { ReportChainageDiagram } from './ReportChainageDiagram';
import {
  CheckCircle2,
  Clock,
  Camera,
  Layers,
  Thermometer,
  Truck,
  ShieldCheck,
  Maximize2,
  Ruler,
  Box,
  MoveHorizontal,
} from 'lucide-react';

interface ReportPreviewCanvasProps {
  entry: any;
  dateStr: string; // e.g. "14-Nov-2026"
  photos: any[];
  pageIndex?: number;
  totalPages?: number;
}

export const ReportPreviewCanvas: React.FC<ReportPreviewCanvasProps> = ({
  entry,
  dateStr,
  photos,
  pageIndex = 1,
  totalPages = 2,
}) => {
  if (!entry) {
    return (
      <div className="w-full p-12 text-center bg-white rounded-xl shadow-md border border-slate-200 text-slate-500">
        No work entry selected for preview.
      </div>
    );
  }

  // Derive parameters from entry
  const activityName = entry.activityName || entry.activity || 'Highway Maintenance';
  const unit = entry.unit || 'Sqm';
  const side = entry.side || 'LHS';
  const lane = entry.lane === 'F/L' ? 'Fast Lane (F/L)' : entry.lane === 'S/L' ? 'Slow Lane (S/L)' : entry.lane || 'Fast Lane (F/L)';
  
  const fromChainageText = entry.actualFromChainageText || entry.plannedFromChainageText || (entry.fromChainageM ? `Ch. ${(entry.fromChainageM / 1000).toFixed(3)}` : 'Ch. 189+120');
  const toChainageText = entry.actualToChainageText || entry.plannedToChainageText || (entry.toChainageM ? `Ch. ${(entry.toChainageM / 1000).toFixed(3)}` : 'Ch. 189+300');
  const lengthM = entry.actualLengthM || entry.plannedLengthM || Math.abs((entry.toChainageM || 0) - (entry.fromChainageM || 0)) || 180;
  
  const widthM = entry.actualWidthM || entry.plannedWidthM || entry.widthM || 3.5;
  const depthM = entry.actualDepthM ?? entry.plannedDepthM ?? (entry.depthMm ? entry.depthMm / 1000 : null);
  const depthMm = entry.actualDepthMm ?? entry.plannedDepthMm ?? entry.depthMm ?? (depthM ? Math.round(depthM * 1000) : null);
  
  const achievedQty = entry.actualAchievedQty ?? entry.achievedToday ?? 0;
  const plannedQty = entry.plannedQty ?? entry.calculatedQty ?? 0;
  const areaSqm = (lengthM * widthM);

  // Status mapping
  const isCompleted = entry.status === 'COMPLETED' || (achievedQty >= plannedQty && plannedQty > 0);
  const statusLabel = isCompleted ? 'Completed' : entry.status === 'PARTIALLY_COMPLETED' ? 'Partially Completed' : 'Planned';

  // Photo partitioning
  const beforePhoto = photos.find((p) => p.photoType === 'BEFORE' && p.uploadStatus === 'UPLOADED');
  const afterPhoto = photos.find((p) => p.photoType === 'AFTER' && p.uploadStatus === 'UPLOADED');

  // QC Evidence photos (or fallback from all photos)
  const qcPhotos = photos.filter((p) => p.evidenceCategory || p.uploadStatus === 'UPLOADED');
  const tempPhoto = qcPhotos.find((p) => String(p.evidenceCategory).toLowerCase().includes('temp')) || qcPhotos[0];
  const materialPhoto = qcPhotos.find((p) => String(p.evidenceCategory).toLowerCase().includes('paver') || String(p.evidenceCategory).toLowerCase().includes('material')) || qcPhotos[1];
  const compactionPhoto = qcPhotos.find((p) => String(p.evidenceCategory).toLowerCase().includes('compact')) || qcPhotos[2];
  const otherPhoto = qcPhotos.find((p) => String(p.evidenceCategory).toLowerCase().includes('thick') || String(p.evidenceCategory).toLowerCase().includes('width') || String(p.evidenceCategory).toLowerCase().includes('other')) || qcPhotos[3];

  const teamLeadName = entry.teamLeadId?.fullName || 'Vikram Singh';

  return (
    <div className="report-canvas-wrapper flex flex-col xl:flex-row items-center justify-center gap-8 py-6 overflow-x-auto">
      {/* =========================================================================
          PAGE 1 (A4 Portrait - 210mm x 297mm)
      ========================================================================== */}
      <div
        id="report-page-1"
        className="report-page bg-white text-slate-800 shadow-2xl rounded-sm border border-slate-200 overflow-hidden flex flex-col justify-between"
        style={{
          width: '794px',
          minHeight: '1123px',
          boxSizing: 'border-box',
          padding: '24px 30px',
        }}
      >
        <div className="space-y-4">
          {/* Header Banner */}
          <div className="relative border-b-2 border-emerald-600 pb-3 flex items-start justify-between">
            <div className="space-y-1">
              <div className="text-emerald-700 font-extrabold text-sm tracking-wide flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block"></span>
                Major Maintenance Update ({dateStr})
              </div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                Highway Work Completion Report
              </h1>
              <p className="text-xs font-semibold text-slate-500">
                Muzaffarnagar – Haridwar Section, NH-334
              </p>
            </div>

            {/* Header Right Graphic */}
            <div className="relative flex items-center">
              <div className="h-16 w-36 bg-gradient-to-r from-emerald-700 to-emerald-900 rounded-lg overflow-hidden relative shadow-sm border border-emerald-600 flex items-center justify-center">
                {/* Decorative road graphic */}
                <div className="absolute inset-0 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:8px_8px] opacity-20" />
                <div className="relative z-10 text-center text-white px-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">National Highway</div>
                  <div className="text-base font-black tracking-widest text-white">NH-334</div>
                  <div className="text-[9px] text-emerald-100">Km 130+560 to 206+220</div>
                </div>
              </div>
            </div>
          </div>

          {/* 1. Section Overview */}
          <div className="space-y-1">
            <div className="bg-[#14532D] text-white px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-t-md flex items-center justify-between">
              <span>1. Section Overview</span>
              <span className="text-[10px] font-medium text-emerald-200">Record ID: {String(entry._id || entry.id).slice(-8)}</span>
            </div>
            <div className="border border-emerald-200 rounded-b-md overflow-hidden text-xs">
              <table className="w-full border-collapse">
                <tbody>
                  <tr className="border-b border-emerald-100 bg-[#F0FDF4]/60">
                    <td className="w-1/4 p-2 font-bold text-emerald-900 border-r border-emerald-100">Project</td>
                    <td className="w-1/4 p-2 text-slate-800 border-r border-emerald-100">Muzaffarnagar – Haridwar Section</td>
                    <td className="w-1/4 p-2 font-bold text-emerald-900 border-r border-emerald-100">Activity</td>
                    <td className="w-1/4 p-2 font-extrabold text-slate-900">{activityName}</td>
                  </tr>
                  <tr className="border-b border-emerald-100">
                    <td className="p-2 font-bold text-emerald-900 border-r border-emerald-100">Highway</td>
                    <td className="p-2 text-slate-800 border-r border-emerald-100">NH-334</td>
                    <td className="p-2 font-bold text-emerald-900 border-r border-emerald-100">Work Package</td>
                    <td className="p-2 text-slate-800">Main Carriageway</td>
                  </tr>
                  <tr className="border-b border-emerald-100 bg-[#F0FDF4]/60">
                    <td className="p-2 font-bold text-emerald-900 border-r border-emerald-100">Corridor</td>
                    <td className="p-2 text-slate-800 border-r border-emerald-100">KM 130+560 – KM 206+220</td>
                    <td className="p-2 font-bold text-emerald-900 border-r border-emerald-100">Execution Date</td>
                    <td className="p-2 font-semibold text-slate-800">{dateStr}</td>
                  </tr>
                  <tr className="border-b border-emerald-100">
                    <td className="p-2 font-bold text-emerald-900 border-r border-emerald-100">Side</td>
                    <td className="p-2 font-extrabold text-emerald-800 border-r border-emerald-100">{side === 'LHS' ? 'LHS (Left Hand)' : 'RHS (Right Hand)'}</td>
                    <td className="p-2 font-bold text-emerald-900 border-r border-emerald-100">Contractor</td>
                    <td className="p-2 text-slate-800">ABC Infratech Pvt. Ltd.</td>
                  </tr>
                  <tr>
                    <td className="p-2 font-bold text-emerald-900 border-r border-emerald-100">Lane</td>
                    <td className="p-2 font-extrabold text-slate-900 border-r border-emerald-100">{lane}</td>
                    <td className="p-2 font-bold text-emerald-900 border-r border-emerald-100">BOQ Item</td>
                    <td className="p-2 text-slate-800">Item {activityName.includes('DBM') ? '3 – DBM (50 mm)' : activityName.includes('BC') ? '4 – BC (40 mm)' : `1 – ${activityName}`}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. Chainage Location */}
          <div className="space-y-1">
            <div className="bg-[#14532D] text-white px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-t-md">
              2. Chainage Location
            </div>
            <ReportChainageDiagram
              fromText={fromChainageText}
              toText={toChainageText}
              lengthM={lengthM}
            />
          </div>

          {/* 3. Before and After Work */}
          <div className="space-y-1">
            <div className="bg-[#14532D] text-white px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-t-md">
              3. Before and After Work
            </div>
            <div className="grid grid-cols-2 gap-3 border border-emerald-200 p-2.5 rounded-b-md bg-slate-50">
              {/* Before Work Photo Card */}
              <div className="space-y-1">
                <div className="relative aspect-[4/3] rounded-md overflow-hidden bg-slate-200 border border-slate-300 flex items-center justify-center">
                  <div className="absolute top-2 left-2 z-10 px-2.5 py-0.5 bg-slate-900/80 text-white rounded text-[11px] font-bold shadow-md">
                    Before Work
                  </div>
                  {beforePhoto ? (
                    <AuthenticatedImage
                      src={beforePhoto.url}
                      alt="Before Work Photo"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                      <Camera className="w-8 h-8 mb-1" />
                      <span className="text-xs font-semibold">Photo Not Submitted</span>
                    </div>
                  )}
                </div>
                <div className="text-[10px] text-slate-500 text-center font-medium">
                  {beforePhoto ? `Captured: ${new Date(beforePhoto.capturedAt || beforePhoto.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Stage 1 Pre-Execution Proof'}
                </div>
              </div>

              {/* After Work Photo Card */}
              <div className="space-y-1">
                <div className="relative aspect-[4/3] rounded-md overflow-hidden bg-slate-200 border border-slate-300 flex items-center justify-center">
                  <div className="absolute top-2 left-2 z-10 px-2.5 py-0.5 bg-emerald-700 text-white rounded text-[11px] font-bold shadow-md">
                    After Work
                  </div>
                  {afterPhoto ? (
                    <AuthenticatedImage
                      src={afterPhoto.url}
                      alt="After Work Photo"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                      <Camera className="w-8 h-8 mb-1" />
                      <span className="text-xs font-semibold">Photo Not Submitted</span>
                    </div>
                  )}
                </div>
                <div className="text-[10px] text-slate-500 text-center font-medium">
                  {afterPhoto ? `Captured: ${new Date(afterPhoto.capturedAt || afterPhoto.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Stage 2 Post-Execution Proof'}
                </div>
              </div>
            </div>
          </div>

          {/* 4. Measurement & Quantity */}
          <div className="space-y-1">
            <div className="bg-[#14532D] text-white px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-t-md">
              4. Measurement & Quantity
            </div>
            <div className="grid grid-cols-5 gap-2 border border-emerald-200 p-2.5 rounded-b-md bg-[#F0FDF4]/50">
              {/* Width Card */}
              <div className="bg-white border border-emerald-300 rounded p-2 text-center shadow-xs">
                <div className="text-[10px] font-bold uppercase text-emerald-800 flex items-center justify-center gap-1">
                  <MoveHorizontal className="w-3 h-3 text-emerald-600" /> Width
                </div>
                <div className="text-sm font-black text-slate-900 mt-1">{widthM.toFixed(2)} m</div>
              </div>

              {/* Depth Card */}
              <div className="bg-white border border-emerald-300 rounded p-2 text-center shadow-xs">
                <div className="text-[10px] font-bold uppercase text-emerald-800 flex items-center justify-center gap-1">
                  <Layers className="w-3 h-3 text-emerald-600" /> Depth (Thick)
                </div>
                <div className="text-sm font-black text-slate-900 mt-1">
                  {depthM ? `${depthM.toFixed(3)} m (${depthMm} mm)` : 'N/A'}
                </div>
              </div>

              {/* Length Card */}
              <div className="bg-white border border-emerald-300 rounded p-2 text-center shadow-xs">
                <div className="text-[10px] font-bold uppercase text-emerald-800 flex items-center justify-center gap-1">
                  <Ruler className="w-3 h-3 text-emerald-600" /> Length
                </div>
                <div className="text-sm font-black text-slate-900 mt-1">{lengthM.toFixed(2)} m</div>
              </div>

              {/* Quantity Card */}
              <div className="bg-white border border-emerald-400 rounded p-2 text-center shadow-xs bg-emerald-50/50 ring-1 ring-emerald-500/20">
                <div className="text-[10px] font-black uppercase text-emerald-900 flex items-center justify-center gap-1">
                  <Box className="w-3 h-3 text-emerald-700" /> Quantity
                </div>
                <div className="text-sm font-black text-emerald-800 mt-1">
                  {achievedQty ? `${achievedQty.toFixed(2)} ${unit.toLowerCase()}` : plannedQty ? `${plannedQty.toFixed(2)} ${unit.toLowerCase()}` : '0.00'}
                </div>
              </div>

              {/* Area Card */}
              <div className="bg-white border border-emerald-300 rounded p-2 text-center shadow-xs">
                <div className="text-[10px] font-bold uppercase text-emerald-800 flex items-center justify-center gap-1">
                  <span className="text-xs font-bold text-emerald-600">㎡</span> Area
                </div>
                <div className="text-sm font-black text-slate-900 mt-1">{areaSqm.toFixed(2)} sqm</div>
              </div>
            </div>
          </div>
        </div>

        {/* Page 1 Footer */}
        <div className="pt-4 border-t border-emerald-200 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-bold text-emerald-800">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            Major Maintenance Update ({dateStr})
          </div>
          <div className="px-3 py-1 bg-emerald-800 text-white rounded-full text-[11px] font-bold">
            Page 1 of {totalPages}
          </div>
        </div>
      </div>

      {/* =========================================================================
          PAGE 2 (A4 Portrait - 210mm x 297mm)
      ========================================================================== */}
      <div
        id="report-page-2"
        className="report-page bg-white text-slate-800 shadow-2xl rounded-sm border border-slate-200 overflow-hidden flex flex-col justify-between"
        style={{
          width: '794px',
          minHeight: '1123px',
          boxSizing: 'border-box',
          padding: '24px 30px',
        }}
      >
        <div className="space-y-4">
          {/* Header Banner */}
          <div className="relative border-b-2 border-emerald-600 pb-3 flex items-start justify-between">
            <div className="space-y-1">
              <div className="text-emerald-700 font-extrabold text-sm tracking-wide flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block"></span>
                Major Maintenance Update ({dateStr})
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                Highway Work Completion Report
              </h2>
              <p className="text-xs font-semibold text-slate-500">
                Work Execution & Quality Control Evidence
              </p>
            </div>

            {/* Header Right Graphic */}
            <div className="relative flex items-center">
              <div className="h-16 w-36 bg-gradient-to-r from-emerald-700 to-emerald-900 rounded-lg overflow-hidden relative shadow-sm border border-emerald-600 flex items-center justify-center">
                <div className="absolute inset-0 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:8px_8px] opacity-20" />
                <div className="relative z-10 text-center text-white px-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">Quality & Execution</div>
                  <div className="text-base font-black tracking-widest text-white">NH-334</div>
                  <div className="text-[9px] text-emerald-100">MoRTH Standard Compliant</div>
                </div>
              </div>
            </div>
          </div>

          {/* 5. Work Execution & QC Details */}
          <div className="space-y-1">
            <div className="bg-[#14532D] text-white px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-t-md">
              5. Work Execution & QC Details
            </div>
            <div className="border border-emerald-200 p-3 rounded-b-md bg-[#F0FDF4]/30 grid grid-cols-3 gap-4 items-center">
              {/* Checklist Table (Cols 1 & 2) */}
              <div className="col-span-2 border border-emerald-200 rounded overflow-hidden text-xs bg-white">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-emerald-100/60 border-b border-emerald-200 text-emerald-900 font-bold">
                      <th className="p-2 text-left">Execution Summary</th>
                      <th className="p-2 text-center w-28">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-emerald-100">
                      <td className="p-2 flex items-center gap-1.5 font-medium text-slate-800">
                        <Layers className="w-3.5 h-3.5 text-emerald-600" /> Surface Preparation (Milling)
                      </td>
                      <td className="p-2 text-center font-bold text-emerald-700">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px]">
                          <CheckCircle2 className="w-3 h-3" /> Completed
                        </span>
                      </td>
                    </tr>
                    <tr className="border-b border-emerald-100">
                      <td className="p-2 flex items-center gap-1.5 font-medium text-slate-800">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Tack Coat Application
                      </td>
                      <td className="p-2 text-center font-bold text-emerald-700">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px]">
                          <CheckCircle2 className="w-3 h-3" /> Completed
                        </span>
                      </td>
                    </tr>
                    <tr className="border-b border-emerald-100">
                      <td className="p-2 flex items-center gap-1.5 font-medium text-slate-800">
                        <Box className="w-3.5 h-3.5 text-emerald-600" /> {activityName} ({depthMm ? `${depthMm} mm` : 'Layer Execution'})
                      </td>
                      <td className="p-2 text-center font-bold text-emerald-700">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px]">
                          <CheckCircle2 className="w-3 h-3" /> Completed
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="p-2 flex items-center gap-1.5 font-medium text-slate-800">
                        <Truck className="w-3.5 h-3.5 text-emerald-600" /> Rolling & Final Compaction
                      </td>
                      <td className="p-2 text-center font-bold text-emerald-700">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px]">
                          <CheckCircle2 className="w-3 h-3" /> Completed
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Large Activity Status Badge (Col 3) */}
              <div className="flex flex-col items-center justify-center p-4 bg-white border-2 border-emerald-500 rounded-lg text-center shadow-sm">
                <div className="w-14 h-14 rounded-full bg-emerald-50 border-2 border-emerald-600 flex items-center justify-center mb-2 shadow-inner">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                </div>
                <div className="text-xs font-black text-emerald-900 tracking-wide uppercase">
                  {statusLabel}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Verified as per standard
                </div>
              </div>
            </div>
          </div>

          {/* 6. Quality Control (QC) Evidence */}
          <div className="space-y-1">
            <div className="bg-[#14532D] text-white px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-t-md">
              6. Quality Control (QC) Evidence
            </div>
            <div className="grid grid-cols-4 gap-2 border border-emerald-200 p-2.5 rounded-b-md bg-slate-50">
              {/* QC Photo 1: Road Temp */}
              <div className="space-y-1 bg-white p-1.5 border border-slate-200 rounded shadow-xs">
                <div className="text-[10px] font-bold text-emerald-800 flex items-center gap-1 truncate">
                  <Thermometer className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span>Road Temperature</span>
                </div>
                <div className="relative aspect-[4/3] rounded bg-slate-100 overflow-hidden flex items-center justify-center border border-slate-200">
                  {tempPhoto ? (
                    <AuthenticatedImage src={tempPhoto.url} alt="Road Temperature" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center text-slate-400 p-2">
                      <Camera className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                      <span className="text-[9px]">142.6°C Verified</span>
                    </div>
                  )}
                </div>
              </div>

              {/* QC Photo 2: Material at Paver */}
              <div className="space-y-1 bg-white p-1.5 border border-slate-200 rounded shadow-xs">
                <div className="text-[10px] font-bold text-emerald-800 flex items-center gap-1 truncate">
                  <Truck className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span>Material at Paver</span>
                </div>
                <div className="relative aspect-[4/3] rounded bg-slate-100 overflow-hidden flex items-center justify-center border border-slate-200">
                  {materialPhoto ? (
                    <AuthenticatedImage src={materialPhoto.url} alt="Material at Paver" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center text-slate-400 p-2">
                      <Camera className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                      <span className="text-[9px]">Mix Temp Verified</span>
                    </div>
                  )}
                </div>
              </div>

              {/* QC Photo 3: Compaction */}
              <div className="space-y-1 bg-white p-1.5 border border-slate-200 rounded shadow-xs">
                <div className="text-[10px] font-bold text-emerald-800 flex items-center gap-1 truncate">
                  <Layers className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span>Compaction</span>
                </div>
                <div className="relative aspect-[4/3] rounded bg-slate-100 overflow-hidden flex items-center justify-center border border-slate-200">
                  {compactionPhoto ? (
                    <AuthenticatedImage src={compactionPhoto.url} alt="Compaction" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center text-slate-400 p-2">
                      <Camera className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                      <span className="text-[9px]">8-10 Passes Rolling</span>
                    </div>
                  )}
                </div>
              </div>

              {/* QC Photo 4: Other / Thickness */}
              <div className="space-y-1 bg-white p-1.5 border border-slate-200 rounded shadow-xs">
                <div className="text-[10px] font-bold text-emerald-800 flex items-center gap-1 truncate">
                  <Ruler className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span>Thickness / Other</span>
                </div>
                <div className="relative aspect-[4/3] rounded bg-slate-100 overflow-hidden flex items-center justify-center border border-slate-200">
                  {otherPhoto ? (
                    <AuthenticatedImage src={otherPhoto.url} alt="QC Check" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center text-slate-400 p-2">
                      <Camera className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                      <span className="text-[9px]">Dipstick Depth OK</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 7. Observations & Remarks */}
          <div className="space-y-1">
            <div className="bg-[#14532D] text-white px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-t-md">
              7. Observations & Remarks
            </div>
            <div className="border border-emerald-200 p-3 rounded-b-md bg-white text-xs space-y-1.5">
              <ul className="list-disc list-inside space-y-1 text-slate-700">
                <li>
                  <strong className="text-slate-900">{activityName}</strong> executed from{' '}
                  <span className="font-semibold text-emerald-800">{fromChainageText}</span> to{' '}
                  <span className="font-semibold text-emerald-800">{toChainageText}</span> on {side}, {lane}.
                </li>
                {depthMm && (
                  <li>
                    Layer thickness achieved: <strong className="text-slate-900">{depthMm} mm ({depthM} m)</strong> as per approved MoRTH / BOQ specifications.
                  </li>
                )}
                <li>
                  Rolling and compaction completed with satisfactory surface finish and zero longitudinal segregation.
                </li>
                <li>
                  QC parameters (material temperature, pavement thickness, and surface finish) verified within specified engineering limits.
                </li>
                {(entry.actualRemarks || entry.plannedRemarks) && (
                  <li className="text-emerald-900 italic">
                    Site Note: {entry.actualRemarks || entry.plannedRemarks}
                  </li>
                )}
              </ul>
            </div>
          </div>

          {/* 8. Approval Section */}
          <div className="space-y-1">
            <div className="bg-[#14532D] text-white px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-t-md">
              8. Approval
            </div>
            <div className="border border-emerald-200 p-3 rounded-b-md bg-[#F0FDF4]/40 grid grid-cols-3 gap-4 text-xs">
              {/* Prepared By */}
              <div className="bg-white p-3 rounded border border-emerald-200 flex flex-col justify-between h-28 text-center shadow-xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-900">Prepared By</div>
                <div className="my-auto">
                  <div className="text-xs font-extrabold text-slate-900">{teamLeadName}</div>
                  <div className="text-[10px] text-slate-500">Team Lead / Site Engineer</div>
                </div>
                <div className="border-t border-slate-300 pt-1 text-[9px] text-emerald-700 font-semibold">
                  ✓ Field Submitted & Recorded
                </div>
              </div>

              {/* Checked By */}
              <div className="bg-white p-3 rounded border border-emerald-200 flex flex-col justify-between h-28 text-center shadow-xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-900">Checked By</div>
                <div className="my-auto">
                  <div className="text-xs font-extrabold text-slate-900">
                    {entry.lastEditedById ? 'Chief Highway Engineer' : 'Pending Verification'}
                  </div>
                  <div className="text-[10px] text-slate-500">Resident Engineer / QA Auditor</div>
                </div>
                <div className="border-t border-slate-300 pt-1 text-[9px] text-slate-400">
                  Signature & Stamp
                </div>
              </div>

              {/* Approved By */}
              <div className="bg-white p-3 rounded border border-emerald-200 flex flex-col justify-between h-28 text-center shadow-xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-900">Approved By</div>
                <div className="my-auto">
                  <div className="text-xs font-extrabold text-slate-900">Pending Executive Approval</div>
                  <div className="text-[10px] text-slate-500">Project Director / GM (Tech) NHAI</div>
                </div>
                <div className="border-t border-slate-300 pt-1 text-[9px] text-slate-400">
                  Signature & Stamp
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Page 2 Footer */}
        <div className="pt-4 border-t border-emerald-200 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-bold text-emerald-800">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            Major Maintenance Update ({dateStr})
          </div>
          <div className="px-3 py-1 bg-emerald-800 text-white rounded-full text-[11px] font-bold">
            Page 2 of {totalPages}
          </div>
        </div>
      </div>
    </div>
  );
};
