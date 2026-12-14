export type CompanyId = 'UK' | 'NL';
export type Scope = CompanyId | 'ALL';
export type Currency = 'GBP' | 'EUR' | 'USD';
export type Role = 'owner' | 'admin' | 'employee';

export interface Company { id: CompanyId; name: string; short: string; vat: string; reg: string; address: string; currency: Currency; invPrefix: string; nextNo: number; terms: string; defaultBankId: string }
export interface User { id: string; name: string; role: Role; title: string; commissionPct: number; probation: boolean; active: boolean; twoStep: boolean; deviceApproved: boolean }

export interface Party {
  id: string; name: string; kind: 'client' | 'supplier'; country: string; contact: string; email: string; phone: string;
  vat: string; vatVerified: boolean; company: CompanyId; ownerId: string; creditLimit: number; since: string;
  reliability: number; onTimePct: number;
  /** Client finance department mailbox. Proformas and reminders can go straight to it. */
  financeEmail?: string;
}
export interface LegalDoc { id: string; partyId: string; name: string; kind: string; at: string; sentTo?: string; sentAt?: string }
export interface BuyerGroup { id: string; name: string; memberIds: string[]; createdAt: string; ownerId: string }
export interface GroupMsg { id: string; groupId: string; at: string; byId: string; text: string; productIds: string[]; reach: number }
export interface DirectMsg { id: string; at: string; fromId: string; toId: string; text: string; read: boolean }
export interface Statement { id: string; bankId: string; name: string; at: string; period: string; rows: number }
export interface Carry { id: string; partyId: string; kind: 'client credit' | 'supplier credit'; amount: number; currency: Currency; from: string; to: string; note: string; at: string }
export interface Lead { id: string; name: string; country: string; byId: string; at: string; status: 'held' | 'conflict' | 'mapped'; conflictById?: string }
/** Groups of sensitive client information an employee only sees when the owner allows it. */
export type PrivacyField = 'contacts' | 'payments' | 'legal';
/** Time-boxed access. `clientIds` is a list, every client ('all') or just the employee's own book ('mine'). */
export interface Grant { id: string; userId: string; clientIds: string[] | 'all' | 'mine'; until: number; from?: number; fields?: PrivacyField[]; reason?: string; byId?: string; at?: string; revokedAt?: number }
export interface AccessRequest { id: string; userId: string; clientId: string; fields: PrivacyField[]; reason: string; hours: number; at: string; status: 'pending' | 'approved' | 'denied'; decidedAt?: string }
export interface AccessLog { id: string; at: string; userId: string; clientId?: string; kind: 'reveal' | 'grant' | 'revoke' | 'request' | 'deny' | 'policy' | 'map'; action: string; detail?: string }

export interface Product { id: string; brand: string; model: string; category: string; storage: string; colour: string; spec: string; cost: number; price: number; reorder: number; swatch: string }
export interface Lot { id: string; productId: string; company: CompanyId; warehouse: string; qty: number; reserved: number; receivedAt: string; unitCost: number }
export type MoveType = 'arrival' | 'sale' | 'reserve' | 'release' | 'transfer_out' | 'transfer_in' | 'writeoff' | 'adjust' | 'return';
export interface Movement { id: string; at: string; productId: string; company: CompanyId; warehouse: string; qty: number; type: MoveType; ref: string; byId: string; reason?: string; dealId?: string }

export interface Line { productId: string; qty: number; buy: number; sell: number }
export type DealType = 'buy' | 'sell' | 'b2b';
export type DealStatus = 'draft' | 'pending' | 'active' | 'completed' | 'cancelled';
export type StageKey =
  | 'check' | 'deposit' | 'po' | 'supplierInvoice' | 'advance' | 'proforma' | 'buyerPO' | 'prealert' | 'arrival'
  | 'shipAlert' | 'supplierPayment' | 'payment' | 'shipping' | 'awb' | 'invoice' | 'complete';

export interface Deal {
  id: string; ref: string; type: DealType; company: CompanyId; clientId?: string; supplierId?: string; employeeId: string;
  currency: Currency; lines: Line[]; vatCategory: string; terms: string; status: DealStatus; createdAt: string;
  done: Partial<Record<StageKey, { at: string; byId: string }>>; source: 'manual' | 'mercer'; notes?: string; delivery?: string;
}

export type DocType = 'PO' | 'PI' | 'INV' | 'SINV' | 'CN' | 'DN' | 'SHIP' | 'AWB' | 'BPO' | 'OTHER';
export type DocStatus = 'draft' | 'pending' | 'changes' | 'rejected' | 'approved' | 'sent' | 'part' | 'paid' | 'filed';
export interface Doc {
  id: string; ref: string; type: DocType; company: CompanyId; partyId: string; dealId?: string; currency: Currency;
  lines: { productId: string; qty: number; price: number }[]; vatCategory: string; vatRate: number; net: number; total: number;
  paid: number; bankId: string; date: string; due: string; status: DocStatus; byId: string; terms: string; notes?: string;
  signed?: boolean; stockEffect?: boolean; attachments: string[]; history: { at: string; byId: string; action: string }[];
}

export type PayKind = 'received' | 'advance_received' | 'deposit' | 'paid' | 'advance_paid' | 'refund' | 'charge' | 'expense' | 'transfer_in' | 'transfer_out';
export type PayMethod = 'Bank transfer' | 'Cash' | 'Cheque' | 'Card' | 'Other';
export interface Payment { method?: PayMethod; note?: string; recordedAt?: string; id: string; at: string; company: CompanyId; bankId: string; partyId?: string; dealId?: string; docId?: string; kind: PayKind; amount: number; currency: Currency; rate: number; byId: string; ref: string; matched: boolean }
export interface Bank { id: string; company: CompanyId; name: string; currency: Currency; account: string; sortOrIban: string; swift: string; opening: number }
export interface Expense { id: string; at: string; company: CompanyId; category: string; bankId: string; party: string; amount: number }

export interface Transfer { id: string; ref: string; from: CompanyId; to: CompanyId; currency: Currency; lines: Line[]; value: number; status: 'transit' | 'received'; sentAt: string; receivedAt?: string; settled: number }

export interface Task { id: string; assigneeId: string; title: string; priority: 'Low' | 'Normal' | 'High'; due: string; related?: string; done: boolean; byId: string; at: string }
export interface Notice { id: string; kind: string; title: string; body: string; at: string; read: boolean; route: string; forRoles: Role[]; forUserId?: string }
export interface Activity { id: string; at: string; userId: string; action: string; target: string; before?: string; after?: string; company?: CompanyId; unusual?: boolean }
export interface Memory { id: string; category: 'Clients' | 'Suppliers' | 'Employees' | 'Deals' | 'Preferences' | 'Notes'; subject: string; text: string; updatedAt: string }
export type ReminderTone = 'friendly' | 'firm' | 'final';
export interface Email { id: string; at: string; kind: string; to: string; subject: string; body: string; dealId?: string; byId: string; attachments: string[]; tone?: ReminderTone; partyId?: string }

export interface ActionDraft {
  kind: 'pi' | 'po' | 'email' | 'task' | 'assign' | 'credit' | 'report' | 'reminder';
  title: string;
  payload: Record<string, any>;
  status: 'pending' | 'confirmed' | 'cancelled';
  resultRoute?: string;
}
export interface Block {
  stats?: { label: string; value: string; tone?: 'good' | 'warn' | 'bad' | 'accent' }[];
  rows?: { title: string; sub?: string; value?: string; route?: string; tone?: 'good' | 'warn' | 'bad' | 'accent' }[];
  bars?: { label: string; value: number; display: string }[];
  chips?: { label: string; prompt?: string; route?: string }[];
}
export interface ChatMsg { id: string; from: 'user' | 'ai'; text: string; at: string; block?: Block; draft?: ActionDraft; voice?: boolean }

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  /** In a single-company view, count and list UK↔NL transfer paperwork. The combined view always leaves it out. */
  showIntercompany?: boolean;
  /** What employees cannot see unless the owner grants it, and the limits on any grant. */
  privacy: { mask: Record<PrivacyField, boolean>; maxHours: number; requireReason: boolean };
  hideCost: boolean; hideContacts: boolean; watermark: boolean; blockExport: boolean; approvedDevicesOnly: boolean; twoStep: boolean; unusualAlerts: boolean;
  notify: Record<string, boolean>;
  commission: { basis: 'profit' | 'sales'; threshold: number; bonusPct: number; payOnCollectedOnly: boolean };
  masters: Record<string, string[]>;
  templates: Record<string, { subject: string; body: string }>;
  fy: string;
  lastBackup: string;
  adminPerms: Record<string, boolean>;
  /** Editable tax categories and business rules. */
  vat: Record<string, number>;
  rules: { approvalLimit: number; marginFloor: number; creditWarnPct: number; creditRiskPct: number; reminderDays: number; paymentTermsDays: number };
  /** Currency the owner views deals in. 'DEAL' leaves each deal in its own currency. */
  displayCurrency: Currency | 'DEAL';
  /** Last exchange-rate refresh. Rates are to GBP. */
  fx: Record<Currency, number>;
  fxPrev: Record<Currency, number>;
  fxAt: string;
}

export interface AppState {
  version: number;
  signedIn: boolean;
  role: Role;
  scope: Scope;
  companies: Record<CompanyId, Company>;
  users: User[];
  parties: Party[];
  leads: Lead[];
  grants: Grant[];
  accessRequests: AccessRequest[];
  accessLog: AccessLog[];
  products: Product[];
  lots: Lot[];
  movements: Movement[];
  deals: Deal[];
  docs: Doc[];
  banks: Bank[];
  payments: Payment[];
  expenses: Expense[];
  transfers: Transfer[];
  tasks: Task[];
  notices: Notice[];
  activity: Activity[];
  memories: Memory[];
  emails: Email[];
  chat: ChatMsg[];
  commissionApproved: Record<string, boolean>;
  groups: BuyerGroup[];
  groupMsgs: GroupMsg[];
  dms: DirectMsg[];
  legalDocs: LegalDoc[];
  statements: Statement[];
  carries: Carry[];
  settings: Settings;
}
