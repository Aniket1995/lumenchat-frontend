/**
 * Interactive Zone 3 suggested follow-up action chips rendered beneath
 * assistant replies.
 */

import { Box, Chip, Stack, Tooltip, Typography } from "@mui/material";
import type { ChoiceItem } from "../../types/rich";

/** Props accepted by `ChoiceChips`. */
export interface ChoiceChipsProps {
  items: readonly ChoiceItem[];
  onSelectPrompt: (prompt: string, mode: "send" | "fill") => void;
  disabled?: boolean;
}

/**
 * Render clickable follow-up chips under `"Suggested next actions"`.
 *
 * // WHY: Normal click dispatches immediately (`"send"`) for fast one-tap
 * // exploration, while Shift+Click (`"fill"`) populates the Composer draft so
 * // users can customize the prompt before submitting.
 */
export function ChoiceChips({
  items,
  onSelectPrompt,
  disabled = false,
}: ChoiceChipsProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <Box data-testid="choice-chips" sx={{ mt: 1 }}>
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ display: "block", mb: 0.75 }}
      >
        Suggested next actions
      </Typography>
      <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
        {items.map((item) => (
          <Tooltip
            key={item.id}
            title="Click to send · Shift+Click to edit in composer"
          >
            <span>
              <Chip
                label={item.label}
                size="small"
                variant="outlined"
                clickable
                disabled={disabled}
                onClick={(event) => {
                  if (disabled) {
                    return;
                  }
                  onSelectPrompt(item.prompt, event.shiftKey ? "fill" : "send");
                }}
                sx={{
                  borderRadius: 2,
                  "&:hover": {
                    borderColor: "primary.main",
                    bgcolor: "action.hover",
                  },
                }}
              />
            </span>
          </Tooltip>
        ))}
      </Stack>
    </Box>
  );
}
