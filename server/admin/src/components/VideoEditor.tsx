import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, client, message } from "../services/api";
import type { Media } from "../types";
import { Modal, Loading, ErrorState, Empty, Pager, useToast } from "./UI";

export function VideoEditor({
  value,
  onChange,
  hint = "video",
  standalone = false,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  hint?: string;
  standalone?: boolean;
}) {
  const [progress, setProgress] = useState<number | null>(null),
    [library, setLibrary] = useState(false),
    [page, setPage] = useState(1),
    [published, setPublished] = useState(false),
    [maxMB, setMaxMB] = useState(50);
  const input = useRef<HTMLInputElement>(null),
    toast = useToast(),
    cache = useQueryClient();
  const videos = useQuery({
    queryKey: ["video-picker", page],
    queryFn: ({ signal }) =>
      api<Media[]>(
        `/uploads?type=video&limit=12&page=${page}`,
        "GET",
        undefined,
        signal,
      ),
    enabled: library,
  });
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files);
    if (
      list.length > 4 ||
      list.some(
        (file) => !/\.mp4$/i.test(file.name) || file.type !== "video/mp4",
      )
    ) {
      toast("Choose up to 4 MP4 videos with type video/mp4", true);
      return;
    }
    if (!standalone && value.length + list.length > 20) {
      toast("Attach up to 20 videos", true);
      return;
    }
    setProgress(0);
    try {
      const config = await api<{ maxVideoSizeMB: number }>("/uploads/config");
      setMaxMB(config.data.maxVideoSizeMB);
      if (
        list.some(
          (file) => file.size > config.data.maxVideoSizeMB * 1024 * 1024,
        )
      )
        throw new Error(
          `Each video must be no larger than ${config.data.maxVideoSizeMB} MB`,
        );
      const body = new FormData();
      body.append("hint", hint);
      body.append("isPublished", String(standalone ? published : true));
      list.forEach((file) => body.append("videos", file));
      const result = await client.post("/uploads/videos", body, {
        timeout: 0,
        onUploadProgress: (event) =>
          setProgress(
            Math.round((event.loaded / (event.total || event.loaded)) * 100),
          ),
      });
      onChange(
        standalone
          ? result.data.data.map((item: Media) => item.url)
          : [...value, ...result.data.data.map((item: Media) => item.url)],
      );
      await cache.invalidateQueries({ queryKey: ["media"] });
      await cache.invalidateQueries({ queryKey: ["video-picker"] });
      toast(
        standalone && !published
          ? "Videos uploaded privately. Publish them to use public URLs."
          : "Videos uploaded and published",
      );
    } catch (error) {
      toast(message(error), true);
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }
  function move(index: number, nextIndex: number) {
    const next = [...value];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    onChange(next);
  }
  return (
    <div className="video-editor">
      {!standalone &&
        value.map((url, index) => (
          <div className="video-tile" key={url}>
            <video
              src={url}
              controls
              playsInline
              preload="metadata"
              aria-label={`Product video ${index + 1}`}
            />
            <small>{url}</small>
            <div className="flex">
              <button
                type="button"
                className="btn secondary"
                aria-label={`Move video ${index + 1} earlier`}
                disabled={index === 0}
                onClick={() => move(index, index - 1)}
              >
                Earlier
              </button>
              <button
                type="button"
                className="btn secondary"
                aria-label={`Move video ${index + 1} later`}
                disabled={index === value.length - 1}
                onClick={() => move(index, index + 1)}
              >
                Later
              </button>
              <button
                type="button"
                className="btn secondary"
                aria-label={`Remove video ${index + 1} from record`}
                onClick={() => onChange(value.filter((_, i) => i !== index))}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
      <div
        className="dropzone"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          if (progress === null) void upload(event.dataTransfer.files);
        }}
      >
        <strong>MP4 videos</strong>
        <span>
          H.264 with optional AAC-LC audio · {maxMB} MB per file by default;
          server configuration applies
        </span>
        {standalone ? (
          <label className="toggle">
            <input
              type="checkbox"
              checked={published}
              onChange={(event) => setPublished(event.target.checked)}
            />
            Publish uploaded videos for storefront use
          </label>
        ) : (
          <p className="hint">
            Uploading here publishes videos for storefront use. Removing a
            reference keeps the media file.
          </p>
        )}
        <div className="flex">
          <button
            type="button"
            className="btn secondary"
            disabled={progress !== null}
            onClick={() => input.current?.click()}
          >
            Choose MP4 videos
          </button>
          {!standalone && (
            <button
              type="button"
              className="btn subtle"
              onClick={() => setLibrary(true)}
            >
              Video library
            </button>
          )}
        </div>
        <input
          ref={input}
          hidden
          type="file"
          multiple
          accept="video/mp4,.mp4"
          aria-label="Upload MP4 videos"
          onChange={(event) => void upload(event.target.files)}
        />
        {progress !== null && (
          <>
            <progress max={100} value={progress} />
            <span>
              {progress < 100
                ? `${progress}% uploaded`
                : "Validating and saving video…"}
            </span>
          </>
        )}
      </div>
      {library && (
        <Modal title="Choose videos" onClose={() => setLibrary(false)}>
          {videos.isLoading ? (
            <Loading />
          ) : videos.isError ? (
            <ErrorState
              text={message(videos.error)}
              retry={() => void videos.refetch()}
            />
          ) : !videos.data?.data.length ? (
            <Empty title="No uploaded videos yet" />
          ) : (
            videos.data.data.map((video) => (
              <div className="video-tile" key={video.id}>
                {video.isPublished && (
                  <video
                    src={video.url}
                    controls
                    playsInline
                    preload="metadata"
                  />
                )}
                <strong>{video.originalFilename || video.filename}</strong>
                <p>
                  {video.isPublished
                    ? "Published"
                    : "Private — publish in Media library first"}
                </p>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={
                    !video.isPublished ||
                    video.status === "deleting" ||
                    value.includes(video.url)
                  }
                  onClick={() => {
                    if (value.length >= 20) {
                      toast("Attach up to 20 videos", true);
                      return;
                    }
                    onChange([...value, video.url]);
                    setLibrary(false);
                  }}
                >
                  Select {video.originalFilename || video.filename}
                </button>
              </div>
            ))
          )}
          <Pager pagination={videos.data?.pagination} onChange={setPage} />
        </Modal>
      )}
    </div>
  );
}
