/**
 * Reusable MUI password input with accessible show/hide visibility toggle.
 */

import { useState } from "react";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import { IconButton, InputAdornment, TextField, type TextFieldProps } from "@mui/material";

/** Props accepted by `PasswordField`. */
export type PasswordFieldProps = Omit<TextFieldProps, "type"> & {
  toggleLabel?: string;
};

/**
 * Outlined MUI password input featuring an inline visibility toggle icon button.
 */
export function PasswordField({
  toggleLabel = "password",
  slotProps,
  ...textFieldProps
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      {...textFieldProps}
      type={visible ? "text" : "password"}
      slotProps={{
        ...slotProps,
        input: {
          ...slotProps?.input,
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                aria-label={visible ? `Hide ${toggleLabel}` : `Show ${toggleLabel}`}
                onClick={() => setVisible((prev) => !prev)}
                edge="end"
                size="small"
              >
                {visible ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
