"use client";

import React, { createContext, useContext } from "react";

// Survey settings: the office may view them; only a company admin may change them (the API checks it too).
const SettingsAccess = createContext<{ canEdit: boolean }>({ canEdit: true });

export const SettingsAccessProvider: React.FC<{ canEdit: boolean; children: React.ReactNode }> = ({ canEdit, children }) => (
  <SettingsAccess.Provider value={{ canEdit }}>{children}</SettingsAccess.Provider>
);

/** canEdit = false: hide the buttons that change settings. */
export const useSettingsAccess = () => useContext(SettingsAccess);
