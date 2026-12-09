import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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

/** Subtítulos del video (UX writing #427): 7 cues, mismos tiempos en es y en, sin notas de estado ni «cifrado». */
describe("subtítulos .vtt de Campo", () => {
  const read = (lang: "es" | "en") =>
    readFileSync(resolve(process.cwd(), `public/videos/campo-20s-v4.4.${lang}.vtt`), "utf8").replace(/\r\n/g, "\n");
  const timings = (vtt: string) => [...vtt.matchAll(/^(\d\d:\d\d:\d\d\.\d{3}) --> (\d\d:\d\d:\d\d\.\d{3})/gm)].map((m) => [m[1], m[2]]);

  it("es y en tienen 7 cues con los mismos tiempos; el cue 6 llega hasta 18.13 s", () => {
    const es = timings(read("es"));
    const en = timings(read("en"));
    expect(es).toHaveLength(7);
    expect(en).toEqual(es);
    expect(es[5]).toEqual(["00:00:11.640", "00:00:18.130"]);
    expect(es[6]).toEqual(["00:00:18.270", "00:00:20.050"]);
  });

  it("no queda la nota de estado «En desarrollo», «cifrado», «estandarizados», «data» ni el cierre «hablemos»", () => {
    const es = read("es");
    const en = read("en");
    expect(es).not.toMatch(/cifrad|en desarrollo|estandarizad|\bdata\b|hablemos/i);
    expect(en).not.toMatch(/encrypted|in development|standardized|let's talk/i);
    expect(es).toContain("Campo: pide tu cotización.");
    expect(en).toContain("Campo: request a quote.");
  });
});
