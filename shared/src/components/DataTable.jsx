import { useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronUp, ChevronDown, FileText } from '../icons';
import { EmptyState } from './ui/DesignPrimitives';

const pageSizeOptions = [10, 25, 50, 100];

export default function DataTable({
    columns,
    data,
    defaultPageSize = 25,
    emptyMessage = 'No data available',
    rowKey = 'id',
    compact = true,
    onRowClick,
    stickyHeader = true,
    sortable = true,
}) {
    const [rawPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(defaultPageSize);
    const [sortKey, setSortKey] = useState(null);
    const [sortDir, setSortDir] = useState('asc');

    // Sorting
    const handleSort = (key) => {
        if (!sortable) return;
        if (sortKey === key) {
            setSortDir(d => d === 'asc' ? 'desc' : 'asc');
        } else {
            setSortKey(key);
            setSortDir('asc');
        }
    };

    const sortedData = sortKey
        ? [...data].sort((a, b) => {
            const aVal = a[sortKey];
            const bVal = b[sortKey];
            if (aVal == null) return 1;
            if (bVal == null) return -1;
            if (typeof aVal === 'number' && typeof bVal === 'number') {
                return sortDir === 'asc' ? aVal - bVal : bVal - aVal;
            }
            return sortDir === 'asc'
                ? String(aVal).localeCompare(String(bVal))
                : String(bVal).localeCompare(String(aVal));
        })
        : data;

    const totalItems = sortedData.length;
    const totalPages = Math.ceil(totalItems / pageSize);
    const currentPage = Math.max(1, Math.min(rawPage, totalPages || 1));
    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = Math.min(startIndex + pageSize, totalItems);
    const currentData = sortedData.slice(startIndex, endIndex);

    const handlePageChange = (page) => {
        setCurrentPage(Math.max(1, Math.min(page, totalPages)));
    };

    const handlePageSizeChange = (newSize) => {
        setPageSize(newSize);
        setCurrentPage(1);
    };

    if (data.length === 0) {
        return (
            <div className="rounded-[20px]" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
                <EmptyState icon={FileText} title={emptyMessage} ghostGrid />
            </div>
        );
    }

    const cellPadding = compact ? 'px-3 py-2.5 sm:px-4 sm:py-3' : 'px-3.5 py-3 sm:px-5 sm:py-4';
    const headerPadding = compact ? 'px-3 py-2.5 sm:px-4 sm:py-3' : 'px-3.5 py-3 sm:px-5 sm:py-4';

    return (
        <div
            className="flex flex-col overflow-hidden rounded-[18px] sm:rounded-[20px]"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)', border: '1px solid var(--line)' }}
        >
            {/* Table Container */}
            <div className="overflow-x-auto" style={{ WebkitOverflowScrolling: 'touch' }}>
                <table className="w-full text-xs sm:text-sm">
                    <thead className={stickyHeader ? 'sticky top-0 z-10' : ''}>
                        <tr style={{ backgroundColor: 'var(--tint-soft)' }}>
                            {columns.map((col, idx) => (
                                <th
                                    key={col.key || idx}
                                    className={`
                                        whitespace-nowrap text-left text-[11px] font-semibold uppercase tracking-wider
                                        ${headerPadding} ${col.className || ''}
                                    `}
                                    style={{ width: col.width, color: 'var(--muted)' }}
                                    aria-sort={sortKey === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                                >
                                    {sortable && col.key ? (
                                        <button
                                            type="button"
                                            className="flex w-full items-center gap-1.5 text-left focus:outline-none cursor-pointer"
                                            onClick={() => handleSort(col.key)}
                                            aria-label={`Sort by ${col.header}`}
                                        >
                                            <span>{col.header}</span>
                                            {sortKey === col.key && (
                                                <span style={{ color: 'var(--brand)' }} aria-hidden="true">
                                                    {sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                                </span>
                                            )}
                                        </button>
                                    ) : (
                                        <span>{col.header}</span>
                                    )}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--line)' }}>
                        {currentData.map((row, rowIdx) => (
                            <tr
                                key={row[rowKey] || rowIdx}
                                className={`
                                    table-row-hover transition-colors duration-150
                                    ${onRowClick ? 'cursor-pointer' : ''}
                                `}
                                style={{ borderColor: 'var(--line)' }}
                                tabIndex={onRowClick ? 0 : undefined}
                                role={onRowClick ? 'button' : undefined}
                                onClick={() => onRowClick && onRowClick(row)}
                                onKeyDown={(e) => {
                                    if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
                                        e.preventDefault();
                                        onRowClick(row);
                                    }
                                }}
                            >
                                {columns.map((col, colIdx) => (
                                    <td
                                        key={col.key || colIdx}
                                        className={`${cellPadding} ${col.cellClassName || ''}`}
                                        style={{ color: 'var(--ink)' }}
                                    >
                                        {col.render ? col.render(row, rowIdx + startIndex) : row[col.key]}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
                <div
                    className="flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4"
                    style={{ borderTop: '1px solid var(--line)', backgroundColor: 'var(--tint-soft)' }}
                >
                    {/* Info */}
                    <div className="text-xs" style={{ color: 'var(--muted)' }}>
                        Showing <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>{startIndex + 1}–{endIndex}</span> of <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>{totalItems}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end sm:gap-4">
                        {/* Page Size Selector */}
                        <div className="flex items-center gap-1.5">
                            <span className="text-xs" style={{ color: 'var(--muted)' }}>Rows:</span>
                            <select
                                value={pageSize}
                                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                                className="select-field h-8 w-auto min-w-[64px] py-1 pl-2.5 pr-7 text-xs"
                                aria-label="Rows per page"
                            >
                                {pageSizeOptions.map((size) => (
                                    <option key={size} value={size}>{size}</option>
                                ))}
                            </select>
                        </div>

                        {/* Page Navigation */}
                        <div className="flex items-center gap-1">
                            <button
                                onClick={() => handlePageChange(1)}
                                disabled={currentPage === 1}
                                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--surface)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                style={{ color: 'var(--ink)' }}
                                title="First page"
                                aria-label="First page"
                            >
                                <ChevronsLeft className="w-4 h-4" />
                            </button>
                            <button
                                onClick={() => handlePageChange(currentPage - 1)}
                                disabled={currentPage === 1}
                                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--surface)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                style={{ color: 'var(--ink)' }}
                                title="Previous page"
                                aria-label="Previous page"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>

                            <span
                                className="px-2.5 py-1 font-mono text-xs font-semibold rounded-lg"
                                style={{ backgroundColor: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--line)' }}
                            >
                                {currentPage} / {totalPages}
                            </span>

                            <button
                                onClick={() => handlePageChange(currentPage + 1)}
                                disabled={currentPage === totalPages}
                                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--surface)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                style={{ color: 'var(--ink)' }}
                                title="Next page"
                                aria-label="Next page"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                            <button
                                onClick={() => handlePageChange(totalPages)}
                                disabled={currentPage === totalPages}
                                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--surface)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                style={{ color: 'var(--ink)' }}
                                title="Last page"
                                aria-label="Last page"
                            >
                                <ChevronsRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Single page info */}
            {totalPages === 1 && totalItems > 0 && (
                <div
                    className="px-3.5 py-2.5 text-xs sm:px-4"
                    style={{ borderTop: '1px solid var(--line)', color: 'var(--muted)', backgroundColor: 'var(--tint-soft)' }}
                >
                    Showing all <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>{totalItems}</span> items
                </div>
            )}
        </div>
    );
}
