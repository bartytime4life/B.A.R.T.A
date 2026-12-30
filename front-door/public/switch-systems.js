// How to get lists out of each system, in short. From its help pages, read December 29, 2026. Menus change.
// tested: what has gone through the guide's practice import, comparison and undo with a real export from that system, and what hasn't. false until then.
export const systems = [
  { id: 'qbo', name: 'QuickBooks Online', about: 'Accounting', tested: 'Tested in the practice copies on December 29, 2026 with real Excel exports of the six reports above, from the United States sample company of QuickBooks Online. CSV files, other countries, exports from other pages and the Sales step have not been tried. The practice step shows what the guide does with yours.', date: 'MDY', link: 'https://quickbooks.intuit.com/learn-support/',
    steps: ['Pick one day, such as the end of last month. Run every report for that day.',
      'Open Reports. Run Trial Balance, Open Invoices and Unpaid Bills, and export each one to Excel.',
      'Still in Reports, run Customer Contact List, Vendor Contact List and Product/Service List, and export each one to Excel.',
      'Product/Service List may come without item codes or suppliers. The guide asks you for those.'],
    not: 'Past transactions, attachments, recurring templates and services you sell. Inactive records stay behind too.' },
  { id: 'qbd', name: 'QuickBooks Desktop', about: 'Accounting', tested: false, date: 'MDY', link: 'https://quickbooks.intuit.com/learn-support/',
    steps: ['Pick one day, such as the end of last month. Run every report for that day.',
      'Open Reports. Run Trial Balance, Open Invoices and Unpaid Bills Detail. In each, choose Excel, then Create New Worksheet.',
      'Open the Customer Center and the Vendor Center. In each, choose Excel, then Export the list.',
      'Open the Item List, then Excel, then Export All Items.'],
    not: 'Past transactions, attachments, memorized entries and services you sell. Inactive records stay behind too.' },
  { id: 'sheets', name: 'Spreadsheets', about: 'Excel or Google Sheets', tested: false, date: 'MDY',
    steps: ['Keep one list on each sheet: customers, suppliers, items and stock, unpaid invoices, unpaid bills, machines, spare parts, open inspections and obligations.',
      'Put the column names in one row, such as Name, Email, Phone, SKU, On hand, Unit cost.',
      'For machines, use Asset tag, Name, Area, Service task, Days between services and Next service. Put “spare parts” in the name of that file or sheet, so it isn’t taken for your stock.',
      'For inspections, permits and other duties, use Type, Title, Location, Owner, Due date and Repeats. Leave injury records out.',
      'Save as Excel (.xlsx) or CSV. In Google Sheets, choose File, then Download.'],
    not: 'Formulas, colors, pictures and comments. Only what a cell shows comes across.' },
];
