"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, ChevronDown } from "lucide-react";

interface DropdownSelectProps {
  children: React.ReactNode;
  value?: string;
  defaultValue?: string;
  onChange?: React.ChangeEventHandler<HTMLSelectElement>;
  name?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
}

interface SelectOption {
  value: string;
  label: string;
  group?: string;
  disabled?: boolean;
}

function getText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(getText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return getText(node.props.children);
  }
  return "";
}

function getOptions(children: React.ReactNode): SelectOption[] {
  const options: SelectOption[] = [];
  for (const child of React.Children.toArray(children)) {
    if (!React.isValidElement<{ children?: React.ReactNode; label?: string; value?: string; disabled?: boolean }>(child)) continue;

    if (child.type === "optgroup") {
      for (const option of React.Children.toArray(child.props.children)) {
        if (!React.isValidElement<{ children?: React.ReactNode; value?: string; disabled?: boolean }>(option) || option.type !== "option") continue;
        const label = getText(option.props.children);
        options.push({
          value: option.props.value ?? label,
          label,
          group: child.props.label,
          disabled: option.props.disabled,
        });
      }
    } else if (child.type === "option") {
      const label = getText(child.props.children);
      options.push({
        value: child.props.value ?? label,
        label,
        disabled: child.props.disabled,
      });
    }
  }
  return options;
}

export function DropdownSelect({
  children,
  value,
  defaultValue,
  onChange,
  name,
  className,
  disabled,
  id,
  "aria-label": ariaLabel,
}: DropdownSelectProps) {
  const options = React.useMemo(() => getOptions(children), [children]);
  const [internalValue, setInternalValue] = React.useState(
    defaultValue ?? options[0]?.value ?? ""
  );
  const selectedValue = value ?? internalValue;
  const selectedOption = options.find((option) => option.value === selectedValue);

  const selectOption = (nextValue: string) => {
    if (value === undefined) setInternalValue(nextValue);
    onChange?.({ target: { value: nextValue } } as React.ChangeEvent<HTMLSelectElement>);
  };

  let previousGroup: string | undefined;

  return (
    <>
      {name && <input type="hidden" name={name} value={selectedValue} disabled={disabled} />}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            aria-label={ariaLabel}
            className={`justify-between gap-2 font-normal ${className ?? ""}`}
          >
            <span className="min-w-0 truncate text-left">{selectedOption?.label ?? "Select..."}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="bottom"
          align="start"
          sideOffset={4}
          avoidCollisions={false}
          className="z-[60] w-[var(--radix-dropdown-menu-trigger-width)] max-h-60 overflow-y-auto"
        >
          {options.map((option, index) => {
            const groupLabel = option.group && option.group !== previousGroup ? option.group : undefined;
            previousGroup = option.group;
            return (
              <React.Fragment key={`${option.value}-${index}`}>
                {groupLabel && <DropdownMenuLabel className="px-2.5 py-1 text-[10px] uppercase tracking-wide text-fog">{groupLabel}</DropdownMenuLabel>}
                <DropdownMenuItem
                  disabled={option.disabled}
                  onSelect={() => selectOption(option.value)}
                  className="gap-2 text-xs"
                >
                  <span className="flex-1 truncate">{option.label}</span>
                  {selectedValue === option.value && <Check className="h-3.5 w-3.5 shrink-0" />}
                </DropdownMenuItem>
              </React.Fragment>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
