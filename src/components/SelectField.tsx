"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

interface SelectOption {
  value: string;
  label: string;
  disabled: boolean;
}

interface SelectFieldProps {
  id?: string;
  value?: string | number;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  disabled?: boolean;
  className?: string;
  wrapperClassName?: string;
  "aria-label"?: string;
  children?: React.ReactNode;
}

function flattenText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return "";
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(flattenText).join("");
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return flattenText(node.props.children);
  }
  return "";
}

function extractOptions(children: React.ReactNode): SelectOption[] {
  const result: SelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!child) return;
    if (Array.isArray(child)) {
      result.push(...extractOptions(child));
      return;
    }
    if (!React.isValidElement(child)) return;

    if (child.type === React.Fragment) {
      const fragProps = child.props as { children?: React.ReactNode };
      result.push(...extractOptions(fragProps.children));
      return;
    }

    if (child.type === "option") {
      const optProps = child.props as {
        value?: string | number;
        disabled?: boolean;
        children?: React.ReactNode;
      };
      const label = flattenText(optProps.children);
      const val =
        optProps.value !== undefined ? String(optProps.value) : label;
      result.push({
        value: val,
        label,
        disabled: Boolean(optProps.disabled),
      });
    }
  });
  return result;
}

export function SelectField({
  id,
  value,
  onChange,
  disabled = false,
  className = "",
  wrapperClassName = "",
  "aria-label": ariaLabel,
  children,
}: SelectFieldProps) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const options = useMemo(() => extractOptions(children), [children]);
  const stringValue = value !== undefined ? String(value) : "";
  const selectedIndex = options.findIndex((o) => o.value === stringValue);
  const selectedOption =
    selectedIndex >= 0 ? options[selectedIndex] : options[0];

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 200 && spaceAbove > spaceBelow;

    const desiredWidth = Math.min(
      vw - 16,
      Math.max(rect.width, 180)
    );
    const left = Math.max(
      8,
      Math.min(rect.left, vw - desiredWidth - 8)
    );

    const maxHeight = Math.max(
      140,
      Math.min(280, openUp ? spaceAbove : spaceBelow)
    );

    if (openUp) {
      setMenuStyle({
        bottom: vh - rect.top + 6,
        left,
        width: desiredWidth,
        maxHeight,
      });
    } else {
      setMenuStyle({
        top: rect.bottom + 6,
        left,
        width: desiredWidth,
        maxHeight,
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();

    function handleMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) =>
          options.length === 0 ? 0 : (prev + 1) % options.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          options.length === 0
            ? 0
            : (prev - 1 + options.length) % options.length
        );
      } else if (e.key === "Enter" || e.key === " ") {
        const opt = options[activeIndex];
        if (opt && !opt.disabled) {
          e.preventDefault();
          onChange?.({
            target: { value: opt.value },
            currentTarget: { value: opt.value },
          } as React.ChangeEvent<HTMLSelectElement>);
          setOpen(false);
          triggerRef.current?.focus();
        }
      }
    }

    function handleViewportChange() {
      updateMenuPosition();
    }

    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open, activeIndex, options, onChange, updateMenuPosition]);

  function handleSelectOption(opt: SelectOption) {
    if (opt.disabled) return;
    onChange?.({
      target: { value: opt.value },
      currentTarget: { value: opt.value },
    } as React.ChangeEvent<HTMLSelectElement>);
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div className={`relative ${wrapperClassName}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => {
          if (disabled) return;
          if (!open) {
            setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
            updateMenuPosition();
          }
          setOpen((prev) => !prev);
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-left text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]/60 focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30 disabled:opacity-50 ${className}`}
      >
        <span className="min-w-0 flex-1 truncate leading-normal">
          {selectedOption ? selectedOption.label : ""}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          strokeWidth={1.75}
        />
      </button>

      {open &&
        menuStyle &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: "fixed",
              top: menuStyle.top,
              bottom: menuStyle.bottom,
              left: menuStyle.left,
              width: menuStyle.width,
              maxHeight: menuStyle.maxHeight,
            }}
            className="z-[70] overflow-y-auto overscroll-contain rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === stringValue;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelectOption(opt)}
                  className={`flex min-h-[36px] w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ${
                    isSelected
                      ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-ink)]"
                      : isActive
                      ? "bg-[var(--surface-subtle)] text-[var(--ink)]"
                      : "text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                  } disabled:opacity-45`}
                >
                  <span className="min-w-0 flex-1 break-words leading-snug">
                    {opt.label}
                  </span>
                  {isSelected && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                      strokeWidth={2}
                    />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
