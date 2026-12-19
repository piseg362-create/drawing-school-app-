export const TAB_SHORTCUTS = [
  { key: "1", tab: "overview", label: "Dashboard" },
  { key: "2", tab: "students", label: "Students" },
  { key: "3", tab: "attendance", label: "Attendance" },
  { key: "4", tab: "instructors", label: "Instructors" },
  { key: "5", tab: "vehicles", label: "Vehicles" },
  { key: "6", tab: "packages", label: "Packages" },
  { key: "7", tab: "schedule", label: "Schedule" },
  { key: "8", tab: "calendar", label: "Calendar" },
  { key: "9", tab: "messages", label: "Messages" },
];

export const SHORTCUT_GROUPS = [
  {
    title: "Navigation",
    items: [
      { keys: ["MOD", "K"], description: "Open Quick Search & Command Palette" },
      { keys: ["MOD", "1–9"], description: "Switch between main tabs (Dashboard to Messages)" },
      { keys: ["MOD", ","], description: "Open Settings" },
      { keys: ["MOD", "B"], description: "Collapse or expand left sidebar" },
    ],
  },
  {
    title: "Fast Actions",
    items: [
      { keys: ["MOD", "SHIFT", "A"], description: "Add New Student" },
      { keys: ["MOD", "SHIFT", "L"], description: "Open RTO Test Pipeline" },
      { keys: ["MOD", "SHIFT", "G"], description: "Open Schedule Slot Availability Grid" },
      { keys: ["MOD", "SHIFT", "F"], description: "Open Financial Management Dashboard" },
      { keys: ["MOD", "S"], description: "Save Safe Database Backup Now" },
    ],
  },
  {
    title: "General",
    items: [
      { keys: ["?"], description: "Show or hide Keyboard Shortcuts" },
      { keys: ["ESC"], description: "Close active search or shortcut modal" },
    ],
  },
];

export function isEditableElement(target) {
  if (!target || typeof target !== "object") return false;
  const tagName = String(target.tagName || "").toUpperCase();
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  return false;
}

/**
 * Matches a KeyboardEvent-like object into a structured global shortcut command.
 * Returns null if the event does not correspond to a global shortcut.
 */
export function matchGlobalShortcut(event) {
  if (!event) return null;

  const key = String(event.key || "");
  const lowerKey = key.toLowerCase();
  const hasMod = Boolean(event.metaKey || event.ctrlKey);
  const hasShift = Boolean(event.shiftKey);
  const hasAlt = Boolean(event.altKey);
  const editable = isEditableElement(event.target);

  if (key === "Escape") {
    return { type: "ESCAPE" };
  }

  if (hasMod && !hasAlt && lowerKey === "k") {
    return { type: "OPEN_COMMAND_PALETTE" };
  }

  if (hasMod && !hasAlt && lowerKey === "b" && !hasShift) {
    return { type: "TOGGLE_SIDEBAR" };
  }

  if ((hasMod && !hasAlt && key === "/") || (!hasMod && !hasAlt && !editable && key === "?")) {
    return { type: "TOGGLE_SHORTCUTS_HELP" };
  }

  if (hasMod && !hasAlt && !hasShift && key === ",") {
    return { type: "SWITCH_TAB", tab: "settings" };
  }

  if (hasMod && !hasAlt && !hasShift) {
    const tabMatch = TAB_SHORTCUTS.find((item) => item.key === key);
    if (tabMatch) {
      return { type: "SWITCH_TAB", tab: tabMatch.tab };
    }
  }

  if (hasMod && !hasShift && !hasAlt && lowerKey === "s") {
    return { type: "RUN_QUICK_BACKUP" };
  }

  if (hasMod && hasShift && !hasAlt) {
    if (lowerKey === "a") return { type: "NEW_STUDENT" };
    if (lowerKey === "l") return { type: "OPEN_RTO_PIPELINE" };
    if (lowerKey === "g") return { type: "OPEN_SLOT_GRID" };
    if (lowerKey === "f") return { type: "OPEN_FINANCE" };
    if (lowerKey === "b") return { type: "RUN_QUICK_BACKUP" };
  }

  return null;
}

export function formatShortcutKey(token, isMac = false) {
  if (token === "MOD") return isMac ? "⌘" : "Ctrl";
  if (token === "SHIFT") return isMac ? "⇧" : "Shift";
  if (token === "ESC") return "Esc";
  return token;
}
