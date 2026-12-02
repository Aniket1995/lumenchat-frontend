/**
 * Right-aligned user prompt bubble supporting inline multiline edit-and-resend
 * (`Save & Resend` / `Cancel`, `Enter` / `Escape` shortcuts) and Copy / Edit actions.
 */

import { useEffect, useState, type KeyboardEvent } from "react";
import { Box, Button, Stack, TextField, Typography } from "@mui/material";
import type { MessageOut } from "../../types/chat";
import { MessageActions } from "./MessageActions";

/** Props accepted by `UserMessageBubble`. */
export interface UserMessageBubbleProps {
  content: string;
  message?: MessageOut;
  isEditing?: boolean;
  actionsDisabled?: boolean;
  onStartEdit?: (message: MessageOut) => void;
  onCancelEdit?: () => void;
  onSaveEdit?: (messageId: string, editedContent: string) => void;
}

/**
 * Right-aligned elevated bubble rendering a user prompt with optional inline
 * edit-and-resend mode and subtle Copy / Edit action controls.
 */
export function UserMessageBubble({
  content,
  message,
  isEditing = false,
  actionsDisabled = false,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
}: UserMessageBubbleProps) {
  const [editDraft, setEditDraft] = useState(content);

  useEffect(() => {
    if (isEditing) {
      setEditDraft(content);
    }
  }, [content, isEditing]);

  const trimmedEdit = editDraft.trim();
  const canSave =
    Boolean(message && onSaveEdit) && trimmedEdit.length > 0 && !actionsDisabled;

  const handleSave = () => {
    if (canSave && message && onSaveEdit) {
      onSaveEdit(message.id, trimmedEdit);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancelEdit?.();
      return;
    }
    // WHY: Match Composer Enter behavior while guarding IME composition so
    // non-Latin input confirmation does not prematurely submit the edit.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      handleSave();
    }
  };

  if (isEditing && message) {
    return (
      <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
        <Box
          sx={{
            width: { xs: "100%", sm: "78%" },
            bgcolor: "background.elevated",
            border: 1,
            borderColor: "primary.main",
            borderRadius: 3,
            p: 1.5,
          }}
        >
          <TextField
            multiline
            minRows={2}
            maxRows={8}
            fullWidth
            size="small"
            autoFocus
            value={editDraft}
            onChange={(e) => setEditDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            slotProps={{
              htmlInput: {
                "aria-label": "Edit message",
              },
            }}
          />
          <Stack
            direction="row"
            spacing={1}
            justifyContent="flex-end"
            sx={{ mt: 1.25 }}
          >
            <Button
              size="small"
              variant="text"
              color="inherit"
              onClick={onCancelEdit}
            >
              Cancel
            </Button>
            <Button
              size="small"
              variant="contained"
              color="primary"
              disabled={!canSave}
              onClick={handleSave}
            >
              Save &amp; Resend
            </Button>
          </Stack>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
      <Box
        sx={{
          maxWidth: { xs: "90%", sm: "78%" },
          bgcolor: "background.elevated",
          border: 1,
          borderColor: "divider",
          borderRadius: 3,
          px: 2,
          py: 1.25,
        }}
      >
        <Typography
          variant="body1"
          sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word", lineHeight: 1.6 }}
        >
          {content}
        </Typography>
      </Box>
      {message && (
        <MessageActions
          role="user"
          message={message}
          actionsDisabled={actionsDisabled}
          isEditing={isEditing}
          onStartEdit={onStartEdit}
        />
      )}
    </Box>
  );
}
