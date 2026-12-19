import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@kineoir/ui/components/input-group";
import { FolderOpenIcon } from "lucide-react";
import { useState } from "react";
import type { MediaKind } from "@/lib/content";
import { R2PickerDialog } from "./r2-picker-dialog";

// Text input for an R2 key/prefix with a button that opens the R2 picker.
export function R2KeyInput({
  id,
  value,
  onChange,
  mode,
  accept,
  placeholder,
  required,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  mode: "file" | "folder";
  accept?: MediaKind;
  placeholder?: string;
  required?: boolean;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const parent = value.includes("/")
    ? value.slice(0, value.lastIndexOf("/", value.length - 2) + 1)
    : "";

  return (
    <>
      <InputGroup>
        <InputGroupInput
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          required={required}
          aria-invalid={invalid || undefined}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton onClick={() => setOpen(true)}>
            <FolderOpenIcon data-icon="inline-start" />
            从 R2 选择
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <R2PickerDialog
        open={open}
        onOpenChange={setOpen}
        title={mode === "folder" ? "选择文件夹" : "选择文件"}
        mode={mode}
        accept={accept}
        initialPrefix={parent}
        onSelect={onChange}
      />
    </>
  );
}
