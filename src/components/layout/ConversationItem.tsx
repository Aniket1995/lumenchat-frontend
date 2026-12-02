/**
 * Single conversation row in the sidebar with active highlight and context menu
 * actions (Pin/Unpin, Rename, Export .md/.json, Delete).
 */

import { useState, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import DownloadIcon from "@mui/icons-material/Download";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import PushPinIcon from "@mui/icons-material/PushPin";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import {
  Divider,
  IconButton,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Typography,
} from "@mui/material";
import {
  deleteConversation,
  exportConversationBlob,
  updateConversation,
} from "../../api/conversations";
import { useUiStore } from "../../stores/uiStore";
import type { ConversationOut } from "../../types/chat";
import { extractErrorMessage } from "../../utils/authFormHelpers";
import {
  DeleteConversationDialog,
  RenameConversationDialog,
} from "./ConversationDialogs";

/** Props accepted by `ConversationItem`. */
export interface ConversationItemProps {
  conversation: ConversationOut;
  isActive: boolean;
  onSelect: (id: string) => void;
}

/**
 * Interactive sidebar item rendering conversation title and CRUD/export menu.
 */
export function ConversationItem({
  conversation,
  isActive,
  onSelect,
}: ConversationItemProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showSnackbar = useUiStore((state) => state.showSnackbar);

  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const invalidateThreadQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    void queryClient.invalidateQueries({ queryKey: ["conversation", conversation.id] });
  };

  const pinMutation = useMutation({
    mutationFn: (nextPinned: boolean) =>
      updateConversation(conversation.id, { is_pinned: nextPinned }),
    onSuccess: (updated) => {
      invalidateThreadQueries();
      showSnackbar(
        updated.is_pinned ? "Conversation pinned" : "Conversation unpinned",
        "success",
      );
    },
    onError: (error) => {
      showSnackbar(
        extractErrorMessage(error, "Unable to update pin state."),
        "error",
      );
    },
  });

  const renameMutation = useMutation({
    mutationFn: (nextTitle: string) =>
      updateConversation(conversation.id, { title: nextTitle }),
    onSuccess: () => {
      invalidateThreadQueries();
      setRenameOpen(false);
      setActionError(null);
      showSnackbar("Conversation renamed", "success");
    },
    onError: (error) => {
      setActionError(extractErrorMessage(error, "Unable to rename conversation."));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteConversation(conversation.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      queryClient.removeQueries({ queryKey: ["conversation", conversation.id] });
      queryClient.removeQueries({ queryKey: ["messages", conversation.id] });
      setDeleteOpen(false);
      setActionError(null);
      showSnackbar("Conversation deleted", "success");
      if (isActive) {
        navigate("/chat", { replace: true });
      }
    },
    onError: (error) => {
      setActionError(extractErrorMessage(error, "Unable to delete conversation."));
    },
  });

  const handleOpenMenu = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setMenuAnchor(event.currentTarget);
  };

  const handleCloseMenu = () => {
    setMenuAnchor(null);
  };

  const handleExport = async (format: "md" | "json") => {
    handleCloseMenu();
    try {
      await exportConversationBlob(conversation.id, format);
      showSnackbar(`Exported as .${format}`, "success");
    } catch (error) {
      showSnackbar(
        extractErrorMessage(error, `Unable to export .${format} file.`),
        "error",
      );
    }
  };

  return (
    <>
      <ListItem
        disablePadding
        sx={{
          px: 1,
          mb: 0.25,
          "& .conversation-menu-trigger": {
            opacity: { xs: 1, md: isActive || Boolean(menuAnchor) ? 1 : 0.6 },
          },
          "&:hover .conversation-menu-trigger": {
            opacity: 1,
          },
        }}
        secondaryAction={
          <IconButton
            size="small"
            edge="end"
            className="conversation-menu-trigger"
            aria-label={`Actions for ${conversation.title}`}
            onClick={handleOpenMenu}
            sx={{ p: 0.5, mr: 0.5 }}
          >
            <MoreVertIcon fontSize="small" />
          </IconButton>
        }
      >
        <ListItemButton
          selected={isActive}
          onClick={() => onSelect(conversation.id)}
          sx={{
            borderRadius: 2,
            py: 0.75,
            pl: 1.25,
            pr: 4.5,
            "&.Mui-selected": {
              bgcolor: "action.selected",
            },
          }}
        >
          {conversation.is_pinned && (
            <PushPinIcon
              fontSize="inherit"
              color="primary"
              sx={{ mr: 0.75, fontSize: 14, flexShrink: 0 }}
            />
          )}
          <ListItemText
            primary={
              <Typography variant="body2" noWrap fontWeight={isActive ? 600 : 400}>
                {conversation.title}
              </Typography>
            }
            sx={{ my: 0, minWidth: 0 }}
          />
        </ListItemButton>
      </ListItem>

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={handleCloseMenu}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <MenuItem
          onClick={() => {
            handleCloseMenu();
            pinMutation.mutate(!conversation.is_pinned);
          }}
        >
          <ListItemIcon>
            {conversation.is_pinned ? (
              <PushPinOutlinedIcon fontSize="small" />
            ) : (
              <PushPinIcon fontSize="small" />
            )}
          </ListItemIcon>
          <ListItemText>{conversation.is_pinned ? "Unpin" : "Pin"}</ListItemText>
        </MenuItem>

        <MenuItem
          onClick={() => {
            handleCloseMenu();
            setActionError(null);
            setRenameOpen(true);
          }}
        >
          <ListItemIcon>
            <EditOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Rename</ListItemText>
        </MenuItem>

        <MenuItem onClick={() => void handleExport("md")}>
          <ListItemIcon>
            <DownloadIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Export .md</ListItemText>
        </MenuItem>

        <MenuItem onClick={() => void handleExport("json")}>
          <ListItemIcon>
            <DownloadIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Export .json</ListItemText>
        </MenuItem>

        <Divider />

        <MenuItem
          onClick={() => {
            handleCloseMenu();
            setActionError(null);
            setDeleteOpen(true);
          }}
          sx={{ color: "error.main" }}
        >
          <ListItemIcon sx={{ color: "error.main" }}>
            <DeleteOutlineIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Delete</ListItemText>
        </MenuItem>
      </Menu>

      <RenameConversationDialog
        open={renameOpen}
        initialTitle={conversation.title}
        isSubmitting={renameMutation.isPending}
        errorMessage={actionError}
        onClose={() => setRenameOpen(false)}
        onConfirm={(nextTitle) => renameMutation.mutate(nextTitle)}
      />

      <DeleteConversationDialog
        open={deleteOpen}
        conversationTitle={conversation.title}
        isSubmitting={deleteMutation.isPending}
        errorMessage={actionError}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
      />
    </>
  );
}
