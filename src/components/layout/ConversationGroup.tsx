/**
 * Section container rendering a chronological group heading and its conversations.
 */

import { Box, List, Typography } from "@mui/material";
import type { ConversationGroupSection } from "../../utils/groupConversations";
import { ConversationItem } from "./ConversationItem";

/** Props accepted by `ConversationGroup`. */
export interface ConversationGroupProps {
  section: ConversationGroupSection;
  activeConversationId?: string;
  onSelectConversation: (id: string) => void;
}

/**
 * Renders a labeled sidebar group (`Pinned`, `Today`, etc.) with its items.
 */
export function ConversationGroup({
  section,
  activeConversationId,
  onSelectConversation,
}: ConversationGroupProps) {
  return (
    <Box sx={{ mb: 1.5 }}>
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{
          display: "block",
          px: 2,
          py: 0.5,
          fontWeight: 600,
          letterSpacing: "0.02em",
        }}
      >
        {section.key}
      </Typography>
      <List disablePadding dense>
        {section.items.map((conversation) => (
          <ConversationItem
            key={conversation.id}
            conversation={conversation}
            isActive={conversation.id === activeConversationId}
            onSelect={onSelectConversation}
          />
        ))}
      </List>
    </Box>
  );
}
