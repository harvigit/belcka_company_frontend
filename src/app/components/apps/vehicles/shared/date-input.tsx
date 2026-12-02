'use client';
import React, {useEffect, useState} from 'react';
import dayjs, {Dayjs} from 'dayjs';
import {SxProps, Theme} from '@mui/material';
import {DatePicker} from '@mui/x-date-pickers/DatePicker';
import {LocalizationProvider} from '@mui/x-date-pickers/LocalizationProvider';
import {AdapterDayjs} from '@mui/x-date-pickers/AdapterDayjs';
import CustomTextField from '@/app/components/forms/theme-elements/CustomTextField';

interface DateInputProps {
    // 'YYYY-MM-DD' or '' (same value a native date input gives), so callers and the API stay unchanged.
    value: string;
    onChange: (value: string) => void;
    min?: string;
    max?: string;
    fullWidth?: boolean;
    size?: 'small' | 'medium';
    error?: boolean;
    helperText?: React.ReactNode;
    ariaLabel?: string;
    sx?: SxProps<Theme>;
}

// Date field typed and shown as dd/mm/yyyy, whatever the browser locale.
const DateInput: React.FC<DateInputProps> = ({
    value,
    onChange,
    min,
    max,
    fullWidth,
    size,
    error,
    helperText,
    ariaLabel,
    sx,
}) => {
    // The picker keeps its own value so a half-typed date is not wiped while the parent only holds ''.
    const [local, setLocal] = useState<Dayjs | null>(value ? dayjs(value) : null);
    const isComplete = (d: Dayjs | null) => !!d && d.isValid() && d.year() >= 1900 && d.year() <= 9999;

    useEffect(() => {
        const current = isComplete(local) ? local!.format('YYYY-MM-DD') : '';
        if (value !== current) setLocal(value ? dayjs(value) : null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value]);

    const handleChange = (d: Dayjs | null) => {
        setLocal(d);
        onChange(isComplete(d) ? d!.format('YYYY-MM-DD') : '');
    };

    return (
        <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DatePicker
                format="DD/MM/YYYY"
                value={local}
                onChange={handleChange}
                minDate={min ? dayjs(min) : dayjs('1900-01-01')}
                maxDate={max ? dayjs(max) : dayjs('9999-12-31')}
                enableAccessibleFieldDOMStructure={false}
                slots={{textField: CustomTextField}}
                slotProps={{
                    textField: {
                        fullWidth,
                        size,
                        error,
                        helperText,
                        sx,
                        placeholder: 'dd/mm/yyyy',
                        inputProps: ariaLabel ? {'aria-label': ariaLabel} : undefined,
                    } as any,
                    field: {clearable: true} as any,
                }}
            />
        </LocalizationProvider>
    );
};

export default DateInput;
