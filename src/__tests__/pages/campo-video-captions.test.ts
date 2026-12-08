import { describe, expect, it } from "vitest";
import { applyCampoCaptionMode } from "../../campo/CampoVideo";

function fakeVideo(languages: string[]) {
  const tracks = languages.map((language) => ({ language, mode: "disabled" as TextTrackMode }));
  return { textTracks: tracks } as unknown as HTMLVideoElement;
}

describe("applyCampoCaptionMode", () => {
  it("en /campo/ muestra la pista es y desactiva la en", () => {
    const video = fakeVideo(["es", "en"]);
    applyCampoCaptionMode(video, "es");
    expect([...video.textTracks].map((t) => [t.language, t.mode])).toEqual([
      ["es", "showing"],
      ["en", "disabled"],
    ]);
  });

  it("en /en/campo/ muestra la pista en y desactiva la es", () => {
    const video = fakeVideo(["es", "en"]);
    applyCampoCaptionMode(video, "en");
    expect([...video.textTracks].map((t) => [t.language, t.mode])).toEqual([
      ["es", "disabled"],
      ["en", "showing"],
    ]);
  });
});
