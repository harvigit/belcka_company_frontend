'use client';
import React from 'react';
import {Box, Stack, Typography} from '@mui/material';
import PaypilotNav, {PAYPILOT_PAGE_SX} from './nav';

// Tabs on top, then a page title row with optional actions on the right.
const PageShell = ({title, subtitle, actions, children}: {title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode}) => (
    <Box sx={PAYPILOT_PAGE_SX}>
        <PaypilotNav />
        <Box sx={{p: {xs: 2, md: 3}}}>
            <Stack direction={{xs: 'column', sm: 'row'}} justifyContent="space-between" alignItems={{xs: 'flex-start', sm: 'center'}} gap={2} mb={2.5}>
                <Box>
                    <Typography variant="h5">{title}</Typography>
                    {subtitle && (
                        <Typography variant="body2" color="text.secondary" mt={0.5}>
                            {subtitle}
                        </Typography>
                    )}
                </Box>
                {actions && (
                    <Stack direction="row" gap={1} flexWrap="wrap">
                        {actions}
                    </Stack>
                )}
            </Stack>
            {children}
        </Box>
    </Box>
);

export default PageShell;

export const StatCard = ({label, value, hint, tone = 'primary', onClick}: {label: string; value: string; hint?: string; tone?: 'primary' | 'error' | 'success' | 'warning' | 'info' | 'secondary'; onClick?: () => void}) => (
    <Box
        onClick={onClick}
        sx={{
            p: 2,
            borderRadius: 2,
            border: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
            cursor: onClick ? 'pointer' : 'default',
            '&:hover': onClick ? {borderColor: `${tone}.main`} : undefined,
            borderLeft: 4,
            borderLeftColor: `${tone}.main`,
        }}
    >
        <Typography variant="body2" color="text.secondary">
            {label}
        </Typography>
        <Typography variant="h4" mt={0.5}>
            {value}
        </Typography>
        {hint && (
            <Typography variant="caption" color="text.secondary">
                {hint}
            </Typography>
        )}
    </Box>
);
