/**
 * Utility for handling print and PDF generation for the Daily Work Completion Report
 */

export function triggerReportPrint(): void {
  // Add a transient class to body to ensure clean A4 formatting
  document.body.classList.add('report-printing-mode');
  
  // Trigger standard browser print which defaults to "Save as PDF" or physical printer
  window.print();

  setTimeout(() => {
    document.body.classList.remove('report-printing-mode');
  }, 1000);
}

export function downloadReportAsPdf(): void {
  // Uses browser print preview which allows saving directly as high-resolution PDF
  triggerReportPrint();
}
