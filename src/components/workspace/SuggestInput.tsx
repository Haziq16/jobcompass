"use client";
import { useEffect, useId, useRef, useState } from "react";
import { api } from "./client";

type Suggestion = {
  kind: "title" | "company" | "place";
  value: string;
  count: number;
};
const kindLabel = { title: "Job title", company: "Company", place: "Place" };

/**
 * A text input with catalogue suggestions (Phase 4.7), as an ARIA 1.2
 * combobox: arrow keys move, Enter picks, Escape closes. Requests are
 * debounced and the previous one is cancelled when the person keeps typing.
 */
export default function SuggestInput({
  value,
  onChange,
  onPick,
  field,
  placeholder,
  maxLength,
  icon,
}: {
  value: string;
  onChange: (value: string) => void;
  onPick: (value: string) => void;
  field: "query" | "location";
  placeholder: string;
  maxLength: number;
  icon: React.ReactNode;
}) {
  const id = useId();
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = useRef(false);
  useEffect(() => {
    if (!typed.current || value.trim().length < 2) {
      setItems([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<{ suggestions: Suggestion[] }>(
        `catalog/suggest?field=${field}&q=${encodeURIComponent(value)}`,
        "GET",
        undefined,
        { signal: controller.signal, retry: false },
      )
        .then((r) => {
          setItems(r.suggestions);
          setActive(-1);
          setOpen(r.suggestions.length > 0);
        })
        .catch(() => setItems([]));
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, field]);
  function pick(item: Suggestion) {
    typed.current = false;
    setOpen(false);
    onPick(item.value);
  }
  return (
    <div className="suggest">
      {icon}
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => {
          typed.current = true;
          onChange(e.target.value);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!open || !items.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => (a + 1) % items.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a <= 0 ? items.length - 1 : a - 1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            pick(items[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" className="suggest-list">
          {items.map((item, i) => (
            <li
              key={`${item.kind}:${item.value}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(item);
              }}
            >
              <span>{item.value}</span>
              <small>
                {kindLabel[item.kind]} · {item.count.toLocaleString()}
              </small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
