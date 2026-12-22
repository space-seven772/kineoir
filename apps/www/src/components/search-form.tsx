import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@kineoir/ui/components/input-group";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { SearchIcon } from "lucide-react";
import type { FormEvent } from "react";

export function SearchForm({
  defaultValue,
  autoFocus,
  className,
}: {
  defaultValue?: string;
  autoFocus?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  const onSearchPage = useRouterState({
    select: (state) => state.location.pathname === "/search",
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = new FormData(event.currentTarget).get("q");
    void navigate({
      to: "/search",
      search: { q: typeof q === "string" && q.trim() ? q.trim() : undefined },
      replace: onSearchPage,
    });
  }

  return (
    <form role="search" onSubmit={onSubmit} className={className}>
      <InputGroup>
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          key={defaultValue}
          name="q"
          type="search"
          placeholder="搜索视频、漫画、小说、短剧"
          defaultValue={defaultValue}
          autoFocus={autoFocus}
        />
      </InputGroup>
    </form>
  );
}
