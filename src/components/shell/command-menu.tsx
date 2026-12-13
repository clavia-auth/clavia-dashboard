"use client";

import { SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

import { groupSections, type Section } from "./navigation";
import { SectionIcon } from "./section-icon";

/** ⌘K / Ctrl+K: jump anywhere the operator may go, without the mouse. */
export function CommandMenu({ sections }: { sections: readonly Section[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <button type="button" className="cl-find" aria-keyshortcuts="Meta+K Control+K" onClick={() => setOpen(true)}>
        <SearchIcon size={15} aria-hidden />
        <span>Find anything</span>
        <kbd>⌘K</kbd>
      </button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Go to"
        description="Jump to a section"
        className="sm:max-w-2xl"
      >
        <Command>
          <CommandInput placeholder="Where to?" />
          <CommandList className="max-h-[min(28rem,60vh)]">
            <CommandEmpty>Nothing matches.</CommandEmpty>
            {groupSections(sections).map((group) => (
              <CommandGroup key={group.label ?? "home"} heading={group.label ?? "Home"}>
                {group.sections.map((section) => (
                  <CommandItem
                    key={section.href}
                    value={`${section.title} ${section.description}`}
                    onSelect={() => {
                      setOpen(false);
                      router.push(section.href);
                    }}
                  >
                    <SectionIcon icon={section.icon} />
                    {/* Two columns: every description starts at the same place, whatever the title's length. */}
                    <span className="w-40 shrink-0 truncate">{section.title}</span>
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{section.description}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
