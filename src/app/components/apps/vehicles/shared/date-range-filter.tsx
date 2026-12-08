'use client';
import React from 'react';
import {Stack, Typography} from '@mui/material';
import DateInput from './date-input';

export type DateRange = {start: string; end: string};

export const NO_DATES: DateRange = {start: '', end: ''};

// true when the 'YYYY-MM-DD' date is within the range (both days included; an empty side has no limit)
export const inDateRange = (date: string | null | undefined, range: DateRange) =>
    (!range.start || (!!date && date.slice(0, 10) >= range.start)) &&
    (!range.end || (!!date && date.slice(0, 10) <= range.end));

interface DateRangeFilterProps {
    value: DateRange;
    onChange: (value: DateRange) => void;
}

// Start date – End date of a list filter, as 'YYYY-MM-DD' or ''.
const DateRangeFilter: React.FC<DateRangeFilterProps> = ({value, onChange}) => (
    <Stack direction="row" spacing={1} alignItems="center">
        <DateInput
            size="small"
            value={value.start}
            onChange={(v) => onChange({...value, start: v})}
            max={value.end || undefined}
            ariaLabel="Start date"
            sx={{width: 165}}
        />
        <Typography color="textSecondary">to</Typography>
        <DateInput
            size="small"
            value={value.end}
            onChange={(v) => onChange({...value, end: v})}
            min={value.start || undefined}
            ariaLabel="End date"
            sx={{width: 165}}
        />
    </Stack>
);

export default DateRangeFilter;
