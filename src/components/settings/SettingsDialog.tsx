/**
 * User settings dialog (`SettingsDialog`) for theme mode, default LLM model,
 * temperature, system prompt, streaming, and thinking configuration.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Slider,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { fetchModels } from "../../api/models";
import { fetchSettings, updateSettings } from "../../api/settings";
import { useUiStore } from "../../stores/uiStore";
import type { ModelInfo, SettingsOut, SettingsUpdate, ThemeMode } from "../../types/api";
import { extractErrorMessage } from "../../utils/authFormHelpers";

const MAX_SYSTEM_PROMPT_LENGTH = 4000;
const BYTES_PER_GB = 1024 ** 3;

function formatSizeGb(sizeBytes: number | null): string | null {
  if (sizeBytes === null || !Number.isFinite(sizeBytes)) {
    return null;
  }
  return `${(sizeBytes / BYTES_PER_GB).toFixed(1)} GB`;
}

function buildSettingsPatch(
  initial: SettingsOut | undefined,
  draft: {
    themeMode: ThemeMode;
    defaultModel: string;
    temperature: number;
    systemPrompt: string;
    streamResponses: boolean;
    enableThinking: boolean;
  },
): SettingsUpdate {
  // WHY: Only `system_prompt` is nullable in PostgreSQL; clearing or blanking it
  // must send explicit `null`, whereas non-nullable fields (`theme_mode`,
  // `default_model`, `temperature`, `stream_responses`, `enable_thinking`) are
  // omitted when unchanged and never sent as `null`.
  const trimmedPrompt = draft.systemPrompt.trim();
  const nextSystemPrompt = trimmedPrompt.length === 0 ? null : draft.systemPrompt;

  if (!initial) {
    return {
      theme_mode: draft.themeMode,
      default_model: draft.defaultModel.trim(),
      system_prompt: nextSystemPrompt,
      temperature: draft.temperature,
      stream_responses: draft.streamResponses,
      enable_thinking: draft.enableThinking,
    };
  }

  const patch: SettingsUpdate = {};
  if (draft.themeMode !== initial.theme_mode) {
    patch.theme_mode = draft.themeMode;
  }
  if (draft.defaultModel.trim() !== initial.default_model) {
    patch.default_model = draft.defaultModel.trim();
  }
  if (nextSystemPrompt !== initial.system_prompt) {
    patch.system_prompt = nextSystemPrompt;
  }
  if (Math.abs(draft.temperature - initial.temperature) > 0.001) {
    patch.temperature = draft.temperature;
  }
  if (draft.streamResponses !== initial.stream_responses) {
    patch.stream_responses = draft.streamResponses;
  }
  if (draft.enableThinking !== initial.enable_thinking) {
    patch.enable_thinking = draft.enableThinking;
  }
  return patch;
}

/**
 * Modal dialog allowing users to inspect discovered models and persist `PATCH /api/v1/settings`.
 */
export function SettingsDialog() {
  const queryClient = useQueryClient();
  const settingsOpen = useUiStore((state) => state.settingsOpen);
  const setSettingsOpen = useUiStore((state) => state.setSettingsOpen);
  const setWorkspaceThemeMode = useUiStore((state) => state.setWorkspaceThemeMode);
  const showSnackbar = useUiStore((state) => state.showSnackbar);

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: fetchSettings,
    enabled: settingsOpen,
  });

  const modelsQuery = useQuery({
    queryKey: ["models"],
    queryFn: fetchModels,
    enabled: settingsOpen,
  });

  const [themeMode, setThemeMode] = useState<ThemeMode>("dark");
  const [defaultModel, setDefaultModel] = useState<string>("");
  const [temperature, setTemperature] = useState<number>(0.7);
  const [systemPrompt, setSystemPrompt] = useState<string>("");
  const [streamResponses, setStreamResponses] = useState<boolean>(true);
  const [enableThinking, setEnableThinking] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const initializedOpenRef = useRef(false);

  useEffect(() => {
    if (!settingsOpen) {
      initializedOpenRef.current = false;
      setSaveError(null);
      return;
    }

    if (settingsQuery.data && !initializedOpenRef.current) {
      const s = settingsQuery.data;
      setThemeMode(s.theme_mode);
      setDefaultModel(s.default_model);
      setTemperature(s.temperature);
      setSystemPrompt(s.system_prompt ?? "");
      setStreamResponses(s.stream_responses);
      setEnableThinking(s.enable_thinking);
      setSaveError(null);
      initializedOpenRef.current = true;
    }
  }, [settingsOpen, settingsQuery.data]);

  const modelOptions = useMemo<ModelInfo[]>(() => {
    const discovered = modelsQuery.data?.models ?? [];
    if (!defaultModel || discovered.some((m) => m.name === defaultModel)) {
      return discovered;
    }
    return [
      { name: defaultModel, size_bytes: null, available: true },
      ...discovered,
    ];
  }, [modelsQuery.data?.models, defaultModel]);

  const saveMutation = useMutation({
    mutationFn: updateSettings,
    onSuccess: (updated) => {
      queryClient.setQueryData(["settings"], updated);
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      setWorkspaceThemeMode(updated.theme_mode);
      setSettingsOpen(false);
      showSnackbar("Settings saved", "success");
    },
    onError: (error) => {
      setSaveError(extractErrorMessage(error, "Unable to save settings. Please try again."));
    },
  });

  const handleClose = () => {
    if (!saveMutation.isPending) {
      setSettingsOpen(false);
    }
  };

  const handleSave = () => {
    setSaveError(null);
    const patch = buildSettingsPatch(settingsQuery.data, {
      themeMode,
      defaultModel,
      temperature,
      systemPrompt,
      streamResponses,
      enableThinking,
    });
    saveMutation.mutate(patch);
  };

  const isLoadingData = settingsQuery.isLoading && !settingsQuery.data;

  return (
    <Dialog
      open={settingsOpen}
      onClose={handleClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="settings-dialog-title"
    >
      <DialogTitle id="settings-dialog-title" sx={{ position: "relative", textAlign: "center" }}>
        <Typography variant="h6" component="span">
          Workspace Settings
        </Typography>
        {modelsQuery.data?.provider === "mock" && (
          <Chip
            label="Mock LLM"
            size="small"
            color="secondary"
            variant="outlined"
            sx={{
              position: "absolute",
              right: 24,
              top: "50%",
              transform: "translateY(-50%)",
            }}
          />
        )}
      </DialogTitle>

      <DialogContent dividers>
        {isLoadingData ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}>
            <CircularProgress size={28} />
          </Box>
        ) : (
          <Stack spacing={3}>
            {saveError && (
              <Alert severity="error" role="alert">
                {saveError}
              </Alert>
            )}

            {settingsQuery.isError && (
              <Alert severity="error" role="alert">
                {extractErrorMessage(settingsQuery.error, "Unable to load settings.")}
              </Alert>
            )}

            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Theme Mode
              </Typography>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={themeMode}
                onChange={(_event, nextMode: ThemeMode | null) => {
                  if (nextMode) {
                    setThemeMode(nextMode);
                  }
                }}
                aria-label="Theme mode"
              >
                <ToggleButton value="dark" aria-label="Dark theme">
                  <DarkModeIcon fontSize="small" sx={{ mr: 0.75 }} />
                  Dark
                </ToggleButton>
                <ToggleButton value="light" aria-label="Light theme">
                  <LightModeIcon fontSize="small" sx={{ mr: 0.75 }} />
                  Light
                </ToggleButton>
              </ToggleButtonGroup>
            </Box>

            <FormControl fullWidth size="small">
              <InputLabel id="settings-default-model-label">Default Model</InputLabel>
              <Select
                labelId="settings-default-model-label"
                id="settings-default-model"
                label="Default Model"
                value={defaultModel}
                onChange={(e) => setDefaultModel(e.target.value)}
                disabled={modelsQuery.isLoading && modelOptions.length === 0}
              >
                {modelOptions.map((model) => {
                  const formattedSize = formatSizeGb(model.size_bytes);
                  return (
                    <MenuItem key={model.name} value={model.name}>
                      <Stack
                        direction="row"
                        alignItems="center"
                        justifyContent="space-between"
                        spacing={1}
                        sx={{ width: "100%" }}
                      >
                        <Typography variant="body2" noWrap>
                          {model.name}
                        </Typography>
                        <Stack direction="row" alignItems="center" spacing={0.75}>
                          {formattedSize && (
                            <Typography variant="caption" color="text.secondary">
                              {formattedSize}
                            </Typography>
                          )}
                          {!model.available && (
                            <Chip
                              label="Unavailable"
                              size="small"
                              variant="outlined"
                              sx={{ height: 20, fontSize: "0.7rem", color: "text.secondary" }}
                            />
                          )}
                        </Stack>
                      </Stack>
                    </MenuItem>
                  );
                })}
              </Select>
              {modelsQuery.isError && (
                <Typography variant="caption" color="error" sx={{ mt: 0.5 }}>
                  Unable to refresh model list. Using current setting.
                </Typography>
              )}
            </FormControl>

            <Box>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="subtitle2" id="settings-temperature-label">
                  Temperature
                </Typography>
                <Typography variant="body2" color="text.secondary" fontFamily="monospace">
                  {temperature.toFixed(1)}
                </Typography>
              </Stack>
              <Slider
                aria-labelledby="settings-temperature-label"
                value={temperature}
                min={0}
                max={2}
                step={0.1}
                marks={[
                  { value: 0, label: "0.0" },
                  { value: 1, label: "1.0" },
                  { value: 2, label: "2.0" },
                ]}
                onChange={(_event, val) => {
                  if (typeof val === "number") {
                    setTemperature(val);
                  }
                }}
              />
            </Box>

            <Box>
              <TextField
                id="settings-system-prompt"
                label="System Prompt"
                placeholder="Optional instructions applied to every new conversation..."
                multiline
                minRows={3}
                maxRows={6}
                fullWidth
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                slotProps={{
                  htmlInput: {
                    maxLength: MAX_SYSTEM_PROMPT_LENGTH,
                  },
                }}
                helperText={`${systemPrompt.length} / ${MAX_SYSTEM_PROMPT_LENGTH}`}
              />
            </Box>

            <Stack spacing={1}>
              <FormControlLabel
                control={
                  <Switch
                    checked={streamResponses}
                    onChange={(e) => setStreamResponses(e.target.checked)}
                  />
                }
                label="Stream responses"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={enableThinking}
                    onChange={(e) => setEnableThinking(e.target.checked)}
                  />
                }
                label="Enable reasoning / thinking"
              />
            </Stack>
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={handleClose} color="inherit" disabled={saveMutation.isPending}>
          Cancel
        </Button>
        <Button
          onClick={handleSave}
          variant="contained"
          color="primary"
          disabled={isLoadingData || saveMutation.isPending}
        >
          {saveMutation.isPending ? "Saving..." : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
