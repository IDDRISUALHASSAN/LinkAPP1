import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import {
  fetchFollowingVideos,
  fetchRandomVideos,
  likeVideo,
  normalizeVideo,
  normalizeVideoId,
  unlikeVideo,
} from "../services/videos";
import { isAuthError } from "../services/api";
import {
  getLocalSettings,
  subscribeLocalSettings,
} from "../stores/localSettingsStore";

function dedupeVideosById(videos) {
  const seenIds = new Set();
  return videos.filter((video) => {
    const id = normalizeVideoId(video.id);
    if (!id || seenIds.has(id)) return false;
    seenIds.add(id);
    return true;
  });
}

export default function useVideoFeed(onAuthError, feedMode = "forYou") {
  const likingVideoIds = useRef(new Set());
  const [videos, setVideos] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [local, setLocal] = useState(getLocalSettings());
  const seenIdsRef = useRef(new Set());

  useEffect(() => subscribeLocalSettings(setLocal), []);

  const loadVideos = useCallback(
    async (reset = false) => {
      if (reset) {
        setRefreshing(true);
        setCursor(null);
        setVideos([]);
        setHasMore(true);
        setError(null);
        seenIdsRef.current = new Set();
      } else if (!hasMore || loadingMore) {
        return;
      }

      if (!reset) setLoadingMore(true);

      try {
        const exclude = Array.from(seenIdsRef.current);
        const data =
          feedMode === "following"
            ? await fetchFollowingVideos(reset ? null : cursor, 10)
            : await fetchRandomVideos(exclude, 10);
        const rawVideos = Array.isArray(data.videos)
          ? data.videos
          : Array.isArray(data.data)
            ? data.data
            : Array.isArray(data.items)
              ? data.items
              : [];
        const newVideos = [];
        const addedIds = new Set();
        for (const v of rawVideos.map(normalizeVideo).filter(Boolean)) {
          if (!seenIdsRef.current.has(v.id) && !addedIds.has(v.id)) {
            addedIds.add(v.id);
            newVideos.push(v);
          }
        }

        if (reset || data.reshuffled) {
          seenIdsRef.current = new Set();
        }

        newVideos.forEach((v) => seenIdsRef.current.add(v.id));

        if (reset) {
          setVideos(dedupeVideosById(newVideos));
        } else {
          setVideos((prev) => dedupeVideosById([...prev, ...newVideos]));
        }
        const nextCursor = data.nextCursor ?? data.cursor ?? null;
        const nextHasMore =
          feedMode === "following"
            ? data.hasMore ?? Boolean(nextCursor)
            : newVideos.length > 0;
        setCursor(feedMode === "following" ? nextCursor : null);
        setHasMore(Boolean(nextHasMore));
        setError(null);
      } catch (err) {
        console.warn("Load videos error:", err?.message || err);
        setError(
          typeof err?.message === "string" && err.message.trim()
            ? err.message
            : "Something went wrong while loading videos. Please try again.",
        );
        if (isAuthError(err) && onAuthError) {
          onAuthError(err);
        }
        if (reset) setRefreshing(false);
        if (!reset) setLoadingMore(false);
      } finally {
        setLoading(false);
        if (reset) setRefreshing(false);
        if (!reset) setLoadingMore(false);
      }
    },
    [cursor, feedMode, hasMore, loadingMore, onAuthError],
  );

  const loadVideosRef = useRef(loadVideos);
  useEffect(() => {
    loadVideosRef.current = loadVideos;
  }, [loadVideos]);
  const loadMore = useCallback(() => loadVideosRef.current(false), []);
  const refresh = useCallback(() => loadVideosRef.current(true), []);

  const toggleLike = useCallback(
    async (videoId) => {
      if (!videoId || likingVideoIds.current.has(videoId)) return;
      const targetId = normalizeVideoId(videoId);
      const prev = videos.find(
        (video) => normalizeVideoId(video.id) === targetId,
      );
      if (!prev?.id || !targetId) return;

      likingVideoIds.current.add(targetId);
      const wasLiked = Boolean(prev.liked);
      const previousLikes = Number(prev.likes) || 0;
      const newLiked = !wasLiked;
      const newLikes = Math.max(0, previousLikes + (newLiked ? 1 : -1));

      setVideos((prevVideos) =>
        prevVideos.map((video) =>
          normalizeVideoId(video.id) === targetId
            ? { ...video, liked: newLiked, likes: newLikes }
            : video,
        ),
      );

      try {
        if (newLiked) {
          const res = await likeVideo(targetId);
          const serverCount = Number(res?.likesCount ?? res?.data?.likesCount);
          if (!isNaN(serverCount)) {
            setVideos((prevVideos) =>
              prevVideos.map((video) =>
                normalizeVideoId(video.id) === targetId
                  ? { ...video, liked: true, likes: serverCount }
                  : video,
              ),
            );
          }
        } else {
          const res = await unlikeVideo(targetId);
          const serverCount = Number(res?.likesCount ?? res?.data?.likesCount);
          if (!isNaN(serverCount)) {
            setVideos((prevVideos) =>
              prevVideos.map((video) =>
                normalizeVideoId(video.id) === targetId
                  ? { ...video, liked: false, likes: serverCount }
                  : video,
              ),
            );
          }
        }
      } catch (err) {
        console.error("Toggle video like error:", err);
        setVideos((prevVideos) =>
          prevVideos.map((video) =>
            normalizeVideoId(video.id) === targetId
              ? { ...video, liked: wasLiked, likes: previousLikes }
              : video,
          ),
        );
        if (isAuthError(err) && onAuthError) {
          onAuthError(err);
        } else {
          Alert.alert("Like failed", err.message || "Please try again.");
        }
      } finally {
        likingVideoIds.current.delete(targetId);
      }
    },
    [videos, onAuthError],
  );

  const removeVideo = useCallback((videoId) => {
    setVideos((prev) => prev.filter((v) => v.id !== videoId));
  }, []);

  const updateVideo = useCallback((videoId, updates) => {
    setVideos((prev) =>
      prev.map((v) => (v.id === videoId ? { ...v, ...updates } : v)),
    );
  }, []);

  return {
    videos,
    loading,
    refreshing,
    loadingMore,
    hasMore,
    error,
    loadVideos,
    loadMore,
    refresh,
    toggleLike,
    removeVideo,
    updateVideo,
    setVideos,
    localSettings: local,
  };
}
