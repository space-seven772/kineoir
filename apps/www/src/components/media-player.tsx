import "@videojs/react/video/skin.css";
import { Video, VideoPlayer, VideoSkin } from "@videojs/react/video";
import type { CSSProperties } from "react";

const skinStyle = {
  "--media-object-fit": "contain",
  "--media-object-position": "center",
  "--media-border-radius": "0.75rem",
} as CSSProperties;

export function MediaPlayer({
  src,
  className,
  onEnded,
}: {
  src: string;
  className?: string;
  onEnded?: () => void;
}) {
  return (
    <VideoPlayer>
      <VideoSkin className={className} style={skinStyle}>
        <Video src={src} autoPlay playsInline onEnded={onEnded} />
      </VideoSkin>
    </VideoPlayer>
  );
}
