/**
 * Rename and Delete confirmation dialogs for sidebar conversation actions.
 */

import { useEffect, useState, type FormEvent } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  TextField,
} from "@mui/material";

const MAX_TITLE_LENGTH = 255;

/** Props accepted by `RenameConversationDialog`. */
export interface RenameConversationDialogProps {
  open: boolean;
  initialTitle: string;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: (nextTitle: string) => void;
}

/**
 * Modal dialog validating a 1..255 character conversation title before `PATCH`.
 */
export function RenameConversationDialog({
  open,
  initialTitle,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: RenameConversationDialogProps) {
  const [title, setTitle] = useState(initialTitle);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(initialTitle);
      setValidationError(null);
    }
  }, [open, initialTitle]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (trimmed.length === 0) {
      setValidationError("Title cannot be empty.");
      return;
    }
    if (trimmed.length > MAX_TITLE_LENGTH) {
      setValidationError(`Title must be at most ${MAX_TITLE_LENGTH} characters.`);
      return;
    }
    setValidationError(null);
    onConfirm(trimmed);
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle>Rename conversation</DialogTitle>
        <DialogContent>
          {(validationError || errorMessage) && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {validationError ?? errorMessage}
            </Alert>
          )}
          <TextField
            autoFocus
            fullWidth
            size="small"
            label="Conversation title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (validationError) setValidationError(null);
            }}
            slotProps={{
              htmlInput: {
                maxLength: MAX_TITLE_LENGTH,
              },
            }}
            sx={{ mt: 0.5 }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" color="primary" disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Save"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

/** Props accepted by `DeleteConversationDialog`. */
export interface DeleteConversationDialogProps {
  open: boolean;
  conversationTitle: string;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

/**
 * Confirmation modal before permanently deleting a conversation thread.
 */
export function DeleteConversationDialog({
  open,
  conversationTitle,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: DeleteConversationDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Delete conversation?</DialogTitle>
      <DialogContent>
        {errorMessage && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errorMessage}
          </Alert>
        )}
        <DialogContentText>
          This will permanently delete &ldquo;{conversationTitle}&rdquo; and all of its
          messages.
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={isSubmitting}>
          Cancel
        </Button>
        <Button
          onClick={onConfirm}
          variant="contained"
          color="error"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Deleting..." : "Delete"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
