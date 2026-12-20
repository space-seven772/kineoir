import "@videojs/react/video/skin.css";
import { Video, VideoPlayer, VideoSkin } from "@videojs/react/video";
import { useState, type CSSProperties } from "react";
import { cn } from "@kineoir/ui/lib/utils";

export function MediaPlayer({
  src,
  ratio: initialRatio,
  className,
  onEnded,
}: {
  src: string;
  /** Width / height used until the video's real dimensions are known. */
  ratio: number;
  className?: string;
  onEnded?: () => void;
}) {
  const [ratio, setRatio] = useState(initialRatio);

  // Fill the available width, but never taller than the viewport minus the page chrome (`--chrome`).
  const style = {
    "--media-object-fit": "contain",
    "--media-object-position": "center",
    "--media-border-radius": "0.75rem",
    aspectRatio: ratio,
    width: `min(100%, calc((100svh - var(--chrome)) * ${ratio}))`,
  } as CSSProperties;

  return (
    <VideoPlayer>
      <VideoSkin
        className={cn(
          "mx-auto bg-black [--chrome:12rem] md:[--chrome:9.5rem]",
          className,
        )}
        style={style}
      >
        <Video
          src={src}
          autoPlay
          playsInline
          onLoadedMetadata={(event) => {
            const { videoWidth, videoHeight } = event.currentTarget;
            if (videoWidth && videoHeight) setRatio(videoWidth / videoHeight);
          }}
          onEnded={onEnded}
        />
      </VideoSkin>
    </VideoPlayer>
  );
}
