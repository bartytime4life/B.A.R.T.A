// How to get lists out of each system, in short. From its help pages, read December 29, 2026. Menus change.
// tested: true only after an import with a real export from that system. None has been tried yet.
export const systems = [
  { id: 'qbo', name: 'QuickBooks Online', about: 'Accounting', tested: false, date: 'MDY', link: 'https://quickbooks.intuit.com/learn-support/',
    steps: ['Pick one day, such as the end of last month. Run every report for that day.',
      'Open Reports. Run Trial Balance, Open Invoices and Unpaid Bills, and export each one to Excel.',
      'Open your customer list and your vendor list, and export each one to Excel.',
      'Open Products and services and export the list to Excel.'],
    not: 'Past transactions, attachments, recurring templates and services you sell. Inactive records stay behind too.' },
  { id: 'qbd', name: 'QuickBooks Desktop', about: 'Accounting', tested: false, date: 'MDY', link: 'https://quickbooks.intuit.com/learn-support/',
    steps: ['Pick one day, such as the end of last month. Run every report for that day.',
      'Open Reports. Run Trial Balance, Open Invoices and Unpaid Bills Detail. In each, choose Excel, then Create New Worksheet.',
      'Open the Customer Center and the Vendor Center. In each, choose Excel, then Export the list.',
      'Open the Item List, then Excel, then Export All Items.'],
    not: 'Past transactions, attachments, memorized entries and services you sell. Inactive records stay behind too.' },
  { id: 'sheets', name: 'Spreadsheets', about: 'Excel or Google Sheets', tested: false, date: 'MDY',
    steps: ['Keep one list on each sheet: customers, suppliers, items and stock, unpaid invoices, unpaid bills.',
      'Put the column names in one row, such as Name, Email, Phone, SKU, On hand, Unit cost.',
      'Save as Excel (.xlsx) or CSV. In Google Sheets, choose File, then Download.'],
    not: 'Formulas, colors, pictures and comments. Only what a cell shows comes across.' },
];
