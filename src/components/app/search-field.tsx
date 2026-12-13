"use client";

import { SearchIcon, XIcon } from "lucide-react";

import { useSearchQuery } from "@/components/clavia/search";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";

/**
 * A search box that drives `?q=` as the operator types — debounced, back to page 1, the
 * URL kept shareable — and shows a spinner while the results stream in.
 */
export function SearchField({ placeholder, label }: { placeholder: string; label: string }) {
  const { value, pending, search } = useSearchQuery();

  return (
    <InputGroup className="max-w-sm">
      <InputGroupAddon>{pending ? <Spinner /> : <SearchIcon aria-hidden />}</InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        maxLength={200}
        onChange={(event) => search(event.target.value, 250)}
      />
      {value !== "" ? (
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-xs" aria-label="Clear the search" onClick={() => search("", 0)}>
            <XIcon aria-hidden />
          </InputGroupButton>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  );
}
