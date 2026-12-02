import { describe, expect, it } from "vitest";
import { useUiStore } from "../../src/stores/uiStore";
import { buildLumenTheme } from "../../src/theme/palette";

describe("buildLumenTheme & authThemeMode defaults", () => {
  it("defaults uiStore.authThemeMode to dark", () => {
    expect(useUiStore.getState().authThemeMode).toBe("dark");
  });

  it("builds dark Charcoal theme with exact surface and accent tokens", () => {
    const theme = buildLumenTheme("dark");

    expect(theme.palette.mode).toBe("dark");
    expect(theme.palette.background.default).toBe("#0f1117");
    expect(theme.palette.background.sidebar).toBe("#171717");
    expect(theme.palette.background.paper).toBe("#212121");
    expect(theme.palette.text.primary).toBe("#ececf1");
    expect(theme.palette.text.secondary).toBe("#9ca3af");
    expect(theme.palette.primary.main).toBe("#10a37f");
    expect(theme.palette.secondary.main).toBe("#6366f1");
  });

  it("builds light theme with exact surface and accent tokens", () => {
    const theme = buildLumenTheme("light");

    expect(theme.palette.mode).toBe("light");
    expect(theme.palette.background.default).toBe("#ffffff");
    expect(theme.palette.background.sidebar).toBe("#f7f7f8");
    expect(theme.palette.background.paper).toBe("#f7f7f8");
    expect(theme.palette.text.primary).toBe("#111827");
    expect(theme.palette.text.secondary).toBe("#4b5563");
    expect(theme.palette.primary.main).toBe("#10a37f");
    expect(theme.palette.secondary.main).toBe("#6366f1");
  });

  it("keeps outlined inputs transparent and overrides webkit autofill styling", () => {
    const darkTheme = buildLumenTheme("dark");
    const rootStyles = darkTheme.components?.MuiOutlinedInput?.styleOverrides?.root as Record<
      string,
      unknown
    >;
    const inputStyles = darkTheme.components?.MuiOutlinedInput?.styleOverrides?.input as Record<
      string,
      unknown
    >;
    const labelStyles = darkTheme.components?.MuiInputLabel?.styleOverrides?.root as Record<
      string,
      unknown
    >;

    expect(rootStyles?.backgroundColor).toBe("transparent");
    expect(labelStyles?.zIndex).toBe(1);
    expect(
      Object.keys(inputStyles ?? {}).some((key) => key.includes(":-webkit-autofill")),
    ).toBe(true);
  });
});
