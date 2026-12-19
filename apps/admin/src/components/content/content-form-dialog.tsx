import { Button } from "@kineoir/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@kineoir/ui/components/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@kineoir/ui/components/field";
import { Input } from "@kineoir/ui/components/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@kineoir/ui/components/select";
import { Spinner } from "@kineoir/ui/components/spinner";
import { Textarea } from "@kineoir/ui/components/textarea";
import { useState, type FormEvent } from "react";
import { R2KeyInput } from "@/components/storage/r2-key-input";
import {
  contentStatusItems,
  contentTypeMeta,
  mediaUrl,
  type ContentStatus,
  type ContentType,
} from "@/lib/content";

export type ContentFormValues = {
  title: string;
  author: string | null;
  description: string | null;
  coverKey: string | null;
  tags: string[];
  status: ContentStatus;
};

type Initial = Partial<{
  [K in keyof ContentFormValues]: ContentFormValues[K] | null;
}>;

export function ContentFormDialog({
  type,
  open,
  onOpenChange,
  initial,
  onSubmit,
}: {
  type: ContentType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: Initial;
  onSubmit: (values: ContentFormValues) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {/* Remount per open so the form resets to `initial`. */}
        {open && (
          <ContentForm
            type={type}
            initial={initial}
            onSubmit={async (values) => {
              await onSubmit(values);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ContentForm({
  type,
  initial,
  onSubmit,
}: {
  type: ContentType;
  initial?: Initial;
  onSubmit: (values: ContentFormValues) => Promise<void>;
}) {
  const meta = contentTypeMeta[type];
  const editing = Boolean(initial);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [author, setAuthor] = useState(initial?.author ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [coverKey, setCoverKey] = useState(initial?.coverKey ?? "");
  const [tags, setTags] = useState((initial?.tags ?? []).join(", "));
  const [status, setStatus] = useState<ContentStatus>(
    initial?.status ?? "draft",
  );
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      await onSubmit({
        title: title.trim(),
        author: author.trim() || null,
        description: description.trim() || null,
        coverKey: coverKey.trim() || null,
        tags: [
          ...new Set(
            tags
              .split(/[,，]/)
              .map((tag) => tag.trim())
              .filter(Boolean),
          ),
        ],
        status,
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <DialogHeader>
        <DialogTitle>
          {editing ? `编辑${meta.label}` : `新建${meta.label}`}
        </DialogTitle>
        <DialogDescription>
          封面从 R2 存储桶中选择，{meta.item}可在创建后添加
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="content-title">标题</FieldLabel>
            <Input
              id="content-title"
              required
              maxLength={200}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="content-author">
              {type === "video" || type === "drama" ? "导演/出品" : "作者"}
            </FieldLabel>
            <Input
              id="content-author"
              maxLength={100}
              value={author}
              onChange={(event) => setAuthor(event.target.value)}
            />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="content-description">简介</FieldLabel>
          <Textarea
            id="content-description"
            rows={4}
            maxLength={5000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="content-tags">标签</FieldLabel>
            <Input
              id="content-tags"
              placeholder="热血, 悬疑"
              value={tags}
              onChange={(event) => setTags(event.target.value)}
            />
            <FieldDescription>用逗号分隔</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="content-status">状态</FieldLabel>
            <Select
              items={contentStatusItems}
              value={status}
              onValueChange={(value) => value && setStatus(value)}
            >
              <SelectTrigger id="content-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {contentStatusItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="content-cover">封面</FieldLabel>
          <R2KeyInput
            id="content-cover"
            mode="file"
            accept="image"
            placeholder="covers/example.jpg"
            value={coverKey}
            onChange={setCoverKey}
          />
          {coverKey.trim() && (
            <img
              src={mediaUrl(coverKey.trim())}
              alt="封面预览"
              className="h-32 w-24 rounded-xl object-cover"
            />
          )}
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending && <Spinner data-icon="inline-start" />}
          {editing ? "保存" : "创建"}
        </Button>
      </DialogFooter>
    </form>
  );
}
