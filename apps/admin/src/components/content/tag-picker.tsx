import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@kineoir/ui/components/combobox";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { tagListQuery, type ContentType } from "@/lib/content";

// Multi-select over the type's managed tags; typing an unknown name offers to create it on save.
export function TagPicker({
  id,
  type,
  value,
  onValueChange,
}: {
  id?: string;
  type: ContentType;
  value: string[];
  onValueChange: (value: string[]) => void;
}) {
  const anchor = useComboboxAnchor();
  const { data: tags = [] } = useQuery(tagListQuery(type));
  const [query, setQuery] = useState("");
  const draft = query.trim();

  const known = useMemo(() => new Set(tags.map((tag) => tag.name)), [tags]);
  const items = useMemo(() => {
    const names = [...new Set([...tags.map((tag) => tag.name), ...value])];
    return draft && !names.includes(draft) ? [draft, ...names] : names;
  }, [tags, value, draft]);

  return (
    <Combobox
      multiple
      autoHighlight
      items={items}
      value={value}
      onValueChange={(next, details) => {
        // Base UI clears the whole selection on Escape when the popup is closed.
        if (details.reason === "escape-key") return;
        onValueChange(next);
      }}
      inputValue={query}
      onInputValueChange={setQuery}
    >
      <ComboboxChips ref={anchor}>
        <ComboboxValue>
          {(selected: string[]) => (
            <Fragment>
              {selected.map((name) => (
                <ComboboxChip key={name}>{name}</ComboboxChip>
              ))}
              <ComboboxChipsInput
                id={id}
                maxLength={30}
                placeholder={selected.length ? undefined : "选择或输入新标签"}
              />
            </Fragment>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>暂无标签，输入名称即可新建</ComboboxEmpty>
        <ComboboxList>
          {(name: string) => (
            <ComboboxItem key={name} value={name}>
              {known.has(name) || value.includes(name) ? (
                name
              ) : (
                <>
                  <PlusIcon />
                  新建标签「{name}」
                </>
              )}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
