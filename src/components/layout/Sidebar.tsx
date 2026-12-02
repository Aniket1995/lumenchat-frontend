/**
 * Collapsible 280px conversation history sidebar with debounced search,
 * date filters, chronological grouping, and incremental "Load more" pagination.
 */

import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import AddIcon from "@mui/icons-material/Add";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import { listConversations } from "../../api/conversations";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useUiStore } from "../../stores/uiStore";
import { extractErrorMessage } from "../../utils/authFormHelpers";
import { groupConversations } from "../../utils/groupConversations";
import { LumenBrandMark } from "../common/LumenBrandMark";
import { ConversationGroup } from "./ConversationGroup";
import { SearchFilterBar } from "./SearchFilterBar";

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Sidebar content displaying New Chat CTA, Search/Filter bar, and grouped threads.
 */
export function Sidebar() {
  const navigate = useNavigate();
  const { conversationId: activeConversationId } = useParams<{ conversationId?: string }>();
  const setMobileSidebarOpen = useUiStore((state) => state.setMobileSidebarOpen);

  const [searchInput, setSearchInput] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);

  const debouncedQuery = useDebouncedValue(searchInput.trim(), SEARCH_DEBOUNCE_MS);
  const hasActiveFilters = Boolean(
    searchInput.trim() || fromDate.trim() || toDate.trim(),
  );

  const conversationsQuery = useQuery({
    queryKey: [
      "conversations",
      { q: debouncedQuery, from: fromDate, to: toDate, limit },
    ],
    queryFn: () =>
      listConversations({
        q: debouncedQuery || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
        limit,
        offset: 0,
      }),
  });

  const items = conversationsQuery.data?.items ?? [];
  const total = conversationsQuery.data?.total ?? 0;
  const sections = useMemo(() => groupConversations(items), [items]);

  const handleClearFilters = () => {
    setSearchInput("");
    setFromDate("");
    setToDate("");
    setLimit(PAGE_SIZE);
  };

  const handleNewChat = () => {
    setMobileSidebarOpen(false);
    navigate("/chat");
  };

  const handleSelectConversation = (id: string) => {
    setMobileSidebarOpen(false);
    navigate(`/chat/${id}`);
  };

  return (
    <Box
      component="aside"
      aria-label="Conversation history"
      sx={{
        width: 280,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        bgcolor: "background.sidebar",
      }}
    >
      <Box sx={{ p: 1.75 }}>
        <Stack direction="row" alignItems="center" spacing={1.25} sx={{ mb: 1.5, px: 0.5 }}>
          <LumenBrandMark size={30} />
          <Typography variant="subtitle1" fontWeight={700} letterSpacing="-0.01em">
            LumenChat
          </Typography>
        </Stack>

        <Button
          variant="contained"
          color="primary"
          fullWidth
          startIcon={<AddIcon />}
          onClick={handleNewChat}
          sx={{ justifyContent: "flex-start" }}
        >
          New Chat
        </Button>
      </Box>

      <SearchFilterBar
        searchInput={searchInput}
        onSearchInputChange={(val) => {
          setSearchInput(val);
          setLimit(PAGE_SIZE);
        }}
        fromDate={fromDate}
        onFromDateChange={(val) => {
          setFromDate(val);
          setLimit(PAGE_SIZE);
        }}
        toDate={toDate}
        onToDateChange={(val) => {
          setToDate(val);
          setLimit(PAGE_SIZE);
        }}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
      />

      <Divider />

      <Box sx={{ flex: 1, overflowY: "auto", py: 1 }}>
        {conversationsQuery.isLoading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress size={24} aria-label="Loading conversations" />
          </Box>
        ) : conversationsQuery.isError ? (
          <Box sx={{ px: 1.5, py: 2 }}>
            <Alert
              severity="error"
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => void conversationsQuery.refetch()}
                >
                  Retry
                </Button>
              }
            >
              {extractErrorMessage(
                conversationsQuery.error,
                "Unable to load conversations.",
              )}
            </Alert>
          </Box>
        ) : sections.length === 0 ? (
          <Stack alignItems="center" spacing={1.25} sx={{ px: 2, py: 4, textAlign: "center" }}>
            <Typography variant="body2" color="text.secondary">
              {hasActiveFilters ? "No matching conversations" : "No conversations yet"}
            </Typography>
            {hasActiveFilters && (
              <Button size="small" variant="outlined" onClick={handleClearFilters}>
                Clear filters
              </Button>
            )}
          </Stack>
        ) : (
          <>
            {sections.map((section) => (
              <ConversationGroup
                key={section.key}
                section={section}
                activeConversationId={activeConversationId}
                onSelectConversation={handleSelectConversation}
              />
            ))}

            {items.length < total && (
              <Box sx={{ px: 1.5, pt: 0.5, pb: 1.5 }}>
                <Button
                  fullWidth
                  size="small"
                  variant="outlined"
                  color="inherit"
                  onClick={() => setLimit((prev) => prev + PAGE_SIZE)}
                  disabled={conversationsQuery.isFetching}
                >
                  {conversationsQuery.isFetching ? "Loading..." : "Load more"}
                </Button>
              </Box>
            )}
          </>
        )}
      </Box>
    </Box>
  );
}
