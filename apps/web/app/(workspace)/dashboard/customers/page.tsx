"use client";
import { TableSkeleton } from "../../../../src/ui/Skeleton";
import { TableExportModal } from "../../../../src/ui/TableExportModal";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Eye,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  deleteCustomer,
  getCustomers,
  restoreCustomer,
  type CustomerRecord,
} from "../../../../src/features/auth/services/api-client";
import {
  RecordVisibilitySelect,
  type RecordVisibility,
} from "../../../../src/ui/RecordVisibilitySelect";
import { DraftsTable } from "../../../../src/ui/DraftsTable";
import {
  deleteEntityDraft,
  loadEntityDrafts,
  type EntityDraft,
} from "../../../../src/ui/entity-drafts";
import { useAuth } from "../../../../src/features/auth/components/AuthProvider";
import {
  useLocale,
  useTranslations,
} from "../../../../src/i18n/LocaleProvider";
import { useAgencyBranchesAndEmployees } from "../../../../src/ui/useAgencyBranchesAndEmployees";
import { CustomSelect } from "../../../../src/ui/CustomSelect";
import { UnifiedDeleteModal } from "../../../../src/ui/UnifiedDeleteModal";
import { WhatsAppIcon } from "../../../../src/ui/WhatsAppIcon";
import { RecordOwnershipCell } from "../../../../src/ui/RecordOwnershipCell";
import {
  downloadTable,
  type ExportFormat,
} from "../../../../src/ui/table-export";
import {
  formatCompactRupees,
  formatExactRupees,
  formatPhoneDisplay,
  fullNameOf,
  getCityLabel,
  toWhatsAppDigits,
} from "../../../../src/features/management/customer-formatters";
import "../../../../src/styles/customers-hub.css";

type SortColumnId =
  | "name"
  | "phone"
  | "city"
  | "bookings"
  | "totalSpent"
  | "branch"
  | "createdAt";

const PAGE_SIZE = 15;

export default function CustomersPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { user } = useAuth();

  const [rows, setRows] = useState<CustomerRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | "INDIVIDUAL" | "COMPANY">(
    "",
  );
  const [cityFilter, setCityFilter] = useState("");
  const [leadFilter, setLeadFilter] = useState<"" | "NEW" | "BOOKED">("");
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [visibility, setVisibility] = useState<RecordVisibility>("active");
  const [customerDrafts, setCustomerDrafts] = useState<EntityDraft[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const [sort, setSort] = useState<{
    id: SortColumnId;
    direction: "asc" | "desc";
  }>({
    id: "createdAt",
    direction: "desc",
  });

  const { branches, employees } = useAgencyBranchesAndEmployees();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [selectedMenuOpen, setSelectedMenuOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomerRecord | null>(null);

  const downloadRef = useRef<HTMLDivElement>(null);
  const selectedDownloadRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const canManage = Boolean(
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes("booking:create"),
  );

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        downloadMenuOpen &&
        downloadRef.current &&
        !downloadRef.current.contains(event.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
      if (
        selectedMenuOpen &&
        selectedDownloadRef.current &&
        !selectedDownloadRef.current.contains(event.target as Node)
      ) {
        setSelectedMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [downloadMenuOpen, selectedMenuOpen]);

  const loadCustomers = useCallback(async () => {
    setCustomerDrafts(loadEntityDrafts("customers"));
    if (visibility === "drafts") {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await getCustomers({
        search: search.trim() || undefined,
        page,
        limit: PAGE_SIZE,
        sortBy: sort.id,
        sortDirection: sort.direction,
        type: typeFilter || undefined,
        city: cityFilter || undefined,
        leadStatus: leadFilter || undefined,
        branch: branchFilter || undefined,
        employee: employeeFilter || undefined,
        visibility,
      });
      setRows(result.data);
      setTotal(result.meta.total);
      setPages(result.meta.totalPages);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load customers",
      );
    } finally {
      setLoading(false);
    }
  }, [
    search,
    page,
    sort.id,
    sort.direction,
    typeFilter,
    cityFilter,
    leadFilter,
    branchFilter,
    employeeFilter,
    visibility,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCustomers();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadCustomers]);

  const cityOptions = useMemo(() => {
    const set = new Set<string>();
    for (const branch of branches) {
      if (branch.name?.trim()) set.add(branch.name.trim());
    }
    for (const row of rows) {
      const city = getCityLabel(row);
      if (city && city !== "—") set.add(city);
    }
    if (cityFilter) set.add(cityFilter);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [branches, rows, cityFilter]);

  const selectedRecords = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    return rows.filter((row) => selectedSet.has(row.id));
  }, [rows, selectedIds]);

  const allOnPageSelected =
    rows.length > 0 && rows.every((row) => selectedIds.includes(row.id));
  const someOnPageSelected =
    rows.some((row) => selectedIds.includes(row.id)) && !allOnPageSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someOnPageSelected;
    }
  }, [someOnPageSelected]);

  const hasAdvancedFilter = Boolean(branchFilter || employeeFilter);
  const hasAnyFilter = Boolean(
    search.trim() ||
    typeFilter ||
    cityFilter ||
    leadFilter ||
    hasAdvancedFilter,
  );

  function toggleSort(columnId: Exclude<SortColumnId, "createdAt">) {
    setPage(1);
    setSort((current) => ({
      id: columnId,
      direction:
        current.id === columnId && current.direction === "asc" ? "desc" : "asc",
    }));
  }

  function renderSortIcon(columnId: Exclude<SortColumnId, "createdAt">) {
    if (sort.id !== columnId) {
      return <ArrowUpDown size={13} aria-hidden="true" />;
    }
    return sort.direction === "asc" ? (
      <ArrowUp size={13} aria-hidden="true" />
    ) : (
      <ArrowDown size={13} aria-hidden="true" />
    );
  }

  function toggleSelectRow(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  function toggleSelectAllOnPage() {
    const pageIds = rows.map((row) => row.id);
    if (allOnPageSelected) {
      setSelectedIds((current) =>
        current.filter((id) => !pageIds.includes(id)),
      );
      return;
    }
    setSelectedIds((current) => [...new Set([...current, ...pageIds])]);
  }

  function clearAllFilters() {
    setSearch("");
    setTypeFilter("");
    setCityFilter("");
    setLeadFilter("");
    setBranchFilter("");
    setEmployeeFilter("");
    setPage(1);
  }

  async function buildAndExport(
    records: CustomerRecord[],
    format: ExportFormat,
    suffix: string,
  ) {
    await downloadTable(
      "Customers",
      [
        { header: "Name", values: records.map((r) => fullNameOf(r)) },
        {
          header: "Type",
          values: records.map((r) =>
            r.customerType === "COMPANY" ? "Company / Group" : "Individual",
          ),
        },
        { header: "Phone", values: records.map((r) => r.phone) },
        { header: "Email", values: records.map((r) => r.email ?? "") },
        {
          header: "City / Address",
          values: records.map((r) => getCityLabel(r)),
        },
        { header: "Bookings", values: records.map((r) => String(r.bookings)) },
        {
          header: "Total amount",
          values: records.map((r) => formatExactRupees(r.totalSpent ?? 0)),
        },
        { header: "GST", values: records.map((r) => r.gstNumber ?? "") },
      ],
      format,
      suffix,
    );
  }

  async function handleExportSelected(format: ExportFormat) {
    setSelectedMenuOpen(false);
    if (selectedRecords.length === 0) return;
    setExporting(true);
    try {
      await buildAndExport(selectedRecords, format, "selected");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to export selected customers",
      );
    } finally {
      setExporting(false);
    }
  }

  async function confirmBulkDelete() {
    if (selectedRecords.length === 0 || bulkDeleting) return;
    setBulkDeleting(true);
    setError("");
    try {
      await Promise.all(selectedRecords.map((item) => deleteCustomer(item.id)));
      setSelectedIds([]);
      await loadCustomers();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to remove selected customers",
      );
      await loadCustomers();
    } finally {
      setConfirmBulkOpen(false);
      setBulkDeleting(false);
    }
  }

  async function confirmDeleteSingleCustomer() {
    if (!deleteTarget || bulkDeleting) return;
    setBulkDeleting(true);
    setError("");
    try {
      await deleteCustomer(deleteTarget.id);
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
      await loadCustomers();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to remove customer",
      );
      setDeleteTarget(null);
    } finally {
      setBulkDeleting(false);
    }
  }

  const startIndex = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(total, page * PAGE_SIZE);
  const pageNumbers = Array.from({ length: Math.min(pages, 7) }, (_, i) => {
    if (pages <= 7) return i + 1;
    if (page <= 4) return i + 1;
    if (page >= pages - 3) return pages - 6 + i;
    return page - 3 + i;
  });

  return (
    <div className="customers-shell">
      <div className="customers-header-row">
        <div className="customers-title-group">
          <h1>{t("Customers")}</h1>
          <p className="customers-subtitle">
            {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}{" "}
            {total === 1 ? t("customer") : t("customers")}
          </p>
        </div>

        {canManage && (
          <Link href="/dashboard/customers/new" className="hub-add-pill">
            <Plus size={16} aria-hidden="true" />
            <span>{t("New customer")}</span>
          </Link>
        )}
      </div>

      <div className="customers-toolbar">
        <div className="customers-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="customers-search-input"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder={t("Search name or phone")}
            aria-label={t("Search name or phone")}
          />
          {search && (
            <button
              type="button"
              className="customers-search-clear"
              aria-label={t("Clear")}
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="customers-download-wrap" ref={downloadRef}>
          <button
            type="button"
            className="hub-download-pill"
            disabled={exporting}
            aria-expanded={downloadMenuOpen}
            aria-label={exporting ? t("Exporting…") : t("Download")}
            title={exporting ? t("Exporting…") : t("Download")}
            onClick={() => setDownloadMenuOpen((open) => !open)}
          >
            {exporting ? (
              <LoaderCircle size={15} className="spin" aria-hidden="true" />
            ) : (
              <Download size={15} aria-hidden="true" />
            )}
            <span>{exporting ? t("Exporting…") : t("Download")}</span>
          </button>
          <TableExportModal
            open={downloadMenuOpen}
            title="Customers"
            fileName="customers"
            rows={rows}
            totalRecords={total}
            selectedRows={selectedRecords}
            fetchAllRows={async () => {
              const collected: CustomerRecord[] = [];
              let nextPage = 1;
              let totalPagesToFetch: number;
              do {
                const res = await getCustomers({
                  search: search.trim() || undefined,
                  page: nextPage,
                  limit: 50,
                  sortBy: sort.id,
                  sortDirection: sort.direction,
                  type: typeFilter || undefined,
                  city: cityFilter || undefined,
                  leadStatus: leadFilter || undefined,
                  branch: branchFilter || undefined,
                  employee: employeeFilter || undefined,
                });
                collected.push(...res.data);
                totalPagesToFetch = res.meta.totalPages;
                nextPage += 1;
              } while (nextPage <= totalPagesToFetch && nextPage <= 20);
              return collected;
            }}
            columns={[
              { id: "name", label: "Name", value: (r) => fullNameOf(r) },
              {
                id: "type",
                label: "Type",
                value: (r) =>
                  r.customerType === "COMPANY" ? "Company" : "Individual",
              },
              { id: "phone", label: "Phone", value: (r) => r.phone },
              { id: "email", label: "Email", value: (r) => r.email ?? "" },
              {
                id: "city",
                label: "City / Address",
                value: (r) => r.city ?? r.address ?? "",
              },
              {
                id: "bookings",
                label: "Bookings",
                value: (r) => String(r.bookings),
              },
              {
                id: "totalAmount",
                label: "Total amount",
                value: (r) => String(r.totalSpent ?? 0),
              },
              { id: "gst", label: "GST", value: (r) => r.gstNumber ?? "" },
            ]}
            onClose={() => setDownloadMenuOpen(false)}
          />
        </div>
      </div>

      <div className="customers-dropdown-row">
        <RecordVisibilitySelect
          ariaLabel="Filter records"
          className="customers-dropdown"
          value={visibility}
          draftCount={customerDrafts.length}
          onChange={(next) => {
            setVisibility(next);
            setPage(1);
          }}
        />

        <CustomSelect
          aria-label={t("Type")}
          className={`customers-dropdown ${typeFilter ? "is-active" : ""}`}
          value={typeFilter}
          onChange={(event) => {
            setTypeFilter(event.target.value as "" | "INDIVIDUAL" | "COMPANY");
            setPage(1);
          }}
        >
          <option value="">{t("All types")}</option>
          <option value="INDIVIDUAL">{t("Individual")}</option>
          <option value="COMPANY">{t("Company / Group")}</option>
        </CustomSelect>

        <CustomSelect
          aria-label={t("City")}
          className={`customers-dropdown ${cityFilter ? "is-active" : ""}`}
          value={cityFilter}
          onChange={(event) => {
            setCityFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("All cities")}</option>
          {cityOptions.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </CustomSelect>

        <CustomSelect
          aria-label={t("Lead: All")}
          className={`customers-dropdown ${leadFilter ? "is-active" : ""}`}
          value={leadFilter}
          onChange={(event) => {
            setLeadFilter(event.target.value as "" | "NEW" | "BOOKED");
            setPage(1);
          }}
        >
          <option value="">{t("Lead: All")}</option>
          <option value="NEW">{t("New")}</option>
          <option value="BOOKED">{t("Booked")}</option>
        </CustomSelect>

        <button
          type="button"
          className={`icon-action-btn is-lg ${moreOpen || hasAdvancedFilter ? "is-active" : ""}`}
          aria-expanded={moreOpen}
          aria-label={t("Filter")}
          title={t("Filter")}
          style={{ marginLeft: "auto" }}
          onClick={() => setMoreOpen((open) => !open)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
        </button>
      </div>

      {moreOpen && (
        <div className="customers-advanced-filters">
          <label>
            <span>{t("Branch")}</span>
            <CustomSelect
              value={branchFilter}
              onChange={(event) => {
                setBranchFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All branches")}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.name}>
                  {branch.name}
                </option>
              ))}
            </CustomSelect>
          </label>

          <label>
            <span>{t("Staff")}</span>
            <CustomSelect
              value={employeeFilter}
              onChange={(event) => {
                setEmployeeFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All staff")}</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.name}>
                  {employee.name}
                </option>
              ))}
            </CustomSelect>
          </label>

          {hasAnyFilter && (
            <button
              type="button"
              className="customers-reset-btn"
              onClick={clearAllFilters}
            >
              {t("Clear filters")}
            </button>
          )}
        </div>
      )}

      <div
        className="customers-selection-bar"
        role="region"
        aria-label={t("Bulk selection actions")}
      >
        <span
          className={`customers-selection-count ${selectedIds.length > 0 ? "has-selection" : ""}`}
        >
          {selectedIds.length} {t("selected")}
        </span>

        <div className="customers-bulk-actions">
          <div className="customers-bulk-wrap" ref={selectedDownloadRef}>
            <button
              type="button"
              className="icon-action-btn"
              disabled={selectedIds.length === 0 || exporting}
              aria-expanded={selectedMenuOpen}
              aria-label={t("Download selected")}
              title={t("Download selected")}
              onClick={() => setSelectedMenuOpen((open) => !open)}
            >
              <Download size={15} aria-hidden="true" />
            </button>
            {selectedMenuOpen && selectedIds.length > 0 && (
              <div className="customers-download-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleExportSelected("csv")}
                >
                  CSV (.csv)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleExportSelected("xlsx")}
                >
                  Excel (.xlsx)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleExportSelected("pdf")}
                >
                  PDF (.pdf)
                </button>
              </div>
            )}
          </div>

          {canManage && (
            <button
              type="button"
              className="icon-action-btn is-danger"
              disabled={selectedIds.length === 0 || bulkDeleting}
              aria-label={t("Delete")}
              title={t("Delete")}
              onClick={() => setConfirmBulkOpen(true)}
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            className="icon-action-btn"
            disabled={selectedIds.length === 0}
            aria-label={t("Clear selection")}
            title={t("Clear selection")}
            onClick={() => setSelectedIds([])}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}

      <div className="customers-table-card">
        {visibility === "drafts" ? (
          <DraftsTable
            rows={customerDrafts.map((draft) => ({
              id: draft.id,
              title: draft.title,
              subtitle: draft.subtitle,
              updatedAt: draft.updatedAt,
              resumeHref: `/dashboard/customers/new?draftId=${encodeURIComponent(draft.id)}`,
            }))}
            columns={{ primary: "Name", secondary: "Phone" }}
            emptyTitle="No customer drafts"
            emptyDescription="Unfinished customers you leave before saving will appear here."
            emptyIcon={<Users size={24} aria-hidden="true" />}
            tableClassName="customers-table"
            scrollClassName="customers-table-scroll"
            emptyClassName="customers-empty"
            onDeleteDrafts={(ids) => {
              for (const id of ids) deleteEntityDraft("customers", id);
              setCustomerDrafts(loadEntityDrafts("customers"));
            }}
          />
        ) : loading ? (
          <TableSkeleton columns={6} rows={6} />
        ) : rows.length === 0 ? (
          <div className="customers-empty">
            <Users size={24} aria-hidden="true" />
            <strong>{t("No customers found")}</strong>
            <p>
              {hasAnyFilter
                ? t("Try clearing filters or searching another name or phone.")
                : t("Add your first customer to start managing contacts.")}
            </p>
            {hasAnyFilter && (
              <button
                type="button"
                className="customers-reset-btn"
                onClick={clearAllFilters}
              >
                {t("Clear filters")}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="customers-table-scroll">
              <table className="customers-table">
                <thead>
                  <tr>
                    <th className="customers-checkbox-col">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        className="customers-checkbox"
                        checked={allOnPageSelected}
                        aria-label={t("Select all")}
                        onChange={toggleSelectAllOnPage}
                      />
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`customers-sort-btn ${sort.id === "name" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("name")}
                      >
                        <span>{t("Name")}</span>
                        {renderSortIcon("name")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`customers-sort-btn ${sort.id === "phone" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("phone")}
                      >
                        <span>{t("Phone")}</span>
                        {renderSortIcon("phone")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`customers-sort-btn ${sort.id === "city" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("city")}
                      >
                        <span>{t("City")}</span>
                        {renderSortIcon("city")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`customers-sort-btn ${sort.id === "bookings" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("bookings")}
                      >
                        <span>{t("Bookings")}</span>
                        {renderSortIcon("bookings")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`customers-sort-btn ${sort.id === "totalSpent" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("totalSpent")}
                      >
                        <span>{t("Total amount")}</span>
                        {renderSortIcon("totalSpent")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`customers-sort-btn ${sort.id === "branch" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("branch")}
                      >
                        <span>{t("Branch · Added by")}</span>
                        {renderSortIcon("branch")}
                      </button>
                    </th>
                    <th aria-label={t("Actions")} />
                  </tr>
                </thead>
                <tbody>
                  {(sort.id === "branch"
                    ? [...rows].sort((a, b) => {
                        const cmp =
                          (a.branchName ?? "").localeCompare(
                            b.branchName ?? "",
                          ) || (a.addedBy ?? "").localeCompare(b.addedBy ?? "");
                        return sort.direction === "asc" ? cmp : -cmp;
                      })
                    : rows
                  ).map((customer) => {
                    const checked = selectedIds.includes(customer.id);
                    const name = fullNameOf(customer);
                    return (
                      <tr
                        key={customer.id}
                        className={checked ? "is-selected-row" : undefined}
                      >
                        <td className="customers-checkbox-col">
                          <input
                            type="checkbox"
                            className="customers-checkbox"
                            checked={checked}
                            aria-label={`${t("Select")} ${name}`}
                            onChange={() => toggleSelectRow(customer.id)}
                          />
                        </td>
                        <td>
                          <Link
                            href={`/dashboard/customers/${encodeURIComponent(customer.id)}`}
                            className="customers-name-link"
                          >
                            <span>{name || "—"}</span>
                            {customer.deletedAt && (
                              <span className="customers-company-tag">
                                {t("Deleted")}
                              </span>
                            )}
                            {customer.customerType === "COMPANY" && (
                              <span className="customers-company-tag">
                                {t("Company")}
                              </span>
                            )}
                          </Link>
                        </td>
                        <td className="customers-phone-cell">
                          {formatPhoneDisplay(customer.phone)}
                        </td>
                        <td>{getCityLabel(customer)}</td>
                        <td className="customers-bookings-cell">
                          {customer.bookings}{" "}
                          {customer.bookings === 1
                            ? t("booking")
                            : t("bookings")}
                        </td>
                        <td className="customers-amount-cell">
                          {formatCompactRupees(
                            customer.totalSpent ?? 0,
                            locale,
                          )}
                        </td>
                        <td>
                          <RecordOwnershipCell
                            branchName={customer.branchName}
                            addedBy={customer.addedBy}
                          />
                        </td>
                        <td>
                          <div className="icon-actions-group">
                            <Link
                              href={`/dashboard/customers/${encodeURIComponent(customer.id)}`}
                              className="icon-action-btn is-view"
                              title={t("View")}
                              aria-label={`${t("View")} ${name}`}
                            >
                              <Eye size={15} aria-hidden="true" />
                            </Link>
                            {canManage && (
                              <Link
                                href={`/dashboard/customers/${encodeURIComponent(customer.id)}/edit`}
                                className="icon-action-btn is-edit"
                                title={t("Edit")}
                                aria-label={`${t("Edit")} ${name}`}
                              >
                                <Pencil size={15} aria-hidden="true" />
                              </Link>
                            )}
                            {toWhatsAppDigits(customer.phone) && (
                              <a
                                href={`https://wa.me/${toWhatsAppDigits(customer.phone)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="icon-action-btn is-whatsapp"
                                title={t("Send WhatsApp")}
                                aria-label={`${t("Send WhatsApp")} ${name}`}
                              >
                                <WhatsAppIcon size={15} />
                              </a>
                            )}
                            {canManage &&
                              (customer.deletedAt ? (
                                <button
                                  type="button"
                                  className="table-restore-btn"
                                  disabled={restoringId === customer.id}
                                  onClick={async () => {
                                    setRestoringId(customer.id);
                                    try {
                                      await restoreCustomer(customer.id);
                                      await loadCustomers();
                                    } catch (cause) {
                                      setError(
                                        cause instanceof Error
                                          ? cause.message
                                          : "Unable to restore customer",
                                      );
                                    } finally {
                                      setRestoringId(null);
                                    }
                                  }}
                                >
                                  {restoringId === customer.id
                                    ? t("Restoring…")
                                    : t("Restore")}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="icon-action-btn is-danger"
                                  disabled={bulkDeleting}
                                  title={t("Delete")}
                                  aria-label={`${t("Delete")} ${name}`}
                                  onClick={() => setDeleteTarget(customer)}
                                >
                                  <Trash2 size={15} aria-hidden="true" />
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="customers-mobile-list">
              {rows.map((customer) => {
                const checked = selectedIds.includes(customer.id);
                const name = fullNameOf(customer);
                return (
                  <div key={customer.id} className="customers-mobile-card-row">
                    <input
                      type="checkbox"
                      className="customers-checkbox"
                      checked={checked}
                      aria-label={`${t("Select")} ${name}`}
                      onChange={() => toggleSelectRow(customer.id)}
                    />
                    <div className="customers-mobile-card-body">
                      <div className="customers-mobile-card-top">
                        <Link
                          href={`/dashboard/customers/${encodeURIComponent(customer.id)}`}
                          className="customers-name-link"
                        >
                          {name || "—"}
                        </Link>
                      </div>
                      <div className="customers-mobile-kv">
                        <span>{t("Phone")}</span>
                        <strong>{formatPhoneDisplay(customer.phone)}</strong>
                      </div>
                      <div className="customers-mobile-kv">
                        <span>{t("City")}</span>
                        <strong>{getCityLabel(customer)}</strong>
                      </div>
                      <div className="customers-mobile-kv">
                        <span>{t("Bookings")}</span>
                        <strong>
                          {customer.bookings}{" "}
                          {customer.bookings === 1
                            ? t("booking")
                            : t("bookings")}
                        </strong>
                      </div>
                      <div className="customers-mobile-kv">
                        <span>{t("Total spent")}</span>
                        <strong>
                          {formatCompactRupees(
                            customer.totalSpent ?? 0,
                            locale,
                          )}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {total > 0 && (
        <div className="customers-pagination">
          <span className="customers-range-text">
            {startIndex}–{endIndex} /{" "}
            {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}
          </span>
          <div className="customers-page-numbers">
            {pageNumbers.map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                className={`customers-page-btn ${page === pageNumber ? "is-active" : ""}`}
                onClick={() => setPage(pageNumber)}
              >
                {pageNumber}
              </button>
            ))}
          </div>
        </div>
      )}

      <UnifiedDeleteModal
        open={confirmBulkOpen}
        title="Delete selected customers?"
        name={`${selectedRecords.length} ${t("selected")}`}
        kind="customer"
        message="Booking records will stay intact. Only removed from customer list."
        confirmLabel="Delete"
        busy={bulkDeleting}
        onConfirm={() => void confirmBulkDelete()}
        onClose={() => setConfirmBulkOpen(false)}
      />

      <UnifiedDeleteModal
        open={Boolean(deleteTarget)}
        title="Delete customer?"
        name={
          deleteTarget
            ? fullNameOf(deleteTarget) || deleteTarget.phone || ""
            : ""
        }
        kind="customer"
        message="Booking records will stay intact. Only removed from customer list."
        confirmLabel="Delete"
        busy={bulkDeleting}
        onConfirm={() => void confirmDeleteSingleCustomer()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
