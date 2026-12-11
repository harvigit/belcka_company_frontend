'use client';

import React, {
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    Autocomplete,
    Avatar,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Drawer,
    FormControlLabel,
    FormGroup,
    IconButton,
    InputAdornment,
    Popover,
    Stack,
    Tabs,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Tooltip,
    Typography,
    CircularProgress,
} from '@mui/material';
import {
    IconArrowBackUp,
    IconCheck,
    IconExternalLink,
    IconEye,
    IconFilter,
    IconSearch,
    IconSend,
    IconTrash,
    IconX,
} from '@tabler/icons-react';
import {useSession} from 'next-auth/react';
import {User} from 'next-auth';
import {format, subDays} from 'date-fns';
import {
    createColumnHelper,
    SortingState,
    VisibilityState} from '@tanstack/react-table';
import {flexRender} from '@/utils/flexRender';
import Image from 'next/image';
import toast from 'react-hot-toast';
import {
    readListingTableState,
    removeListingTableState,
    writeListingTableState,
} from '@/utils/listingTableStateStorage';
import api from '@/utils/axios';
import {tableFilterOptions} from '@/utils/uniqueFilterOptions';
import {useServerTable} from '@/hooks/useServerTable';
import {usePersistentColumnVisibility} from '@/hooks/usePersistentColumnVisibility';
import TablePaginationFooter from '@/app/components/common/TablePaginationFooter';
import DateRangePickerBox from '@/app/components/common/DateRangePickerBox';
import CustomCheckbox from '@/app/components/forms/theme-elements/CustomCheckbox';
import SkeletonLoader from '@/app/components/SkeletonLoader';
import ExpenseAttachmentsDrawer from './components/ExpenseAttachmentsDrawer';
import {useProjectDetailFilters} from '@/app/components/apps/project/detail/ProjectDetailFiltersContext';
import {
    ExpenseApiRow,
    ExpenseListItem,
    ExpenseTabItem,
    ExpenseTabKey,
    capitalizeExpenseValue,
    getInitials,
    normalizeExpenseStatus,
} from './types';
import ExpenseDetailsDrawer from './components/ExpenseDetailsDrawer';
import VehicleExpenseDialog from './components/VehicleExpenseDialog';
import ExpenseStatusBadge from './components/ExpenseStatusBadge';
import BookkeeperStatusBadge from '@/app/components/common/BookkeeperStatusBadge';
import {RegPlate} from '@/app/components/apps/vehicles/shared';

type ExpenseRow = ExpenseApiRow;

const columnHelper = createColumnHelper<ExpenseRow>();

const COLUMN_LABELS: Record<string, string> = {
    date_added: 'Date',
    user_name: 'Submitted By',
    project_name: 'Project',
    address_name: 'Address',
    category_name: 'Category',
    receipt_date: 'Receipt Date',
    note: 'Description',
    total_amount: 'Amount',
    attachment_count: 'Receipt',
    status: 'Status',
    timesheet_status: 'Bookkeeper Status',
    actions: 'Actions',
};

const defaultFilters = {
    user_id: '' as string | number,
    project_id: '' as string | number,
    address_id: '' as string | number,
    category_id: '' as string | number,
    trade_id: '' as string | number,
    team_id: '' as string | number,
};

const DEFAULT_EXPENSE_PAGE_SIZE = 500;
const getDefaultExpenseSorting = (): SortingState => [
    {id: 'created_at', desc: true},
];

const BULK_BUTTON_SX = {
    px: 2.5,
    textTransform: 'none' as const,
    fontWeight: 600,
    borderRadius: '8px',
};

type ExpenseStoredPreferences = {
    startDate?: string | null;
    endDate?: string | null;
    sentStartDate?: string | null;
    sentEndDate?: string | null;
};

const parseStoredDate = (value?: string | null) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
};

const formatAmount = (currency: string, amount: number) =>
    `${currency}${Number(amount || 0).toFixed(2)}`;

const getNumericResponseValue = (
    response: any,
    keys: string[],
    fallback = 0,
) => {
    for (const key of keys) {
        const value = response?.[key] ?? response?.data?.[key];
        const amount = Number(value);
        if (Number.isFinite(amount)) return amount;
    }

    return fallback;
};

const mapApiRowToListItem = (row: ExpenseRow): ExpenseListItem => {
    const name = row.user_name?.trim() || 'Unknown';
    const apiStatus = normalizeExpenseStatus(row.status);

    return {
        id: row.id,
        date: row.date_added || '-',
        submittedBy: {
            name,
            role: row.trade_name?.trim() || '—',
            initials: getInitials(name),
            avatarUrl: row.user_thumb_image || null,
        },
        project: row.project_name?.trim() || '-',
        address: row.address_name?.trim() || '-',
        category: capitalizeExpenseValue(row.category_name),
        receiptDate: row.receipt_date || '-',
        description: row.note?.trim() || '-',
        amount: Number(row.total_amount || 0),
        currency: row.currency || '£',
        status: apiStatus ?? 'pending',
        canEdit: row.can_edit ?? apiStatus !== 'sent',
        canReject: Boolean(row.can_reject),
        attachmentCount: Number(row.attachment_count || 0),
        statusUpdatedBy: row.status_updated_by ?? null,
        statusUpdatedByName: row.status_updated_by_name ?? null,
        statusUpdatedAt: row.status_updated_at ?? null,
        sentBy: row.sent_by ?? null,
        sentByName: row.sent_by_name ?? null,
        sentAt: row.sent_at ?? null,
        timesheetDate: row.timesheet_date ?? null,
        vehicle: row.vehicle,
    };
};

// Vehicle expense rows have negative ids so they never mix with company expense ids.
const isVehicleId = (id: number) => id < 0;
const splitExpenseIds = (ids: number[]) => ({
    expenseIds: ids.filter((id) => !isVehicleId(id)),
    vehicleIds: ids.filter(isVehicleId),
});

const ExpenseList = ({
    projectId,
    embedded = false,
}: {
    projectId?: number;
    embedded?: boolean;
} = {}) => {
    const session = useSession();
    const user = session.data?.user as User & {
        company_id?: number | null;
        id?: string | number | null;
        user_role_id?: number | string | null;
    };
    // Only company admins can delete expenses (including locked / paid ones).
    const isAdmin = Number(user?.user_role_id) === 1;
    const sharedFilters = useProjectDetailFilters();
    const expensePreferencesKey = useMemo(
        () =>
            user?.id && user?.company_id
                ? `expense-list-filters_${user.id}_${user.company_id}`
                : '',
        [user?.id, user?.company_id],
    );

    const [data, setData] = useState<ExpenseRow[]>([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState({
        ...defaultFilters,
        project_id: projectId ?? defaultFilters.project_id,
    });
    const [tempFilters, setTempFilters] = useState({
        ...defaultFilters,
        project_id: projectId ?? defaultFilters.project_id,
    });
    const [filterOpen, setFilterOpen] = useState(false);
    const [sorting, setSorting] = useState<SortingState>(
        getDefaultExpenseSorting,
    );
    const {columnVisibility, onColumnVisibilityChange: setColumnVisibility} =
        usePersistentColumnVisibility({
            storageKey: `cv_${user?.company_id}_${user?.id ?? 'user'}_expenses`,
            enabled: Boolean(user?.company_id),
            alwaysVisibleColumns: ['select', 'actions'],
        });
    const [columnMenuAnchor, setColumnMenuAnchor] = useState<null | HTMLElement>(
        null,
    );
    const [columnSearch, setColumnSearch] = useState('');
    const [activeTab, setActiveTab] = useState<ExpenseTabKey>('all');
    const [tabCounts, setTabCounts] = useState<Record<ExpenseTabKey, number>>({
        all: 0,
        pending: 0,
        approved: 0,
        sent: 0,
        rejected: 0,
    });
    const [tabAmountTotal, setTabAmountTotal] = useState(0);
    const [tabAmountCurrency, setTabAmountCurrency] = useState('£');

    const [startDate, setStartDate] = useState<Date | null>(
        null,
    );
    const [endDate, setEndDate] = useState<Date | null>(
        null,
    );
    const [sentStartDate, setSentStartDate] = useState<Date | null>(null);
    const [sentEndDate, setSentEndDate] = useState<Date | null>(null);

    const [users, setUsers] = useState<any[]>([]);
    const [projects, setProjects] = useState<any[]>([]);
    const [addresses, setAddresses] = useState<any[]>([]);
    const [categories, setCategories] = useState<any[]>([]);
    const [teams, setTeams] = useState<any[]>([]);
    const [trades, setTrades] = useState<any[]>([]);

    const [selectedRowIds, setSelectedRowIds] = useState<Set<number>>(new Set());
    const [isSelectAll, setIsSelectAll] = useState(false);

    const [detailOpen, setDetailOpen] = useState(false);
    const [selectedExpenseId, setSelectedExpenseId] = useState<number | null>(
        null,
    );
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [detailsExpense, setDetailsExpense] = useState<ExpenseListItem | null>(
        null,
    );
    const [sendDateDialogOpen, setSendDateDialogOpen] = useState(false);
    const [sendDate, setSendDate] = useState(format(new Date(), 'yyyy-MM-dd'));
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [deleteExpenseIds, setDeleteExpenseIds] = useState<number[]>([]);
    const [isDeleting, setIsDeleting] = useState(false);
    const [unapproveDialogOpen, setUnapproveDialogOpen] = useState(false);
    const [isUnapproving, setIsUnapproving] = useState(false);
    const [pendingDialogMode, setPendingDialogMode] = useState<
        'unapprove' | 'back-to-pending'
    >('unapprove');
    const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
    const [rejectExpenseIds, setRejectExpenseIds] = useState<number[]>([]);
    const [rejectNote, setRejectNote] = useState('');
    const [isRejecting, setIsRejecting] = useState(false);
    const [preferencesHydrated, setPreferencesHydrated] = useState(false);
    const restoredPreferencesKeyRef = useRef('');
    const skipNextDependencyPageResetRef = useRef(false);

    useEffect(() => {
        if (!projectId) return;
        if (!preferencesHydrated) return;
        setFilters((prev) => ({...prev, project_id: projectId}));
        setTempFilters((prev) => ({...prev, project_id: projectId}));
    }, [projectId, preferencesHydrated]);
    const [editingAmount, setEditingAmount] = useState<{ id: number | null }>({
        id: null,
    });
    const [amountInputValue, setAmountInputValue] = useState('');
    const [savingAmountIds, setSavingAmountIds] = useState<Set<number>>(
        new Set(),
    );

    const [vehicleExpense, setVehicleExpense] = useState<ExpenseListItem | null>(null);

    const openExpenseDetail = (expenseId: number) => {
        if (isVehicleId(expenseId)) {
            setVehicleExpense(listItems.find((item) => item.id === expenseId) ?? null);
            return;
        }
        setSelectedExpenseId(expenseId);
        setDetailOpen(true);
    };

    const closeExpenseDetail = () => {
        setDetailOpen(false);
        setSelectedExpenseId(null);
    };

    const openExpenseDetailsDrawer = (expense: ExpenseListItem) => {
        if (expense.vehicle) {
            setVehicleExpense(expense);
            return;
        }
        setDetailsExpense(expense);
        setDetailsOpen(true);
    };

    const closeExpenseDetailsDrawer = () => {
        setDetailsOpen(false);
        setDetailsExpense(null);
    };

    // Inline amount edit is blocked only for sent records, not by timesheet lock (can_edit).
    const canInlineEditAmount = (row: ExpenseRow) => {
        if (row.vehicle) return false;
        const status = normalizeExpenseStatus(row.status);
        return status !== 'sent';
    };

    const startEditAmount = (row: ExpenseRow) => {
        if (!canInlineEditAmount(row) || savingAmountIds.has(row.id)) return;
        setEditingAmount({id: row.id});
        setAmountInputValue(String(Number(row.total_amount || 0)));
    };

    const cancelEditAmount = () => {
        setEditingAmount({id: null});
        setAmountInputValue('');
    };

    const saveExpenseAmount = async (row: ExpenseRow, rawValue: string) => {
        if (!canInlineEditAmount(row)) {
            cancelEditAmount();
            return;
        }

        const nextAmount = Number(rawValue);
        if (!Number.isFinite(nextAmount) || nextAmount < 0) {
            toast.error('Please enter a valid amount.');
            return;
        }

        const currentAmount = Number(row.total_amount || 0);
        if (Math.abs(nextAmount - currentAmount) < 0.00001) {
            cancelEditAmount();
            return;
        }

        setSavingAmountIds((prev) => new Set(prev).add(row.id));
        setEditingAmount({id: null});
        try {
            const res = await api.post('/expense/update-amount', {
                expense_id: row.id,
                total_amount: nextAmount,
            });
            toast.success(res.data?.message || 'Expense amount updated successfully');
            const savedAmount = Number(res.data?.info?.total_amount ?? nextAmount) || 0;
            // Shift the header total by this row's change, since the total spans all pages.
            setTabAmountTotal((prev) => prev + (savedAmount - currentAmount));
            setData((prev) =>
                prev.map((item) =>
                    item.id === row.id
                        ? {
                            ...item,
                            total_amount: savedAmount,
                        }
                        : item,
                ),
            );
        } catch (error: any) {
            toast.error(
                error?.response?.data?.message || 'Failed to update expense amount',
            );
        } finally {
            setSavingAmountIds((prev) => {
                const next = new Set(prev);
                next.delete(row.id);
                return next;
            });
            setAmountInputValue('');
        }
    };

    const columns = [
        {
            id: 'select',
            header: () => (
                <Stack direction="row" alignItems="center">
                    <CustomCheckbox
                        className="header-checkbox"
                        checked={
                            isSelectAll ||
                            (data.length > 0 &&
                                data.every((row) => selectedRowIds.has(row.id)))
                        }
                        indeterminate={
                            !isSelectAll &&
                            selectedRowIds.size > 0 &&
                            selectedRowIds.size < data.length
                        }
                        onClick={(e: React.MouseEvent) => e.stopPropagation()}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                            e.stopPropagation();
                            e.preventDefault();
                            handleToggleSelectAll(e.target.checked);
                        }}
                    />
                </Stack>
            ),
            cell: ({row}: any) => {
                const item = row.original as ExpenseRow;
                const isChecked = isSelectAll || selectedRowIds.has(item.id);

                return (
                    <Stack direction="row" alignItems="center">
                        <CustomCheckbox
                            checked={isChecked}
                            onClick={(e: React.MouseEvent) => e.stopPropagation()}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                e.stopPropagation();
                                e.preventDefault();
                                handleToggleSelect(item.id);
                            }}
                        />
                    </Stack>
                );
            },
            enableSorting: false,
            enableHiding: false,
        },

        columnHelper.accessor('date_added', {
            id: 'date_added',
            header: 'Date',
            cell: (info: any) => (
                <Typography className="f-14">{info.getValue() || '-'}</Typography>
            ),
        }),

        columnHelper.accessor('user_name', {
            id: 'user_name',
            header: 'Submitted By',
            cell: (info: any) => {
                const row = info.row.original as ExpenseRow;
                const name = row.user_name?.trim() || 'Unknown';

                return (
                    <Stack direction="row" alignItems="center" spacing={4}>
                        <Avatar
                            src={row.user_thumb_image || '/images/users/user.png'}
                            alt={name}
                            sx={{width: 36, height: 36}}
                        />
                        <Box>
                            <Typography
                                className="f-14"
                                color="textPrimary"
                                sx={{width: 150}}
                            >
                                {name}
                            </Typography>
                            <Typography
                                color="textSecondary"
                                variant="subtitle1"
                                width={150}
                                noWrap
                            >
                                {row.trade_name?.trim() || '—'}
                            </Typography>
                        </Box>
                    </Stack>
                );
            },
            enableSorting: true,
        }),

        columnHelper.accessor('project_name', {
            id: 'project_name',
            header: 'Project',
            cell: (info: any) => (
                <Tooltip title={info.getValue() ?? ''}>
                    <Typography
                        className="f-14"
                        sx={{
                            display: '-webkit-box',
                            WebkitBoxOrient: 'vertical',
                            WebkitLineClamp: 1,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            wordBreak: 'break-word',
                            minWidth: '120px',
                            width: '100%',
                            maxWidth: '120px',
                            borderRadius: 1,
                            border: '1px solid transparent',
                            transition: 'all 0.2s ease',
                        }}
                    >
                        {info.getValue() || '-'}
                    </Typography>
                </Tooltip>
            ),
            enableSorting: true,
        }),

        columnHelper.accessor('address_name', {
            id: 'address_name',
            header: 'Address',
            cell: (info: any) => (
                <Tooltip title={info.getValue() ?? ''}>
                    <Typography
                        className="f-14"
                        sx={{
                            display: '-webkit-box',
                            WebkitBoxOrient: 'vertical',
                            WebkitLineClamp: 1,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            wordBreak: 'break-word',
                            minWidth: '120px',
                            width: '100%',
                            maxWidth: '120px',
                            borderRadius: 1,
                            border: '1px solid transparent',
                            transition: 'all 0.2s ease',
                        }}
                    >
                        {info.getValue() || '-'}
                    </Typography>
                </Tooltip>
            ),
            enableSorting: true,
        }),

        columnHelper.accessor('category_name', {
            id: 'category_name',
            header: 'Category',
            cell: (info: any) => {
                const value = info.getValue();

                return (
                    <Box>
                        {value ? (
                            <Tooltip title={value ?? ''}>
                                <Typography
                                    component="span"
                                    sx={{
                                        display: '-webkit-box',
                                        WebkitBoxOrient: 'vertical',
                                        WebkitLineClamp: 1,
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        wordBreak: 'break-word',
                                        minWidth: '120px',
                                        width: '100%',
                                        maxWidth: '120px',
                                        borderRadius: 1,
                                        border: '1px solid transparent',
                                        transition: 'all 0.2s ease',
                                    }}
                                >
                                    {value}
                                </Typography>
                            </Tooltip>
                        ) : (
                            <Typography className="f-14">-</Typography>
                        )}
                    </Box>
                );
            },
            enableSorting: true,
        }),

        // the car registration given with the expense, shown like on Vehicles > Expenses
        columnHelper.accessor('car_register_number', {
            id: 'car_register_number',
            header: 'Vehicle number',
            cell: (info: any) => {
                const value = (info.getValue() ?? '').trim();

                return value ? <RegPlate registration={value} /> : <Typography className="f-14">-</Typography>;
            },
            enableSorting: false,
        }),

        columnHelper.accessor('receipt_date', {
            id: 'receipt_date',
            header: 'Receipt Date',
            cell: (info: any) => (
                <Typography className="f-14">{info.getValue() || '-'}</Typography>
            ),
        }),

        columnHelper.accessor('note', {
            id: 'note',
            header: 'Description',
            cell: (info: any) => (
                <Tooltip title={info.getValue() ?? ''}>
                    <Typography
                        className="f-14"
                        sx={{
                            display: '-webkit-box',
                            WebkitBoxOrient: 'vertical',
                            WebkitLineClamp: 1,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            wordBreak: 'break-word',
                            minWidth: '120px',
                            width: '100%',
                            maxWidth: '120px',
                            borderRadius: 1,
                            border: '1px solid transparent',
                            transition: 'all 0.2s ease',
                        }}
                    >
                        {info.getValue() || '-'}
                    </Typography>
                </Tooltip>
            ),
            enableSorting: true,
        }),

        columnHelper.accessor('total_amount', {
            id: 'total_amount',
            header: 'Amount',
            cell: (info: any) => {
                const row = info.row.original as ExpenseRow;
                const currency = row.currency || '£';
                const canEdit = canInlineEditAmount(row);
                const isEditing = editingAmount.id === row.id;
                const isSaving = savingAmountIds.has(row.id);

                return (
                    <Stack
                        direction="row"
                        alignItems="center"
                        sx={{px: 1.5, minWidth: 96}}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {isSaving ? (
                            <CircularProgress size={16}/>
                        ) : isEditing ? (
                            <TextField
                                className="f-14"
                                size="small"
                                value={amountInputValue}
                                autoFocus
                                type="text"
                                inputMode="decimal"
                                variant="standard"
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => {
                                    const value = e.target.value;
                                    if (value === '' || /^\d*\.?\d{0,2}$/.test(value)) {
                                        setAmountInputValue(value);
                                    }
                                }}
                                onBlur={() => {
                                    if (amountInputValue === '') {
                                        cancelEditAmount();
                                        return;
                                    }
                                    void saveExpenseAmount(row, amountInputValue);
                                }}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        if (amountInputValue === '') return;
                                        void saveExpenseAmount(row, amountInputValue);
                                    }
                                    if (e.key === 'Escape') {
                                        e.preventDefault();
                                        cancelEditAmount();
                                    }
                                }}
                                InputProps={{
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <Typography className="f-14" fontWeight={600}>
                                                {currency}
                                            </Typography>
                                        </InputAdornment>
                                    ),
                                }}
                            />
                        ) : (
                            <Typography
                                className="f-14"
                                fontWeight={600}
                                onClick={() => startEditAmount(row)}
                                sx={{
                                    px: 1,
                                    py: 0.5,
                                    borderRadius: 1,
                                    cursor: canEdit ? 'pointer' : 'default',
                                    border: '1px solid transparent',
                                    transition: 'all 0.2s ease',
                                    ...(canEdit
                                        ? {
                                            '&:hover': {
                                                border: '1px solid #1976d2',
                                            },
                                        }
                                        : {}),
                                }}
                            >
                                {formatAmount(currency, Number(info.getValue() || 0))}
                            </Typography>
                        )}
                    </Stack>
                );
            },
        }),

        columnHelper.accessor('attachment_count', {
            id: 'attachment_count',
            header: 'Receipt',
            cell: (info: any) => {
                const row = info.row.original as ExpenseRow;
                const count = Number(info.getValue() || 0);

                return (
                    <Box>
                        {count > 0 ? (
                            <Box
                                component="button"
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    openExpenseDetail(row.id);
                                }}
                                sx={{
                                    display: 'inline-flex',
                                    width: '100px',
                                    alignItems: 'center',
                                    gap: 0.5,
                                    border: 'none',
                                    background: 'none',
                                    p: 0,
                                    cursor: 'pointer',
                                    color: 'primary.main',
                                    fontSize: 14,
                                    fontWeight: 500,
                                    fontFamily: 'inherit',
                                    '&:hover': {textDecoration: 'underline'},
                                }}
                            >
                                View receipt
                                <IconExternalLink size={14}/>
                            </Box>
                        ) : (
                            <Typography className="f-14" color="text.secondary">
                                —
                            </Typography>
                        )}
                    </Box>
                );
            },
            enableSorting: true,
        }),

        columnHelper.accessor('status', {
            id: 'status',
            header: 'Status',
            cell: (info: any) => {
                const row = info.row.original as ExpenseRow;

                return (
                    <Box sx={{display: 'flex', justifyContent: 'center'}}>
                        <ExpenseStatusBadge
                            status={normalizeExpenseStatus(row.status) ?? 'pending'}
                            date={row.timesheet_date}
                        />
                    </Box>
                );
            },
            enableSorting: true,
        }),

        columnHelper.accessor('timesheet_status', {
            id: 'timesheet_status',
            header: 'Bookkeeper Status',
            cell: (info: any) => {
                const row = info.row.original as ExpenseRow;

                return (
                    <Box sx={{display: 'flex', justifyContent: 'center'}}>
                        {/* Bookkeeper status only applies once the record is sent. */}
                        <BookkeeperStatusBadge
                            status={
                                normalizeExpenseStatus(row.status) === 'sent'
                                    ? row.timesheet_status
                                    : null
                            }
                        />
                    </Box>
                );
            },
            enableSorting: true,
        }),

        columnHelper.display({
            id: 'actions',
            header: 'Actions',
            cell: (info: any) => {
                const expense = mapApiRowToListItem(info.row.original as ExpenseRow);

                return (
                    <Stack direction="row" spacing={0.5} alignItems="center">
                        <Tooltip title="View details">
                            <IconButton
                                size="small"
                                color="primary"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    openExpenseDetailsDrawer(expense);
                                }}
                            >
                                <IconEye size={18}/>
                            </IconButton>
                        </Tooltip>
                        {isAdmin && !expense.vehicle && (
                            <Tooltip title="Delete">
                                <IconButton
                                    size="small"
                                    color="error"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        openDeleteDialog([expense.id]);
                                    }}
                                >
                                    <IconTrash size={18}/>
                                </IconButton>
                            </Tooltip>
                        )}
                    </Stack>
                );
            },
            enableSorting: false,
            enableHiding: false,
        }),
    ];

    const fetchExpenses = async () => {
        if (!user?.company_id) return;
        if (!preferencesHydrated) return;
        setLoading(true);
        try {
            let url = `expense/list-web?page=${pagination.pageIndex + 1}&limit=${pagination.pageSize}`;

            if (search) url += `&search=${encodeURIComponent(search)}`;
            // Only apply date filter when both ends are set → empty = all records.
            if (startDate && endDate) {
                url += `&start_date=${format(startDate, 'dd/MM/yyyy')}`;
                url += `&end_date=${format(endDate, 'dd/MM/yyyy')}`;
            }
            if (sentStartDate && sentEndDate) {
                url += `&sent_start_date=${format(sentStartDate, 'dd/MM/yyyy')}`;
                url += `&sent_end_date=${format(sentEndDate, 'dd/MM/yyyy')}`;
            }
            if (filters.user_id) url += `&user_id=${filters.user_id}`;
            if (filters.project_id) url += `&project_id=${filters.project_id}`;
            if (filters.address_id) url += `&address_id=${filters.address_id}`;
            if (filters.category_id) url += `&category_id=${filters.category_id}`;
            if (filters.trade_id) url += `&trade_id=${filters.trade_id}`;
            if (filters.team_id) url += `&team_id=${filters.team_id}`;
            if (activeTab !== 'all') url += `&status=${activeTab}`;
            if (!projectId) url += '&filters_for=expense_list';
            // Commercial (project) view: car related expenses live in Fleet.
            if (projectId) url += '&hide_vehicle=1';

            const activeSorting = sorting[0] ?? getDefaultExpenseSorting()[0];
            url += `&sort_by=${activeSorting.id}&sort_order=${activeSorting.desc ? 'desc' : 'asc'}`;

            const res = await api.get(url);
            if (res.data) {
                const responseData: ExpenseRow[] = (Array.isArray(res.data.info) ? res.data.info : []).map(
                    (row: ExpenseRow) => (row.source === 'vehicle' ? {...row, id: -row.id} : row),
                );
                setData(responseData);

                if (!projectId && res.data.filters) {
                    const listFilters = res.data.filters;
                    setUsers(listFilters.users || []);
                    setProjects(listFilters.projects || []);
                    setAddresses(listFilters.addresses || []);
                    setCategories(listFilters.categories || []);
                    setTeams(listFilters.teams || []);
                    setTrades(listFilters.trades || []);
                }

                if (projectId) {
                    const apiFilterOptions = res.data.filter_options || {};
                    setUsers((prev) =>
                        tableFilterOptions(
                            apiFilterOptions.users,
                            responseData,
                            'user_id',
                            'user_name',
                            prev,
                        ),
                    );
                    setProjects((prev) =>
                        tableFilterOptions(
                            apiFilterOptions.projects,
                            responseData,
                            'project_id',
                            'project_name',
                            prev,
                        ),
                    );
                    setAddresses((prev) =>
                        tableFilterOptions(
                            apiFilterOptions.addresses,
                            responseData,
                            'address_id',
                            'address_name',
                            prev,
                        ),
                    );
                    setCategories((prev) =>
                        tableFilterOptions(
                            apiFilterOptions.categories,
                            responseData,
                            'category_id',
                            'category_name',
                            prev,
                        ),
                    );
                    setTeams((prev) =>
                        tableFilterOptions(
                            apiFilterOptions.teams,
                            responseData,
                            'team_id',
                            'team_name',
                            prev,
                        ),
                    );
                    setTrades((prev) =>
                        tableFilterOptions(
                            apiFilterOptions.trades,
                            responseData,
                            'trade_id',
                            'trade_name',
                            prev,
                        ),
                    );
                }

                const pagMeta = res.data.data || {};
                if (pagMeta.totalItems !== undefined) {
                    setTotalRows(pagMeta.totalItems);
                } else {
                    setTotalRows(responseData.length);
                }
                if (pagMeta.totalPages !== undefined) {
                    setPageCount(pagMeta.totalPages);
                }

                if (res.data.status_counts) {
                    setTabCounts({
                        all: Number(res.data.status_counts.all || 0),
                        pending: Number(res.data.status_counts.pending || 0),
                        approved: Number(res.data.status_counts.approved || 0),
                        // Sent tab counts only sent items that are not paid yet.
                        sent: Number(
                            res.data.status_counts.sent_unpaid ??
                            res.data.status_counts.sent ??
                            0,
                        ),
                        rejected: Number(res.data.status_counts.rejected || 0),
                    });
                }
                setTabAmountTotal(
                    getNumericResponseValue(
                        res.data,
                        ['total_amount', 'total_expense_amount', 'amount_total'],
                        responseData.reduce(
                            (sum: number, item: ExpenseRow) =>
                                sum + Number(item.total_amount || 0),
                            0,
                        ),
                    ),
                );
                setTabAmountCurrency(
                    res.data.currency || responseData[0]?.currency || '£',
                );
            }
        } catch (error) {
            console.error('Failed to fetch expenses', error);
            setData([]);
            setTotalRows(0);
            setPageCount(0);
            setTabAmountTotal(0);
        } finally {
            setLoading(false);
        }
    };

    const {
        table,
        pagination,
        setPagination,
        setPageCount,
        totalRows,
        setTotalRows,
    } = useServerTable({
        data,
        columns,
        fetchData: fetchExpenses,
        initialPagination: {pageIndex: 0, pageSize: DEFAULT_EXPENSE_PAGE_SIZE},
        debounceDependencies: [
            user?.company_id,
            preferencesHydrated,
            search,
            startDate ? format(startDate, 'yyyy-MM-dd') : '',
            endDate ? format(endDate, 'yyyy-MM-dd') : '',
            sentStartDate ? format(sentStartDate, 'yyyy-MM-dd') : '',
            sentEndDate ? format(sentEndDate, 'yyyy-MM-dd') : '',
            JSON.stringify(filters),
            activeTab,
        ],
        state: {sorting, columnVisibility: projectId ? {...columnVisibility, project_name: false} : columnVisibility},
        onSortingChange: setSorting,
        onColumnVisibilityChange: setColumnVisibility,
        manualSorting: true,
        forceServerSorting: true,
        shouldResetPageOnDebounce: () => !skipNextDependencyPageResetRef.current,
    });

    useEffect(() => {
        // Wait for shared project filters so Overview/Expenses/Pricework stay in sync.
        if (projectId) {
            if (sharedFilters && !sharedFilters.hydrated) {
                return;
            }

            try {
                if (sharedFilters) {
                    const nextFilters = {
                        ...defaultFilters,
                        project_id: projectId,
                        team_id: sharedFilters.teamId || '',
                        trade_id: sharedFilters.tradeId || '',
                    };
                    setFilters(nextFilters);
                    setTempFilters(nextFilters);
                    setStartDate(sharedFilters.startDate);
                    setEndDate(sharedFilters.endDate);
                }
            } finally {
                setPreferencesHydrated(true);
            }
            return;
        }

        // Standalone listing restores its saved date range before the first fetch.
        if (!user?.company_id) return;

        if (!expensePreferencesKey) {
            setPreferencesHydrated(true);
            return;
        }

        if (restoredPreferencesKeyRef.current === expensePreferencesKey) {
            setPreferencesHydrated(true);
            return;
        }

        try {
            const stored = readListingTableState(expensePreferencesKey);
            if (stored) {
                const parsed = JSON.parse(stored) as ExpenseStoredPreferences;
                const from = parseStoredDate(parsed.startDate);
                const to = parseStoredDate(parsed.endDate);
                const sentFrom = parseStoredDate(parsed.sentStartDate);
                const sentTo = parseStoredDate(parsed.sentEndDate);
                setStartDate(from && to ? from : null);
                setEndDate(from && to ? to : null);
                setSentStartDate(sentFrom && sentTo ? sentFrom : null);
                setSentEndDate(sentFrom && sentTo ? sentTo : null);
            }
        } catch (error) {
            console.error('Failed to load expense list preferences', error);
            removeListingTableState(expensePreferencesKey);
        } finally {
            restoredPreferencesKeyRef.current = expensePreferencesKey;
            setPreferencesHydrated(true);
        }
    }, [
        projectId,
        sharedFilters?.hydrated,
        expensePreferencesKey,
        user?.company_id,
    ]);

    useEffect(() => {
        if (projectId || !expensePreferencesKey || !preferencesHydrated) return;
        if (restoredPreferencesKeyRef.current !== expensePreferencesKey) return;

        const hasCompleteRange = Boolean(startDate && endDate);
        const hasSentRange = Boolean(sentStartDate && sentEndDate);
        const payload: ExpenseStoredPreferences = {
            startDate: hasCompleteRange && startDate ? startDate.toISOString() : null,
            endDate: hasCompleteRange && endDate ? endDate.toISOString() : null,
            sentStartDate: hasSentRange && sentStartDate ? sentStartDate.toISOString() : null,
            sentEndDate: hasSentRange && sentEndDate ? sentEndDate.toISOString() : null,
        };
        writeListingTableState(expensePreferencesKey, JSON.stringify(payload));
    }, [projectId, expensePreferencesKey, preferencesHydrated, startDate, endDate, sentStartDate, sentEndDate]);

    // Keep project Expenses in sync when shared Overview/Pricework filters change.
    useEffect(() => {
        if (!projectId || !sharedFilters?.hydrated || !preferencesHydrated) return;
        skipNextDependencyPageResetRef.current = false;
        setStartDate(sharedFilters.startDate);
        setEndDate(sharedFilters.endDate);
        setFilters((prev) => ({
            ...prev,
            project_id: projectId,
            team_id: sharedFilters.teamId || '',
            trade_id: sharedFilters.tradeId || '',
        }));
        setTempFilters((prev) => ({
            ...prev,
            project_id: projectId,
            team_id: sharedFilters.teamId || '',
            trade_id: sharedFilters.tradeId || '',
        }));
        setPagination((prev: any) =>
            prev.pageIndex === 0 ? prev : {...prev, pageIndex: 0},
        );
    }, [
        projectId,
        preferencesHydrated,
        sharedFilters?.hydrated,
        sharedFilters?.startDate,
        sharedFilters?.endDate,
        sharedFilters?.teamId,
        sharedFilters?.tradeId,
    ]);

    const listItems = useMemo(() => {
        return data.map(mapApiRowToListItem);
    }, [data]);

    const tabs: ExpenseTabItem[] = useMemo(() => {
        return [
            {key: 'all', label: 'All', count: tabCounts.all},
            {key: 'pending', label: 'Pending', count: tabCounts.pending},
            {key: 'approved', label: 'Approved', count: tabCounts.approved},
            {key: 'sent', label: 'Sent', count: tabCounts.sent},
            {key: 'rejected', label: 'Rejected', count: tabCounts.rejected},
        ];
    }, [tabCounts]);

    const selectedCount = isSelectAll ? listItems.length : selectedRowIds.size;

    const selectedTotal = useMemo(() => {
        if (isSelectAll) {
            return listItems.reduce((sum, item) => sum + item.amount, 0);
        }
        return listItems
            .filter((item) => selectedRowIds.has(item.id))
            .reduce((sum, item) => sum + item.amount, 0);
    }, [isSelectAll, listItems, selectedRowIds]);

    const selectedCurrency =
        listItems.find((item) => selectedRowIds.has(item.id))?.currency ||
        listItems[0]?.currency ||
        '£';

    const activeFilterCount = Object.entries(filters).filter(
        ([key, value]) => Boolean(value) && !(projectId && key === 'project_id'),
    ).length;
    const hasActiveFilters =
        activeFilterCount > 0 ||
        Boolean(startDate || endDate) ||
        Boolean(sentStartDate || sentEndDate);

    const handleDateRangeChange = (range: {
        from: Date | null;
        to: Date | null;
    }) => {
        skipNextDependencyPageResetRef.current = false;
        setStartDate(range.from);
        setEndDate(range.to);
        if (projectId) {
            sharedFilters?.setDateRange(range.from, range.to);
        }
        setPagination((prev: any) => ({...prev, pageIndex: 0}));
    };

    const handleSentDateRangeChange = (range: {
        from: Date | null;
        to: Date | null;
    }) => {
        skipNextDependencyPageResetRef.current = false;
        setSentStartDate(range.from);
        setSentEndDate(range.to);
        setPagination((prev: any) => ({...prev, pageIndex: 0}));
    };

    const handleSearchChange = (value: string) => {
        skipNextDependencyPageResetRef.current = false;
        setSearch(value);
        setPagination((prev: any) => ({...prev, pageIndex: 0}));
    };

    const handleClearAppliedFilters = (event: React.MouseEvent) => {
        event.stopPropagation();
        skipNextDependencyPageResetRef.current = false;
        const nextFilters = projectId
            ? {...defaultFilters, project_id: projectId}
            : defaultFilters;
        setTempFilters(nextFilters);
        setFilters(nextFilters);
        setStartDate(null);
        setEndDate(null);
        setSentStartDate(null);
        setSentEndDate(null);
        if (projectId) {
            sharedFilters?.clearSharedFilters();
        }
        setIsSelectAll(false);
        setSelectedRowIds(new Set());
        setPagination((prev: any) => ({...prev, pageIndex: 0}));
    };

    const handleToggleSelect = (id: number) => {
        if (isSelectAll) {
            setIsSelectAll(false);
            const next = new Set(listItems.map((r) => r.id));
            next.delete(id);
            setSelectedRowIds(next);
            return;
        }
        setSelectedRowIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleToggleSelectAll = (checked: boolean) => {
        setIsSelectAll(checked);
        setSelectedRowIds(new Set());
    };

    const handleTabChange = (tab: ExpenseTabKey) => {
        skipNextDependencyPageResetRef.current = false;
        setActiveTab(tab);
        setIsSelectAll(false);
        setSelectedRowIds(new Set());
        setPagination((prev: any) => ({...prev, pageIndex: 0}));
    };

    const getActionExpenseIds = () => {
        if (isSelectAll) return listItems.map((item) => item.id);
        return Array.from(selectedRowIds);
    };

    const getApprovedActionExpenseIds = () => {
        const selectedIds = getActionExpenseIds();
        const selectedIdSet = new Set(selectedIds);
        return listItems
            .filter(
                (item) => selectedIdSet.has(item.id) && item.status === 'approved',
            )
            .map((item) => item.id);
    };

    const getUnapproveActionExpenseIds = () => {
        const selectedIds = getActionExpenseIds();
        const selectedIdSet = new Set(selectedIds);
        return listItems
            .filter(
                (item) =>
                    selectedIdSet.has(item.id) &&
                    item.status === 'approved',
            )
            .map((item) => item.id);
    };

    const getBackToPendingActionExpenseIds = () => {
        const selectedIds = getActionExpenseIds();
        const selectedIdSet = new Set(selectedIds);
        return listItems
            .filter(
                (item) =>
                    selectedIdSet.has(item.id) &&
                    (item.status === 'sent' || item.status === 'rejected'),
            )
            .map((item) => item.id);
    };

    const canUnapproveSelected = useMemo(() => {
        const selectedIds = getActionExpenseIds();
        if (selectedIds.length === 0) return false;
        const selectedIdSet = new Set(selectedIds);
        const selectedItems = listItems.filter((item) =>
            selectedIdSet.has(item.id),
        );
        return (
            selectedItems.length === selectedIds.length &&
            selectedItems.every((item) => item.status === 'approved')
        );
    }, [isSelectAll, listItems, selectedRowIds]);

    const canBackToPendingSelected = useMemo(() => {
        const selectedIds = getActionExpenseIds();
        if (selectedIds.length === 0) return false;
        const selectedIdSet = new Set(selectedIds);
        const selectedItems = listItems.filter((item) =>
            selectedIdSet.has(item.id),
        );
        return (
            selectedItems.length === selectedIds.length &&
            selectedItems.every(
                (item) => item.status === 'sent' || item.status === 'rejected',
            )
        );
    }, [isSelectAll, listItems, selectedRowIds]);

    const showApproveAction = activeTab === 'all' || activeTab === 'pending';
    const showRejectAction = activeTab === 'all' || activeTab === 'pending';
    const showUnapproveAction = activeTab === 'all' || activeTab === 'approved';
    // Project view: sending to bookkeeper is not available.
    const showSendAction = !projectId && (activeTab === 'all' || activeTab === 'approved');
    const showBackToPendingAction =
        activeTab === 'all' || activeTab === 'sent' || activeTab === 'rejected';

    const refreshAfterAction = async () => {
        setIsSelectAll(false);
        setSelectedRowIds(new Set());
        closeExpenseDetailsDrawer();
        await fetchExpenses();
    };

    const handleApproveExpenses = async (ids: number[]) => {
        if (ids.length === 0) {
            toast.error('Please select at least one expense');
            return;
        }

        // vehicle expenses are approved on the vehicle records (pending ones only)
        const {expenseIds, vehicleIds} = splitExpenseIds(ids);
        const pendingVehicleIds = vehicleIds.filter(
            (id) => listItems.find((item) => item.id === id)?.status === 'pending',
        );

        try {
            const res = expenseIds.length ? await api.post('expense/approve', {ids: expenseIds}) : null;
            if (pendingVehicleIds.length) {
                await api.post('vehicles/events/decide', {
                    event_ids: pendingVehicleIds.map((id) => -id).join(','),
                    approve: true,
                });
            }
            toast.success(res?.data?.message || 'Expense approved successfully');
            setVehicleExpense(null);
            await refreshAfterAction();
        } catch (error: any) {
            toast.error(
                error?.response?.data?.message || 'Failed to approve expense',
            );
        }
    };

    const openRejectDialog = (ids: number[]) => {
        if (ids.length === 0) {
            toast.error('Please select at least one expense');
            return;
        }

        setRejectExpenseIds(ids);
        setRejectNote('');
        setRejectDialogOpen(true);
    };

    const closeRejectDialog = () => {
        if (isRejecting) return;
        setRejectDialogOpen(false);
        setRejectExpenseIds([]);
        setRejectNote('');
    };

    const handleRejectExpenses = async (ids: number[], note?: string) => {
        if (ids.length === 0) {
            toast.error('Please select at least one expense');
            return;
        }

        const trimmedNote = note?.trim() || '';
        const {expenseIds, vehicleIds} = splitExpenseIds(ids);
        const pendingVehicleIds = vehicleIds.filter(
            (id) => listItems.find((item) => item.id === id)?.status === 'pending',
        );

        if (pendingVehicleIds.length && !trimmedNote) {
            toast.error('Please add a reason for rejecting vehicle expenses');
            return;
        }

        setIsRejecting(true);
        try {
            const res = expenseIds.length
                ? await api.post('expense/reject', {
                    ids: expenseIds,
                    note: trimmedNote || undefined,
                })
                : null;
            if (pendingVehicleIds.length) {
                await api.post('vehicles/events/decide', {
                    event_ids: pendingVehicleIds.map((id) => -id).join(','),
                    approve: false,
                    reason: trimmedNote,
                });
            }
            toast.success(res?.data?.message || 'Expense rejected successfully');
            setVehicleExpense(null);
            setRejectDialogOpen(false);
            setRejectExpenseIds([]);
            setRejectNote('');
            await refreshAfterAction();
        } catch (error: any) {
            toast.error(error?.response?.data?.message || 'Failed to reject expense');
        } finally {
            setIsRejecting(false);
        }
    };

    const confirmRejectExpenses = () => {
        handleRejectExpenses(rejectExpenseIds, rejectNote);
    };

    const openDeleteDialog = (selectedIds: number[] = getActionExpenseIds()) => {
        if (!isAdmin) return;
        // vehicle expenses are removed from the vehicle records
        const ids = splitExpenseIds(selectedIds).expenseIds;
        if (ids.length === 0) {
            toast.error(
                selectedIds.length
                    ? 'Vehicle expenses can only be removed from the vehicle records'
                    : 'Please select at least one expense',
            );
            return;
        }
        setDeleteExpenseIds(ids);
        setDeleteDialogOpen(true);
    };

    const handleDeleteExpenses = async () => {
        const ids = deleteExpenseIds;
        if (ids.length === 0) {
            toast.error('Please select at least one expense');
            setDeleteDialogOpen(false);
            return;
        }

        setIsDeleting(true);
        try {
            const res = await api.post('/expense/admin-delete', {ids});
            if (res.data?.IsSuccess === false) {
                toast.error(res.data?.message || 'Failed to delete expenses');
                return;
            }

            toast.success(res.data?.message || 'Expense deleted successfully');
            setDeleteDialogOpen(false);
            setDeleteExpenseIds([]);
            await refreshAfterAction();
        } catch (error: any) {
            toast.error(
                error?.response?.data?.message ||
                'An error occurred while deleting expenses',
            );
        } finally {
            setIsDeleting(false);
        }
    };

    const openSendDateDialog = () => {
        const ids = getActionExpenseIds();
        if (ids.length === 0) {
            toast.error('Please select at least one expense');
            return;
        }
        setSendDate(format(new Date(), 'yyyy-MM-dd'));
        setSendDateDialogOpen(true);
    };

    const openUnapproveDialog = () => {
        if (!canUnapproveSelected) {
            toast.error('Please select only Approved expenses to unapprove');
            return;
        }
        setPendingDialogMode('unapprove');
        setUnapproveDialogOpen(true);
    };

    const openBackToPendingDialog = () => {
        if (!canBackToPendingSelected) {
            toast.error('Please select only Sent or Rejected expenses to move back to pending');
            return;
        }
        setPendingDialogMode('back-to-pending');
        setUnapproveDialogOpen(true);
    };

    const handleUnapproveSelected = async () => {
        const isBackToPending = pendingDialogMode === 'back-to-pending';
        const ids = isBackToPending
            ? getBackToPendingActionExpenseIds()
            : getUnapproveActionExpenseIds();
        const canSubmit = isBackToPending
            ? canBackToPendingSelected
            : canUnapproveSelected;
        if (ids.length === 0 || !canSubmit) {
            toast.error(
                isBackToPending
                    ? 'Please select only Sent or Rejected expenses to move back to pending'
                    : 'Please select only Approved expenses to unapprove',
            );
            setUnapproveDialogOpen(false);
            return;
        }

        setIsUnapproving(true);
        try {
            const {expenseIds, vehicleIds} = splitExpenseIds(ids);
            // a vehicle expense goes back to pending on the vehicle records
            await Promise.all(vehicleIds.map((id) => api.post('vehicles/events/reopen', {id: -id})));
            const res = expenseIds.length
                ? await api.post('expense/unapprove', {ids: expenseIds})
                : {data: {IsSuccess: true, message: ''}};
            if (res.data?.IsSuccess === false) {
                toast.error(res.data?.message || 'Failed to unapprove expenses');
                return;
            }
            toast.success(
                res.data?.message ||
                (isBackToPending
                    ? 'Expense moved back to pending successfully'
                    : 'Expense unapproved successfully'),
            );
            setUnapproveDialogOpen(false);
            await refreshAfterAction();
        } catch (error: any) {
            toast.error(
                error?.response?.data?.message || 'Failed to unapprove expenses',
            );
        } finally {
            setIsUnapproving(false);
        }
    };

    const handleSendToBookkeeper = async () => {
        // vehicle expenses are not sent to the bookkeeper
        const ids = splitExpenseIds(getApprovedActionExpenseIds()).expenseIds;
        if (ids.length === 0) {
            toast.error('Please select at least one approved expense');
            return;
        }

        try {
            const res = await api.post('expense/send-to-bookkeeper', {
                ids,
                send_date: sendDate,
            }, {skipToast: true} as any);
            toast.success(
                res.data?.message || 'Expense sent to bookkeeper successfully',
            );
            setSendDateDialogOpen(false);
            await refreshAfterAction();
        } catch (error: any) {
            toast.error(
                error?.response?.data?.message ||
                'Failed to send expenses to bookkeeper',
            );
        }
    };

    const parseBlobError = async (blob: Blob) => {
        try {
            const text = await blob.text();
            const json = JSON.parse(text);
            const message = json?.message ?? json?.Message;
            if (Array.isArray(message)) return message.join(', ');
            if (typeof message === 'string' && message.trim()) return message;
            return 'Failed to download attachments';
        } catch {
            return 'Failed to download attachments';
        }
    };

    const handleDownloadAttachments = async () => {
        if (!isSelectAll && selectedRowIds.size === 0) {
            toast.error('Please select at least one expense');
            return;
        }

        try {
            const payload: Record<string, any> = {
                select_all: isSelectAll,
            };

            if (isSelectAll) {
                if (search) payload.search = search;
                if (startDate) payload.start_date = format(startDate, 'dd/MM/yyyy');
                if (endDate) payload.end_date = format(endDate, 'dd/MM/yyyy');
                if (sentStartDate) payload.sent_start_date = format(sentStartDate, 'dd/MM/yyyy');
                if (sentEndDate) payload.sent_end_date = format(sentEndDate, 'dd/MM/yyyy');
                if (filters.user_id) payload.user_id = filters.user_id;
                if (filters.project_id) payload.project_id = filters.project_id;
                if (filters.address_id) payload.address_id = filters.address_id;
                if (filters.category_id) payload.category_id = filters.category_id;
                if (filters.trade_id) payload.trade_id = filters.trade_id;
                if (filters.team_id) payload.team_id = filters.team_id;
                if (activeTab !== 'all') payload.status = activeTab;
                if (projectId) payload.hide_vehicle = true;
            } else {
                payload.ids = splitExpenseIds(Array.from(selectedRowIds)).expenseIds;
                if (!payload.ids.length) {
                    toast.error('Vehicle expense photos open from the expense details');
                    return;
                }
            }

            const response = await api.post(
                'expense/download-attachments-zip',
                payload,
                {responseType: 'blob'},
            );

            const contentType = String(
                response.headers?.['content-type'] || '',
            ).toLowerCase();
            if (contentType.includes('application/json')) {
                toast.error(await parseBlobError(response.data));
                return;
            }

            const blob = new Blob([response.data], {type: 'application/zip'});
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', 'expense-attachments.zip');
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (error: any) {
            const blob = error?.response?.data;
            if (blob instanceof Blob) {
                toast.error(await parseBlobError(blob));
            } else {
                toast.error(
                    error?.response?.data?.message || 'Failed to download attachments',
                );
            }
        }
    };

    const getUserLabel = (option: any) => {
        if (!option) return '';
        if (option.name) return option.name;
        return `${option.first_name || ''} ${option.last_name || ''}`.trim();
    };

    const renderUserOption = (
        props: React.HTMLAttributes<HTMLLIElement>,
        option: any,
    ) => (
        <Box component="li" {...props} key={option.id}>
            <Stack direction="row" alignItems="center" spacing={1.5} minWidth={0}>
                <Avatar
                    src={option.user_thumb_image || '/images/users/user.png'}
                    alt={getUserLabel(option)}
                    sx={{width: 36, height: 36}}
                />
                <Typography
                    component="span"
                    className="f-14"
                    sx={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}
                >
                    {getUserLabel(option)}
                </Typography>
            </Stack>
        </Box>
    );

    const columnToggles = table
        .getAllLeafColumns()
        .filter(
            (column) =>
                column.id !== 'select' &&
                !(projectId && column.id === 'project_name'),
        )
        .map((column) => ({
            id: column.id,
            label: COLUMN_LABELS[column.id] || column.id,
            visible: column.getIsVisible(),
            toggleVisibility: column.toggleVisibility,
        }));

    const filteredColumnToggles = columnToggles.filter((column) =>
        column.label.toLowerCase().includes(columnSearch.trim().toLowerCase()),
    );

    const allColumnsSelected =
        filteredColumnToggles.length > 0 &&
        filteredColumnToggles.every((column) => column.visible);

    const someColumnsSelected = filteredColumnToggles.some(
        (column) => column.visible,
    );

    const visibleColCount =
        table.getVisibleLeafColumns().length || columns.length;

    const simpleColumns = table.getVisibleLeafColumns().map((column) => ({
        name: column.id ?? 'Unnamed Column',
        width: 'auto',
    }));

    return (
        <Box
            sx={{
                height: projectId || embedded ? '100%' : 'calc(100vh - 100px - var(--department-tabs-height, 0px))',
                display: 'flex',
                flexDirection: 'column',
                position: 'relative',
            }}
        >
            <Box
                sx={{
                    flex: 1,
                    minHeight: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                }}
            >
                <Stack
                    mr={2}
                    ml={2}
                    mb={1}
                    mt={1}
                    justifyContent="space-between"
                    direction={{xs: 'column', sm: 'row'}}
                    spacing={{xs: 1, sm: 2, md: 4}}
                    alignItems={{sm: 'center'}}
                >
                    <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                        <DateRangePickerBox
                            from={startDate}
                            to={endDate}
                            onChange={handleDateRangeChange}
                        />
                        <TextField
                            size="small"
                            placeholder="Search..."
                            value={search}
                            onChange={(e) => handleSearchChange(e.target.value)}
                            InputProps={{
                                endAdornment: (
                                    <InputAdornment position="end">
                                        <IconSearch size={16}/>
                                    </InputAdornment>
                                ),
                            }}
                            sx={{width: {xs: '100%', sm: 180}}}
                        />

                        <Button
                            color="primary"
                            variant="contained"
                            size="small"
                            onClick={() => {
                                setTempFilters(filters);
                                setFilterOpen(true);
                            }}
                            sx={{
                                minHeight: 34,
                                height: 34,
                                whiteSpace: 'nowrap',
                                textTransform: 'none',
                                fontWeight: 600,
                                minWidth: 64,
                                px: 1.5,
                            }}
                            aria-label="Open filters"
                        >
                            <IconFilter size={18}/>
                        </Button>

                        {hasActiveFilters && (
                            <Button
                                color="error"
                                variant="outlined"
                                size="small"
                                onClick={handleClearAppliedFilters}
                                sx={{
                                    minHeight: 34,
                                    height: 34,
                                    whiteSpace: 'nowrap',
                                    textTransform: 'none',
                                    fontWeight: 600,
                                    minWidth: 64,
                                    px: 1.5,
                                }}
                                aria-label="Clear filters"
                            >
                                <IconX size={18}/>
                            </Button>
                        )}
                    </Box>

                    <Box display="flex" justifyContent="flex-end" alignItems="center" gap={1} flexWrap="wrap">
                        <DateRangePickerBox
                            from={sentStartDate}
                            to={sentEndDate}
                            onChange={handleSentDateRangeChange}
                            placeholder="Sent Date"
                            buttonMinWidth={210}
                        />
                        <Tooltip title="Column visibility">
                            <IconButton
                                onClick={(e) => setColumnMenuAnchor(e.currentTarget)}
                                color="primary"
                                size="small"
                            >
                                <IconEye size={20}/>
                            </IconButton>
                        </Tooltip>
                    </Box>
                </Stack>

                <Popover
                    open={Boolean(columnMenuAnchor)}
                    anchorEl={columnMenuAnchor}
                    onClose={() => {
                        setColumnMenuAnchor(null);
                        setColumnSearch('');
                    }}
                    anchorOrigin={{vertical: 'bottom', horizontal: 'right'}}
                    transformOrigin={{vertical: 'top', horizontal: 'right'}}
                    PaperProps={{
                        sx: {
                            p: 1.25,
                            width: 280,
                            borderRadius: 2,
                            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.14)',
                            border: '1px solid #e5e7eb',
                            maxHeight: 'min(420px, calc(100vh - 140px))',
                            overflow: 'hidden',
                        },
                    }}
                >
                    <TextField
                        size="small"
                        placeholder="Search columns..."
                        fullWidth
                        value={columnSearch}
                        onChange={(e) => setColumnSearch(e.target.value)}
                        sx={{
                            mb: 1,
                            '& .MuiInputBase-root': {
                                borderRadius: 1.5,
                                backgroundColor: '#fff',
                            },
                        }}
                    />
                    <Box
                        sx={{
                            maxHeight: 'calc(min(420px, calc(100vh - 140px)) - 64px)',
                            overflowY: 'auto',
                            pr: 0.5,
                        }}
                    >
                        <FormGroup sx={{gap: 0.25}}>
                            <FormControlLabel
                                control={
                                    <CustomCheckbox
                                        size="small"
                                        checked={allColumnsSelected}
                                        indeterminate={!allColumnsSelected && someColumnsSelected}
                                        disabled={filteredColumnToggles.length === 0}
                                        onChange={(e) => {
                                            e.stopPropagation();
                                            filteredColumnToggles.forEach((column) => {
                                                column.toggleVisibility(e.target.checked);
                                            });
                                        }}
                                        onClick={(e) => e.stopPropagation()}
                                        sx={{p: 0.5, mr: 1}}
                                    />
                                }
                                sx={{
                                    m: 0,
                                    px: 0.75,
                                    py: 0.375,
                                    width: '100%',
                                    borderRadius: 1.5,
                                    alignItems: 'center',
                                    textTransform: 'none',
                                    borderBottom: '1px solid #eef2f7',
                                    mb: 0.25,
                                    '&:hover': {backgroundColor: '#f8fafc'},
                                    '& .MuiFormControlLabel-label': {
                                        fontSize: '14px',
                                        lineHeight: 1.35,
                                        whiteSpace: 'nowrap',
                                        fontWeight: 600,
                                    },
                                }}
                                onClick={(e) => e.stopPropagation()}
                                label="Select All"
                            />
                            {filteredColumnToggles.map((column) => (
                                <FormControlLabel
                                    key={column.id}
                                    control={
                                        <CustomCheckbox
                                            size="small"
                                            checked={column.visible}
                                            onChange={(e) => {
                                                e.stopPropagation();
                                                column.toggleVisibility(!column.visible);
                                            }}
                                            onClick={(e) => e.stopPropagation()}
                                            sx={{p: 0.5, mr: 1}}
                                        />
                                    }
                                    sx={{
                                        m: 0,
                                        px: 0.75,
                                        py: 0.375,
                                        width: '100%',
                                        borderRadius: 1.5,
                                        alignItems: 'center',
                                        textTransform: 'none',
                                        '&:hover': {backgroundColor: '#f8fafc'},
                                        '& .MuiFormControlLabel-label': {
                                            fontSize: '14px',
                                            lineHeight: 1.35,
                                            whiteSpace: 'nowrap',
                                        },
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                    label={column.label}
                                />
                            ))}
                        </FormGroup>
                    </Box>
                </Popover>

                <Box
                    sx={{
                        mx: 2,
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 2,
                    }}
                >
                    <Tabs
                        value={activeTab}
                        onChange={(_, value: ExpenseTabKey) => handleTabChange(value)}
                        variant="scrollable"
                        scrollButtons="auto"
                        sx={{
                            minHeight: 42,
                            flex: 1,
                            minWidth: 0,
                            '& .MuiTabs-indicator': {height: 2, bgcolor: 'primary.main'},
                            '& .MuiTab-root': {
                                minHeight: 42,
                                textTransform: 'none',
                                fontWeight: 500,
                                fontSize: 14,
                                color: 'text.secondary',
                                px: 1.5,
                                mr: 0.5,
                                '&.Mui-selected': {
                                    color: 'primary.main',
                                    fontWeight: 600,
                                },
                            },
                        }}
                    >
                        {tabs.map((tab) => (
                            <Tab
                                key={tab.key}
                                value={tab.key}
                                label={
                                    // Counts are shown for Pending/Approved, and for Sent only while something is unpaid.
                                    tab.key === 'pending' ||
                                    tab.key === 'approved' ||
                                    (tab.key === 'sent' && tab.count > 0)
                                        ? `${tab.label} (${tab.count})`
                                        : tab.label
                                }
                                disableRipple
                            />
                        ))}
                    </Tabs>
                    <Box
                        sx={{
                            flexShrink: 0,
                            display: 'flex',
                            alignItems: 'baseline',
                            gap: 0.75,
                            py: 0.75,
                            px: 1.25,
                            border: '1px solid',
                            borderColor: 'divider',
                            borderRadius: 1,
                            bgcolor: 'background.paper',
                        }}
                    >
                        <Typography variant="caption" color="text.secondary" noWrap>
                            Total
                        </Typography>
                        <Typography variant="subtitle2" fontWeight={700} noWrap>
                            {formatAmount(tabAmountCurrency, tabAmountTotal)}
                        </Typography>
                    </Box>
                </Box>

                <TableContainer
                    sx={{
                        flex: 1,
                        minHeight: 0,
                        overflowX: 'auto',
                        overflowY: 'auto',
                    }}
                >
                    <Table stickyHeader aria-label="expenses sticky table">
                        <TableHead>
                            {table.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => {
                                        const isActive = header.column.getIsSorted();
                                        const isAsc = isActive === 'asc';
                                        const isSortable = header.column.getCanSort();

                                        return (
                                            <TableCell
                                                key={header.id}
                                                align={
                                                    header.column.id === 'actions'
                                                        ? 'right'
                                                        : header.column.id === 'status'
                                                            ? 'center'
                                                            : 'left'
                                                }
                                                padding={
                                                    header.column.id === 'select' ? 'checkbox' : 'normal'
                                                }
                                                sx={{
                                                    paddingTop: '10px',
                                                    paddingBottom: '10px',
                                                    whiteSpace: 'nowrap',
                                                    bgcolor: 'background.paper',
                                                }}
                                            >
                                                <Box
                                                    onClick={header.column.getToggleSortingHandler()}
                                                    sx={{
                                                        cursor: isSortable ? 'pointer' : 'default',
                                                        border: '2px solid transparent',
                                                        borderRadius: '6px',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent:
                                                            header.column.id === 'actions'
                                                                ? 'flex-end'
                                                                : header.column.id === 'status'
                                                                    ? 'center'
                                                                    : 'flex-start',
                                                        '&:hover': isSortable
                                                            ? {color: '#888'}
                                                            : undefined,
                                                        '&:hover .hoverIcon': {opacity: 1},
                                                    }}
                                                >
                                                    {flexRender(
                                                        header.column.columnDef.header,
                                                        header.getContext(),
                                                    )}
                                                    {isSortable && (
                                                        <Box
                                                            component="span"
                                                            className="hoverIcon"
                                                            ml={0.5}
                                                            sx={{
                                                                transition: 'opacity 0.2s',
                                                                opacity: isActive ? 1 : 0,
                                                                fontSize: '0.9rem',
                                                                color: isActive ? '#000' : '#888',
                                                            }}
                                                        >
                                                            {isActive ? (isAsc ? '↑' : '↓') : '↑'}
                                                        </Box>
                                                    )}
                                                </Box>
                                            </TableCell>
                                        );
                                    })}
                                </TableRow>
                            ))}
                        </TableHead>
                        <TableBody>
                            {loading ? (
                                <SkeletonLoader columns={simpleColumns} rowCount={8}/>
                            ) : table.getRowModel().rows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={visibleColCount}>
                                        <Box
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                height: 'calc(50vh - 100px)',
                                            }}
                                        >
                                            <Image
                                                src="/images/no-data.png"
                                                alt="No data"
                                                style={{maxWidth: '100%', maxHeight: '100%'}}
                                                width={200}
                                                height={200}
                                            />
                                        </Box>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                table.getRowModel().rows.map((row) => (
                                    <TableRow
                                        hover
                                        selected={
                                            isSelectAll || selectedRowIds.has(row.original.id)
                                        }
                                        key={row.id}
                                    >
                                        {row.getVisibleCells().map((cell) => (
                                            <TableCell
                                                key={cell.id}
                                                align={
                                                    cell.column.id === 'actions'
                                                        ? 'right'
                                                        : cell.column.id === 'status'
                                                            ? 'center'
                                                            : 'left'
                                                }
                                                padding={
                                                    cell.column.id === 'select' ? 'checkbox' : 'normal'
                                                }
                                            >
                                                {flexRender(
                                                    cell.column.columnDef.cell,
                                                    cell.getContext(),
                                                )}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Box>

            <TablePaginationFooter
                table={table}
                totalRows={totalRows}
                selectedCount={selectedCount}
            />

            {selectedCount > 0 && (
                <Box
                    sx={{
                        position: 'absolute',
                        left: 16,
                        right: 16,
                        bottom: 4,
                        zIndex: 1000,
                        display: 'flex',
                        justifyContent: 'center',
                        pointerEvents: 'none',
                    }}
                >
                    <Box
                        sx={{
                            pointerEvents: 'auto',
                            backgroundColor: 'white',
                            borderRadius: '12px',
                            boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                            px: 3,
                            py: 1.5,
                            minWidth: '400px',
                            maxWidth: '100%',
                            border: '1px solid #e0e0e0',
                            overflowX: 'auto',
                        }}
                    >
                        <Stack
                            direction="row"
                            alignItems="center"
                            spacing={2}
                            sx={{flexWrap: 'nowrap', whiteSpace: 'nowrap'}}
                        >
                            <IconButton
                                size="small"
                                onClick={() => {
                                    setIsSelectAll(false);
                                    setSelectedRowIds(new Set());
                                }}
                                sx={{
                                    color: '#666',
                                    '&:hover': {bgcolor: 'grey.100'},
                                    flexShrink: 0,
                                }}
                            >
                                <IconX size={16}/>
                            </IconButton>

                            <Box sx={{flexShrink: 0}}>
                                <Typography
                                    variant="body2"
                                    fontWeight={600}
                                    color="text.primary"
                                >
                                    {selectedCount} Selected
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {isSelectAll
                                        ? `${selectedCurrency}${selectedTotal.toFixed(2)} (this page)`
                                        : `${selectedCurrency}${selectedTotal.toFixed(2)}`}
                                </Typography>
                            </Box>

                            <Box sx={{flexGrow: 1, minWidth: 16}}/>

                            <Stack
                                direction="row"
                                spacing={1.5}
                                alignItems="center"
                                sx={{flexWrap: 'nowrap', flexShrink: 0}}
                            >
                                {showApproveAction && (
                                    <Button
                                        startIcon={<IconCheck size={15}/>}
                                        variant="outlined"
                                        color="success"
                                        size="small"
                                        onClick={() => handleApproveExpenses(getActionExpenseIds())}
                                        sx={BULK_BUTTON_SX}
                                    >
                                        Approve Selected
                                    </Button>
                                )}

                                {showRejectAction && (
                                    <Button
                                        startIcon={<IconX size={15}/>}
                                        variant="outlined"
                                        color="error"
                                        size="small"
                                        onClick={() => openRejectDialog(getActionExpenseIds())}
                                        sx={BULK_BUTTON_SX}
                                    >
                                        Reject Selected
                                    </Button>
                                )}

                                {showUnapproveAction && (
                                    <Button
                                        startIcon={<IconArrowBackUp size={15}/>}
                                        variant="outlined"
                                        color="warning"
                                        size="small"
                                        onClick={openUnapproveDialog}
                                        disabled={!canUnapproveSelected || isUnapproving}
                                        sx={BULK_BUTTON_SX}
                                    >
                                        Unapprove Selected
                                    </Button>
                                )}

                                {showSendAction && (
                                    <Button
                                        startIcon={<IconSend size={15}/>}
                                        variant="contained"
                                        color="primary"
                                        size="small"
                                        onClick={openSendDateDialog}
                                        sx={{
                                            ...BULK_BUTTON_SX,
                                            boxShadow: 'none',
                                            '&:hover': {boxShadow: 'none'},
                                        }}
                                    >
                                        Send to Bookkeeper
                                    </Button>
                                )}

                                {showBackToPendingAction && (
                                    <Button
                                        startIcon={<IconArrowBackUp size={15}/>}
                                        variant="outlined"
                                        color="warning"
                                        size="small"
                                        onClick={openBackToPendingDialog}
                                        disabled={!canBackToPendingSelected || isUnapproving}
                                        sx={BULK_BUTTON_SX}
                                    >
                                        Back to Pending
                                    </Button>
                                )}

                                {/*<Button*/}
                                {/*    size="small"*/}
                                {/*    variant="outlined"*/}
                                {/*    color="primary"*/}
                                {/*    onClick={handleDownloadAttachments}*/}
                                {/*    endIcon={<IconChevronDown size={18}/>}*/}
                                {/*    sx={BULK_BUTTON_SX}*/}
                                {/*>*/}
                                {/*    Export Selected*/}
                                {/*</Button>*/}

                                {/* Ticket 819: Delete Selected is admin-only on Expenses web list */}
                                {isAdmin && (
                                    <Button
                                        startIcon={<IconTrash size={15}/>}
                                        variant="outlined"
                                        color="error"
                                        size="small"
                                        onClick={() => openDeleteDialog()}
                                        disabled={isDeleting}
                                        sx={BULK_BUTTON_SX}
                                    >
                                        {isDeleting ? 'Deleting…' : 'Delete Selected'}
                                    </Button>
                                )}
                            </Stack>
                        </Stack>
                    </Box>
                </Box>
            )}

            <Dialog
                open={sendDateDialogOpen}
                onClose={() => setSendDateDialogOpen(false)}
                fullWidth
                maxWidth="xs"
            >
                <DialogTitle sx={{m: 0, position: 'relative'}}>
                    Send to Bookkeeper
                    <IconButton
                        aria-label="close"
                        onClick={() => setSendDateDialogOpen(false)}
                        sx={{position: 'absolute', right: 12, top: 8}}
                    >
                        <IconX size={24}/>
                    </IconButton>
                </DialogTitle>
                <DialogContent>
                    <Stack spacing={2} mt={1}>
                        <TextField
                            label="Timesheet Date"
                            type="date"
                            fullWidth
                            value={sendDate}
                            onChange={(event) => setSendDate(event.target.value)}
                            InputLabelProps={{shrink: true}}
                        />
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button color="inherit" onClick={() => setSendDateDialogOpen(false)}>
                        Cancel
                    </Button>
                    <Button
                        variant="contained"
                        onClick={handleSendToBookkeeper}
                        disabled={!sendDate}
                    >
                        Send
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={rejectDialogOpen}
                onClose={closeRejectDialog}
                fullWidth
                maxWidth="xs"
            >
                <DialogTitle sx={{m: 0, position: 'relative'}}>
                    Reject Expense{rejectExpenseIds.length === 1 ? '' : 's'}
                    <IconButton
                        aria-label="close"
                        onClick={closeRejectDialog}
                        disabled={isRejecting}
                        sx={{position: 'absolute', right: 12, top: 8}}
                    >
                        <IconX size={24}/>
                    </IconButton>
                </DialogTitle>
                <DialogContent>
                    <Stack spacing={2} mt={1}>
                        <Typography>
                            Add a note for rejecting {rejectExpenseIds.length} expense
                            {rejectExpenseIds.length === 1 ? '' : 's'}.
                        </Typography>
                        <TextField
                            label="Note"
                            placeholder="Write a reject note..."
                            value={rejectNote}
                            onChange={(event) => setRejectNote(event.target.value)}
                            fullWidth
                            multiline
                            minRows={3}
                            disabled={isRejecting}
                        />
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button
                        color="inherit"
                        onClick={closeRejectDialog}
                        disabled={isRejecting}
                    >
                        Cancel
                    </Button>
                    <Button
                        variant="contained"
                        color="error"
                        onClick={confirmRejectExpenses}
                        disabled={isRejecting}
                    >
                        {isRejecting ? 'Rejecting…' : 'Reject'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={unapproveDialogOpen}
                onClose={() => !isUnapproving && setUnapproveDialogOpen(false)}
                fullWidth
                maxWidth="xs"
            >
                <DialogTitle sx={{m: 0, position: 'relative'}}>
                    {pendingDialogMode === 'back-to-pending'
                        ? 'Back to Pending'
                        : 'Unapprove Selected'}
                    <IconButton
                        aria-label="close"
                        onClick={() => setUnapproveDialogOpen(false)}
                        disabled={isUnapproving}
                        sx={{position: 'absolute', right: 12, top: 8}}
                    >
                        <IconX size={24}/>
                    </IconButton>
                </DialogTitle>
                <DialogContent>
                    <Typography>
                        {pendingDialogMode === 'back-to-pending'
                            ? `You are about to move ${selectedCount} expense${selectedCount === 1 ? '' : 's'} back to Pending.`
                            : `You are about to unapprove ${selectedCount} expense${selectedCount === 1 ? '' : 's'} and return ${selectedCount === 1 ? 'it' : 'them'} to Pending.`}
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button
                        color="inherit"
                        onClick={() => setUnapproveDialogOpen(false)}
                        disabled={isUnapproving}
                    >
                        Cancel
                    </Button>
                    <Button
                        variant="contained"
                        color="warning"
                        onClick={handleUnapproveSelected}
                        disabled={isUnapproving}
                    >
                        {isUnapproving
                            ? pendingDialogMode === 'back-to-pending'
                                ? 'Moving…'
                                : 'Unapproving…'
                            : pendingDialogMode === 'back-to-pending'
                                ? 'Back to Pending'
                                : 'Unapprove Selected'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={deleteDialogOpen}
                onClose={() => !isDeleting && setDeleteDialogOpen(false)}
                fullWidth
                maxWidth="xs"
            >
                <DialogTitle sx={{m: 0, position: 'relative'}}>
                    Confirm Deletion
                    <IconButton
                        aria-label="close"
                        onClick={() => setDeleteDialogOpen(false)}
                        disabled={isDeleting}
                        sx={{position: 'absolute', right: 12, top: 8}}
                    >
                        <IconX size={24}/>
                    </IconButton>
                </DialogTitle>
                <DialogContent>
                    <Typography>
                        Are you sure you want to delete {deleteExpenseIds.length} expense
                        {deleteExpenseIds.length === 1 ? '' : 's'}? Locked and paid expenses will
                        also be removed. This action cannot be undone.
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button
                        color="inherit"
                        onClick={() => setDeleteDialogOpen(false)}
                        disabled={isDeleting}
                    >
                        Cancel
                    </Button>
                    <Button
                        variant="contained"
                        color="error"
                        onClick={handleDeleteExpenses}
                        disabled={isDeleting}
                    >
                        {isDeleting ? 'Deleting…' : 'Delete'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={filterOpen}
                onClose={() => setFilterOpen(false)}
                fullWidth
                maxWidth="sm"
            >
                <DialogTitle sx={{m: 0, position: 'relative'}}>
                    Filters
                    <IconButton
                        aria-label="close"
                        onClick={() => setFilterOpen(false)}
                        sx={{position: 'absolute', right: 12, top: 8}}
                    >
                        <IconX size={24}/>
                    </IconButton>
                </DialogTitle>
                <DialogContent>
                    <Stack spacing={2} mt={1}>
                        <Autocomplete
                            options={users}
                            getOptionLabel={getUserLabel}
                            getOptionKey={(option) => String(option.id)}
                            renderOption={renderUserOption}
                            isOptionEqualToValue={(option, value) =>
                                String(option.id) === String(value?.id)
                            }
                            value={
                                users.find(
                                    (u) => String(u.id) === String(tempFilters.user_id),
                                ) || null
                            }
                            onChange={(_, value) =>
                                setTempFilters({
                                    ...tempFilters,
                                    user_id: value ? value.id : '',
                                })
                            }
                            renderInput={(params) => (
                                <TextField {...params} label="User" fullWidth/>
                            )}
                        />
                        {!projectId && (
                            <Autocomplete
                                options={projects}
                                getOptionLabel={(option) => option.name || ''}
                                getOptionKey={(option) => String(option.id)}
                                isOptionEqualToValue={(option, value) =>
                                    String(option.id) === String(value?.id)
                                }
                                value={
                                    projects.find(
                                        (p) => String(p.id) === String(tempFilters.project_id),
                                    ) || null
                                }
                                onChange={(_, value) =>
                                    setTempFilters({
                                        ...tempFilters,
                                        project_id: value ? value.id : '',
                                    })
                                }
                                renderInput={(params) => (
                                    <TextField {...params} label="Project" fullWidth/>
                                )}
                            />
                        )}
                        <Autocomplete
                            options={categories}
                            getOptionLabel={(option) => option.name || ''}
                            getOptionKey={(option) => String(option.id)}
                            isOptionEqualToValue={(option, value) =>
                                String(option.id) === String(value?.id)
                            }
                            value={
                                categories.find(
                                    (c) => String(c.id) === String(tempFilters.category_id),
                                ) || null
                            }
                            onChange={(_, value) =>
                                setTempFilters({
                                    ...tempFilters,
                                    category_id: value ? value.id : '',
                                })
                            }
                            renderInput={(params) => (
                                <TextField {...params} label="Category" fullWidth/>
                            )}
                        />
                        <Autocomplete
                            options={addresses}
                            getOptionLabel={(option) => option.name || ''}
                            getOptionKey={(option) => String(option.id)}
                            isOptionEqualToValue={(option, value) =>
                                String(option.id) === String(value?.id)
                            }
                            value={
                                addresses.find(
                                    (a) => String(a.id) === String(tempFilters.address_id),
                                ) || null
                            }
                            onChange={(_, value) =>
                                setTempFilters({
                                    ...tempFilters,
                                    address_id: value ? value.id : '',
                                })
                            }
                            renderInput={(params) => (
                                <TextField {...params} label="Address" fullWidth/>
                            )}
                        />
                        <Autocomplete
                            options={trades}
                            getOptionLabel={(option) => option.name || ''}
                            getOptionKey={(option) => String(option.id)}
                            isOptionEqualToValue={(option, value) =>
                                String(option.id) === String(value?.id)
                            }
                            value={
                                trades.find(
                                    (t) => String(t.id) === String(tempFilters.trade_id),
                                ) || null
                            }
                            onChange={(_, value) =>
                                setTempFilters({
                                    ...tempFilters,
                                    trade_id: value ? value.id : '',
                                })
                            }
                            renderInput={(params) => (
                                <TextField {...params} label="Trade" fullWidth/>
                            )}
                        />
                        <Autocomplete
                            options={teams}
                            getOptionLabel={(option) => option.title || option.name || ''}
                            getOptionKey={(option) => String(option.id)}
                            isOptionEqualToValue={(option, value) =>
                                String(option.id) === String(value?.id)
                            }
                            value={
                                teams.find(
                                    (t) => String(t.id) === String(tempFilters.team_id),
                                ) || null
                            }
                            onChange={(_, value) =>
                                setTempFilters({
                                    ...tempFilters,
                                    team_id: value ? value.id : '',
                                })
                            }
                            renderInput={(params) => (
                                <TextField {...params} label="Team" fullWidth/>
                            )}
                        />
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button
                        color="inherit"
                        onClick={() => {
                            skipNextDependencyPageResetRef.current = false;
                            const nextFilters = projectId
                                ? {...defaultFilters, project_id: projectId}
                                : defaultFilters;
                            setTempFilters(nextFilters);
                            setFilters(nextFilters);
                            if (projectId) {
                                sharedFilters?.clearSharedFilters();
                                setStartDate(null);
                                setEndDate(null);
                            }
                            setFilterOpen(false);
                            setPagination((prev: any) => ({...prev, pageIndex: 0}));
                        }}
                    >
                        Clear
                    </Button>
                    <Button
                        variant="contained"
                        onClick={() => {
                            skipNextDependencyPageResetRef.current = false;
                            const nextFilters = projectId
                                ? {...tempFilters, project_id: projectId}
                                : tempFilters;
                            setFilters(nextFilters);
                            if (projectId) {
                                sharedFilters?.applyFilters({
                                    team_id: nextFilters.team_id || '',
                                    trade_id: nextFilters.trade_id || '',
                                });
                            }
                            setFilterOpen(false);
                            setPagination((prev: any) => ({...prev, pageIndex: 0}));
                        }}
                    >
                        Apply
                    </Button>
                </DialogActions>
            </Dialog>

            <ExpenseDetailsDrawer
                open={detailsOpen}
                onClose={closeExpenseDetailsDrawer}
                expense={detailsExpense}
                onViewReceipt={openExpenseDetail}
                onApprove={(id) => handleApproveExpenses([id])}
                onReject={(id) => openRejectDialog([id])}
                projects={projects}
                addresses={addresses}
                categories={categories}
                onSaved={refreshAfterAction}
            />

            <VehicleExpenseDialog
                expense={vehicleExpense}
                onClose={() => setVehicleExpense(null)}
                onApprove={(id) => handleApproveExpenses([id])}
                onReject={(id) => openRejectDialog([id])}
            />

            <ExpenseAttachmentsDrawer
                open={detailOpen}
                expenseId={selectedExpenseId}
                onClose={closeExpenseDetail}
            />
        </Box>
    );
};

export default ExpenseList;
