import { useEffect, useRef } from "react";
import { assetUrl } from "../components/marketing";
import type { CampoVideo as CampoVideoMeta } from "./campo-content";
import type { StaticLocale } from "../lib/static-locale";

/** Activa la pista del idioma de la página y desactiva la otra (Safari / autoplay muted). */
export function applyCampoCaptionMode(video: HTMLVideoElement, locale: StaticLocale): void {
  const tracks = video.textTracks;
  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[i];
    const lang = (track.language || "").toLowerCase();
    const match = lang === locale || lang.startsWith(`${locale}-`);
    track.mode = match ? "showing" : "disabled";
  }
}

const CUE_STYLE = `#video video::cue{color:#ffffff;background-color:rgba(0,0,0,.75);font-size:clamp(14px,4.2vw,20px);font-family:inherit;line-height:1.25}`;

export function CampoVideoPlayer({
  video,
  locale,
  label,
  className,
}: {
  video: CampoVideoMeta;
  locale: StaticLocale;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => applyCampoCaptionMode(el, locale);
    apply();
    el.addEventListener("loadedmetadata", apply);
    el.addEventListener("loadeddata", apply);
    return () => {
      el.removeEventListener("loadedmetadata", apply);
      el.removeEventListener("loadeddata", apply);
    };
  }, [locale]);

  return (
    <>
      <style>{CUE_STYLE}</style>
      <video
        ref={ref}
        controls
        playsInline
        muted
        preload="none"
        poster={assetUrl(video.poster)}
        width={video.width}
        height={video.height}
        aria-label={label}
        className={className ?? "h-auto w-full rounded-xl border border-border"}
        data-campo-video
      >
        <source src={assetUrl(video.src)} type="video/mp4" />
        <track
          kind="subtitles"
          srcLang="es"
          label="Español"
          src={assetUrl(video.captions.es)}
          default={locale === "es"}
        />
        <track
          kind="subtitles"
          srcLang="en"
          label="English"
          src={assetUrl(video.captions.en)}
          default={locale === "en"}
        />
      </video>
    </>
  );
}
