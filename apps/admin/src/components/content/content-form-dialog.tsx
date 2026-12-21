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
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@kineoir/ui/components/toggle-group";
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { R2KeyInput } from "@/components/storage/r2-key-input";
import { TagPicker } from "./tag-picker";
import {
  contentStatusItems,
  contentTypeMeta,
  mediaUrl,
  videoFormatMeta,
  type ContentStatus,
  type ContentType,
  type VideoFormat,
} from "@/lib/content";
import { levelsQuery } from "@/lib/membership";

export type ContentFormValues = {
  title: string;
  author: string | null;
  description: string | null;
  coverKey: string | null;
  /** Videos only; undefined for other types. */
  format?: VideoFormat;
  tags: string[];
  status: ContentStatus;
  /** Required membership level; null = free. */
  levelId: string | null;
  freeItemCount: number;
};

const FREE = "free";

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
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [status, setStatus] = useState<ContentStatus>(
    initial?.status ?? "draft",
  );
  const [format, setFormat] = useState<VideoFormat>(
    initial?.format ?? "series",
  );
  const [levelId, setLevelId] = useState(initial?.levelId ?? FREE);
  const [freeItemCount, setFreeItemCount] = useState(
    String(initial?.freeItemCount ?? 0),
  );
  const [pending, setPending] = useState(false);
  const { data: levels = [] } = useQuery(levelsQuery);
  // The default level (rank 0) is "free"; disabled levels stay selectable if already in use.
  const levelItems = [
    { value: FREE, label: "免费（所有人可看）" },
    ...levels
      .filter(
        (level) => level.rank > 0 && (level.enabled || level.id === levelId),
      )
      .map((level) => ({
        value: level.id,
        label: `${level.name}及以上${level.enabled ? "" : "（已停用）"}`,
      })),
  ];
  const membersOnly = levelId !== FREE;
  const movie = type === "video" && format === "movie";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      await onSubmit({
        title: title.trim(),
        author: author.trim() || null,
        description: description.trim() || null,
        coverKey: coverKey.trim() || null,
        format: type === "video" ? format : undefined,
        tags,
        status,
        levelId: membersOnly ? levelId : null,
        freeItemCount:
          membersOnly && !movie ? Math.max(0, Number(freeItemCount) || 0) : 0,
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
          封面从 R2 存储桶中选择，
          {type === "video" && format === "movie" ? "视频文件" : meta.item}
          可在创建后添加
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        {type === "video" && (
          <Field>
            <FieldLabel htmlFor="content-format">视频形式</FieldLabel>
            <ToggleGroup
              id="content-format"
              variant="outline"
              value={[format]}
              onValueChange={([value]) => {
                if (value === "series" || value === "movie") setFormat(value);
              }}
            >
              {(["series", "movie"] as const).map((value) => (
                <ToggleGroupItem key={value} value={value}>
                  {videoFormatMeta[value].label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <FieldDescription>
              {videoFormatMeta[format].description}
            </FieldDescription>
          </Field>
        )}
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
            <TagPicker
              id="content-tags"
              type={type}
              value={tags}
              onValueChange={setTags}
            />
            <FieldDescription>输入新名称可直接创建标签</FieldDescription>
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
        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="content-level">观看权限</FieldLabel>
            <Select
              items={levelItems}
              value={levelId}
              onValueChange={(value) => value && setLevelId(value)}
            >
              <SelectTrigger id="content-level" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {levelItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription>
              {membersOnly
                ? "达到该等级的有效会员才能观看，更高等级同样可看"
                : "所有用户（含游客）都可观看"}
            </FieldDescription>
          </Field>
          {membersOnly && !movie && (
            <Field>
              <FieldLabel htmlFor="content-free-items">
                免费{meta.unit}数
              </FieldLabel>
              <Input
                id="content-free-items"
                type="number"
                min={0}
                step={1}
                value={freeItemCount}
                onChange={(event) => setFreeItemCount(event.target.value)}
              />
              <FieldDescription>
                前 N {meta.unit}免费试看，例如 2 表示第 1–2 {meta.unit}免费
              </FieldDescription>
            </Field>
          )}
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
