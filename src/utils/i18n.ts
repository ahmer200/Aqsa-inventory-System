import React, { createContext, useContext, useEffect, useRef } from 'react';
import type { LanguageOption, PaymentMethod, ReportId, ScreenId, ThemeMode } from '../types/abms';

export interface Translations {
  // Exact requested core terms
  cashSale: string;
  customerReceiving: string;
  vendorPayment: string;
  expense: string;
  dashboard: string;
  rozanaEntry: string;
  carryInvoice: string;
  todaysAccount: string;
  customer: string;
  vendor: string;
  amount: string;
  date: string;
  save: string;
  cancel: string;
  search: string;
  total: string;
  balance: string;
  stock: string;
  report: string;
  settings: string;
  logout: string;
  darkMode: string;
  lightMode: string;
  switchLabel: string;

  // Screen & nav names
  navSale: string;
  navSaleReturn: string;
  navPurchase: string;
  navInventory: string;
  navShipments: string;
  navReports: string;
  navDailyClosing: string;
  navChat: string;
  navNewsRates: string;
  navOnlineOrders: string;
  openMenu: string;
  closeMenu: string;
  fontSize: string;
  fontSmall: string;
  fontMedium: string;
  fontLarge: string;
  language: string;
  theme: string;
  appearance: string;
  logoutSwitchUser: string;

  // Login screen
  loginSubtitle: string;
  emailAddress: string;
  password: string;
  loginBtn: string;
  signingIn: string;
  googleSignIn: string;
  localMode: string;
  forgotPassword: string;
  userManual: string;
  firstOwnerHint: string;
  enterEmailPasswordErr: string;
  invalidCredentialsErr: string;
  forgotPasswordDesc: string;
  checkSendReset: string;
  close: string;
  closeManual: string;
  manualTitle: string;

  // Dashboard
  welcome: string;
  role: string;
  companyProfile: string;
  liveRatesNews: string;
  downloadFullExcel: string;
  buildingWorkbook: string;
  rozanaEntryDesc: string;
  cashSaleHint: string;
  customerReceivingHint: string;
  vendorPaymentHint: string;
  expenseHint: string;
  todaysCashSale: string;
  todaysReceiving: string;
  todaysExpense: string;
  todaysVendorPayment: string;
  totalPaymentDue: string;
  netCustomerReceivable: string;
  cashSalesTodayDesc: string;
  receivingsTodayDesc: string;
  expensesTodayDesc: string;
  vendorPaymentsTodayDesc: string;
  paymentDueCap: string;
  receivablePendingBills: string;
  pendingSaleCap: string;
  invoicesUnpaid: string;
  notDispatchedCap: string;
  awaitingCourier: string;
  lowStockCap: string;
  limitUnits: string;
  onlineOrdersPending: string;
  activeOnlineQueue: string;
  qrScannerTitle: string;
  qrScannerDesc: string;
  scanQr: string;
  stopCamera: string;
  invoiceNoPlaceholder: string;
  open: string;
  importantTasks: string;
  importantTasksDesc: string;
  addTaskPlaceholder: string;
  add: string;
  noTasksYet: string;
  quickNavigation: string;
  address: string;
  city: string;
  phoneWhatsapp: string;
  email: string;
  ntnGst: string;
  owner: string;
  staff: string;
  editInSettings: string;
  viewOnlyOwnerEdit: string;
  typeInvoicePrompt: string;
  invoiceNotFound: string;
  cameraUnavailable: string;
  dismiss: string;

  // Rozana Entry common
  all: string;
  method: string;
  note: string;
  optional: string;
  time: string;
  type: string;
  details: string;
  addedBy: string;
  actions: string;
  edit: string;
  delete: string;
  confirmDelete: string;
  confirmAdvance: string;
  yesSaveAdvance: string;
  confirmLowStock: string;
  yesSaveAnyway: string;
  amountRequiredError: string;
  qtyRequiredError: string;
  rateRequiredError: string;
  selectItemError: string;
  selectCustomerError: string;
  selectVendorError: string;
  selectCategoryError: string;
  totalGreaterZeroError: string;
  noEntriesFound: string;
  staffViewOnlyNote: string;
  ownerCanEditDeleteNote: string;

  // Cash Sale
  selectItem: string;
  availableStock: string;
  quantity: string;
  rate: string;
  discount: string;
  walkInCustomer: string;
  customerNameOptional: string;
  stockWarningTitle: string;
  stockWarningBody: string;
  cashSaleSaved: string;
  cashSaleUpdated: string;
  cashSaleDeleted: string;
  cashSaleAccountingNote: string;
  saveCashSale: string;
  recentCashSales: string;

  // Customer Receiving
  selectCustomer: string;
  udhaarBeforeReceiving: string;
  balanceAfterReceiving: string;
  advanceAmount: string;
  receivingSaved: string;
  receivingUpdated: string;
  receivingDeleted: string;
  receivingAccountingNote: string;
  saveReceiving: string;
  recentReceivings: string;
  customerAdvanceTitle: string;
  customerAdvanceBody: string;

  // Vendor Payment
  selectVendor: string;
  payableBeforePayment: string;
  balanceAfterPayment: string;
  paymentSaved: string;
  paymentUpdated: string;
  paymentDeleted: string;
  vendorAccountingNote: string;
  saveVendorPayment: string;
  recentVendorPayments: string;
  vendorAdvanceTitle: string;
  vendorAdvanceBody: string;

  // Expense
  category: string;
  paidToNote: string;
  addCustomCategory: string;
  newCategoryPlaceholder: string;
  addCategoryBtn: string;
  categoryAddedMsg: string;
  expenseSaved: string;
  expenseUpdated: string;
  expenseDeleted: string;
  expenseAccountingNote: string;
  saveExpense: string;
  recentExpenses: string;
  nonRefundableExpense: string;

  // Aaj ka Hisab
  todayOnly: string;
  allDates: string;
  dateFrom: string;
  dateTo: string;
  searchPlaceholder: string;
  cashIn: string;
  cashOut: string;
  closingCash: string;
  bankDigitalIn: string;
  bankDigitalOut: string;
  netAllMethods: string;
  entryDeletedCorrected: string;
  entryUpdatedCorrected: string;
  editEntryTitle: string;
  saveChanges: string;
  advanceBadge: string;
  item: string;
  partyOrCategory: string;

  // Reports & Daily Closing
  reportsTitle: string;
  reportsDesc: string;
  exportCsv: string;
  downloadPdf: string;
  modeFilter: string;
  allModes: string;
  categoryFilter: string;
  allCategories: string;
  subCategoryFilter: string;
  allSubCategories: string;
  noSubCategory: string;
  rows: string;
  noRecords: string;
  grossProfit: string;
  totalExpenses: string;
  netProfit: string;
  profitLossNote: string;
  dailyClosingTitle: string;
  dailyClosingDesc: string;
  todaySale: string;
  onlineSale: string;
  returnsLabel: string;
  bankIn: string;
  jazzCashIn: string;
  easyPaisaIn: string;
  todayPurchasePaid: string;
  extraExpense: string;
  carry: string;
  netClosing: string;

  // Party Ledger
  vendorsTitle: string;
  customersTitle: string;
  addVendor: string;
  editVendor: string;
  addCustomer: string;
  editCustomer: string;
  nameLabel: string;
  phoneLabel: string;
  openingBalance: string;
  billingAddress: string;
  billed: string;
  returnsCol: string;
  paid: string;
  printPdf: string;
  whatsapp: string;
  closingBalance: string;
  completeLedger: string;
  cancelEdit: string;
  saveChangesBtn: string;
  confirmPartyDelete: string;
  noPartiesFound: string;
  ref: string;

  // Back navigation & unsaved changes
  back: string;
  backToList: string;
  onDashboardMsg: string;
  unsavedTitle: string;
  unsavedBody: string;
  stayOnForm: string;
  discardAndGoBack: string;
  addCashSale: string;
  addCustomerReceiving: string;
  addVendorPayment: string;
  addExpense: string;

  // Auto logout (10 min idle, 9 min warning)
  idleWarningTitle: string;
  idleWarningBody: string;
  secondsRemaining: string;
  stayLoggedIn: string;
  logoutNow: string;
  loggedOutIdleMsg: string;

  // Carry Invoice
  carryInvoiceDesc: string;
  addCarryInvoice: string;
  editCarryInvoice: string;
  invoiceNo: string;
  noOfBoxBale: string;
  via: string;
  bySea: string;
  byAir: string;
  totalWeightKg: string;
  ratePerKg: string;
  totalAmount: string;
  thankYou: string;
  carryInvoiceFooterNote: string;
  saveCarryInvoice: string;
  carryInvoiceSaved: string;
  carryInvoiceUpdated: string;
  carryInvoiceDeleted: string;
  shareWhatsApp: string;
  printDownloadPdf: string;
  noCarryInvoices: string;
  customerRequiredError: string;
  weightRequiredError: string;
  boxCountRequiredError: string;
  carryInvoiceStockNote: string;
}

const EN: Translations = {
  cashSale: 'Cash Sale',
  customerReceiving: 'Received Payment',
  vendorPayment: 'Vendor Payment',
  expense: 'Expense',
  dashboard: 'Dashboard',
  rozanaEntry: 'Quick Entry',
  carryInvoice: 'Carry',
  todaysAccount: "Today's Account",
  customer: 'Customer',
  vendor: 'Vendor',
  amount: 'Amount',
  date: 'Date',
  save: 'Save',
  cancel: 'Cancel',
  search: 'Search',
  total: 'Total',
  balance: 'Balance',
  stock: 'Stock',
  report: 'Report',
  settings: 'Settings',
  logout: 'Logout',
  darkMode: 'Dark Mode',
  lightMode: 'Light Mode',
  switchLabel: 'Switch',

  navSale: 'Sale',
  navSaleReturn: 'Sale Return',
  navPurchase: 'Purchase',
  navInventory: 'Inventory',
  navShipments: 'Shipments',
  navReports: 'Reports',
  navDailyClosing: 'Daily Closing',
  navChat: 'Chat',
  navNewsRates: 'News & Rates',
  navOnlineOrders: 'Online Orders',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  fontSize: 'Font Size',
  fontSmall: 'Small',
  fontMedium: 'Medium',
  fontLarge: 'Large',
  language: 'Language',
  theme: 'Theme',
  appearance: 'Appearance',
  logoutSwitchUser: 'Logout / Switch User',

  loginSubtitle: 'Business Management System',
  emailAddress: 'Email Address',
  password: 'Password',
  loginBtn: 'LOGIN',
  signingIn: 'Signing in...',
  googleSignIn: 'Google Sign-In',
  localMode: '(Local mode)',
  forgotPassword: 'Forgot Password',
  userManual: 'User Manual',
  firstOwnerHint:
    'First-time Owner login: enter your chosen password (min 6 characters) to activate Email/Password login, or use Google Sign-In.',
  enterEmailPasswordErr: 'Please enter both Email and Password.',
  invalidCredentialsErr: 'Invalid email or password.',
  forgotPasswordDesc:
    'Enter your account email. Owner can reset staff passwords inside Settings, or send a Firebase reset email.',
  checkSendReset: 'Check / Send Reset',
  close: 'Close',
  closeManual: 'Close Manual',
  manualTitle: 'User Manual',

  welcome: 'Welcome',
  role: 'Role',
  companyProfile: 'Company Profile',
  liveRatesNews: 'Live Rates & News',
  downloadFullExcel: 'DOWNLOAD FULL SOFTWARE AS EXCEL',
  buildingWorkbook: 'Building Workbook...',
  rozanaEntryDesc:
    'Quick daily entries for Received Payment, Vendor Payment, and Expense.',
  cashSaleHint: 'Reduces stock · Adds to sales & profit',
  customerReceivingHint: 'Reduces customer balance · Not a new sale',
  vendorPaymentHint: 'Reduces vendor payable · Not an expense',
  expenseHint: 'Non-refundable · Deducted in profit/loss',
  todaysCashSale: "Today's Cash Sale",
  todaysReceiving: "Today's Received Payment",
  todaysExpense: "Today's Expense",
  todaysVendorPayment: "Today's Vendor Payment",
  totalPaymentDue: 'Total Payment Due',
  netCustomerReceivable: 'Net customer receivable',
  cashSalesTodayDesc: 'Cash sales recorded today',
  receivingsTodayDesc: 'Payments received from customers today',
  expensesTodayDesc: 'Non-refundable expenses today',
  vendorPaymentsTodayDesc: 'Paid to vendors today',
  paymentDueCap: 'PAYMENT DUE',
  receivablePendingBills: 'Receivable from pending bills',
  pendingSaleCap: 'PENDING SALE',
  invoicesUnpaid: 'Invoices with unpaid balance',
  notDispatchedCap: 'NOT DISPATCHED',
  awaitingCourier: 'Awaiting courier dispatch',
  lowStockCap: 'LOW STOCK',
  limitUnits: 'Limit',
  onlineOrdersPending: 'ONLINE ORDERS PENDING',
  activeOnlineQueue: 'Active online platform queue',
  qrScannerTitle: 'Invoice QR Scanner & Quick Lookup',
  qrScannerDesc: 'Enter an Invoice No or scan the invoice QR code to open it immediately.',
  scanQr: 'Scan QR',
  stopCamera: 'Stop Camera',
  invoiceNoPlaceholder: 'Invoice No (e.g. NA-1215)',
  open: 'Open',
  importantTasks: 'Important Tasks',
  importantTasksDesc: 'Daily priority tasks for your team.',
  addTaskPlaceholder: 'Add important task...',
  add: 'Add',
  noTasksYet: 'No tasks added yet. Add a reminder above.',
  quickNavigation: 'Quick Navigation',
  address: 'Address',
  city: 'City',
  phoneWhatsapp: 'Phone / WhatsApp',
  email: 'Email',
  ntnGst: 'NTN / GST',
  owner: 'Owner',
  staff: 'Staff',
  editInSettings: 'Edit in Settings > Company Profile.',
  viewOnlyOwnerEdit: 'View only — Owner can edit.',
  typeInvoicePrompt: 'Type an Invoice No like NA-1215.',
  invoiceNotFound: 'Invoice not found.',
  cameraUnavailable: 'Camera unavailable or permission denied. Enter Invoice No manually above.',
  dismiss: 'Dismiss',

  all: 'All',
  method: 'Method',
  note: 'Note',
  optional: 'Optional',
  time: 'Time',
  type: 'Type',
  details: 'Details',
  addedBy: 'Added By',
  actions: 'Actions',
  edit: 'Edit',
  delete: 'Delete',
  confirmDelete: 'Are you sure you want to delete this entry? Balances and stock will auto-correct.',
  confirmAdvance: 'Confirm Advance',
  yesSaveAdvance: 'Yes, Save as Advance',
  confirmLowStock: 'Confirm Low Stock Sale',
  yesSaveAnyway: 'Yes, Save Anyway',
  amountRequiredError: 'Amount is required and must be greater than 0.',
  qtyRequiredError: 'Quantity must be greater than 0.',
  rateRequiredError: 'Rate must be greater than 0.',
  selectItemError: 'Please select an item from inventory.',
  selectCustomerError: 'Please select a customer.',
  selectVendorError: 'Please select a vendor.',
  selectCategoryError: 'Please select an expense category.',
  totalGreaterZeroError: 'Total must be greater than 0.',
  noEntriesFound: 'No entries found for the selected filter.',
  staffViewOnlyNote: 'Staff can add and view entries only. Only Owner can edit or delete.',
  ownerCanEditDeleteNote: 'Owner can edit or delete entries. Balances and stock auto-correct.',

  selectItem: 'Select Item',
  availableStock: 'Available Stock',
  quantity: 'Quantity',
  rate: 'Rate',
  discount: 'Discount',
  walkInCustomer: 'Walk-in Customer',
  customerNameOptional: 'Customer Name (Optional)',
  stockWarningTitle: 'Low Stock Warning',
  stockWarningBody: 'Requested quantity is greater than available stock. Do you still want to save this sale?',
  cashSaleSaved: 'Cash sale saved. Stock reduced and added to today sale & profit.',
  cashSaleUpdated: 'Cash sale updated. Stock and totals auto-corrected.',
  cashSaleDeleted: 'Cash sale deleted. Stock restored and totals auto-corrected.',
  cashSaleAccountingNote: 'Reduces inventory stock, increases cash/bank, and counts in today sales & profit. Does not change any customer balance.',
  saveCashSale: 'Save Cash Sale',
  recentCashSales: 'Recent Cash Sales',

  selectCustomer: 'Select Customer',
  udhaarBeforeReceiving: 'Receivable Balance (Before)',
  balanceAfterReceiving: 'Balance (After)',
  advanceAmount: 'Advance',
  receivingSaved: 'Received payment saved. Customer balance updated.',
  receivingUpdated: 'Received payment updated. Balance auto-corrected.',
  receivingDeleted: 'Received payment deleted. Balance auto-corrected.',
  receivingAccountingNote: 'Reduces customer receivable balance. This is NOT a new sale and is not double-counted in sales.',
  saveReceiving: 'Save Received Payment',
  recentReceivings: 'Recent Received Payments',
  customerAdvanceTitle: 'Advance Payment Warning',
  customerAdvanceBody: 'Amount is greater than the customer balance. Extra amount will be saved as customer advance.',

  selectVendor: 'Select Vendor',
  payableBeforePayment: 'Payable Balance (Before)',
  balanceAfterPayment: 'Balance (After)',
  paymentSaved: 'Vendor payment saved. Vendor payable balance updated.',
  paymentUpdated: 'Vendor payment updated. Balance auto-corrected.',
  paymentDeleted: 'Vendor payment deleted. Balance auto-corrected.',
  vendorAccountingNote: 'Reduces vendor payable balance. This is NOT an expense and is not counted in profit/loss.',
  saveVendorPayment: 'Save Vendor Payment',
  recentVendorPayments: 'Recent Vendor Payments',
  vendorAdvanceTitle: 'Advance Payment Warning',
  vendorAdvanceBody: 'Amount is greater than the vendor payable balance. Extra amount will be saved as vendor advance.',

  category: 'Category',
  paidToNote: 'Paid To / Note',
  addCustomCategory: 'Add Custom Category',
  newCategoryPlaceholder: 'New category name',
  addCategoryBtn: 'Add',
  categoryAddedMsg: 'New expense category saved.',
  expenseSaved: 'Expense saved. Deducted from cash/bank and profit/loss.',
  expenseUpdated: 'Expense updated. Totals auto-corrected.',
  expenseDeleted: 'Expense deleted. Totals auto-corrected.',
  expenseAccountingNote: 'Non-refundable expense. Reduces cash/bank balance and is deducted in profit/loss.',
  saveExpense: 'Save Expense',
  recentExpenses: 'Recent Expenses',
  nonRefundableExpense: 'Non-Refundable Expense',

  todayOnly: 'Today Only',
  allDates: 'All Dates',
  dateFrom: 'Date From',
  dateTo: 'Date To',
  searchPlaceholder: 'Search item, customer, vendor, category, note...',
  cashIn: 'Cash In',
  cashOut: 'Cash Out',
  closingCash: 'Closing Cash',
  bankDigitalIn: 'Bank / Digital In',
  bankDigitalOut: 'Bank / Digital Out',
  netAllMethods: 'Net (All Methods)',
  entryDeletedCorrected: 'Entry deleted and balances/stock auto-corrected.',
  entryUpdatedCorrected: 'Entry updated and balances/stock auto-corrected.',
  editEntryTitle: 'Edit Entry',
  saveChanges: 'Save Changes',
  advanceBadge: 'Advance',
  item: 'Item',
  partyOrCategory: 'Party / Category',

  reportsTitle: 'Business Reports',
  reportsDesc: 'Filter by date range or mode, export CSV, or download PDF.',
  exportCsv: 'Export CSV',
  downloadPdf: 'Download PDF',
  modeFilter: 'Method Filter',
  allModes: 'All Methods',
  categoryFilter: 'Category Filter',
  allCategories: 'All Categories',
  subCategoryFilter: 'Sub-Category Filter',
  allSubCategories: 'All Sub-Categories',
  noSubCategory: 'No Sub-Category',
  rows: 'Rows',
  noRecords: 'No records for selected report and filters.',
  grossProfit: 'Gross Profit (Sales + Cash Sales - Cost)',
  totalExpenses: 'Total Expenses (Non-Refundable)',
  netProfit: 'Net Profit (After Expenses)',
  profitLossNote: 'Note: Vendor Payments are not counted as expenses and Received Payments are not counted as new sales.',
  dailyClosingTitle: 'Daily Closing',
  dailyClosingDesc: 'Live cash and digital closing calculated from real transactions on',
  todaySale: 'Today Sale',
  onlineSale: 'Online Sale',
  returnsLabel: 'Returns',
  bankIn: 'Bank In',
  jazzCashIn: 'JazzCash In',
  easyPaisaIn: 'Easypaisa In',
  todayPurchasePaid: 'Today Purchase (Paid)',
  extraExpense: 'Extra Expense',
  carry: 'Carry',
  netClosing: 'Net Closing',

  vendorsTitle: 'Vendors',
  customersTitle: 'Customers',
  addVendor: 'Add Vendor',
  editVendor: 'Edit Vendor',
  addCustomer: 'Add Customer',
  editCustomer: 'Edit Customer',
  nameLabel: 'Name',
  phoneLabel: 'Phone',
  openingBalance: 'Opening Balance',
  billingAddress: 'Billing Address',
  billed: 'Billed',
  returnsCol: 'Returns',
  paid: 'Paid',
  printPdf: 'Print PDF',
  whatsapp: 'WhatsApp',
  closingBalance: 'Closing Balance',
  completeLedger: 'Complete Ledger',
  cancelEdit: 'Cancel Edit',
  saveChangesBtn: 'Save Changes',
  confirmPartyDelete: 'Delete this record?',
  noPartiesFound: 'No records found.',
  ref: 'Reference',

  back: 'Back',
  backToList: 'Back to List',
  onDashboardMsg: 'You are on Dashboard',
  unsavedTitle: 'Unsaved Changes',
  unsavedBody: 'You have unsaved changes in this form. Go back anyway?',
  stayOnForm: 'Stay on Form',
  discardAndGoBack: 'Discard & Go Back',
  addCashSale: 'Add Cash Sale',
  addCustomerReceiving: 'Add Received Payment',
  addVendorPayment: 'Add Vendor Payment',
  addExpense: 'Add Expense',

  idleWarningTitle: 'Session Timeout Warning',
  idleWarningBody: 'Auto logout in 1 minute due to inactivity.',
  secondsRemaining: 'seconds remaining',
  stayLoggedIn: 'Stay Logged In',
  logoutNow: 'Logout Now',
  loggedOutIdleMsg: 'You were logged out due to 10 minutes of inactivity.',

  carryInvoiceDesc: 'Create, print, download PDF, and share shipping/carry bills without changing stock.',
  addCarryInvoice: 'New Carry Invoice',
  editCarryInvoice: 'Edit Carry Invoice',
  invoiceNo: 'Invoice No',
  noOfBoxBale: 'No. of Box / Ball (Packets)',
  via: 'Via',
  bySea: 'By Sea',
  byAir: 'By Air',
  totalWeightKg: 'Total Weight (kg)',
  ratePerKg: 'Rate (per kg)',
  totalAmount: 'Total Amount',
  thankYou: 'Thank You',
  carryInvoiceFooterNote: 'Note: Please pay this bill in cash.',
  saveCarryInvoice: 'Save Carry Invoice',
  carryInvoiceSaved: 'Carry invoice saved.',
  carryInvoiceUpdated: 'Carry invoice updated.',
  carryInvoiceDeleted: 'Carry invoice deleted.',
  shareWhatsApp: 'Share on WhatsApp',
  printDownloadPdf: 'Print / PDF',
  noCarryInvoices: 'No carry invoices found.',
  customerRequiredError: 'Customer name is required.',
  weightRequiredError: 'Total weight must be greater than 0.',
  boxCountRequiredError: 'No. of Box / Ball (Packets) must be greater than 0.',
  carryInvoiceStockNote: 'Carry Invoice is a separate bill and does not change inventory stock.',
};

const UR: Translations = {
  // Exact requested Urdu script translations
  cashSale: 'نقد فروخت',
  customerReceiving: 'وصول شدہ ادائیگی',
  vendorPayment: 'وینڈر کو ادائیگی',
  expense: 'اخراجات',
  dashboard: 'ڈیش بورڈ',
  rozanaEntry: 'فوری اندراج',
  carryInvoice: 'کیری',
  todaysAccount: 'آج کا حساب',
  customer: 'کسٹمر',
  vendor: 'وینڈر',
  amount: 'رقم',
  date: 'تاریخ',
  save: 'محفوظ کریں',
  cancel: 'منسوخ کریں',
  search: 'تلاش کریں',
  total: 'کل',
  balance: 'بیلنس',
  stock: 'اسٹاک',
  report: 'رپورٹ',
  settings: 'ترتیبات',
  logout: 'لاگ آؤٹ',
  darkMode: 'ڈارک موڈ',
  lightMode: 'لائٹ موڈ',
  switchLabel: 'تبدیل کریں',

  navSale: 'فروخت',
  navSaleReturn: 'واپسی فروخت',
  navPurchase: 'خریداری',
  navInventory: 'اسٹاک',
  navShipments: 'شپمنٹس',
  navReports: 'رپورٹس',
  navDailyClosing: 'یومیہ بندش',
  navChat: 'چیٹ',
  navNewsRates: 'خبریں اور ریٹس',
  navOnlineOrders: 'آن لائن آرڈرز',
  openMenu: 'مینو کھولیں',
  closeMenu: 'مینو بند کریں',
  fontSize: 'فونٹ سائز',
  fontSmall: 'چھوٹا',
  fontMedium: 'درمیانہ',
  fontLarge: 'بڑا',
  language: 'زبان',
  theme: 'تھیم',
  appearance: 'ظاہری شکل',
  logoutSwitchUser: 'لاگ آؤٹ / صارف تبدیل کریں',

  loginSubtitle: 'کاروباری مینجمنٹ سسٹم',
  emailAddress: 'ای میل ایڈریس',
  password: 'پاس ورڈ',
  loginBtn: 'لاگ ان کریں',
  signingIn: 'لاگ ان ہو رہا ہے...',
  googleSignIn: 'گوگل سے لاگ ان',
  localMode: '(مقامی موڈ)',
  forgotPassword: 'پاس ورڈ بھول گئے؟',
  userManual: 'استعمال کا طریقہ',
  firstOwnerHint:
    'پہلی بار مالک لاگ ان: کم از کم 6 حروف کا پاس ورڈ درج کریں یا گوگل سے لاگ ان استعمال کریں۔',
  enterEmailPasswordErr: 'براہ کرم ای میل اور پاس ورڈ دونوں درج کریں۔',
  invalidCredentialsErr: 'ای میل یا پاس ورڈ غلط ہے۔',
  forgotPasswordDesc:
    'اپنا ای میل ایڈریس درج کریں۔ مالک ترتیبات میں جا کر عملے کا پاس ورڈ تبدیل کر سکتا ہے۔',
  checkSendReset: 'ری سیٹ لنک بھیجیں',
  close: 'بند کریں',
  closeManual: 'رہنما بند کریں',
  manualTitle: 'استعمال کا طریقہ',

  welcome: 'خوش آمدید',
  role: 'عہدہ',
  companyProfile: 'کمپنی پروفائل',
  liveRatesNews: 'تازہ ریٹس اور خبریں',
  downloadFullExcel: 'مکمل سافٹ ویئر ایکسل میں ڈاؤن لوڈ کریں',
  buildingWorkbook: 'فائل تیار ہو رہی ہے...',
  rozanaEntryDesc:
    'وصول شدہ ادائیگی، وینڈر کو ادائیگی، اور اخراجات کا فوری اندراج۔',
  cashSaleHint: 'اسٹاک کم ہوگا · فروخت اور منافع میں شامل',
  customerReceivingHint: 'کسٹمر کا ادھار کم ہوگا · نئی فروخت نہیں',
  vendorPaymentHint: 'وینڈر کا قابل ادا بیلنس کم ہوگا · اخراجات نہیں',
  expenseHint: 'ناقابل واپسی · منافع و نقصان سے منہا',
  todaysCashSale: 'آج کی نقد فروخت',
  todaysReceiving: 'آج کی وصول شدہ ادائیگی',
  todaysExpense: 'آج کے اخراجات',
  todaysVendorPayment: 'آج کی وینڈر ادائیگی',
  totalPaymentDue: 'کل واجب الوصول رقم',
  netCustomerReceivable: 'کسٹمرز سے کل وصول طلب بیلنس',
  cashSalesTodayDesc: 'آج کی درج شدہ نقد فروخت',
  receivingsTodayDesc: 'آج کسٹمرز سے موصولہ رقم',
  expensesTodayDesc: 'آج کے ناقابل واپسی اخراجات',
  vendorPaymentsTodayDesc: 'آج وینڈرز کو ادا کی گئی رقم',
  paymentDueCap: 'واجب الوصول رقم',
  receivablePendingBills: 'بقایا بلوں کی وصول طلب رقم',
  pendingSaleCap: 'بقایا بل',
  invoicesUnpaid: 'غیر ادا شدہ بیلنس والے بل',
  notDispatchedCap: 'ارسال نہیں ہوئے',
  awaitingCourier: 'کورئیر ارسال کے منتظر',
  lowStockCap: 'کم اسٹاک',
  limitUnits: 'حد',
  onlineOrdersPending: 'زیر التواء آن لائن آرڈرز',
  activeOnlineQueue: 'آن لائن پلیٹ فارم آرڈرز',
  qrScannerTitle: 'بل کیو آر اسکینر اور فوری تلاش',
  qrScannerDesc: 'بل نمبر درج کریں یا کیو آر کوڈ اسکین کر کے فوری کھولیں۔',
  scanQr: 'اسکین کریں',
  stopCamera: 'کیمرہ بند کریں',
  invoiceNoPlaceholder: 'بل نمبر (مثلاً NA-1215)',
  open: 'کھولیں',
  importantTasks: 'اہم کام',
  importantTasksDesc: 'ٹیم کے لیے روزانہ کے اہم کام۔',
  addTaskPlaceholder: 'اہم کام شامل کریں...',
  add: 'شامل کریں',
  noTasksYet: 'ابھی کوئی کام درج نہیں ہے۔ اوپر نیا کام شامل کریں۔',
  quickNavigation: 'فوری رسائی',
  address: 'پتہ',
  city: 'شہر',
  phoneWhatsapp: 'فون / واٹس ایپ',
  email: 'ای میل',
  ntnGst: 'ٹیکس نمبر',
  owner: 'مالک',
  staff: 'عملہ',
  editInSettings: 'ترتیبات میں کمپنی پروفائل سے تبدیل کریں۔',
  viewOnlyOwnerEdit: 'صرف دیکھنے کی اجازت — مالک تبدیل کر سکتا ہے۔',
  typeInvoicePrompt: 'بل نمبر درج کریں مثلاً NA-1215۔',
  invoiceNotFound: 'بل نہیں ملا۔',
  cameraUnavailable: 'کیمرہ دستیاب نہیں یا اجازت نہیں ہے۔ اوپر بل نمبر درج کریں۔',
  dismiss: 'بند کریں',

  all: 'سب',
  method: 'طریقہ ادائیگی',
  note: 'نوٹ',
  optional: 'اختیاری',
  time: 'وقت',
  type: 'قسم',
  details: 'تفصیل',
  addedBy: 'درج کنندہ',
  actions: 'عمل',
  edit: 'ترمیم',
  delete: 'حذف کریں',
  confirmDelete: 'کیا آپ واقعی یہ اندراج حذف کرنا چاہتے ہیں؟ بیلنس اور اسٹاک خودکار درست ہو جائیں گے۔',
  confirmAdvance: 'پیشگی رقم کی تصدیق کریں',
  yesSaveAdvance: 'جی ہاں، پیشگی محفوظ کریں',
  confirmLowStock: 'کم اسٹاک فروخت کی تصدیق کریں',
  yesSaveAnyway: 'جی ہاں، محفوظ کریں',
  amountRequiredError: 'رقم درج کرنا ضروری ہے اور صفر سے زیادہ ہونی چاہیے۔',
  qtyRequiredError: 'تعداد صفر سے زیادہ ہونی چاہیے۔',
  rateRequiredError: 'نرخ صفر سے زیادہ ہونا چاہیے۔',
  selectItemError: 'براہ کرم اسٹاک سے آئٹم منتخب کریں۔',
  selectCustomerError: 'براہ کرم کسٹمر منتخب کریں۔',
  selectVendorError: 'براہ کرم وینڈر منتخب کریں۔',
  selectCategoryError: 'براہ کرم اخراجات کی قسم منتخب کریں۔',
  totalGreaterZeroError: 'کل رقم صفر سے زیادہ ہونی چاہیے۔',
  noEntriesFound: 'منتخب فلٹر کے لیے کوئی اندراج نہیں ملا۔',
  staffViewOnlyNote: 'عملہ صرف اندراج شامل اور دیکھ سکتا ہے۔ ترمیم یا حذف صرف مالک کر سکتا ہے۔',
  ownerCanEditDeleteNote: 'مالک اندراج میں ترمیم یا حذف کر سکتا ہے۔ بیلنس اور اسٹاک خودکار درست ہوں گے۔',

  selectItem: 'آئٹم منتخب کریں',
  availableStock: 'دستیاب اسٹاک',
  quantity: 'تعداد',
  rate: 'نرخ',
  discount: 'رعایت',
  walkInCustomer: 'نقد خریدار',
  customerNameOptional: 'کسٹمر کا نام (اختیاری)',
  stockWarningTitle: 'کم اسٹاک کی تنبیہ',
  stockWarningBody: 'درج کردہ تعداد دستیاب اسٹاک سے زیادہ ہے۔ کیا آپ پھر بھی یہ فروخت محفوظ کرنا چاہتے ہیں؟',
  cashSaleSaved: 'نقد فروخت محفوظ ہو گئی۔ اسٹاک کم اور آج کی فروخت و منافع میں شامل ہو گئی۔',
  cashSaleUpdated: 'نقد فروخت اپ ڈیٹ ہو گئی۔ اسٹاک اور حساب خودکار درست ہو گئے۔',
  cashSaleDeleted: 'نقد فروخت حذف ہو گئی۔ اسٹاک واپس اور حساب درست ہو گیا۔',
  cashSaleAccountingNote: 'یہ اندراج اسٹاک کم کرے گا، نقد یا بینک بڑھائے گا، اور آج کی فروخت و منافع میں شمار ہوگا۔ کسی کسٹمر کا ادھار تبدیل نہیں ہوگا۔',
  saveCashSale: 'نقد فروخت محفوظ کریں',
  recentCashSales: 'حالیہ نقد فروخت',

  selectCustomer: 'کسٹمر منتخب کریں',
  udhaarBeforeReceiving: 'وصولی سے پہلے واجب الوصول بیلنس',
  balanceAfterReceiving: 'وصولی کے بعد بیلنس',
  advanceAmount: 'پیشگی رقم',
  receivingSaved: 'وصول شدہ ادائیگی محفوظ ہو گئی۔ بیلنس اپ ڈیٹ ہو گیا۔',
  receivingUpdated: 'وصول شدہ ادائیگی اپ ڈیٹ ہو گئی۔ بیلنس خودکار درست ہو گیا۔',
  receivingDeleted: 'وصول شدہ ادائیگی حذف ہو گئی۔ بیلنس خودکار درست ہو گیا۔',
  receivingAccountingNote: 'یہ کسٹمر کا ادھار کم کرے گا۔ یہ نئی فروخت نہیں ہے اور فروخت میں دوبارہ شمار نہیں ہوگا۔',
  saveReceiving: 'وصول شدہ ادائیگی محفوظ کریں',
  recentReceivings: 'حالیہ وصول شدہ ادائیگیاں',
  customerAdvanceTitle: 'پیشگی وصولی کی تنبیہ',
  customerAdvanceBody: 'رقم کسٹمر کے بیلنس سے زیادہ ہے۔ اضافی رقم کسٹمر کی پیشگی رقم کے طور پر محفوظ ہوگی۔',

  selectVendor: 'وینڈر منتخب کریں',
  payableBeforePayment: 'ادائیگی سے پہلے واجب الادا بیلنس',
  balanceAfterPayment: 'ادائیگی کے بعد بیلنس',
  paymentSaved: 'وینڈر کو ادائیگی محفوظ ہو گئی۔ بیلنس اپ ڈیٹ ہو گیا۔',
  paymentUpdated: 'وینڈر کو ادائیگی اپ ڈیٹ ہو گئی۔ بیلنس خودکار درست ہو گیا۔',
  paymentDeleted: 'وینڈر کو ادائیگی حذف ہو گئی۔ بیلنس خودکار درست ہو گیا۔',
  vendorAccountingNote: 'یہ وینڈر کا واجب الادا بیلنس کم کرے گا۔ یہ اخراجات نہیں ہے اور منافع و نقصان میں شمار نہیں ہوگا۔',
  saveVendorPayment: 'ادائیگی محفوظ کریں',
  recentVendorPayments: 'حالیہ وینڈر ادائیگیاں',
  vendorAdvanceTitle: 'پیشگی ادائیگی کی تنبیہ',
  vendorAdvanceBody: 'رقم وینڈر کے واجب الادا بیلنس سے زیادہ ہے۔ اضافی رقم وینڈر کی پیشگی ادائیگی کے طور پر محفوظ ہوگی۔',

  category: 'قسم',
  paidToNote: 'کس کو ادا کیا / نوٹ',
  addCustomCategory: 'نئی قسم شامل کریں',
  newCategoryPlaceholder: 'نئی قسم کا نام',
  addCategoryBtn: 'شامل کریں',
  categoryAddedMsg: 'اخراجات کی نئی قسم محفوظ ہو گئی۔',
  expenseSaved: 'اخراجات محفوظ ہو گئے۔ نقد/بینک اور منافع و نقصان سے منہا ہو گئے۔',
  expenseUpdated: 'اخراجات اپ ڈیٹ ہو گئے۔ حساب خودکار درست ہو گیا۔',
  expenseDeleted: 'اخراجات حذف ہو گئے۔ حساب خودکار درست ہو گیا۔',
  expenseAccountingNote: 'یہ ناقابل واپسی خرچ ہے۔ نقد یا بینک بیلنس کم کرے گا اور منافع و نقصان سے منہا ہوگا۔',
  saveExpense: 'اخراجات محفوظ کریں',
  recentExpenses: 'حالیہ اخراجات',
  nonRefundableExpense: 'ناقابل واپسی اخراجات',

  todayOnly: 'صرف آج',
  allDates: 'تمام تاریخیں',
  dateFrom: 'تاریخ سے',
  dateTo: 'تاریخ تک',
  searchPlaceholder: 'آئٹم، کسٹمر، وینڈر، قسم یا نوٹ تلاش کریں...',
  cashIn: 'نقد آمد',
  cashOut: 'نقد خرچ',
  closingCash: 'اختتامی نقد',
  bankDigitalIn: 'بینک / ڈیجیٹل آمد',
  bankDigitalOut: 'بینک / ڈیجیٹل خرچ',
  netAllMethods: 'خالص (تمام ذرائع)',
  entryDeletedCorrected: 'اندراج حذف کر دیا گیا اور بیلنس و اسٹاک درست ہو گئے۔',
  entryUpdatedCorrected: 'اندراج اپ ڈیٹ کر دیا گیا اور بیلنس و اسٹاک درست ہو گئے۔',
  editEntryTitle: 'اندراج میں ترمیم کریں',
  saveChanges: 'تبدیلیاں محفوظ کریں',
  advanceBadge: 'پیشگی',
  item: 'آئٹم',
  partyOrCategory: 'نام / قسم',

  reportsTitle: 'کاروباری رپورٹس',
  reportsDesc: 'تاریخ یا طریقہ ادائیگی کے مطابق فلٹر کریں، CSV یا PDF محفوظ کریں۔',
  exportCsv: 'سی ایس وی ایکسپورٹ',
  downloadPdf: 'پی ڈی ایف ڈاؤن لوڈ',
  modeFilter: 'طریقہ فلٹر',
  allModes: 'تمام ذرائع',
  categoryFilter: 'قسم فلٹر',
  allCategories: 'تمام اقسام',
  subCategoryFilter: 'ذیلی قسم فلٹر',
  allSubCategories: 'تمام ذیلی اقسام',
  noSubCategory: 'بغیر ذیلی قسم',
  rows: 'تعداد',
  noRecords: 'منتخب رپورٹ اور فلٹر کے لیے کوئی ریکارڈ نہیں ملا۔',
  grossProfit: 'مجموعی منافع (فروخت + نقد فروخت - لاگت)',
  totalExpenses: 'کل اخراجات (ناقابل واپسی)',
  netProfit: 'خالص منافع (اخراجات کے بعد)',
  profitLossNote: 'نوٹ: وینڈر کو ادائیگی اخراجات میں شمار نہیں ہوتی اور کسٹمر سے وصولی نئی فروخت میں شمار نہیں ہوتی۔',
  dailyClosingTitle: 'یومیہ بندش',
  dailyClosingDesc: 'مذکورہ تاریخ کے حقیقی لین دین سے تیار کردہ براہ راست حساب:',
  todaySale: 'آج کی فروخت',
  onlineSale: 'آن لائن فروخت',
  returnsLabel: 'واپسی',
  bankIn: 'بینک آمد',
  jazzCashIn: 'جاز کیش آمد',
  easyPaisaIn: 'ایزی پیسہ آمد',
  todayPurchasePaid: 'آج کی خریداری (ادا شدہ)',
  extraExpense: 'اضافی اخراجات',
  carry: 'کیری',
  netClosing: 'خالص اختتامی رقم',

  vendorsTitle: 'وینڈرز',
  customersTitle: 'کسٹمرز',
  addVendor: 'وینڈر شامل کریں',
  editVendor: 'وینڈر میں ترمیم کریں',
  addCustomer: 'کسٹمر شامل کریں',
  editCustomer: 'کسٹمر میں ترمیم کریں',
  nameLabel: 'نام',
  phoneLabel: 'فون',
  openingBalance: 'ابتدائی بیلنس',
  billingAddress: 'بلنگ پتہ',
  billed: 'کل بل',
  returnsCol: 'واپسی',
  paid: 'ادا شدہ',
  printPdf: 'پرنٹ پی ڈی ایف',
  whatsapp: 'واٹس ایپ',
  closingBalance: 'اختتامی بیلنس',
  completeLedger: 'مکمل کھاتہ',
  cancelEdit: 'ترمیم منسوخ کریں',
  saveChangesBtn: 'تبدیلیاں محفوظ کریں',
  confirmPartyDelete: 'کیا آپ یہ ریکارڈ حذف کرنا چاہتے ہیں؟',
  noPartiesFound: 'کوئی ریکارڈ نہیں ملا۔',
  ref: 'حوالہ',

  back: 'واپس',
  backToList: 'فہرست پر واپس جائیں',
  onDashboardMsg: 'آپ ڈیش بورڈ پر ہیں',
  unsavedTitle: 'غیر محفوظ شدہ تبدیلیاں',
  unsavedBody: 'اس فارم میں غیر محفوظ شدہ تبدیلیاں موجود ہیں۔ کیا آپ پھر بھی واپس جانا چاہتے ہیں؟',
  stayOnForm: 'فارم پر رہیں',
  discardAndGoBack: 'چھوڑ کر واپس جائیں',
  addCashSale: 'نقد فروخت شامل کریں',
  addCustomerReceiving: 'وصول شدہ ادائیگی شامل کریں',
  addVendorPayment: 'وینڈر ادائیگی شامل کریں',
  addExpense: 'اخراجات شامل کریں',

  idleWarningTitle: 'خودکار لاگ آؤٹ کی تنبیہ',
  idleWarningBody: '1 منٹ میں خودکار لاگ آؤٹ ہو جائے گا۔',
  secondsRemaining: 'سیکنڈ باقی ہیں',
  stayLoggedIn: 'لاگ ان رہیں',
  logoutNow: 'ابھی لاگ آؤٹ کریں',
  loggedOutIdleMsg: '10 منٹ تک غیر فعال رہنے کی وجہ سے آپ کو خودکار لاگ آؤٹ کر دیا گیا ہے۔',

  carryInvoiceDesc: 'اسٹاک تبدیل کیے بغیر کیری انوائس بنائیں، پرنٹ کریں، پی ڈی ایف ڈاؤن لوڈ اور واٹس ایپ پر شیئر کریں۔',
  addCarryInvoice: 'نئی کیری انوائس',
  editCarryInvoice: 'کیری انوائس میں ترمیم کریں',
  invoiceNo: 'انوائس نمبر',
  noOfBoxBale: 'بکس / بال (پیکٹس) کی تعداد',
  via: 'ذریعہ',
  bySea: 'بحری راستے سے',
  byAir: 'ہوائی راستے سے',
  totalWeightKg: 'کل وزن',
  ratePerKg: 'ریٹ',
  totalAmount: 'کل رقم',
  thankYou: 'شکریہ',
  carryInvoiceFooterNote: 'نوٹ: براہ کرم یہ بل نقد ادا کریں۔',
  saveCarryInvoice: 'کیری انوائس محفوظ کریں',
  carryInvoiceSaved: 'کیری انوائس محفوظ ہو گئی۔',
  carryInvoiceUpdated: 'کیری انوائس اپ ڈیٹ ہو گئی۔',
  carryInvoiceDeleted: 'کیری انوائس حذف ہو گئی۔',
  shareWhatsApp: 'واٹس ایپ پر شیئر کریں',
  printDownloadPdf: 'پرنٹ / پی ڈی ایف',
  noCarryInvoices: 'کوئی کیری انوائس نہیں ملی۔',
  customerRequiredError: 'کسٹمر کا نام درج کرنا ضروری ہے۔',
  weightRequiredError: 'کل وزن صفر سے زیادہ ہونا چاہیے۔',
  boxCountRequiredError: 'بکس / بال (پیکٹس) کی تعداد صفر سے زیادہ ہونی چاہیے۔',
  carryInvoiceStockNote: 'کیری انوائس الگ بل ہے اور اس سے اسٹاک تبدیل نہیں ہوتا۔',
};

export const EXPENSE_CATEGORY_UR: Record<string, string> = {
  Tea: 'چائے',
  Food: 'کھانا',
  Salaries: 'تنخواہیں',
  Maintenance: 'مرمت و دیکھ بھال',
  'Utility Bills': 'بجلی گیس کے بل',
  Eidi: 'عیدی',
  Conveyance: 'آمد و رفت',
  Stationery: 'اسٹیشنری',
  Guests: 'مہمان',
  Rent: 'کرایہ',
  'Mobile/Internet': 'موبائل / انٹرنیٹ',
  Other: 'دیگر',
};

export const PAYMENT_METHOD_UR: Record<PaymentMethod, string> = {
  Cash: 'نقد',
  Bank: 'بینک',
  EasyPaisa: 'ایزی پیسہ',
  JazzCash: 'جاز کیش',
};

export const REPORT_TITLES_UR: Record<ReportId, string> = {
  1: 'فروخت کی رپورٹ',
  2: 'خریداری کی رپورٹ',
  3: 'اسٹاک کی رپورٹ',
  4: 'منافع کی رپورٹ',
  5: 'شپمنٹ کی رپورٹ',
  6: 'واجب الوصول رقم کی رپورٹ',
  7: 'وینڈر کھاتہ',
  8: 'کسٹمر کھاتہ',
  9: 'آئٹم کی تفصیلی رپورٹ',
  10: 'ارسال شدہ / غیر ارسال شدہ',
  11: 'اضافی اخراجات',
  12: 'کیری',
  13: 'بینک اور ڈیجیٹل',
};

export function translateExpenseCategory(cat: string, lang: LanguageOption): string {
  if (lang === 'en') return cat;
  return EXPENSE_CATEGORY_UR[cat] || cat;
}

export function translatePaymentMethod(method: PaymentMethod | string, lang: LanguageOption): string {
  if (lang === 'en') return method === 'EasyPaisa' ? 'Easypaisa' : method;
  return PAYMENT_METHOD_UR[method as PaymentMethod] || method;
}

export function translateScreenLabel(id: ScreenId, lang: LanguageOption): string {
  const t = getTranslations(lang);
  switch (id) {
    case 'dashboard': return t.dashboard;
    case 'rozana_entry': return t.rozanaEntry;
    case 'carry_invoice': return t.carryInvoice;
    case 'invoice_panel': return lang === 'ur' ? 'انوائسز' : 'Invoices';
    case 'sale': return t.navSale;
    case 'sale_return': return t.navSaleReturn;
    case 'purchase': return t.navPurchase;
    case 'inventory': return t.navInventory;
    case 'shipments': return t.navShipments;
    case 'reports': return t.navReports;
    case 'daily_closing': return t.navDailyClosing;
    case 'vendor': return t.vendorsTitle;
    case 'customer': return t.customersTitle;
    case 'chat': return t.navChat;
    case 'news_rates': return t.navNewsRates;
    case 'online': return t.navOnlineOrders;
    case 'settings': return t.settings;
    case 'ledger_assistant': return lang === 'ur' ? 'لیجر اسسٹنٹ' : 'Ledger Assistant';
    case 'birthstone_zaicha': return lang === 'ur' ? 'برتھ اسٹون اور زائچہ' : 'Birthstone & Zaicha';
    case 'production': return lang === 'ur' ? 'پروڈکشن (رنگ بنوانا)' : 'Production';
    case 'daraz_orders': return 'Daraz Orders';
    case 'sale_profit': return lang === 'ur' ? 'سیل اور منافع' : 'Sale & Profit';
    case 'subscription': return lang === 'ur' ? 'سبسکرپشن پلان' : 'Subscription';
    case 'owner_subscriptions': return lang === 'ur' ? 'میرا سبسکرپشن پینل' : 'Owner Panel';
  }
}

export function getTranslations(lang: LanguageOption): Translations {
  return lang === 'ur' ? UR : EN;
}

export interface UIPreferencesContextValue {
  language: LanguageOption;
  theme: ThemeMode;
  t: Translations;
  setLanguage: (lang: LanguageOption) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  registerPopupCloser: (id: string, close: () => void) => () => void;
  setDirtyForm: (id: string, dirty: boolean) => void;
}

const noopUnsub = () => {};

const UIPreferencesContext = createContext<UIPreferencesContextValue>({
  language: 'en',
  theme: 'light',
  t: EN,
  setLanguage: () => {},
  setTheme: () => {},
  toggleTheme: () => {},
  registerPopupCloser: () => noopUnsub,
  setDirtyForm: () => {},
});

export const UIPreferencesProvider: React.FC<{
  value: UIPreferencesContextValue;
  children: React.ReactNode;
}> = ({ value, children }) =>
  React.createElement(UIPreferencesContext.Provider, { value }, children);

export function useUI(): UIPreferencesContextValue {
  return useContext(UIPreferencesContext);
}

/** Registers an open modal/popup so pressing Back closes it before navigating back. */
export function usePopupBackGuard(id: string, isOpen: boolean, onClose: () => void): void {
  const { registerPopupCloser } = useUI();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    return registerPopupCloser(id, () => closeRef.current());
  }, [id, isOpen, registerPopupCloser]);
}

/** Marks a form dirty so pressing Back prompts for unsaved changes confirmation. */
export function useUnsavedGuard(id: string, isDirty: boolean): void {
  const { setDirtyForm } = useUI();

  useEffect(() => {
    setDirtyForm(id, isDirty);
    return () => {
      setDirtyForm(id, false);
    };
  }, [id, isDirty, setDirtyForm]);
}
