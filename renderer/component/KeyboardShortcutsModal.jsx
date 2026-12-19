"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fetchApi } from "@/lib/api";
import {
  SHORTCUT_GROUPS,
  TAB_SHORTCUTS,
  formatShortcutKey,
} from "@/lib/shortcuts";
import {
  Search,
  Keyboard,
  User,
  ArrowRight,
  Zap,
  LayoutDashboard,
} from "lucide-react";

function ShortcutBadge({ keys, isMac }) {
  return (
    <span className="inline-flex items-center gap-1 shrink-0">
      {keys.map((token, idx) => (
        <kbd
          key={`${token}-${idx}`}
          className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 text-[11px] font-semibold rounded border border-gray-300 dark:border-[#3a3d45] bg-gray-100 dark:bg-[#171a22] text-gray-700 dark:text-[#cfd3da] shadow-2xs font-mono"
        >
          {formatShortcutKey(token, isMac)}
        </kbd>
      ))}
    </span>
  );
}

export function KeyboardShortcutsModal({ open, onOpenChange, isMac = false }) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl bg-white dark:bg-[#1e222d] border-gray-200 dark:border-[#2c3242]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-gray-900 dark:text-[#f2e9de]">
            <span className="w-8 h-8 rounded-lg bg-[#c1552c]/10 text-[#c1552c] flex items-center justify-center">
              <Keyboard className="w-4 h-4" />
            </span>
            <span>{t("Keyboard Shortcuts")}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 py-2 max-h-[65vh] overflow-y-auto pr-1">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-[#8a8d96]">
                {t(group.title)}
              </h4>
              <div className="divide-y divide-gray-100 dark:divide-[#2c3242] border border-gray-200 dark:border-[#2c3242] rounded-xl overflow-hidden">
                {group.items.map((item) => (
                  <div
                    key={item.description}
                    className="flex items-center justify-between gap-4 px-3.5 py-2.5 bg-gray-50/40 dark:bg-[#171a22]/40 text-sm"
                  >
                    <span className="text-gray-700 dark:text-[#cfd3da]">
                      {t(item.description)}
                    </span>
                    <ShortcutBadge keys={item.keys} isMac={isMac} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function CommandPaletteModal({
  open,
  onOpenChange,
  isMac = false,
  navItems = [],
  onSelectTab,
  onQuickAction,
  onRunBackup,
  onToggleSidebar,
  onOpenShortcuts,
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [studentResults, setStudentResults] = useState([]);
  const [searchingStudents, setSearchingStudents] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setStudentResults([]);
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setStudentResults([]);
      setSearchingStudents(false);
      return;
    }

    let cancelled = false;
    setSearchingStudents(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetchApi(
          `/get-student-data?search=${encodeURIComponent(trimmed)}&limit=6`
        );
        const data = await res.json();
        if (!cancelled && data?.status) {
          setStudentResults(data.data || []);
        }
      } catch {
        if (!cancelled) setStudentResults([]);
      } finally {
        if (!cancelled) setSearchingStudents(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open]);

  const commandItems = useMemo(() => {
    const q = query.trim().toLowerCase();

    const quickCommands = [
      {
        id: "action-new-student",
        group: "Quick Action",
        label: t("Add New Student"),
        subtitle: "Open student enrollment wizard",
        keys: ["MOD", "SHIFT", "A"],
        icon: Zap,
        run: () => onQuickAction("students", "new-student"),
      },
      {
        id: "action-rto-pipeline",
        group: "Quick Action",
        label: t("Open RTO Test Pipeline"),
        subtitle: "View upcoming tests, status & documents",
        keys: ["MOD", "SHIFT", "L"],
        icon: Zap,
        run: () => onQuickAction("students", "rto-pipeline"),
      },
      {
        id: "action-slot-grid",
        group: "Quick Action",
        label: t("Open Schedule Slot Grid"),
        subtitle: "Check 5-student batch capacity per car",
        keys: ["MOD", "SHIFT", "G"],
        icon: Zap,
        run: () => onQuickAction("schedule", "slot-grid"),
      },
      {
        id: "action-open-finance",
        group: "Quick Action",
        label: t("Open Financial Management"),
        subtitle: "Revenue, expenses, net profit & due fees",
        keys: ["MOD", "SHIFT", "F"],
        icon: Zap,
        run: () => onQuickAction("finance", null),
      },
      {
        id: "action-quick-backup",
        group: "Quick Action",
        label: t("Save Safe Database Backup"),
        subtitle: "Create snapshot in external backups folder",
        keys: ["MOD", "S"],
        icon: Zap,
        run: () => onRunBackup(),
      },
      {
        id: "action-toggle-sidebar",
        group: "Quick Action",
        label: t("Toggle Left Sidebar"),
        subtitle: "Collapse or expand navigation bar",
        keys: ["MOD", "B"],
        icon: Zap,
        run: () => onToggleSidebar(),
      },
      {
        id: "action-shortcuts",
        group: "Quick Action",
        label: t("View All Keyboard Shortcuts"),
        subtitle: "Open keyboard cheat sheet",
        keys: ["?"],
        icon: Keyboard,
        run: () => onOpenShortcuts(),
      },
    ];

    const navCommands = navItems.map((item) => {
      const tabKey = TAB_SHORTCUTS.find((s) => s.tab === item.id)?.key;
      const keys =
        item.id === "settings"
          ? ["MOD", ","]
          : tabKey
          ? ["MOD", tabKey]
          : null;
      return {
        id: `tab-${item.id}`,
        group: "Go To Tab",
        label: t(item.label),
        subtitle: `Open ${item.label}`,
        keys,
        icon: item.Icon || LayoutDashboard,
        run: () => onSelectTab(item.id),
      };
    });

    const studentCommands = studentResults.map((st) => ({
      id: `student-${st.id}`,
      group: "Student",
      label: st.name,
      subtitle: `${st.mobile || ""} · ${st.package_name || "Course"}`,
      keys: null,
      icon: User,
      run: () => onQuickAction("students", { type: "open-student", student: st }),
    }));

    const filteredActions = [...quickCommands, ...navCommands].filter((cmd) => {
      if (!q) return true;
      return (
        cmd.label.toLowerCase().includes(q) ||
        cmd.subtitle.toLowerCase().includes(q) ||
        cmd.group.toLowerCase().includes(q)
      );
    });

    return [...studentCommands, ...filteredActions];
  }, [
    query,
    studentResults,
    navItems,
    t,
    onQuickAction,
    onRunBackup,
    onToggleSidebar,
    onOpenShortcuts,
    onSelectTab,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, commandItems.length]);

  const executeItem = (item) => {
    if (!item) return;
    onOpenChange(false);
    item.run();
  };

  const handleKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        commandItems.length > 0 ? (prev + 1) % commandItems.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        commandItems.length > 0
          ? (prev - 1 + commandItems.length) % commandItems.length
          : 0
      );
    } else if (e.key === "Enter" && commandItems[selectedIndex]) {
      e.preventDefault();
      executeItem(commandItems[selectedIndex]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-xl p-0 overflow-hidden bg-white dark:bg-[#1e222d] border-gray-200 dark:border-[#2c3242] shadow-2xl"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-[#2c3242]">
          <Search className="w-4 h-4 text-[#c1552c] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("Search students, tabs, or quick actions...")}
            className="flex-1 bg-transparent text-sm text-gray-900 dark:text-[#f2e9de] placeholder:text-gray-400 dark:placeholder:text-[#5a5f6e] focus:outline-none"
          />
          <ShortcutBadge keys={["ESC"]} isMac={isMac} />
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {searchingStudents && (
            <div className="px-3 py-1.5 text-xs text-gray-400">
              {t("Searching students...")}
            </div>
          )}

          {commandItems.length === 0 ? (
            <div className="py-8 text-center text-sm text-gray-500 dark:text-[#8a8d96]">
              {t("No matching commands or students found.")}
            </div>
          ) : (
            commandItems.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeItem(item)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#c1552c]/12 text-gray-900 dark:text-[#f2e9de]"
                      : "text-gray-700 dark:text-[#cfd3da] hover:bg-gray-100 dark:hover:bg-[#232734]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? "bg-[#c1552c] text-white"
                          : "bg-gray-100 dark:bg-[#171a22] text-gray-500 dark:text-[#8a8d96]"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold truncate">
                          {item.label}
                        </span>
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-gray-100 dark:bg-[#171a22] text-gray-500 dark:text-[#8a8d96]">
                          {item.group}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-[#8a8d96] truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  {item.keys ? (
                    <ShortcutBadge keys={item.keys} isMac={isMac} />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-gray-400 shrink-0" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
