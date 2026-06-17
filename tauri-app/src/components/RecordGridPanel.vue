<script setup lang="ts">
// UI rule from user: do not add explanatory/help cards unless the user explicitly requests them.
import { reactive } from "vue";
import { Star } from "lucide-vue-next";
import EntityIcon from "./EntityIcon.vue";
import { resolveEntityIconColor, type EntityIconColor } from "../lib/entityColors";

interface RecordCard {
  id: string;
  title: string;
  icon?: string;
  iconColor?: EntityIconColor;
  starred: boolean;
  model: string;
  background: string;
  mediaKind: "video" | "image" | "json" | "empty";
  mediaSrc: string;
  durationLabel: string;
}

const props = defineProps<{
  cards: RecordCard[];
}>();

const emit = defineEmits<{
  focusRecord: [recordId: string];
}>();

type VideoPlaybackState = {
  current: number;
  duration: number;
};

const videoPlaybackStates = reactive<Record<string, VideoPlaybackState>>({});

function formatVideoDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return "";
  }

  const totalSeconds = Math.round(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const paddedSecs = String(secs).padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${paddedSecs}`;
  }

  return `${minutes}:${paddedSecs}`;
}

function titleInitial(title: string) {
  return title.trim().slice(0, 1).toUpperCase();
}

function mediaBadge(card: RecordCard) {
  if (card.mediaKind === "image") {
    return "IMAGE";
  }

  if (card.mediaKind === "json") {
    return "JSON";
  }

  return "";
}

function playbackState(cardId: string) {
  if (!videoPlaybackStates[cardId]) {
    videoPlaybackStates[cardId] = {
      current: 0,
      duration: 0,
    };
  }

  return videoPlaybackStates[cardId];
}

function cardDuration(card: RecordCard) {
  const loadedDuration = formatVideoDuration(videoPlaybackStates[card.id]?.duration ?? 0);
  return loadedDuration || card.durationLabel.trim();
}

function cardTimeLabel(card: RecordCard) {
  if (card.mediaKind !== "video") {
    return "";
  }

  const duration = cardDuration(card);
  if (!duration) {
    return "";
  }

  return `${formatVideoDuration(videoPlaybackStates[card.id]?.current ?? 0) || "0:00"} / ${duration}`;
}

function cardProgressPercent(card: RecordCard) {
  const state = videoPlaybackStates[card.id];
  if (!state || !Number.isFinite(state.duration) || state.duration <= 0) {
    return 0;
  }

  return Math.min(100, Math.max(0, (state.current / state.duration) * 100));
}

function cardVideo(event: Event) {
  const target = event.currentTarget;
  if (!(target instanceof HTMLElement)) {
    return null;
  }

  return target.querySelector("video");
}

function playCardVideo(event: Event) {
  const video = cardVideo(event);
  if (!video) {
    return;
  }

  video.muted = true;
  void video.play().catch(() => undefined);
}

function pauseCardVideo(event: Event) {
  const video = cardVideo(event);
  if (!video) {
    return;
  }

  video.pause();
}

function updateVideoPlayback(card: RecordCard, event: Event) {
  const target = event.currentTarget;
  if (!(target instanceof HTMLVideoElement)) {
    return;
  }

  const state = playbackState(card.id);
  state.current = Number.isFinite(target.currentTime) ? target.currentTime : 0;
  state.duration = Number.isFinite(target.duration) ? target.duration : state.duration;
}
</script>

<template>
  <div class="panel-scroll h-full w-full overflow-y-auto overflow-x-hidden">
    <div class="grid w-full auto-rows-max content-start grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))] gap-4 p-4">
      <button
        v-for="record in props.cards"
        :key="record.id"
        type="button"
        class="group relative overflow-hidden rounded-[8px] border border-white/80 bg-[rgba(18,16,13,0.92)] text-left shadow-[0_12px_28px_rgba(31,24,18,0.12)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_34px_rgba(31,24,18,0.18)]"
        @click="emit('focusRecord', record.id)"
        @focusin="playCardVideo"
        @focusout="pauseCardVideo"
        @pointerenter="playCardVideo"
        @pointerleave="pauseCardVideo"
      >
        <div
          class="relative aspect-[16/10] w-full overflow-hidden"
          :style="{
            background: record.background,
          }"
        >
          <video
            v-if="record.mediaKind === 'video' && record.mediaSrc"
            :src="record.mediaSrc"
            class="pointer-events-none h-full w-full bg-black object-contain"
            loop
            muted
            playsinline
            preload="metadata"
            @ended="updateVideoPlayback(record, $event)"
            @loadedmetadata="updateVideoPlayback(record, $event)"
            @pause="updateVideoPlayback(record, $event)"
            @timeupdate="updateVideoPlayback(record, $event)"
          ></video>

          <img
            v-else-if="record.mediaKind === 'image' && record.mediaSrc"
            :src="record.mediaSrc"
            :alt="record.title"
            class="pointer-events-none h-full w-full bg-[rgba(18,16,13,0.94)] object-contain"
          />

          <div v-else class="absolute inset-0 flex items-center justify-center">
            <span class="text-5xl font-semibold text-white/32">{{ titleInitial(record.title) }}</span>
          </div>

          <div class="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.04),rgba(0,0,0,0.1)_46%,rgba(0,0,0,0.76))]"></div>

          <div v-if="record.mediaKind === 'video'" class="absolute inset-x-0 bottom-0 z-[2] h-1 bg-white/18">
            <div class="h-full bg-[#ff7ab6]" :style="{ width: `${cardProgressPercent(record)}%` }"></div>
          </div>

          <div
            v-if="mediaBadge(record)"
            class="absolute right-3 top-3 border border-white/24 bg-black/34 px-2 py-1 text-[10px] font-semibold tracking-[0.12em] text-white/86"
          >
            {{ mediaBadge(record) }}
          </div>

          <div class="absolute inset-x-0 bottom-0 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 p-4 text-white">
            <div class="min-w-0">
              <div class="flex min-w-0 items-center gap-2">
                <EntityIcon :name="record.icon" kind="project" class="h-4 w-4 shrink-0" :color="resolveEntityIconColor(record.iconColor, 'project', record.id)" />
                <Star
                  v-if="record.starred"
                  class="h-3.5 w-3.5 shrink-0 fill-[#ffd166] text-[#ffd166]"
                  aria-hidden="true"
                />
                <p class="truncate text-base font-semibold leading-5">{{ record.title }}</p>
              </div>
              <p class="mt-1 truncate text-xs font-medium text-white/72">{{ record.model }}</p>
            </div>
            <p
              v-if="cardTimeLabel(record)"
              class="shrink-0 text-xs font-semibold tabular-nums text-white/88"
            >
              {{ cardTimeLabel(record) }}
            </p>
          </div>
        </div>
      </button>
    </div>
  </div>
</template>
