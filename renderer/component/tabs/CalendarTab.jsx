"use client";

import React, { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Plus, Calendar as CalendarIcon } from "lucide-react";
import { fetchApi } from "../../lib/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export function CalendarTab() {
  const { t } = useTranslation();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState("");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDesc, setNewTaskDesc] = useState("");

  useEffect(() => {
    fetchEvents();
  }, [currentDate]);

  const fetchEvents = async () => {
    setLoading(true);
    try {
      const res = await fetchApi("/calendar");
      const data = await res.json();
      if (data.status) {
        setEvents(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    try {
      await fetchApi("/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTaskTitle,
          description: newTaskDesc,
          date: selectedDate,
          type: "TASK"
        })
      });
      setShowModal(false);
      setNewTaskTitle("");
      setNewTaskDesc("");
      fetchEvents();
    } catch (err) {
      console.error(err);
    }
  };

  const prevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  // Calendar Math
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const days = [];
  for (let i = 0; i < firstDay; i++) days.push(null);
  for (let i = 1; i <= daysInMonth; i++) days.push(i);

  const getEventsForDate = (day) => {
    if (!day) return [];
    const dStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return events.filter((e) => e.date === dStr);
  };

  const openModalForDate = (day) => {
    const dStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    setSelectedDate(dStr);
    setShowModal(true);
  };

  return (
    <div className="h-full flex flex-col space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-[#1e222d] p-4 sm:p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm transition-colors duration-300">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-[#f2e9de] flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-orange-50 dark:bg-[#c1552c]/15 text-[#c1552c] flex items-center justify-center shrink-0">
              <CalendarIcon className="w-5 h-5" aria-hidden="true" />
            </span>
            <span>{t(MONTH_NAMES[month])} {year}</span>
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-[#8a8d96] mt-1">
            {t("Manage your events, holidays, and tasks.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <div className="flex bg-gray-50 dark:bg-[#171a22] rounded-lg border border-gray-200 dark:border-[#3a3d45] p-1">
            <button
              type="button"
              onClick={prevMonth}
              aria-label={t("Previous Month")}
              className="p-1.5 hover:bg-white dark:hover:bg-[#2c3242] rounded-md text-gray-600 dark:text-[#cfd3da] hover:text-[#c1552c] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentDate(new Date())}
              className="px-3 py-1 hover:bg-white dark:hover:bg-[#2c3242] rounded-md text-xs sm:text-sm font-medium text-gray-700 dark:text-[#cfd3da] hover:text-[#c1552c] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c]"
            >
              {t("Today")}
            </button>
            <button
              type="button"
              onClick={nextMonth}
              aria-label={t("Next Month")}
              className="p-1.5 hover:bg-white dark:hover:bg-[#2c3242] rounded-md text-gray-600 dark:text-[#cfd3da] hover:text-[#c1552c] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const today = new Date();
              const dStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
              setSelectedDate(dStr);
              setShowModal(true);
            }}
            className="bg-[#c1552c] hover:bg-[#a64724] text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center shadow-md shadow-[#c1552c]/20 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c]"
          >
            <Plus className="w-4 h-4 mr-1.5" aria-hidden="true" />
            <span>{t("Add Task")}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] rounded-2xl shadow-sm overflow-hidden flex flex-col">
        {/* Days Header */}
        <div className="grid grid-cols-7 border-b border-gray-200 dark:border-[#2c3242] bg-gray-50/70 dark:bg-[#171a22]/70">
          {DAYS_OF_WEEK.map((d) => (
            <div key={d} className="p-2.5 sm:p-3 text-center text-xs font-semibold text-gray-500 dark:text-[#8a8d96] uppercase tracking-wider">
              {t(d)}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="flex-1 grid grid-cols-7 auto-rows-fr">
          {days.map((day, idx) => {
            const dayEvents = getEventsForDate(day);
            const isToday =
              day === new Date().getDate() &&
              month === new Date().getMonth() &&
              year === new Date().getFullYear();

            return (
              <div
                key={idx}
                onClick={() => day && openModalForDate(day)}
                role={day ? "button" : undefined}
                tabIndex={day ? 0 : undefined}
                onKeyDown={(e) => {
                  if (day && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    openModalForDate(day);
                  }
                }}
                aria-label={
                  day
                    ? `${t(MONTH_NAMES[month])} ${day}, ${year}${dayEvents.length ? ` (${dayEvents.length} events)` : ""}`
                    : undefined
                }
                className={`min-h-[84px] sm:min-h-[100px] border-b border-r border-gray-100 dark:border-[#2c3242] p-1.5 sm:p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#c1552c] ${
                  day
                    ? "hover:bg-orange-50/40 dark:hover:bg-[#232734] cursor-pointer"
                    : "bg-gray-50/50 dark:bg-[#171a22]/50"
                } ${idx % 7 === 6 ? "border-r-0" : ""}`}
              >
                {day && (
                  <div className="flex flex-col h-full">
                    <span
                      className={`inline-flex items-center justify-center w-7 h-7 text-xs sm:text-sm font-semibold rounded-full mb-1 ${
                        isToday
                          ? "bg-[#c1552c] text-white shadow-xs"
                          : "text-gray-700 dark:text-[#cfd3da]"
                      }`}
                    >
                      {day}
                    </span>
                    <div className="flex flex-col gap-1 overflow-y-auto max-h-[80px] no-scrollbar">
                      {loading && dayEvents.length === 0 ? null : dayEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className={`text-[10px] font-medium px-1.5 py-0.5 rounded truncate ${
                            ev.color || "bg-orange-100 text-[#c1552c] dark:bg-[#c1552c]/20 dark:text-orange-300"
                          }`}
                        >
                          {ev.title}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Task Modal (Radix Dialog for Escape/focus trap/accessibility) */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-md bg-white dark:bg-[#1e222d] border-gray-200 dark:border-[#2c3242]">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-gray-900 dark:text-[#f2e9de]">
              {t("Add Event / Task")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateTask} className="flex flex-col gap-4 mt-2">
            <div>
              <label htmlFor="calendar-task-date" className="block text-sm font-medium text-gray-700 dark:text-[#cfd3da] mb-1">
                {t("Date")}
              </label>
              <input
                id="calendar-task-date"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                required
                className="w-full p-2.5 bg-gray-50 dark:bg-[#171a22] border border-gray-300 dark:border-[#3a3d45] rounded-lg text-sm text-gray-900 dark:text-[#f2e9de] focus:outline-none focus:ring-2 focus:ring-[#c1552c]"
              />
            </div>
            <div>
              <label htmlFor="calendar-task-title" className="block text-sm font-medium text-gray-700 dark:text-[#cfd3da] mb-1">
                {t("Title")}
              </label>
              <input
                id="calendar-task-title"
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                required
                placeholder={t("e.g. Call new student")}
                className="w-full p-2.5 bg-gray-50 dark:bg-[#171a22] border border-gray-300 dark:border-[#3a3d45] rounded-lg text-sm text-gray-900 dark:text-[#f2e9de] focus:outline-none focus:ring-2 focus-visible:ring-2 focus:ring-[#c1552c]"
              />
            </div>
            <div>
              <label htmlFor="calendar-task-desc" className="block text-sm font-medium text-gray-700 dark:text-[#cfd3da] mb-1">
                {t("Description (Optional)")}
              </label>
              <textarea
                id="calendar-task-desc"
                rows={3}
                value={newTaskDesc}
                onChange={(e) => setNewTaskDesc(e.target.value)}
                placeholder={t("Details...")}
                className="w-full p-2.5 bg-gray-50 dark:bg-[#171a22] border border-gray-300 dark:border-[#3a3d45] rounded-lg text-sm text-gray-900 dark:text-[#f2e9de] focus:outline-none focus:ring-2 focus:ring-[#c1552c]"
              />
            </div>
            <DialogFooter className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="flex-1 bg-gray-100 hover:bg-gray-200 dark:bg-[#2c3242] dark:hover:bg-[#363d4f] text-gray-700 dark:text-[#cfd3da] font-medium py-2.5 rounded-xl transition-all"
              >
                {t("Cancel")}
              </button>
              <button
                type="submit"
                className="flex-1 bg-[#c1552c] hover:bg-[#a64724] text-white font-medium py-2.5 rounded-xl transition-all shadow-sm shadow-[#c1552c]/20"
              >
                {t("Save Task")}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
