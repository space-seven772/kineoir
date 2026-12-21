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
import { Spinner } from "@kineoir/ui/components/spinner";
import { useState, type FormEvent } from "react";
import { R2KeyInput } from "@/components/storage/r2-key-input";
import { contentTypeMeta, mediaUrl, type ContentType } from "@/lib/content";

export type ItemFormValues = {
  title: string;
  sourceKey: string;
  coverKey?: string | null;
  previewKey?: string | null;
};

const sourceHints: Record<ContentType, string> = {
  video: "视频文件，例如 videos/xxx/01.mp4",
  drama: "视频文件，例如 dramas/xxx/01.mp4",
  novel: "文本文件（txt/md/html），例如 novels/xxx/001.txt",
  comic: "存放本话图片的文件夹，例如 comics/xxx/001/",
};

// Filename (or folder name) without extension, used as a default title.
const titleFromKey = (key: string) => {
  const name = key.replace(/\/+$/, "").split("/").pop() ?? "";
  return key.endsWith("/") ? name : name.replace(/\.[^.]+$/, "");
};

export function ItemFormDialog({
  type,
  open,
  onOpenChange,
  initial,
  nextIndex,
  label,
  withCover,
  withPreview,
  onSubmit,
}: {
  type: ContentType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: ItemFormValues;
  nextIndex: number;
  /** Overrides the item noun, e.g. "视频" for a movie. */
  label?: string;
  /** Show the per-episode cover field. */
  withCover?: boolean;
  /** Show the trial clip field (members-only content). */
  withPreview?: boolean;
  onSubmit: (values: ItemFormValues) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        {open && (
          <ItemForm
            type={type}
            initial={initial}
            nextIndex={nextIndex}
            label={label}
            withCover={withCover}
            withPreview={withPreview}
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

function ItemForm({
  type,
  initial,
  nextIndex,
  label,
  withCover,
  withPreview,
  onSubmit,
}: {
  type: ContentType;
  initial?: ItemFormValues;
  nextIndex: number;
  label?: string;
  withCover?: boolean;
  /** Show the trial clip field (members-only content). */
  withPreview?: boolean;
  onSubmit: (values: ItemFormValues) => Promise<void>;
}) {
  const meta = contentTypeMeta[type];
  const noun = label ?? meta.item;
  const [coverKey, setCoverKey] = useState(initial?.coverKey ?? "");
  const [previewKey, setPreviewKey] = useState(initial?.previewKey ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [sourceKey, setSourceKey] = useState(initial?.sourceKey ?? "");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      await onSubmit({
        title:
          title.trim() ||
          titleFromKey(sourceKey.trim()) ||
          `第 ${nextIndex} ${meta.unit}`,
        sourceKey: sourceKey.trim(),
        ...(withCover && { coverKey: coverKey.trim() || null }),
        ...(withPreview && { previewKey: previewKey.trim() || null }),
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <DialogHeader>
        <DialogTitle>{initial ? `编辑${noun}` : `添加${noun}`}</DialogTitle>
        <DialogDescription>资源从 R2 存储桶中选择</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="item-source">
            {type === "comic" ? "图片文件夹" : "资源文件"}
          </FieldLabel>
          <R2KeyInput
            id="item-source"
            required
            mode={type === "comic" ? "folder" : "file"}
            accept={meta.sourceKind}
            value={sourceKey}
            onChange={setSourceKey}
          />
          <FieldDescription>{sourceHints[type]}</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="item-title">标题</FieldLabel>
          <Input
            id="item-title"
            maxLength={200}
            placeholder={
              titleFromKey(sourceKey) || `第 ${nextIndex} ${meta.unit}`
            }
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <FieldDescription>留空则使用文件名</FieldDescription>
        </Field>
        {withCover && (
          <Field>
            <FieldLabel htmlFor="item-cover">封面</FieldLabel>
            <R2KeyInput
              id="item-cover"
              mode="file"
              accept="image"
              placeholder="covers/episode-01.jpg"
              value={coverKey}
              onChange={setCoverKey}
            />
            <FieldDescription>本集封面，留空则使用作品封面</FieldDescription>
            {coverKey.trim() && (
              <img
                src={mediaUrl(coverKey.trim())}
                alt="封面预览"
                className="aspect-video w-48 rounded-xl object-cover"
              />
            )}
          </Field>
        )}
        {withPreview && meta.sourceKind === "video" && (
          <Field>
            <FieldLabel htmlFor="item-preview">试看片段</FieldLabel>
            <R2KeyInput
              id="item-preview"
              mode="file"
              accept="video"
              placeholder="previews/episode-01.mp4"
              value={previewKey}
              onChange={setPreviewKey}
            />
            <FieldDescription>
              未开通会员的用户可观看此片段，请上传单独剪辑的短视频（不要选正片文件，否则正片会被公开）
            </FieldDescription>
          </Field>
        )}
      </FieldGroup>
      <DialogFooter>
        <Button type="submit" disabled={pending || !sourceKey.trim()}>
          {pending && <Spinner data-icon="inline-start" />}
          {initial ? "保存" : "添加"}
        </Button>
      </DialogFooter>
    </form>
  );
}
