import { useMemo, useState } from 'react';
import { Database, Search } from 'lucide-react';
import type { ErpState } from '../types';
import { formatLocalTime } from '../utils/format';

interface ErpExplorerProps {
  erpState: ErpState | null;
  loading: boolean;
}

type SectionKey = 'all' | 'purchase_orders' | 'ledger' | 'vendors' | 'approval_events';

export function ErpExplorer({ erpState, loading }: ErpExplorerProps) {
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState<SectionKey>('all');

  const sections = useMemo(() => {
    if (!erpState) return [];
    const all: Array<{ key: Exclude<SectionKey, 'all'>; title: string; rows: Array<Record<string, unknown>> }> = [
      { key: 'purchase_orders', title: 'Purchase Orders', rows: erpState.purchase_orders },
      { key: 'ledger', title: 'AP Ledger Entries', rows: erpState.ledger },
      { key: 'vendors', title: 'Approved Vendors', rows: erpState.vendors },
      { key: 'approval_events', title: 'Approval Audit Trail', rows: erpState.approval_events },
    ];
    return sectionFilter === 'all' ? all : all.filter((s) => s.key === sectionFilter);
  }, [erpState, sectionFilter]);

  const filterRows = (rows: Array<Record<string, unknown>>) => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(q))
    );
  };

  return (
    <div className="space-y-6">
      {/* Search & Section Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter vendors, PO numbers, invoices..."
            aria-label="Filter ERP records"
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs text-[#172033] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'All Tables'],
              ['purchase_orders', 'Purchase Orders'],
              ['ledger', 'AP Ledger'],
              ['vendors', 'Vendors'],
              ['approval_events', 'Approval Trail'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSectionFilter(key)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                sectionFilter === key
                  ? 'bg-[#111827] text-white'
                  : 'bg-[#F1F5F9] text-[#64748B] hover:text-[#172033]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading && !erpState ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-40 animate-pulse rounded-xl border border-[#E2E8F0] bg-white p-4"
            />
          ))}
        </div>
      ) : !erpState ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center">
          <Database className="mx-auto h-7 w-7 text-[#CBD5E1]" />
          <p className="mt-2 text-xs text-[#64748B]">
            ERP database state is currently unavailable.
          </p>
        </div>
      ) : (
        sections.map((section) => {
          const rows = filterRows(section.rows);
          return (
            <section
              key={section.key}
              className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs"
            >
              <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                <h2 className="text-xs font-semibold text-[#172033]">
                  {section.title}
                </h2>
                <span className="rounded-full bg-[#E2E8F0] px-2 py-0.5 text-[10px] font-semibold text-[#172033]">
                  {rows.length}
                </span>
              </div>
              <div className="max-h-80 overflow-x-auto overflow-y-auto">
                {rows.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[#64748B]">
                    No matching records found.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                      <tr>
                        {Object.keys(rows[0]).map((col) => (
                          <th key={col} className="whitespace-nowrap px-4 py-2.5 font-semibold">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {rows.map((row, idx) => (
                        <tr key={idx} className="transition hover:bg-[#F8FAFC]">
                          {Object.values(row).map((val, cIdx) => (
                            <td key={cIdx} className="px-4 py-2.5 text-[#172033]">
                              {formatLocalTime(val)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
