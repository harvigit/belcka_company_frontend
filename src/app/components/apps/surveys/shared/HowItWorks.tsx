"use client";

import React from "react";
import { Box, Button, Collapse, SxProps, Theme } from "@mui/material";
import { IconInfoCircle } from "@tabler/icons-react";
import Alert from "./SurveyAlert";

// "How it works" on every survey screen: a quiet button that opens a short list of how the screen works.
export const HowItWorksButton: React.FC<{ open: boolean; onClick: () => void; sx?: SxProps<Theme> }> = ({ open, onClick, sx }) => (
  <Button
    color="inherit"
    startIcon={<IconInfoCircle size={18} />}
    onClick={onClick}
    aria-expanded={open}
    sx={[{ color: open ? "primary.main" : "text.secondary", whiteSpace: "nowrap", flexShrink: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}
  >
    How it works
  </Button>
);

export const HowItWorksNotes: React.FC<{ open: boolean; onClose: () => void; points: React.ReactNode[]; sx?: SxProps<Theme> }> = ({ open, onClose, points, sx }) => (
  <Collapse in={open} unmountOnExit>
    <Alert severity="info" icon={<IconInfoCircle size={20} />} onClose={onClose} sx={sx}>
      <Box component="ul" sx={{ m: 0, pl: 2, "& li": { mb: 0.5 }, "& li:last-of-type": { mb: 0 } }}>
        {points.map((p, i) => (
          <li key={i}>{p}</li>
        ))}
      </Box>
    </Alert>
  </Collapse>
);
