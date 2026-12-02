/**
 * Responsive 2-pane LumenChat workspace shell with persistent collapsible desktop
 * sidebar (`>= md`), temporary mobile drawer (`< md`), TopBar, and SettingsDialog.
 */

import type { ReactNode } from "react";
import { Box, Drawer, useMediaQuery, useTheme } from "@mui/material";
import { useUiStore } from "../../stores/uiStore";
import { SettingsDialog } from "../settings/SettingsDialog";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

const SIDEBAR_WIDTH = 280;

/** Props accepted by `AppShell`. */
export interface AppShellProps {
  title: string;
  modelName?: string;
  children: ReactNode;
}

/**
 * Authenticated 2-pane application layout wrapping main workspace content.
 */
export function AppShell({ title, modelName, children }: AppShellProps) {
  const theme = useTheme();
  const mdUp = useMediaQuery(theme.breakpoints.up("md"));
  const desktopSidebarOpen = useUiStore((state) => state.desktopSidebarOpen);
  const mobileSidebarOpen = useUiStore((state) => state.mobileSidebarOpen);
  const setMobileSidebarOpen = useUiStore((state) => state.setMobileSidebarOpen);

  return (
    <Box
      sx={{
        height: "100vh",
        width: "100%",
        display: "flex",
        overflow: "hidden",
        bgcolor: "background.default",
      }}
    >
      {mdUp ? (
        <Box
          sx={{
            width: desktopSidebarOpen ? SIDEBAR_WIDTH : 0,
            flexShrink: 0,
            overflow: "hidden",
            borderRight: desktopSidebarOpen ? 1 : 0,
            borderColor: "divider",
            transition: theme.transitions.create("width", {
              easing: theme.transitions.easing.sharp,
              duration: theme.transitions.duration.shorter,
            }),
          }}
        >
          {desktopSidebarOpen && <Sidebar />}
        </Box>
      ) : (
        <Drawer
          variant="temporary"
          open={mobileSidebarOpen}
          onClose={() => setMobileSidebarOpen(false)}
          ModalProps={{ keepMounted: false }}
          PaperProps={{
            sx: {
              width: SIDEBAR_WIDTH,
              bgcolor: "background.sidebar",
              borderRight: 1,
              borderColor: "divider",
            },
          }}
        >
          <Sidebar />
        </Drawer>
      )}

      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          height: "100%",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <TopBar title={title} modelName={modelName} />
        <Box
          component="main"
          sx={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {children}
        </Box>
      </Box>

      <SettingsDialog />
    </Box>
  );
}
