/**
 * Sidebar search input and collapsible date-range (`From`/`To`) filter bar.
 */

import { useState } from "react";
import CloseIcon from "@mui/icons-material/Close";
import FilterListIcon from "@mui/icons-material/FilterList";
import SearchIcon from "@mui/icons-material/Search";
import {
  Box,
  Button,
  Collapse,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
} from "@mui/material";

/** Props accepted by `SearchFilterBar`. */
export interface SearchFilterBarProps {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  fromDate: string;
  onFromDateChange: (value: string) => void;
  toDate: string;
  onToDateChange: (value: string) => void;
  onClearFilters: () => void;
  hasActiveFilters: boolean;
}

/**
 * Compact sidebar search field paired with collapsible `YYYY-MM-DD` date filters.
 */
export function SearchFilterBar({
  searchInput,
  onSearchInputChange,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  onClearFilters,
  hasActiveFilters,
}: SearchFilterBarProps) {
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  return (
    <Box sx={{ px: 1.5, pb: 1.25 }}>
      <Stack direction="row" spacing={0.75} alignItems="center">
        <TextField
          size="small"
          fullWidth
          placeholder="Search chats..."
          value={searchInput}
          onChange={(e) => onSearchInputChange(e.target.value)}
          slotProps={{
            htmlInput: {
              "aria-label": "Search chats",
            },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color="action" />
                </InputAdornment>
              ),
              endAdornment: searchInput ? (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    aria-label="Clear search"
                    onClick={() => onSearchInputChange("")}
                    edge="end"
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : null,
            },
          }}
        />

        <Tooltip title="Date filters">
          <IconButton
            size="small"
            aria-label="Toggle date filters"
            aria-expanded={filtersExpanded}
            color={fromDate || toDate ? "primary" : "default"}
            onClick={() => setFiltersExpanded((prev) => !prev)}
            sx={{
              border: 1,
              borderColor: "divider",
              borderRadius: 2,
              width: 36,
              height: 36,
              flexShrink: 0,
            }}
          >
            <FilterListIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>

      <Collapse in={filtersExpanded} unmountOnExit={false}>
        <Stack spacing={1} sx={{ mt: 1.25 }}>
          <Stack direction="row" spacing={1}>
            <TextField
              label="From"
              type="date"
              size="small"
              fullWidth
              value={fromDate}
              onChange={(e) => onFromDateChange(e.target.value)}
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { "aria-label": "From date" },
              }}
            />
            <TextField
              label="To"
              type="date"
              size="small"
              fullWidth
              value={toDate}
              onChange={(e) => onToDateChange(e.target.value)}
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { "aria-label": "To date" },
              }}
            />
          </Stack>
        </Stack>
      </Collapse>

      {hasActiveFilters && (
        <Box sx={{ mt: 0.75, display: "flex", justifyContent: "flex-end" }}>
          <Button
            size="small"
            variant="text"
            color="primary"
            onClick={onClearFilters}
            sx={{ py: 0.25, px: 1, fontSize: "0.75rem" }}
          >
            Clear filters
          </Button>
        </Box>
      )}
    </Box>
  );
}
