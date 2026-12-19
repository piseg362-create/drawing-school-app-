import * as React from "react";
import { Clock } from "lucide-react";
import { cn } from "cn";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const HOURS_12 = ["12", "01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11"];
const BASE_MINUTES = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];

export function parseTime24(value?: string) {
  const match = String(value || "09:00").match(/^(\d{1,2}):(\d{2})$/);
  const h24 = match ? Math.min(23, Math.max(0, Number.parseInt(match[1], 10))) : 9;
  const minNum = match ? Math.min(59, Math.max(0, Number.parseInt(match[2], 10))) : 0;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;

  return {
    hour12: String(h12).padStart(2, "0"),
    minute: String(minNum).padStart(2, "0"),
    period,
  };
}

export function formatTime12(value?: string) {
  const { hour12, minute, period } = parseTime24(value);
  return `${hour12}:${minute} ${period}`;
}

export function toTime24(hour12Str: string, minuteStr: string, period: string) {
  let h12 = Number.parseInt(hour12Str, 10);
  if (Number.isNaN(h12) || h12 < 1 || h12 > 12) h12 = 9;
  const m = Math.min(59, Math.max(0, Number.parseInt(minuteStr, 10) || 0));

  let h24 = h12 % 12;
  if (period === "PM") h24 += 12;

  return `${String(h24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

interface TimePickerProps {
  id?: string;
  value?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export function TimePicker({
  id,
  value = "09:00",
  onChange,
  disabled = false,
  className,
}: TimePickerProps) {
  const [open, setOpen] = React.useState(false);
  const { hour12, minute, period } = parseTime24(value);

  const minuteOptions = React.useMemo(() => {
    if (BASE_MINUTES.includes(minute)) return BASE_MINUTES;
    return [...BASE_MINUTES, minute].sort();
  }, [minute]);

  const updatePart = (nextHour: string, nextMin: string, nextPeriod: string) => {
    onChange(toTime24(nextHour, nextMin, nextPeriod));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-white dark:bg-[#1e222d] px-3 py-2 text-sm font-medium text-gray-900 dark:text-[#f2e9de] shadow-xs transition-colors hover:border-[#c1552c]/60 focus:outline-none focus:ring-2 focus:ring-[#c1552c] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
            className
          )}
        >
          <span>{formatTime12(value)}</span>
          <Clock className="w-4 h-4 text-gray-500 dark:text-[#8a8d96] shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="w-[244px] p-3 rounded-xl border border-gray-200 dark:border-[#2c3242] bg-white dark:bg-[#1e222d] shadow-xl z-[70]"
      >
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-gray-100 dark:border-[#2c3242]">
          <span className="text-xs font-bold text-gray-900 dark:text-[#f2e9de]">
            {formatTime12(value)}
          </span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-xs font-semibold text-[#c1552c] hover:text-[#a64724] px-2 py-0.5 rounded hover:bg-orange-50 dark:hover:bg-[#c1552c]/15 cursor-pointer"
          >
            Done
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-[#8a8d96] mb-1">
              Hr
            </div>
            <div className="h-44 overflow-y-auto space-y-1 pr-0.5">
              {HOURS_12.map((h) => {
                const active = h === hour12;
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => updatePart(h, minute, period)}
                    className={cn(
                      "w-full py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-[#c1552c] text-white font-semibold shadow-xs"
                        : "text-gray-700 dark:text-[#cfd3da] hover:bg-orange-50 dark:hover:bg-[#232734]"
                    )}
                  >
                    {h}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-[#8a8d96] mb-1">
              Min
            </div>
            <div className="h-44 overflow-y-auto space-y-1 pr-0.5">
              {minuteOptions.map((m) => {
                const active = m === minute;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updatePart(hour12, m, period)}
                    className={cn(
                      "w-full py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-[#c1552c] text-white font-semibold shadow-xs"
                        : "text-gray-700 dark:text-[#cfd3da] hover:bg-orange-50 dark:hover:bg-[#232734]"
                    )}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-[#8a8d96] mb-1">
              AM/PM
            </div>
            <div className="space-y-1">
              {(["AM", "PM"] as const).map((p) => {
                const active = p === period;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => updatePart(hour12, minute, p)}
                    className={cn(
                      "w-full py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-[#c1552c] text-white font-semibold shadow-xs"
                        : "text-gray-700 dark:text-[#cfd3da] hover:bg-orange-50 dark:hover:bg-[#232734]"
                    )}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
