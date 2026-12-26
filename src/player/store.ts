import { create } from "zustand";
import "./audio.js";

type Repeat = "all" | "one" | "off";
interface AudioEngine {
  volume: number;
  lastAudibleVolume: number;
  isMuted: boolean;
  setVolume(value: number): void;
  toggleMute(): void;
  togglePlay(): void;
  prevTrack(): void;
  nextTrack(): void;
  toggleShuffle(): boolean;
  toggleRepeat(): Repeat;
  toggleBassBoost(): boolean;
  toggleSpatialAudio(): boolean;
}
declare global {
  interface Window {
    AudioEngine: new () => AudioEngine;
  }
}
export const audio = new window.AudioEngine();
const audibleVolume = () => (audio.isMuted ? 0 : audio.volume);
export const usePlayer = create(() => ({
  albums: [] as {id: string; title: string; artist?: string}[],
  trackId: "",
  title: "Выберите трек в медиатеке",
  artist: "",
  currentTime: "0:00",
  totalTime: "0:00",
  playing: false,
  volume: audibleVolume(),
  shuffle: false,
  repeat: "all" as Repeat,
  bass: false,
  spatial: false,
}));
export function changeVolume(value: number) {
  audio.setVolume(value);
  if (value > 0 && audio.isMuted) audio.toggleMute();
  usePlayer.setState({ volume: audibleVolume() });
}
export function toggleMute() {
  if (!audio.volume) return changeVolume(audio.lastAudibleVolume);
  audio.toggleMute();
  usePlayer.setState({ volume: audibleVolume() });
}
