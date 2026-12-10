/**
 * قراردادهای لایه Repository — PHASE 2
 * ------------------------------------------------------
 * نقطه واحد ورود Interfaceها + DTOها.
 * ✅ این پوشه باید ۱۰۰٪ خالص بماند: هیچ import از @prisma/client یا @/lib/db.
 *    (گارد: scripts/audit-repository-boundary.sh)
 */

export * from "./dto";
export type { TransactionRepository, TransactionListOptions, TransactionListFilter, TransactionListResult, TransactionListSummary } from "./transaction.repository";
export type { ContractRepository, ContractUpsertInput, AgencyLookupRow } from "./contract.repository";
export type {
  ExpertRepository,
  ExpertListOptions,
  ExpertListFilter,
  ExpertWithInteractionsDTO,
  ExpertDistinctFields,
  ExpertUpsertInput,
  InteractionUpsertInput,
  InteractionListFilter,
} from "./expert.repository";
export type { VisitRepository, VisitListFilter, VisitListSummary, VisitUpsertInput } from "./visit.repository";
export type {
  MarketRepository,
  AdWindowFilter,
  AdWindowOptions,
  AdWindowRow,
  SupplyDemandUpsertInput,
} from "./market.repository";
export type { CustomerRepository, EventArmSyncUpdate } from "./customer.repository";
export type { ListingRepository, ListingCrmTransferUpdate, ListingInstagramPublicationUpdate } from "./listing.repository";
export type { AgentMemoryRepository } from "./agent-memory.repository";
export type { PolicyRepository } from "./policy.repository";
export type { PredictionRepository } from "./prediction.repository";
export type { OutcomeRepository } from "./outcome.repository";
export type { IntegrationRepository } from "./integration.repository";
export type { RequestRepository } from "./request.repository";

// ===================== نوشتار انبوه + رجیستری آگهی (P6.5-03) =====================

export type {
  BulkWriteStats,
  BulkUpsertOptions,
  PropertyBulkInput,
  ArmRequestBulkRow,
  PropertyRecordRepository,
  ArmListingCatalogRow,
  ArmRequestCatalogRow,
  ArmListingCatalogFilter,
  ArmRequestCatalogFilter,
  EnrichmentCounts,
  PendingEnrichmentRow,
  CatalogProjection,
  // DIR-M1-DEPT-001 (اولاً) — آمار کاتالوگ به تفکیک دپارتمان (چهار KPI کارت M1)
  DepartmentCatalogStat,
  // PN-084 (دستور ۳) — آمار استخراج اطلاعات مالک دپارتمان‌های سه‌گانه (KPI ششم M1)
  OwnerExtractionStat,
  // DIR-M1-TIER-001 (ثانیاً) — رکورد خام گروه همتا برای میانهٔ قیمت هر متر (طبقه‌بندی فرصت فروش)
  SaleTierSegmentRow,
  // DIR-M2-DEPT-STATS-001 (گام دوم-اولاً) — آمار کاتالوگ درخواست به تفکیک دپارتمان (پنج KPI کارت M2)
  DepartmentRequestCatalogStat,
} from "./bulk-write.repository";

// ===================== ConsultantScope (P6.5-02 / §۵.۲) =====================

export type {
  AccessScope,
  ScopeFilter,
  ScopeClause,
  ListingScopeQuery,
  CustomerScopeQuery,
  VisitScopeQuery,
  ScopedTransactionRepository,
  ScopedListingRepository,
  ScopedCustomerRepository,
  ScopedVisitRepository,
} from "./scope.repository";
export { scopeFromSession, defaultAccessScopeForRole, personalScopeClause } from "./scope.repository";
