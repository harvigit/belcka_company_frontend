'use client';
import React from 'react';
import {alpha, createTheme, Theme, ThemeProvider} from '@mui/material/styles';

type ChipColor = 'primary' | 'secondary' | 'success' | 'error' | 'warning' | 'info';
const COLORS: ChipColor[] = ['primary', 'secondary', 'success', 'error', 'warning', 'info'];

// Text colour for a soft badge in light mode: dark enough to read on the pale background.
const LIGHT_TEXT: Record<ChipColor, (t: Theme) => string> = {
    primary: (t) => t.palette.primary.main,
    secondary: () => '#c2552f',
    success: (t) => t.palette.success.dark,
    error: () => '#d6304f',
    warning: () => '#a35f00',
    info: () => '#0277bd',
};

// Soft badges (light bg, darker text) everywhere, incl. dialogs and drawers
const fleetTheme = (outer: Theme) => {
    const dark = outer.palette.mode === 'dark';
    const filled = Object.fromEntries(
        COLORS.map((c) => {
            const key = `filled${c[0].toUpperCase()}${c.slice(1)}`;
            return [
                key,
                {
                    backgroundColor: outer.palette[c].light,
                    color: dark ? outer.palette[c].main : LIGHT_TEXT[c](outer),
                    '& .MuiChip-icon, & .MuiChip-deleteIcon': {color: 'inherit'},
                    '&.MuiChip-clickable:hover': {backgroundColor: outer.palette[c].light, filter: 'brightness(0.96)'},
                },
            ];
        }),
    );
    // Outlined chips: the theme draws them in the main colour, which for warning is a pale yellow on white.
    const outlined = Object.fromEntries(
        COLORS.map((c) => {
            const text = dark ? outer.palette[c].main : LIGHT_TEXT[c](outer);
            return [
                `outlined${c[0].toUpperCase()}${c.slice(1)}`,
                {
                    color: text,
                    borderColor: alpha(text, 0.45),
                    backgroundColor: dark ? 'transparent' : alpha(outer.palette[c].main, 0.08),
                    '& .MuiChip-icon, & .MuiChip-deleteIcon': {color: 'inherit'},
                },
            ];
        }),
    );
    // Alerts: the app theme paints standard/outlined alerts in the light main colour (yellow on pale yellow for
    // warnings), which is hard to read. Use dark text, a soft border and a coloured left edge instead.
    const ALERT_TEXT: Record<'success' | 'error' | 'warning' | 'info', string> = {
        warning: '#7a4a00',
        error: '#a3261b',
        info: '#1e4a7a',
        success: '#14613c',
    };
    const alerts = Object.fromEntries(
        (Object.keys(ALERT_TEXT) as (keyof typeof ALERT_TEXT)[]).flatMap((c) => {
            const name = `${c[0].toUpperCase()}${c.slice(1)}`;
            const main = outer.palette[c].main;
            const text = dark ? main : ALERT_TEXT[c];
            return [
                [
                    `standard${name}`,
                    {
                        backgroundColor: dark ? outer.palette[c].light : alpha(main, 0.1),
                        color: text,
                        border: `1px solid ${alpha(main, 0.35)}`,
                        borderLeft: `4px solid ${main}`,
                        '& .MuiAlert-action': {color: text},
                    },
                ],
                [`outlined${name}`, {borderColor: main, color: text, '& .MuiAlert-action': {color: text}}],
            ];
        }),
    );
    return createTheme(outer, {
        // warning.dark is used for text (helper texts, captions); the app's #dcb014 is too pale to read.
        palette: dark ? {} : {warning: {dark: LIGHT_TEXT.warning(outer)}},
        components: {
            MuiBadge: {
                styleOverrides: {
                    // White on the app's yellow is unreadable.
                    colorWarning: {backgroundColor: '#e08600', color: '#fff'},
                },
            },
            MuiAlert: {
                styleOverrides: {
                    message: {fontWeight: 500, lineHeight: 1.5},
                    ...alerts,
                },
            },
            MuiChip: {
                styleOverrides: {
                    root: {fontWeight: 600, borderRadius: 8},
                    ...filled,
                    ...outlined,
                },
            },
        },
    });
};

const FleetTheme: React.FC<{children: React.ReactNode}> = ({children}) => (
    <ThemeProvider theme={fleetTheme}>{children}</ThemeProvider>
);

export default FleetTheme;
