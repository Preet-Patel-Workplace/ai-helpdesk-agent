"use client";

import { type KeyboardEvent, useId, useRef, useState } from "react";
import { Icon } from "./icon";

export type DropdownOption = { value: string; label: string };

type DropdownProps = {
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  id?: string; // connects the dropdown to a <label>
  label?: string; // for screen readers, when there is no visible <label>
  name?: string; // sends the value with a form
  disabled?: boolean;
};

const LIST_HEIGHT = 300; // the most space the open list needs, in pixels

// A dropdown in our own style. The browser's <select> looks different in every
// browser and its open list can't be styled everywhere.
// It works like a normal one: with the mouse, by touch, and with the arrow keys,
// Enter, Escape or a first letter. The aria-... attributes tell screen readers
// what is going on.
export function Dropdown({ options, value, onChange, id, label, name, disabled }: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [opensUp, setOpensUp] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0); // the highlighted option
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();

  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));

  function open() {
    if (button.current) {
      // Open upwards if there is too little space below, for example above the
      // phone menu.
      const box = button.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - box.bottom;
      setOpensUp(spaceBelow < LIST_HEIGHT && box.top > spaceBelow);
      // Safari doesn't focus a button when you press it. Without focus, the list
      // wouldn't close when you press somewhere else (see onBlur).
      button.current.focus();
    }
    setActiveIndex(selectedIndex);
    setIsOpen(true);
  }

  function choose(index: number) {
    setIsOpen(false);
    if (options[index].value !== value) {
      onChange(options[index].value);
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    const lastIndex = options.length - 1;

    if (!isOpen) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        open();
      }
      return;
    }

    if (event.key === "ArrowDown") {
      setActiveIndex(Math.min(activeIndex + 1, lastIndex));
    } else if (event.key === "ArrowUp") {
      setActiveIndex(Math.max(activeIndex - 1, 0));
    } else if (event.key === "Home") {
      setActiveIndex(0);
    } else if (event.key === "End") {
      setActiveIndex(lastIndex);
    } else if (event.key === "Enter" || event.key === " ") {
      choose(activeIndex);
    } else if (event.key === "Escape") {
      setIsOpen(false);
    } else if (event.key.length === 1) {
      // A letter jumps to the first option that starts with it.
      const letter = event.key.toLowerCase();
      const index = options.findIndex((option) => option.label.toLowerCase().startsWith(letter));
      if (index !== -1) {
        setActiveIndex(index);
      }
    } else {
      return; // let the browser handle every other key, like Tab
    }
    event.preventDefault();
  }

  return (
    <div className="relative">
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-activedescendant={isOpen ? `${listId}-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        onKeyDown={handleKeyDown}
        // Firefox also "clicks" a button when the space bar goes up.
        onKeyUp={(event) => event.key === " " && event.preventDefault()}
        onBlur={() => setIsOpen(false)}
        className="field flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="truncate">{options[selectedIndex].label}</span>
        <span className={`text-muted transition-transform ${isOpen ? "rotate-180" : ""}`}>
          <Icon name="arrowDown" size={18} />
        </span>
      </button>

      {isOpen && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label ?? "Options"}
          // Keeps the focus on the button, so the list doesn't close too early.
          onMouseDown={(event) => event.preventDefault()}
          className={`absolute inset-x-0 z-20 max-h-[290px] overflow-y-auto rounded-[18px] border-2 border-line bg-surface p-1.5 shadow-[0_12px_32px_rgb(7_27_24/0.22)] ${
            opensUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
          }`}
        >
          {options.map((option, i) => (
            <li
              key={option.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === selectedIndex}
              // Only when the mouse really moves. The list can also open under a
              // mouse that lies still, and then the arrow keys must keep working.
              onMouseMove={(event) => {
                if (event.movementX !== 0 || event.movementY !== 0) {
                  setActiveIndex(i);
                }
              }}
              onClick={() => choose(i)}
              // Scrolls a long list along when the arrow keys are used.
              ref={(element) => {
                if (i === activeIndex) {
                  element?.scrollIntoView({ block: "nearest" });
                }
              }}
              className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-[12px] px-3 py-1.5 leading-tight ${
                i === activeIndex ? "bg-lime text-panel" : ""
              } ${i === selectedIndex ? "font-semibold" : ""}`}
            >
              {option.label}
              {i === selectedIndex && <Icon name="check" size={16} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
