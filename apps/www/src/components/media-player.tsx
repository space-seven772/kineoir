import "@videojs/react/video/neutral-skin.css";
// Registers the Chinese pack with the bundle so labels are translated on first paint.
// oxlint-disable-next-line no-unassigned-import
import "@videojs/react/i18n/locales/zh-CN/register";
import { I18nProvider } from "@videojs/react/i18n";
import { NeutralVideoSkin, Video, VideoPlayer } from "@videojs/react/video";
import { cn } from "@kineoir/ui/lib/utils";
import {
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import { getPlayerPrefs, savePlayerPrefs } from "@/lib/watch";

const PROGRESS_INTERVAL = 5;

export function MediaPlayer({
  src,
  poster,
  ratio: initialRatio,
  startTime,
  className,
  mediaRef,
  onProgress,
  onEnded,
  children,
}: {
  src: string;
  poster?: string;
  /** Width / height used until the video's real dimensions are known. */
  ratio: number;
  /** Seconds to seek to once metadata is loaded (resume / shared timestamp). */
  startTime?: number;
  className?: string;
  mediaRef?: Ref<HTMLVideoElement>;
  /** Called every few seconds while playing, and on pause/end. */
  onProgress?: (time: number, duration: number) => void;
  onEnded?: () => void;
  /** Overlays rendered inside the player container (kept visible in fullscreen). */
  children?: ReactNode;
}) {
  const [ratio, setRatio] = useState(initialRatio);
  const lastReport = useRef(0);

  // Fill the available width, but never taller than the viewport minus the page chrome (`--chrome`).
  const style = {
    "--media-object-fit": "contain",
    "--media-object-position": "center",
    "--media-border-radius": "0.75rem",
    aspectRatio: ratio,
    width: `min(100%, calc((100svh - var(--chrome)) * ${ratio}))`,
  } as CSSProperties;

  const report = (video: HTMLVideoElement) => {
    lastReport.current = video.currentTime;
    onProgress?.(video.currentTime, video.duration);
  };

  return (
    <VideoPlayer poster={poster}>
      <I18nProvider locale="zh-CN">
        <NeutralVideoSkin
          className={cn("relative mx-auto bg-black [--chrome:8rem]", className)}
          style={style}
        >
          <Video
            ref={mediaRef}
            src={src}
            autoPlay
            playsInline
            preload="metadata"
            onLoadedMetadata={(event) => {
              const video = event.currentTarget;
              const { videoWidth, videoHeight, duration } = video;
              if (videoWidth && videoHeight) setRatio(videoWidth / videoHeight);
              const prefs = getPlayerPrefs();
              if (typeof prefs.volume === "number")
                video.volume = Math.min(1, Math.max(0, prefs.volume));
              if (typeof prefs.muted === "boolean") video.muted = prefs.muted;
              if (typeof prefs.rate === "number")
                video.playbackRate = prefs.rate;
              if (startTime && startTime < duration - 1)
                video.currentTime = startTime;
            }}
            onVolumeChange={(event) =>
              savePlayerPrefs({
                volume: event.currentTarget.volume,
                muted: event.currentTarget.muted,
              })
            }
            onRateChange={(event) =>
              savePlayerPrefs({ rate: event.currentTarget.playbackRate })
            }
            onTimeUpdate={(event) => {
              const video = event.currentTarget;
              if (
                Math.abs(video.currentTime - lastReport.current) >=
                PROGRESS_INTERVAL
              )
                report(video);
            }}
            onPause={(event) => report(event.currentTarget)}
            onEnded={(event) => {
              report(event.currentTarget);
              onEnded?.();
            }}
          />
          {children}
        </NeutralVideoSkin>
      </I18nProvider>
    </VideoPlayer>
  );
}
