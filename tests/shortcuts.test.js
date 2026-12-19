import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatShortcutKey,
  isEditableElement,
  matchGlobalShortcut,
} from "../renderer/lib/shortcuts.js";

describe("keyboard shortcut helpers", () => {
  it("detects editable targets so typing inside inputs is never hijacked", () => {
    assert.equal(isEditableElement({ tagName: "INPUT" }), true);
    assert.equal(isEditableElement({ tagName: "textarea" }), true);
    assert.equal(isEditableElement({ tagName: "SELECT" }), true);
    assert.equal(isEditableElement({ tagName: "DIV", isContentEditable: true }), true);
    assert.equal(isEditableElement({ tagName: "BUTTON" }), false);
    assert.equal(isEditableElement(null), false);
  });

  it("matches navigation, sidebar, command palette, and fast action shortcuts", () => {
    assert.deepEqual(
      matchGlobalShortcut({ key: "k", metaKey: true }),
      { type: "OPEN_COMMAND_PALETTE" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "b", ctrlKey: true }),
      { type: "TOGGLE_SIDEBAR" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "2", metaKey: true }),
      { type: "SWITCH_TAB", tab: "students" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "7", ctrlKey: true }),
      { type: "SWITCH_TAB", tab: "schedule" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: ",", metaKey: true }),
      { type: "SWITCH_TAB", tab: "settings" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "A", metaKey: true, shiftKey: true }),
      { type: "NEW_STUDENT" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "L", ctrlKey: true, shiftKey: true }),
      { type: "OPEN_RTO_PIPELINE" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "G", metaKey: true, shiftKey: true }),
      { type: "OPEN_SLOT_GRID" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "F", metaKey: true, shiftKey: true }),
      { type: "OPEN_FINANCE" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "s", ctrlKey: true }),
      { type: "RUN_QUICK_BACKUP" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "S", metaKey: true }),
      { type: "RUN_QUICK_BACKUP" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "B", metaKey: true, shiftKey: true }),
      { type: "RUN_QUICK_BACKUP" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "Escape" }),
      { type: "ESCAPE" }
    );
  });

  it("ignores bare '?' when typing in an input, but opens shortcuts outside inputs", () => {
    assert.equal(
      matchGlobalShortcut({ key: "?", target: { tagName: "INPUT" } }),
      null
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "?", target: { tagName: "BODY" } }),
      { type: "TOGGLE_SHORTCUTS_HELP" }
    );
    assert.deepEqual(
      matchGlobalShortcut({ key: "/", ctrlKey: true, target: { tagName: "INPUT" } }),
      { type: "TOGGLE_SHORTCUTS_HELP" }
    );
  });

  it("formats shortcut badges for macOS and Windows/Linux", () => {
    assert.equal(formatShortcutKey("MOD", true), "⌘");
    assert.equal(formatShortcutKey("MOD", false), "Ctrl");
    assert.equal(formatShortcutKey("SHIFT", true), "⇧");
    assert.equal(formatShortcutKey("SHIFT", false), "Shift");
    assert.equal(formatShortcutKey("ESC", true), "Esc");
  });
});
