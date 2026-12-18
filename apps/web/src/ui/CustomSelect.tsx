"use client";

import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { Check, ChevronDown } from "lucide-react";
import { QuickAddOption } from "./QuickAddOption";

interface OptionItem {
  value: string;
  labelNode: ReactNode;
  textLabel: string;
  disabled: boolean;
  group?: string;
}

export interface CustomSelectProps extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  "children" | "onChange" | "value" | "defaultValue" | "multiple"
> {
  value?: string | number | readonly string[];
  defaultValue?: string | number | readonly string[];
  onChange?: (event: ChangeEvent<HTMLSelectElement>) => void;
  children?: ReactNode;
  fullWidth?: boolean;
  menuAlign?: "left" | "right" | "auto";
}

function extractText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (isValidElement(node)) {
    const props = node.props as { text?: string; children?: ReactNode };
    if (typeof props.text === "string" && props.text.length > 0) {
      return props.text;
    }
    if (props.children !== undefined) {
      return extractText(props.children);
    }
  }
  return "";
}

function flattenOptions(children: ReactNode, group?: string): OptionItem[] {
  const items: OptionItem[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === "option") {
      const optionEl = child as ReactElement<{
        value?: string | number;
        disabled?: boolean;
        children?: ReactNode;
      }>;
      const rawChildren = optionEl.props.children;
      const textLabel = extractText(rawChildren).trim();
      const rawValue =
        optionEl.props.value !== undefined
          ? String(optionEl.props.value)
          : textLabel;
      items.push({
        value: rawValue,
        labelNode: rawChildren ?? rawValue,
        textLabel: textLabel || rawValue,
        disabled: Boolean(optionEl.props.disabled),
        group,
      });
    } else if (child.type === QuickAddOption) {
      const quickEl = child as ReactElement<{ resource: string }>;
      const resolved = QuickAddOption(quickEl.props);
      items.push(...flattenOptions(resolved, group));
    } else if (child.type === "optgroup") {
      const groupEl = child as ReactElement<{
        label?: string;
        children?: ReactNode;
      }>;
      items.push(
        ...flattenOptions(groupEl.props.children, groupEl.props.label),
      );
    } else {
      const fragmentProps = child.props as { children?: ReactNode };
      if (fragmentProps?.children !== undefined) {
        items.push(...flattenOptions(fragmentProps.children, group));
      }
    }
  });
  return items;
}

function toStringValue(
  val: string | number | readonly string[] | undefined,
): string | undefined {
  if (val === undefined) return undefined;
  if (Array.isArray(val)) return val[0] !== undefined ? String(val[0]) : "";
  return String(val);
}

/**
 * Drop-in custom styled select menu replacing native OS <select> popups
 * across all workspace toolbars, modals, and forms.
 */
export function CustomSelect({
  value,
  defaultValue,
  onChange,
  children,
  className = "",
  disabled = false,
  required = false,
  name,
  id,
  title,
  style,
  fullWidth = false,
  menuAlign = "auto",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  ...restProps
}: CustomSelectProps) {
  const listboxId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const options = useMemo(() => flattenOptions(children), [children]);

  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<string>(
    () => toStringValue(defaultValue) ?? options[0]?.value ?? "",
  );
  const currentValue = isControlled
    ? (toStringValue(value) ?? "")
    : internalValue;

  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  const selectedIndex = useMemo(() => {
    const idx = options.findIndex((opt) => opt.value === currentValue);
    return idx >= 0 ? idx : 0;
  }, [options, currentValue]);

  const selectedOption =
    options.find((opt) => opt.value === currentValue) ?? options[0];

  useEffect(() => {
    if (!isOpen) return;

    function handleOutsidePointer(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (wrapRef.current && target && !wrapRef.current.contains(target)) {
        setIsOpen(false);
      }
    }

    function handleEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handleOutsidePointer);
    document.addEventListener("touchstart", handleOutsidePointer);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsidePointer);
      document.removeEventListener("touchstart", handleOutsidePointer);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  function openMenu() {
    if (disabled || options.length === 0) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenUpward(spaceBelow < 250 && spaceAbove > spaceBelow);

      if (menuAlign === "right") {
        setAlignRight(true);
      } else if (menuAlign === "left") {
        setAlignRight(false);
      } else {
        const approxMenuWidth = Math.max(rect.width, 210);
        setAlignRight(rect.left + approxMenuWidth > window.innerWidth - 16);
      }
    }
    setHighlightedIndex(selectedIndex);
    setIsOpen(true);
  }

  function toggleMenu() {
    if (isOpen) {
      setIsOpen(false);
    } else {
      openMenu();
    }
  }

  function commitSelection(nextValue: string) {
    if (!isControlled) {
      setInternalValue(nextValue);
    }
    setIsOpen(false);
    triggerRef.current?.focus();
    if (onChange) {
      const syntheticEvent = {
        target: { value: nextValue, name: name ?? "", id: id ?? "" },
        currentTarget: { value: nextValue, name: name ?? "", id: id ?? "" },
      } as unknown as ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
  }

  function moveHighlight(step: 1 | -1) {
    if (options.length === 0) return;
    let cursor = highlightedIndex >= 0 ? highlightedIndex : selectedIndex;
    for (let i = 0; i < options.length; i++) {
      cursor = (cursor + step + options.length) % options.length;
      if (!options[cursor]?.disabled) {
        setHighlightedIndex(cursor);
        return;
      }
    }
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        openMenu();
      } else {
        moveHighlight(1);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        openMenu();
      } else {
        moveHighlight(-1);
      }
    } else if (event.key === "Enter" || event.key === " ") {
      if (isOpen) {
        event.preventDefault();
        const opt = options[highlightedIndex];
        if (opt && !opt.disabled) {
          commitSelection(opt.value);
        }
      }
    } else if (event.key === "Tab") {
      setIsOpen(false);
    }
  }

  const wrapFullWidth =
    fullWidth ||
    className.includes("w-full") ||
    className.includes("full") ||
    className.includes("settings-select") ||
    className.includes("settings-input");

  return (
    <div
      ref={wrapRef}
      className={`custom-select-wrap${wrapFullWidth ? " is-full-width" : ""}`}
      style={style}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        title={title}
        disabled={disabled}
        className={`custom-select-trigger ${className}${isOpen ? " is-open" : ""}`}
        onClick={toggleMenu}
        onKeyDown={handleTriggerKeyDown}
        data-testid={
          (restProps as Record<string, string | undefined>)["data-testid"]
        }
      >
        <span className="custom-select-value">
          {selectedOption ? selectedOption.labelNode : ""}
        </span>
        <ChevronDown
          size={15}
          strokeWidth={2.2}
          className="custom-select-chevron"
          aria-hidden="true"
        />
      </button>

      {(required || name) && (
        <input
          type="text"
          readOnly
          aria-hidden="true"
          tabIndex={-1}
          name={name}
          required={required}
          disabled={disabled}
          value={currentValue}
          onChange={() => {}}
          className="custom-select-native-proxy"
        />
      )}

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          className={`custom-select-menu${openUpward ? " is-upward" : ""}${alignRight ? " is-align-right" : ""}`}
        >
          {options.map((opt, index) => {
            const prevGroup = index > 0 ? options[index - 1]?.group : undefined;
            const showGroup = Boolean(opt.group && opt.group !== prevGroup);
            const isSelected = opt.value === currentValue;
            const isHighlighted = index === highlightedIndex;
            return (
              <div key={`${opt.value}-${index}`}>
                {showGroup && (
                  <div className="custom-select-group-label">{opt.group}</div>
                )}
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  className={`custom-select-option${isSelected ? " is-selected" : ""}${isHighlighted ? " is-highlighted" : ""}`}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onClick={() => {
                    if (!opt.disabled) {
                      commitSelection(opt.value);
                    }
                  }}
                >
                  <span className="custom-select-option-label">
                    {opt.labelNode}
                  </span>
                  {isSelected && (
                    <Check
                      size={14}
                      strokeWidth={2.5}
                      className="custom-select-check"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
