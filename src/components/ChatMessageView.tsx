import type { ChatMessage } from "@/lib/types";
import { AlertIcon, CrosshairIcon, SparkIcon } from "./Icons";
import { GuideView } from "./GuideView";

export function HelperAvatar({ tone = "default" }: { tone?: "default" | "error" | "busy" }) {
  const color =
    tone === "error"
      ? "border-rose-400/25 bg-rose-400/10 text-rose-300"
      : "border-amber-400/25 bg-amber-400/10 text-amber-300";
  return (
    <div
      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${color}`}
    >
      {tone === "busy" ? (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-amber-300/30 border-t-amber-300" />
      ) : (
        <CrosshairIcon className="h-4 w-4" />
      )}
    </div>
  );
}

export function ChatMessageView({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[88%] space-y-2 sm:max-w-[78%]">
          {message.images && message.images.length > 0 && (
            <div
              className={`grid gap-2 ${
                message.images.length === 1 ? "grid-cols-1" : "grid-cols-2"
              }`}
            >
              {message.images.map((image, index) => (
                <div
                  key={`${index}-${image.slice(-16)}`}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-black/40"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image}
                    alt={`Shared screenshot ${index + 1}`}
                    className="max-h-56 w-full object-cover"
                  />
                </div>
              ))}
            </div>
          )}
          {message.text && (
            <div className="rounded-2xl rounded-br-md bg-gradient-to-br from-amber-300 to-amber-500 px-4 py-2.5 text-sm leading-relaxed text-zinc-950 shadow-lg shadow-amber-900/20">
              <p className="whitespace-pre-wrap break-words">{message.text}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (message.kind === "guide") {
    return (
      <div className="flex items-start gap-2.5 sm:gap-3">
        <HelperAvatar />
        <div className="min-w-0 flex-1 rounded-3xl rounded-tl-lg border border-white/10 bg-zinc-950/70 p-4 shadow-xl shadow-black/25 sm:p-5">
          <GuideView guide={message.guide} />
        </div>
      </div>
    );
  }

  if (message.kind === "error") {
    return (
      <div className="flex items-start gap-2.5 sm:gap-3">
        <HelperAvatar tone="error" />
        <div className="min-w-0 max-w-3xl rounded-3xl rounded-tl-lg border border-rose-400/25 bg-rose-400/[0.06] px-4 py-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-rose-300/90">
            <AlertIcon className="h-3.5 w-3.5" />
            Request failed
          </div>
          <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-rose-100/80">
            {message.text}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2.5 sm:gap-3">
      <HelperAvatar />
      <div className="min-w-0 max-w-3xl rounded-3xl rounded-tl-lg border border-white/10 bg-zinc-900/60 px-4 py-3">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
          <SparkIcon className="h-3.5 w-3.5" />
          Note
        </div>
        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-300">
          {message.text}
        </p>
      </div>
    </div>
  );
}
