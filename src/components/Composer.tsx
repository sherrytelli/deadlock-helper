"use client";

import { useEffect, useRef, useState } from "react";
import { prepareImageFile } from "@/lib/images";
import { CloseIcon, ImageIcon, SendIcon } from "./Icons";

const MAX_IMAGES = 4;

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  images: string[];
  onImagesChange: (images: string[]) => void;
  onSend: () => void;
  disabled: boolean;
  busy: boolean;
  placeholder?: string;
}

export function Composer({
  value,
  onChange,
  images,
  onImagesChange,
  onSend,
  disabled,
  busy,
  placeholder = "Share your hero and the enemy team…",
}: ComposerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState("");

  const locked = disabled || busy;
  const canSend = !locked && (value.trim().length > 0 || images.length > 0);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [value]);

  const handleFiles = async (files: FileList | File[]) => {
    if (locked) return;
    const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (!imageFiles.length) {
      if (files.length) setError("Only image files can be attached.");
      return;
    }
    const slots = MAX_IMAGES - images.length;
    if (slots <= 0) {
      setError(`You can attach up to ${MAX_IMAGES} screenshots at a time.`);
      return;
    }
    const selected = imageFiles.slice(0, slots);
    setError("");
    const results = await Promise.allSettled(selected.map((file) => prepareImageFile(file)));
    const added = results
      .filter((result): result is PromiseFulfilledResult<string> => result.status === "fulfilled")
      .map((result) => result.value);
    const failed = results.length - added.length;
    if (failed > 0) {
      setError(failed === 1 ? "One image could not be read." : `${failed} images could not be read.`);
    }
    if (imageFiles.length > slots) {
      setError(`Only ${MAX_IMAGES} screenshots can be attached at a time.`);
    }
    if (added.length) onImagesChange([...images, ...added]);
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData.files);
    const imageFiles = files.length
      ? files.filter((file) => file.type.startsWith("image/"))
      : Array.from(event.clipboardData.items)
          .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
          .map((item) => item.getAsFile())
          .filter((file): file is File => Boolean(file));
    if (imageFiles.length) {
      event.preventDefault();
      void handleFiles(imageFiles);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend) onSend();
    }
  };

  return (
    <div>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!locked) setDragActive(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setDragActive(false);
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragActive(false);
          if (!locked) void handleFiles(event.dataTransfer.files);
        }}
        className={`rounded-3xl border bg-zinc-900/85 p-2.5 shadow-2xl shadow-black/40 backdrop-blur-xl transition ${
          dragActive
            ? "border-amber-400/70 ring-2 ring-amber-400/15"
            : "border-white/10 focus-within:border-white/20"
        }`}
      >
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2 px-1 pb-2.5">
            {images.map((image, index) => (
              <div
                key={`${index}-${image.slice(-24)}`}
                className="group relative h-16 w-24 overflow-hidden rounded-xl border border-white/10 bg-black/40"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt={`Attached screenshot ${index + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => onImagesChange(images.filter((_, itemIndex) => itemIndex !== index))}
                  disabled={locked}
                  className="absolute right-1 top-1 rounded-full bg-black/75 p-0.5 text-zinc-200 opacity-90 transition hover:bg-black hover:text-white disabled:opacity-40"
                  aria-label={`Remove screenshot ${index + 1}`}
                >
                  <CloseIcon className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(event) => {
              if (event.target.files) void handleFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={locked}
            className="mb-0.5 rounded-2xl p-2.5 text-zinc-400 transition hover:bg-white/5 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Attach screenshot"
            title="Attach screenshot"
          >
            <ImageIcon className="h-5 w-5" />
          </button>

          <textarea
            ref={textareaRef}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            disabled={locked}
            rows={1}
            placeholder={placeholder}
            className="max-h-[168px] min-h-[44px] flex-1 resize-none bg-transparent px-1.5 py-2.5 text-sm leading-relaxed text-zinc-100 outline-none placeholder:text-zinc-600 disabled:cursor-not-allowed disabled:opacity-60"
          />

          <button
            type="button"
            onClick={onSend}
            disabled={!canSend}
            className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-zinc-500"
            aria-label="Send message"
          >
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-500 border-t-zinc-900" />
            ) : (
              <SendIcon className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 px-2">
        <p className="text-[10px] text-zinc-600">
          Enter to send · Shift+Enter for a new line · Paste or drop screenshots
        </p>
        {error ? (
          <p className="text-[10px] text-rose-300">{error}</p>
        ) : (
          <p className="text-[10px] text-zinc-600">
            {images.length > 0 ? `${images.length}/${MAX_IMAGES} screenshots` : "Up to 4 screenshots"}
          </p>
        )}
      </div>
    </div>
  );
}
